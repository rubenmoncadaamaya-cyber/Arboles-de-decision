import {
  CategoryFrequency,
  ColumnSchema,
  DataRow,
  NumericStats,
  TargetSuggestion,
} from '../types/ml';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const weight = idx - lo;
  return sorted[lo] * (1 - weight) + sorted[hi] * weight;
}

export function computeNumericStats(
  rows: DataRow[],
  schemas: ColumnSchema[]
): NumericStats[] {
  const numericCols = schemas.filter((s) => s.type === 'numeric');

  return numericCols.map((col) => {
    const nums: number[] = [];
    let nulls = 0;

    for (const row of rows) {
      const raw = row[col.name];
      if (raw === null || raw === undefined || raw === '') {
        nulls++;
        continue;
      }
      const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
      if (Number.isFinite(n)) {
        nums.push(n);
      } else {
        nulls++;
      }
    }

    nums.sort((a, b) => a - b);
    const count = nums.length;
    if (count === 0) {
      return {
        column: col.name,
        count: 0,
        nulls,
        mean: 0,
        median: 0,
        std: 0,
        min: 0,
        q1: 0,
        q3: 0,
        max: 0,
      };
    }

    const sum = nums.reduce((acc, v) => acc + v, 0);
    const mean = sum / count;
    const variance =
      count > 1 ? nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (count - 1) : 0;

    return {
      column: col.name,
      count,
      nulls,
      mean,
      median: percentile(nums, 0.5),
      std: Math.sqrt(variance),
      min: nums[0],
      q1: percentile(nums, 0.25),
      q3: percentile(nums, 0.75),
      max: nums[count - 1],
    };
  });
}

export function computeCategoryFrequencies(
  rows: DataRow[],
  columnName: string,
  targetColumn?: string
): CategoryFrequency[] {
  const counts = new Map<string, number>();
  const targetCross = new Map<string, Record<string, number>>();
  let totalValid = 0;

  for (const row of rows) {
    const raw = row[columnName];
    const label = raw === null || raw === undefined || raw === '' ? '(Nulo)' : String(raw);
    counts.set(label, (counts.get(label) ?? 0) + 1);
    totalValid++;

    if (targetColumn && targetColumn !== columnName) {
      const targetRaw = row[targetColumn];
      const tLabel =
        targetRaw === null || targetRaw === undefined || targetRaw === ''
          ? '(Nulo)'
          : String(targetRaw);
      const existing = targetCross.get(label) ?? {};
      existing[tLabel] = (existing[tLabel] ?? 0) + 1;
      targetCross.set(label, existing);
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([value, count]) => ({
      value,
      count,
      percentage: totalValid > 0 ? (count / totalValid) * 100 : 0,
      targetBreakdown: targetCross.get(value),
    }));
}

const TARGET_NAME_PATTERNS = [
  /riesgo|risk/i,
  /fuga|churn|baja|abandono/i,
  /conver|compra|purchase|venta/i,
  /aprob|rechaz|default|incumpl/i,
  /diagnos|outcome|result|respuesta|response/i,
  /target|label|clase|class|estado|status|y$/i,
];

export function suggestTargetVariables(
  rows: DataRow[],
  schemas: ColumnSchema[]
): TargetSuggestion[] {
  const candidates: TargetSuggestion[] = [];

  for (let idx = 0; idx < schemas.length; idx++) {
    const col = schemas[idx];
    if (col.uniqueCount < 2 || col.uniqueCount > 10) continue;

    const freqs = computeCategoryFrequencies(rows, col.name).filter((f) => f.value !== '(Nulo)');
    if (freqs.length < 2) continue;

    const total = freqs.reduce((s, f) => s + f.count, 0);
    const minShare = Math.min(...freqs.map((f) => f.count / total));
    const maxShare = Math.max(...freqs.map((f) => f.count / total));

    let score = 0;
    const reasons: string[] = [];

    if (col.type === 'categorical') {
      score += 30;
    }

    if (freqs.length === 2) {
      score += 25;
      reasons.push('Clasificación binaria ideal (2 clases)');
    } else if (freqs.length <= 4) {
      score += 20;
      reasons.push(`Baja cardinalidad (${freqs.length} clases bien definidas)`);
    } else {
      score += 8;
      reasons.push(`${freqs.length} categorías discretas`);
    }

    if (minShare >= 0.12 && maxShare <= 0.85) {
      score += 20;
      reasons.push('Distribución equilibrada para entrenamiento');
    } else if (minShare >= 0.05) {
      score += 10;
      reasons.push('Desbalance moderado manejable');
    }

    const matchesBusinessName = TARGET_NAME_PATTERNS.some((rx) => rx.test(col.name));
    if (matchesBusinessName) {
      score += 35;
      reasons.push('Nombre con alta relevancia de negocio/resultado');
    }

    // Last column in tabular datasets is conventionally the target
    if (idx === schemas.length - 1) {
      score += 12;
    }

    if (col.nullCount / Math.max(1, rows.length) > 0.1) {
      score -= 20;
    }

    const balanceSummary = freqs
      .slice(0, 3)
      .map((f) => `${f.value}: ${f.percentage.toFixed(0)}%`)
      .join(' · ');

    candidates.push({
      column: col.name,
      score,
      reason: reasons.slice(0, 2).join('. ') + '.',
      classes: freqs.map((f) => f.value),
      balanceSummary,
    });
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 3);
}
