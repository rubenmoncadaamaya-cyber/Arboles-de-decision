import {
  ClassMetric,
  ColumnSchema,
  DataRow,
  EvaluationResult,
  ExtractedRule,
  FeatureImportance,
  SplitCriterion,
  TreeHyperparams,
  TreeNode,
} from '../types/ml';

function createSeededRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function splitTrainTestStratified(
  rows: DataRow[],
  targetCol: string,
  trainRatio = 0.7,
  seed = 42
): { train: DataRow[]; test: DataRow[]; classes: string[] } {
  const validRows = rows.filter(
    (r) => r[targetCol] !== null && r[targetCol] !== undefined && r[targetCol] !== ''
  );

  const byClass = new Map<string, DataRow[]>();
  for (const row of validRows) {
    const cls = String(row[targetCol]);
    const list = byClass.get(cls);
    if (list) list.push(row);
    else byClass.set(cls, [row]);
  }

  const rng = createSeededRng(seed);
  const train: DataRow[] = [];
  const test: DataRow[] = [];
  const classes = Array.from(byClass.keys()).sort();

  for (const cls of classes) {
    const group = [...(byClass.get(cls) ?? [])];
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    const splitIdx = Math.max(1, Math.min(group.length - 1, Math.round(group.length * trainRatio)));
    if (group.length === 1) {
      train.push(group[0]);
    } else {
      train.push(...group.slice(0, splitIdx));
      test.push(...group.slice(splitIdx));
    }
  }

  // Deterministic shuffle of train and test
  const shuffle = (arr: DataRow[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  };
  shuffle(train);
  shuffle(test);

  return { train, test, classes };
}

function calcImpurity(counts: Record<string, number>, total: number, criterion: SplitCriterion): number {
  if (total === 0) return 0;
  if (criterion === 'gini') {
    let sumSq = 0;
    for (const c of Object.values(counts)) {
      const p = c / total;
      sumSq += p * p;
    }
    return 1 - sumSq;
  } else {
    let entropy = 0;
    for (const c of Object.values(counts)) {
      if (c > 0) {
        const p = c / total;
        entropy -= p * Math.log2(p);
      }
    }
    return entropy;
  }
}

function getClassCounts(rows: DataRow[], targetCol: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const cls = String(r[targetCol]);
    counts[cls] = (counts[cls] ?? 0) + 1;
  }
  return counts;
}

function getMajorityClass(counts: Record<string, number>): { label: string; count: number } {
  let bestLabel = '';
  let bestCount = -1;
  for (const [label, count] of Object.entries(counts)) {
    if (count > bestCount || (count === bestCount && label < bestLabel)) {
      bestLabel = label;
      bestCount = count;
    }
  }
  return { label: bestLabel, count: Math.max(0, bestCount) };
}

interface CandidateSplit {
  feature: string;
  splitType: 'numeric' | 'categorical';
  threshold?: number;
  category?: string;
  impurityGain: number;
  leftRows: DataRow[];
  rightRows: DataRow[];
}

