export type ColumnType = 'numeric' | 'categorical';

export type CellValue = string | number | null;
export type DataRow = Record<string, CellValue>;

export type SectorId =
  | 'banca'
  | 'telecom'
  | 'ecommerce'
  | 'salud'
  | 'marketing'
  | 'custom';

export interface SectorInfo {
  id: Exclude<SectorId, 'custom'>;
  label: string;
  shortLabel: string;
  description: string;
  defaultTarget: string;
}

export interface ColumnSchema {
  name: string;
  inferredType: ColumnType;
  type: ColumnType;
  uniqueCount: number;
  nullCount: number;
  sampleValues: CellValue[];
}

export interface TargetSuggestion {
  column: string;
  score: number;
  reason: string;
  classes: string[];
  balanceSummary: string;
}

export interface NumericStats {
  column: string;
  count: number;
  nulls: number;
  mean: number;
  median: number;
  std: number;
  min: number;
  q1: number;
  q3: number;
  max: number;
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percentage: number;
  targetBreakdown?: Record<string, number>;
}

export type SplitCriterion = 'gini' | 'entropy';

export interface TreeHyperparams {
  criterion: SplitCriterion;
  maxDepth: number;
  minSamplesSplit: number;
  minSamplesLeaf: number;
  minImpurityDecrease: number;
}

export interface TreeNode {
  id: string;
  depth: number;
  samples: number;
  classCounts: Record<string, number>;
  predictedClass: string;
  purity: number;
  impurity: number;
  isLeaf: boolean;
  splitFeature?: string;
  splitType?: ColumnType;
  splitThreshold?: number;
  splitCategory?: string;
  impurityGain?: number;
  ruleFromParent?: string;
  left?: TreeNode;
  right?: TreeNode;
}

export interface ExtractedRule {
  id: string;
  nodeId: string;
  conditions: string[];
  predictedClass: string;
  samples: number;
  trainSupportPct: number;
  purity: number;
}

export interface ClassMetric {
  label: string;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface EvaluationResult {
  classes: string[];
  confusionMatrix: number[][];
  accuracy: number;
  trainAccuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  weightedF1: number;
  perClass: ClassMetric[];
  testSize: number;
  trainSize: number;
}

export interface FeatureImportance {
  feature: string;
  importance: number;
}

export interface StrategyResponse {
  resumen_ejecutivo: string;
  segmentacion_marketing: Array<{
    segmento: string;
    regla_asociada: string;
    perfil_cliente: string;
    acciones_marketing: string[];
    canal_recomendado: string;
    prioridad: string;
  }>;
  estrategia_comunicacion: Array<{
    segmento: string;
    tono_comunicacion: string;
    propuesta_valor: string;
    mensaje_clave: string;
    canales: string[];
  }>;
  decisiones_comerciales: Array<{
    iniciativa: string;
    regla_disparadora: string;
    impacto_esperado: string;
    kpi_seguimiento: string;
    horizonte: string;
  }>;
}
