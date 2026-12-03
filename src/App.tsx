import { useMemo, useState } from 'react';
import {
  BarChart3,
  Database,
  GitBranch,
  LineChart,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  ColumnSchema,
  ColumnType,
  DataRow,
  SectorId,
  StrategyResponse,
  TreeHyperparams,
} from './types/ml';
import { generateSyntheticDataset } from './utils/syntheticData';
import { inferColumnSchemas, parseUploadedFile } from './utils/fileParser';
import { suggestTargetVariables } from './utils/eda';
import {
  computeTreeStats,
  evaluateDecisionTree,
  extractTopRules,
  optimizeDecisionTree,
  splitTrainTestStratified,
  trainDecisionTree,
} from './utils/decisionTree';
import { TabDataAndTypes } from './components/TabDataAndTypes';
import { TabExploratoryAnalysis } from './components/TabExploratoryAnalysis';
import { TabTreeAndPruning } from './components/TabTreeAndPruning';
import { TabEvaluation } from './components/TabEvaluation';
import { TabStrategyMarketing } from './components/TabStrategyMarketing';

type TabId = 'datos' | 'eda' | 'arbol' | 'evaluacion' | 'estrategia';

const TABS: Array<{ id: TabId; label: string; icon: typeof Database }> = [
  { id: 'datos', label: '1. Datos y Tipos', icon: Database },
  { id: 'eda', label: '2. Análisis Exploratorio', icon: BarChart3 },
  { id: 'arbol', label: '3. Árbol y Poda', icon: GitBranch },
  { id: 'evaluacion', label: '4. Evaluación (70/30)', icon: LineChart },
  { id: 'estrategia', label: '5. Estrategia y Marketing', icon: Sparkles },
];

const DEFAULT_PARAMS: TreeHyperparams = {
  criterion: 'gini',
  maxDepth: 4,
  minSamplesSplit: 16,
  minSamplesLeaf: 8,
  minImpurityDecrease: 0.005,
};

function buildInitialState() {
  const { rows, datasetName, defaultTarget } = generateSyntheticDataset('telecom', 800, 0);
  const schemas = inferColumnSchemas(rows);
  const predictors = schemas.filter((s) => s.name !== defaultTarget).map((s) => s.name);
  return { rows, schemas, datasetName, defaultTarget, predictors };
}