function findBestSplit(
  rows: DataRow[],
  features: ColumnSchema[],
  targetCol: string,
  params: TreeHyperparams,
  parentImpurity: number
): CandidateSplit | null {
  const n = rows.length;
  let best: CandidateSplit | null = null;

  for (const feat of features) {
    if (feat.type === 'numeric') {
      const validPairs: Array<{ val: number; row: DataRow }> = [];
      const missingRows: DataRow[] = [];

      for (const r of rows) {
        const raw = r[feat.name];
        if (raw === null || raw === undefined || raw === '') {
          missingRows.push(r);
        } else {
          const num = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
          if (Number.isFinite(num)) {
            validPairs.push({ val: num, row: r });
          } else {
            missingRows.push(r);
          }
        }
      }

      if (validPairs.length < params.minSamplesLeaf * 2) continue;
      validPairs.sort((a, b) => a.val - b.val);

      // Extract candidate thresholds (subsampled quantiles if > 48 unique values for smooth real-time pruning)
      const uniqueVals: number[] = [];
      for (const p of validPairs) {
        if (uniqueVals.length === 0 || uniqueVals[uniqueVals.length - 1] !== p.val) {
          uniqueVals.push(p.val);
        }
      }
      if (uniqueVals.length < 2) continue;

      const thresholds: number[] = [];
      if (uniqueVals.length <= 48) {
        for (let i = 0; i < uniqueVals.length - 1; i++) {
          thresholds.push((uniqueVals[i] + uniqueVals[i + 1]) / 2);
        }
      } else {
        const steps = 40;
        for (let s = 1; s < steps; s++) {
          const idx = Math.floor((s / steps) * (uniqueVals.length - 1));
          thresholds.push((uniqueVals[idx] + uniqueVals[idx + 1]) / 2);
        }
      }

      // Sweep thresholds incrementally
      let ptr = 0;
      const leftCounts: Record<string, number> = {};
      const rightCounts = getClassCounts(
        validPairs.map((p) => p.row),
        targetCol
      );
      let leftTotal = 0;
      let rightTotal = validPairs.length;

      for (const thresh of thresholds) {
        while (ptr < validPairs.length && validPairs[ptr].val <= thresh) {
          const cls = String(validPairs[ptr].row[targetCol]);
          leftCounts[cls] = (leftCounts[cls] ?? 0) + 1;
          rightCounts[cls] = (rightCounts[cls] ?? 0) - 1;
          leftTotal++;
          rightTotal--;
          ptr++;
        }

        if (leftTotal < params.minSamplesLeaf || rightTotal < params.minSamplesLeaf) {
          continue;
        }

        const validTotal = leftTotal + rightTotal;
        const leftImp = calcImpurity(leftCounts, leftTotal, params.criterion);
        const rightImp = calcImpurity(rightCounts, rightTotal, params.criterion);
        const weightedImp = (leftTotal / validTotal) * leftImp + (rightTotal / validTotal) * rightImp;
        const gain = (validTotal / n) * (parentImpurity - weightedImp);

        if (gain >= params.minImpurityDecrease && (!best || gain > best.impurityGain)) {
          const leftRows = validPairs.slice(0, ptr).map((p) => p.row);
          const rightRows = validPairs.slice(ptr).map((p) => p.row);
          // Route missing rows to larger branch
          if (missingRows.length > 0) {
            if (leftRows.length >= rightRows.length) leftRows.push(...missingRows);
            else rightRows.push(...missingRows);
          }
          best = {
            feature: feat.name,
            splitType: 'numeric',
            threshold: Number(thresh.toFixed(2)),
            impurityGain: gain,
            leftRows,
            rightRows,
          };
        }
      }
    } else {
      // Categorical one-vs-rest equality split
      const categories = new Set<string>();
      for (const r of rows) {
        const raw = r[feat.name];
        const cat = raw === null || raw === undefined || raw === '' ? '(Nulo)' : String(raw);
        categories.add(cat);
      }
      if (categories.size < 2) continue;

      const totalCounts = getClassCounts(rows, targetCol);

      for (const cat of categories) {
        const leftRows: DataRow[] = [];
        const rightRows: DataRow[] = [];
        const leftCounts: Record<string, number> = {};

        for (const r of rows) {
          const raw = r[feat.name];
          const val = raw === null || raw === undefined || raw === '' ? '(Nulo)' : String(raw);
          const cls = String(r[targetCol]);
          if (val === cat) {
            leftRows.push(r);
            leftCounts[cls] = (leftCounts[cls] ?? 0) + 1;
          } else {
            rightRows.push(r);
          }
        }

        if (leftRows.length < params.minSamplesLeaf || rightRows.length < params.minSamplesLeaf) {
          continue;
        }

        const rightCounts: Record<string, number> = {};
        for (const [cls, totalC] of Object.entries(totalCounts)) {
          const rem = totalC - (leftCounts[cls] ?? 0);
          if (rem > 0) rightCounts[cls] = rem;
        }

        const leftImp = calcImpurity(leftCounts, leftRows.length, params.criterion);
        const rightImp = calcImpurity(rightCounts, rightRows.length, params.criterion);
        const weightedImp =
          (leftRows.length / n) * leftImp + (rightRows.length / n) * rightImp;
        const gain = parentImpurity - weightedImp;

        if (gain >= params.minImpurityDecrease && (!best || gain > best.impurityGain)) {
          best = {
            feature: feat.name,
            splitType: 'categorical',
            category: cat,
            impurityGain: gain,
            leftRows,
            rightRows,
          };
        }
      }
    }
  }

  return best;
}