export default function App() {
  const initial = useMemo(() => buildInitialState(), []);

  const [activeTab, setActiveTab] = useState<TabId>('datos');
  const [rows, setRows] = useState<DataRow[]>(initial.rows);
  const [schemas, setSchemas] = useState<ColumnSchema[]>(initial.schemas);
  const [datasetName, setDatasetName] = useState<string>(initial.datasetName);
  const [activeSector, setActiveSector] = useState<SectorId>('telecom');
  const [sampleSize, setSampleSize] = useState<number>(800);
  const [genCounter, setGenCounter] = useState<number>(0);

  const [targetColumn, setTargetColumn] = useState<string>(initial.defaultTarget);
  const [selectedPredictors, setSelectedPredictors] = useState<string[]>(initial.predictors);
  const [hyperparams, setHyperparams] = useState<TreeHyperparams>(DEFAULT_PARAMS);
  const [strategy, setStrategy] = useState<StrategyResponse | null>(null);

  const targetSuggestions = useMemo(
    () => suggestTargetVariables(rows, schemas),
    [rows, schemas]
  );

  // Reproducible 70/30 Stratified Split (seed = 42)
  const splitData = useMemo(() => {
    if (!targetColumn || rows.length === 0) return null;
    return splitTrainTestStratified(rows, targetColumn, 0.7, 42);
  }, [rows, targetColumn]);

  const featureSchemas = useMemo(
    () =>
      schemas.filter(
        (s) => s.name !== targetColumn && selectedPredictors.includes(s.name)
      ),
    [schemas, targetColumn, selectedPredictors]
  );

  // Real-time Decision Tree training whenever data, target, predictors, or pruning sliders change
  const trainedTree = useMemo(() => {
    if (!splitData || splitData.train.length === 0 || featureSchemas.length === 0) {
      return null;
    }
    return trainDecisionTree(
      splitData.train,
      featureSchemas,
      targetColumn,
      hyperparams
    );
  }, [splitData, featureSchemas, targetColumn, hyperparams]);

  // Strict 30% Test Set evaluation
  const evaluation = useMemo(() => {
    if (!trainedTree || !splitData) return null;
    return evaluateDecisionTree(
      trainedTree,
      splitData.train,
      splitData.test,
      targetColumn,
      splitData.classes
    );
  }, [trainedTree, splitData, targetColumn]);

  const treeStats = useMemo(() => {
    if (!trainedTree) {
      return { totalNodes: 0, leafCount: 0, actualDepth: 0, featureImportances: [] };
    }
    return computeTreeStats(trainedTree);
  }, [trainedTree]);

  const extractedRules = useMemo(() => {
    if (!trainedTree || !splitData) return [];
    return extractTopRules(trainedTree, splitData.train.length);
  }, [trainedTree, splitData]);

  const applyNewDataset = (
    nextRows: DataRow[],
    nextName: string,
    nextSector: SectorId,
    preferredTarget?: string
  ) => {
    const nextSchemas = inferColumnSchemas(nextRows);
    const suggestions = suggestTargetVariables(nextRows, nextSchemas);
    const chosenTarget =
      preferredTarget && nextSchemas.some((s) => s.name === preferredTarget)
        ? preferredTarget
        : suggestions[0]?.column ??
          nextSchemas.find((s) => s.uniqueCount >= 2 && s.uniqueCount <= 12)?.name ??
          '';

    const nextPredictors = nextSchemas
      .filter((s) => s.name !== chosenTarget)
      .map((s) => s.name);

    setRows(nextRows);
    setSchemas(nextSchemas);
    setDatasetName(nextName);
    setActiveSector(nextSector);
    setTargetColumn(chosenTarget);
    setSelectedPredictors(nextPredictors);
    setStrategy(null);

    // Reset pruning defaults scaled reasonably to dataset size
    setHyperparams({
      criterion: 'gini',
      maxDepth: 4,
      minSamplesSplit: Math.max(6, Math.round(nextRows.length * 0.7 * 0.025)),
      minSamplesLeaf: Math.max(3, Math.round(nextRows.length * 0.7 * 0.012)),
      minImpurityDecrease: 0.004,
    });
  };

  const handleGenerateSynthetic = (
    sector: Exclude<SectorId, 'custom'>,
    size: number
  ) => {
    const nextSeedOffset = genCounter + 1;
    setGenCounter(nextSeedOffset);
    setSampleSize(size);
    const { rows: synRows, datasetName: synName, defaultTarget } =
      generateSyntheticDataset(sector, size, nextSeedOffset);
    applyNewDataset(synRows, synName, sector, defaultTarget);
  };

  const handleUploadFile = async (file: File) => {
    const { rows: parsedRows, fileName } = await parseUploadedFile(file);
    applyNewDataset(parsedRows, fileName, 'custom');
  };

  const handleChangeColumnType = (columnName: string, newType: ColumnType) => {
    setSchemas((prev) =>
      prev.map((s) => (s.name === columnName ? { ...s, type: newType } : s))
    );
    setStrategy(null);
  };

  const handleSelectTarget = (columnName: string) => {
    setTargetColumn(columnName);
    setSelectedPredictors((prev) => {
      const filtered = prev.filter((p) => p !== columnName);
      // Ensure previous target becomes available as predictor if needed
      return filtered.length > 0
        ? filtered
        : schemas.filter((s) => s.name !== columnName).map((s) => s.name);
    });
    setStrategy(null);
  };

  const handleTogglePredictor = (columnName: string) => {
    setSelectedPredictors((prev) =>
      prev.includes(columnName)
        ? prev.filter((c) => c !== columnName)
        : [...prev, columnName]
    );
    setStrategy(null);
  };

  const handleSelectAllPredictors = (selectAll: boolean) => {
    if (selectAll) {
      setSelectedPredictors(
        schemas.filter((s) => s.name !== targetColumn).map((s) => s.name)
      );
    } else {
      setSelectedPredictors([]);
    }
    setStrategy(null);
  };

  const handleAutoOptimize = () => {
    if (!splitData || featureSchemas.length === 0) return;
    const optimized = optimizeDecisionTree(
      splitData.train,
      splitData.test,
      featureSchemas,
      targetColumn,
      splitData.classes,
      hyperparams.criterion
    );
    setHyperparams(optimized);
    setStrategy(null);
  };

  const handleResetParams = () => {
    setHyperparams({
      criterion: 'gini',
      maxDepth: 4,
      minSamplesSplit: Math.max(6, Math.round(rows.length * 0.7 * 0.025)),
      minSamplesLeaf: Math.max(3, Math.round(rows.length * 0.7 * 0.012)),
      minImpurityDecrease: 0.004,
    });
    setStrategy(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar (3 Zones: Wordmark — Context Breadcrumb — Primary Action) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('datos');
            }}
            className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            ÁrbolStudio XAI
          </a>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 truncate">
            <span className="font-medium text-slate-700 truncate max-w-[240px]">
              {datasetName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              {rows.length.toLocaleString('es-ES')} filas
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">
              Objetivo: <strong className="text-slate-800">{targetColumn || '—'}</strong>
            </span>
            {evaluation && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-blue-700 font-semibold whitespace-nowrap">
                  F1 Test: {(evaluation.macroF1 * 100).toFixed(1)}%
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              handleAutoOptimize();
              setActiveTab('arbol');
            }}
            disabled={!splitData || featureSchemas.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Optimizar Árbol
          </button>
        </div>

        {/* 5 Sequential Tabs Pipeline Navigation */}
        <nav
          aria-label="Flujo de modelado"
          className="border-t border-slate-100 bg-white"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-blue-700 bg-blue-50/30'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50/70'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-7">
        {activeTab === 'datos' && (
          <TabDataAndTypes
            rows={rows}
            schemas={schemas}
            datasetName={datasetName}
            activeSector={activeSector}
            sampleSize={sampleSize}
            targetColumn={targetColumn}
            selectedPredictors={selectedPredictors}
            targetSuggestions={targetSuggestions}
            onGenerateSynthetic={handleGenerateSynthetic}
            onUploadFile={handleUploadFile}
            onChangeColumnType={handleChangeColumnType}
            onSelectTarget={handleSelectTarget}
            onTogglePredictor={handleTogglePredictor}
            onSelectAllPredictors={handleSelectAllPredictors}
            onProceedNext={() => setActiveTab('eda')}
          />
        )}

        {activeTab === 'eda' && (
          <TabExploratoryAnalysis
            rows={rows}
            schemas={schemas}
            targetColumn={targetColumn}
            onProceedNext={() => setActiveTab('arbol')}
          />
        )}

        {activeTab === 'arbol' && (
          <TabTreeAndPruning
            tree={trainedTree}
            params={hyperparams}
            evaluation={evaluation}
            trainSize={splitData?.train.length ?? 0}
            treeStats={treeStats}
            onChangeParams={(next) => {
              setHyperparams(next);
              setStrategy(null);
            }}
            onAutoOptimize={handleAutoOptimize}
            onResetParams={handleResetParams}
            onProceedNext={() => setActiveTab('evaluacion')}
          />
        )}

        {activeTab === 'evaluacion' && (
          <TabEvaluation
            evaluation={evaluation}
            featureImportances={treeStats.featureImportances}
            targetColumn={targetColumn}
            onProceedNext={() => setActiveTab('estrategia')}
          />
        )}

        {activeTab === 'estrategia' && (
          <TabStrategyMarketing
            sector={activeSector}
            datasetName={datasetName}
            sampleCount={rows.length}
            targetColumn={targetColumn}
            rules={extractedRules}
            evaluation={evaluation}
            featureImportances={treeStats.featureImportances}
            strategy={strategy}
            onStrategyGenerated={setStrategy}
          />
        )}
      </main>
    </div>
  );
}