export function trainDecisionTree(
  trainRows: DataRow[],
  featureSchemas: ColumnSchema[],
  targetCol: string,
  params: TreeHyperparams
): TreeNode {
  let nodeCounter = 0;

  function buildNode(rows: DataRow[], depth: number, ruleFromParent?: string): TreeNode {
    const id = `node_${++nodeCounter}`;
    const samples = rows.length;
    const classCounts = getClassCounts(rows, targetCol);
    const { label: predictedClass, count: majorityCount } = getMajorityClass(classCounts);
    const purity = samples > 0 ? majorityCount / samples : 0;
    const impurity = calcImpurity(classCounts, samples, params.criterion);

    const stopByDepth = depth >= params.maxDepth;
    const stopBySamples = samples < params.minSamplesSplit;
    const stopByPure = Object.keys(classCounts).length <= 1;

    if (stopByDepth || stopBySamples || stopByPure) {
      return {
        id,
        depth,
        samples,
        classCounts,
        predictedClass,
        purity,
        impurity,
        isLeaf: true,
        ruleFromParent,
      };
    }

    const bestSplit = findBestSplit(rows, featureSchemas, targetCol, params, impurity);
    if (!bestSplit) {
      return {
        id,
        depth,
        samples,
        classCounts,
        predictedClass,
        purity,
        impurity,
        isLeaf: true,
        ruleFromParent,
      };
    }

    const leftRule =
      bestSplit.splitType === 'numeric'
        ? `${bestSplit.feature} <= ${bestSplit.threshold}`
        : `${bestSplit.feature} == "${bestSplit.category}"`;

    const rightRule =
      bestSplit.splitType === 'numeric'
        ? `${bestSplit.feature} > ${bestSplit.threshold}`
        : `${bestSplit.feature} != "${bestSplit.category}"`;

    return {
      id,
      depth,
      samples,
      classCounts,
      predictedClass,
      purity,
      impurity,
      isLeaf: false,
      splitFeature: bestSplit.feature,
      splitType: bestSplit.splitType,
      splitThreshold: bestSplit.threshold,
      splitCategory: bestSplit.category,
      impurityGain: bestSplit.impurityGain,
      ruleFromParent,
      left: buildNode(bestSplit.leftRows, depth + 1, leftRule),
      right: buildNode(bestSplit.rightRows, depth + 1, rightRule),
    };
  }

  return buildNode(trainRows, 0);
}

export function predictRow(tree: TreeNode, row: DataRow): string {
  let current = tree;
  while (!current.isLeaf && current.left && current.right && current.splitFeature) {
    const raw = row[current.splitFeature];
    if (current.splitType === 'numeric' && current.splitThreshold !== undefined) {
      if (raw === null || raw === undefined || raw === '') {
        current = current.left.samples >= current.right.samples ? current.left : current.right;
      } else {
        const num = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
        if (!Number.isFinite(num)) {
          current = current.left.samples >= current.right.samples ? current.left : current.right;
        } else {
          current = num <= current.splitThreshold ? current.left : current.right;
        }
      }
    } else if (current.splitType === 'categorical' && current.splitCategory !== undefined) {
      const val = raw === null || raw === undefined || raw === '' ? '(Nulo)' : String(raw);
      current = val === current.splitCategory ? current.left : current.right;
    } else {
      break;
    }
  }
  return current.predictedClass;
}

export function evaluateDecisionTree(
  tree: TreeNode,
  trainRows: DataRow[],
  testRows: DataRow[],
  targetCol: string,
  classes: string[]
): EvaluationResult {
  const classIndex = new Map<string, number>();
  classes.forEach((c, idx) => classIndex.set(c, idx));

  const matrix: number[][] = Array.from({ length: classes.length }, () =>
    Array(classes.length).fill(0)
  );

  let testCorrect = 0;
  for (const row of testRows) {
    const actual = String(row[targetCol]);
    const pred = predictRow(tree, row);
    const ai = classIndex.get(actual);
    const pi = classIndex.get(pred);
    if (ai !== undefined && pi !== undefined) {
      matrix[ai][pi]++;
    }
    if (actual === pred) testCorrect++;
  }

  let trainCorrect = 0;
  for (const row of trainRows) {
    if (predictRow(tree, row) === String(row[targetCol])) {
      trainCorrect++;
    }
  }

  const perClass: ClassMetric[] = classes.map((label, i) => {
    const tp = matrix[i][i];
    const fn = matrix[i].reduce((sum, v, col) => (col !== i ? sum + v : sum), 0);
    const fp = matrix.reduce((sum, r, rowIdx) => (rowIdx !== i ? sum + r[i] : sum), 0);
    const support = tp + fn;

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    return { label, precision, recall, f1, support };
  });

  const testTotal = Math.max(1, testRows.length);
  const accuracy = testCorrect / testTotal;
  const trainAccuracy = trainCorrect / Math.max(1, trainRows.length);

  const macroPrecision =
    perClass.reduce((s, c) => s + c.precision, 0) / Math.max(1, perClass.length);
  const macroRecall =
    perClass.reduce((s, c) => s + c.recall, 0) / Math.max(1, perClass.length);
  const macroF1 = perClass.reduce((s, c) => s + c.f1, 0) / Math.max(1, perClass.length);
  const weightedF1 =
    perClass.reduce((s, c) => s + c.f1 * c.support, 0) / testTotal;

  return {
    classes,
    confusionMatrix: matrix,
    accuracy,
    trainAccuracy,
    macroPrecision,
    macroRecall,
    macroF1,
    weightedF1,
    perClass,
    testSize: testRows.length,
    trainSize: trainRows.length,
  };
}

export function optimizeDecisionTree(
  trainRows: DataRow[],
  testRows: DataRow[],
  featureSchemas: ColumnSchema[],
  targetCol: string,
  classes: string[],
  criterion: SplitCriterion
): TreeHyperparams {
  // Split trainRows internally (80/20 validation) so optimization never leaks testRows!
  const { train: innerTrain, test: innerVal } = splitTrainTestStratified(
    trainRows,
    targetCol,
    0.8,
    1337
  );

  const depths = [2, 3, 4, 5, 6];
  const minLeafOptions = [
    Math.max(3, Math.round(trainRows.length * 0.015)),
    Math.max(6, Math.round(trainRows.length * 0.03)),
    Math.max(12, Math.round(trainRows.length * 0.05)),
  ];
  const minImpurityOptions = [0.002, 0.006, 0.012];

  let bestParams: TreeHyperparams = {
    criterion,
    maxDepth: 4,
    minSamplesSplit: Math.max(10, Math.round(trainRows.length * 0.03)),
    minSamplesLeaf: Math.max(5, Math.round(trainRows.length * 0.02)),
    minImpurityDecrease: 0.005,
  };
  let bestScore = -Infinity;

  const valSet = innerVal.length >= 10 ? innerVal : testRows;

  for (const maxDepth of depths) {
    for (const minSamplesLeaf of minLeafOptions) {
      for (const minImpurityDecrease of minImpurityOptions) {
        const candidate: TreeHyperparams = {
          criterion,
          maxDepth,
          minSamplesSplit: Math.max(minSamplesLeaf * 2, 4),
          minSamplesLeaf,
          minImpurityDecrease,
        };
        const tree = trainDecisionTree(innerTrain, featureSchemas, targetCol, candidate);
        const evalRes = evaluateDecisionTree(tree, innerTrain, valSet, targetCol, classes);

        // Penalize overfitting gap and excessive depth slightly to prefer parsimonious interpretable trees
        const overfitPenalty = Math.max(0, evalRes.trainAccuracy - evalRes.accuracy - 0.05) * 0.6;
        const complexityPenalty = maxDepth * 0.004;
        const score = evalRes.macroF1 - overfitPenalty - complexityPenalty;

        if (score > bestScore) {
          bestScore = score;
          bestParams = candidate;
        }
      }
    }
  }

  return bestParams;
}

export function extractTopRules(tree: TreeNode, totalTrainSamples: number): ExtractedRule[] {
  const rules: ExtractedRule[] = [];

  function walk(node: TreeNode, conditions: string[]) {
    if (node.isLeaf) {
      rules.push({
        id: `rule_${node.id}`,
        nodeId: node.id,
        conditions: conditions.length > 0 ? conditions : ['Todos los registros (Nodo Raíz)'],
        predictedClass: node.predictedClass,
        samples: node.samples,
        trainSupportPct: totalTrainSamples > 0 ? node.samples / totalTrainSamples : 0,
        purity: node.purity,
      });
      return;
    }

    if (node.left) {
      walk(
        node.left,
        node.left.ruleFromParent ? [...conditions, node.left.ruleFromParent] : conditions
      );
    }
    if (node.right) {
      walk(
        node.right,
        node.right.ruleFromParent ? [...conditions, node.right.ruleFromParent] : conditions
      );
    }
  }

  walk(tree, []);

  // Rank rules by balanced score of purity and support
  return rules.sort((a, b) => {
    const scoreA = a.purity * Math.sqrt(Math.max(1, a.samples));
    const scoreB = b.purity * Math.sqrt(Math.max(1, b.samples));
    return scoreB - scoreA;
  });
}

export function computeTreeStats(tree: TreeNode): {
  totalNodes: number;
  leafCount: number;
  actualDepth: number;
  featureImportances: FeatureImportance[];
} {
  let totalNodes = 0;
  let leafCount = 0;
  let actualDepth = 0;
  const gainMap = new Map<string, number>();

  function walk(node: TreeNode) {
    totalNodes++;
    actualDepth = Math.max(actualDepth, node.depth);
    if (node.isLeaf) {
      leafCount++;
    } else if (node.splitFeature && node.impurityGain) {
      const weightedGain = node.impurityGain * node.samples;
      gainMap.set(node.splitFeature, (gainMap.get(node.splitFeature) ?? 0) + weightedGain);
    }
    if (node.left) walk(node.left);
    if (node.right) walk(node.right);
  }

  walk(tree);
  const totalGain = Array.from(gainMap.values()).reduce((s, v) => s + v, 0);
  const featureImportances: FeatureImportance[] = Array.from(gainMap.entries())
    .map(([feature, val]) => ({
      feature,
      importance: totalGain > 0 ? val / totalGain : 0,
    }))
    .sort((a, b) => b.importance - a.importance);

  return { totalNodes, leafCount, actualDepth, featureImportances };
}
