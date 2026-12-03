import React, { useMemo, useState } from 'react';
import {
  RotateCcw,
  SlidersHorizontal,
  Wand2,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react';
import {
  EvaluationResult,
  SplitCriterion,
  TreeHyperparams,
  TreeNode,
} from '../types/ml';
import { getClassColorMap } from '../utils/classColors';

interface TabTreeAndPruningProps {
  tree: TreeNode | null;
  params: TreeHyperparams;
  evaluation: EvaluationResult | null;
  trainSize: number;
  treeStats: {
    totalNodes: number;
    leafCount: number;
    actualDepth: number;
  };
  onChangeParams: (next: TreeHyperparams) => void;
  onAutoOptimize: () => void;
  onResetParams: () => void;
  onProceedNext: () => void;
}

interface PositionedNode {
  node: TreeNode;
  x: number;
  y: number;
  parentId?: string;
  parentX?: number;
  parentY?: number;
  edgeLabel?: string;
}

const NODE_W = 204;
const NODE_H = 110;
const H_GAP = 26;
const LEVEL_H = 166;

function computeTidyTreeLayout(root: TreeNode): {
  nodes: PositionedNode[];
  width: number;
  height: number;
  pathMap: Map<string, string[]>;
} {
  let leafIndex = 0;
  const rawCoords = new Map<string, { x: number; y: number }>();
  const pathMap = new Map<string, string[]>();

  function assignX(node: TreeNode, currentPath: string[]): number {
    const nextPath = [...currentPath, node.id];
    pathMap.set(node.id, nextPath);

    if (node.isLeaf || (!node.left && !node.right)) {
      const x = leafIndex * (NODE_W + H_GAP) + NODE_W / 2 + 32;
      leafIndex++;
      rawCoords.set(node.id, { x, y: node.depth * LEVEL_H + 32 });
      return x;
    }

    const leftX = node.left ? assignX(node.left, nextPath) : 0;
    const rightX = node.right ? assignX(node.right, nextPath) : leftX;
    const x = node.left && node.right ? (leftX + rightX) / 2 : leftX;
    rawCoords.set(node.id, { x, y: node.depth * LEVEL_H + 32 });
    return x;
  }

  assignX(root, []);

  const positioned: PositionedNode[] = [];
  let maxX = 0;
  let maxY = 0;

  function collect(node: TreeNode, parent?: PositionedNode) {
    const pos = rawCoords.get(node.id)!;
    maxX = Math.max(maxX, pos.x + NODE_W / 2 + 32);
    maxY = Math.max(maxY, pos.y + NODE_H + 36);

    let edgeLabel = '';
    if (parent) {
      if (parent.node.splitType === 'numeric' && parent.node.splitThreshold !== undefined) {
        edgeLabel =
          parent.node.left?.id === node.id
            ? `<= ${parent.node.splitThreshold}`
            : `> ${parent.node.splitThreshold}`;
      } else if (parent.node.splitType === 'categorical' && parent.node.splitCategory !== undefined) {
        edgeLabel =
          parent.node.left?.id === node.id
            ? `== ${parent.node.splitCategory}`
            : `!= ${parent.node.splitCategory}`;
      }
    }

    const item: PositionedNode = {
      node,
      x: pos.x,
      y: pos.y,
      parentId: parent?.node.id,
      parentX: parent?.x,
      parentY: parent?.y,
      edgeLabel,
    };
    positioned.push(item);

    if (node.left) collect(node.left, item);
    if (node.right) collect(node.right, item);
  }

  collect(root);

  return {
    nodes: positioned,
    width: Math.max(640, maxX),
    height: Math.max(360, maxY),
    pathMap,
  };
}

export const TabTreeAndPruning: React.FC<TabTreeAndPruningProps> = ({
  tree,
  params,
  evaluation,
  trainSize,
  treeStats,
  onChangeParams,
  onAutoOptimize,
  onResetParams,
  onProceedNext,
}) => {
  const [zoom, setZoom] = useState<number>(0.9);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [optFeedback, setOptFeedback] = useState<string | null>(null);

  const classes = evaluation?.classes ?? [];
  const classColorMap = useMemo(() => getClassColorMap(classes), [classes]);

  const layout = useMemo(() => {
    if (!tree) return null;
    return computeTidyTreeLayout(tree);
  }, [tree]);

  const activeNodeId =
    selectedNodeId && layout?.pathMap.has(selectedNodeId)
      ? selectedNodeId
      : tree?.id ?? null;

  const highlightedIds = useMemo(() => {
    if (!layout || !activeNodeId) return new Set<string>();
    return new Set(layout.pathMap.get(activeNodeId) ?? []);
  }, [layout, activeNodeId]);

  const selectedPathRules = useMemo(() => {
    if (!layout || !activeNodeId) return [];
    const ids = layout.pathMap.get(activeNodeId) ?? [];
    const byId = new Map(layout.nodes.map((n) => [n.node.id, n.node]));
    const rules: string[] = [];
    for (const id of ids) {
      const n = byId.get(id);
      if (n?.ruleFromParent) rules.push(n.ruleFromParent);
    }
    return rules;
  }, [layout, activeNodeId]);

  const selectedPositioned = layout?.nodes.find((n) => n.node.id === activeNodeId);

  const handleOptimizeClick = () => {
    onAutoOptimize();
    setOptFeedback('Árbol optimizado para maximizar F1-Score en validación sin sobreajuste.');
    window.setTimeout(() => setOptFeedback(null), 4000);
  };

  const handleFitZoom = () => {
    if (!layout) return;
    const fit = Math.min(1, Math.max(0.45, 920 / layout.width));
    setZoom(Number(fit.toFixed(2)));
  };

  const maxSplitSlider = Math.max(20, Math.min(120, Math.round(trainSize * 0.25)));
  const maxLeafSlider = Math.max(10, Math.min(60, Math.round(trainSize * 0.12)));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Pruning & Optimization Rail */}
      <aside className="xl:col-span-4 2xl:col-span-3 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-slate-500" />
            Entrenamiento y Poda
          </h2>
          <button
            type="button"
            onClick={onResetParams}
            className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
            title="Restablecer hiperparámetros por defecto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restablecer
          </button>
        </div>

        {/* Auto Optimize Button */}
        <div>
          <button
            type="button"
            onClick={handleOptimizeClick}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Wand2 className="w-4 h-4" />
            Optimizar Árbol Automáticamente
          </button>
          {optFeedback && (
            <p className="mt-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
              {optFeedback}
            </p>
          )}
        </div>

        {/* Criterion Toggle */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Criterio de Impureza (CART)
          </label>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            {(['gini', 'entropy'] as SplitCriterion[]).map((crit) => (
              <button
                key={crit}
                type="button"
                onClick={() => onChangeParams({ ...params, criterion: crit })}
                className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  params.criterion === crit
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {crit === 'gini' ? 'Índice Gini' : 'Entropía'}
              </button>
            ))}
          </div>
        </div>

        {/* Pruning Sliders */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          {/* Max Depth */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="slider-max-depth" className="font-medium text-slate-700">
                Profundidad máxima (max_depth)
              </label>
              <span className="font-mono font-semibold text-blue-700 tabular-nums">
                {params.maxDepth}
              </span>
            </div>
            <input
              id="slider-max-depth"
              type="range"
              min={1}
              max={8}
              step={1}
              value={params.maxDepth}
              onChange={(e) =>
                onChangeParams({ ...params, maxDepth: Number(e.target.value) })
              }
              className="w-full studio-range"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
              <span>1</span>
              <span>4</span>
              <span>8</span>
            </div>
          </div>

          {/* Min Samples Split */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="slider-min-split" className="font-medium text-slate-700">
                Mín. muestras dividir (min_samples_split)
              </label>
              <span className="font-mono font-semibold text-blue-700 tabular-nums">
                {params.minSamplesSplit}
              </span>
            </div>
            <input
              id="slider-min-split"
              type="range"
              min={2}
              max={maxSplitSlider}
              step={1}
              value={Math.min(params.minSamplesSplit, maxSplitSlider)}
              onChange={(e) =>
                onChangeParams({ ...params, minSamplesSplit: Number(e.target.value) })
              }
              className="w-full studio-range"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
              <span>2</span>
              <span>{Math.round(maxSplitSlider / 2)}</span>
              <span>{maxSplitSlider}</span>
            </div>
          </div>

          {/* Min Samples Leaf */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="slider-min-leaf" className="font-medium text-slate-700">
                Mín. muestras hoja (min_samples_leaf)
              </label>
              <span className="font-mono font-semibold text-blue-700 tabular-nums">
                {params.minSamplesLeaf}
              </span>
            </div>
            <input
              id="slider-min-leaf"
              type="range"
              min={1}
              max={maxLeafSlider}
              step={1}
              value={Math.min(params.minSamplesLeaf, maxLeafSlider)}
              onChange={(e) =>
                onChangeParams({ ...params, minSamplesLeaf: Number(e.target.value) })
              }
              className="w-full studio-range"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
              <span>1</span>
              <span>{Math.round(maxLeafSlider / 2)}</span>
              <span>{maxLeafSlider}</span>
            </div>
          </div>

          {/* Min Impurity Decrease */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="slider-min-impurity" className="font-medium text-slate-700">
                Ganancia mín. impureza (min_impurity)
              </label>
              <span className="font-mono font-semibold text-blue-700 tabular-nums">
                {params.minImpurityDecrease.toFixed(3)}
              </span>
            </div>
            <input
              id="slider-min-impurity"
              type="range"
              min={0}
              max={0.05}
              step={0.001}
              value={params.minImpurityDecrease}
              onChange={(e) =>
                onChangeParams({
                  ...params,
                  minImpurityDecrease: Number(e.target.value),
                })
              }
              className="w-full studio-range"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
              <span>0.000</span>
              <span>0.025</span>
              <span>0.050</span>
            </div>
          </div>
        </div>

        {/* Live Model Summary */}
        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            <div>
              <p className="text-[11px] text-slate-500">Nodos</p>
              <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                {treeStats.totalNodes}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Hojas</p>
              <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                {treeStats.leafCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Prof. real</p>
              <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                {treeStats.actualDepth}
              </p>
            </div>
          </div>

          {evaluation && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <p className="text-[11px] text-slate-500">Accuracy Train (70%)</p>
                <p className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                  {(evaluation.trainAccuracy * 100).toFixed(1)}%
                </p>
              </div>
              <div className="bg-blue-50/60 border border-blue-200 rounded-lg p-2.5">
                <p className="text-[11px] text-blue-700">F1 Macro Test (30%)</p>
                <p className="text-sm font-bold font-mono text-blue-800 tabular-nums mt-0.5">
                  {(evaluation.macroF1 * 100).toFixed(1)}%
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onProceedNext}
            className="w-full py-2 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Ver Evaluación Completa (70/30)
          </button>
        </div>
      </aside>

      {/* Right Interactive Tree Diagram Viewport */}
      <section className="xl:col-span-8 2xl:col-span-9 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Diagrama Interactivo del Árbol de Decisión
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Entrenado con {trainSize.toLocaleString('es-ES')} registros (70%)
              <span className="mx-1.5" aria-hidden="true">·</span>
              Haz clic en cualquier nodo para inspeccionar su ruta lógica
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Legend */}
            <div className="hidden md:flex items-center gap-3 mr-3 text-xs">
              {classes.map((cls) => (
                <span key={cls} className="inline-flex items-center gap-1.5 text-slate-700">
                  <span
                    className="w-2.5 h-2.5 rounded-sm inline-block"
                    style={{ backgroundColor: classColorMap[cls]?.hex ?? '#2563EB' }}
                  />
                  <span>{cls}</span>
                </span>
              ))}
            </div>

            <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
                className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                title="Alejar"
                aria-label="Alejar diagrama"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono text-slate-700 tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                title="Acercar"
                aria-label="Acercar diagrama"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleFitZoom}
                className="p-1.5 text-slate-600 hover:text-slate-900 border-l border-slate-200 cursor-pointer"
                title="Ajustar al ancho"
                aria-label="Ajustar diagrama al ancho"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Canvas */}
        {layout ? (
          <div className="overflow-auto bg-slate-50/70 min-h-[520px] max-h-[680px] relative">
            <div
              style={{
                width: layout.width * zoom,
                height: layout.height * zoom,
                position: 'relative',
              }}
            >
              <div
                style={{
                  width: layout.width,
                  height: layout.height,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  position: 'relative',
                }}
              >
                {/* SVG Edges Layer */}
                <svg
                  width={layout.width}
                  height={layout.height}
                  className="absolute inset-0 pointer-events-none"
                >
                  {layout.nodes.map((item) => {
                    if (item.parentX === undefined || item.parentY === undefined) return null;
                    const x1 = item.parentX;
                    const y1 = item.parentY + NODE_H;
                    const x2 = item.x;
                    const y2 = item.y;
                    const midY = (y1 + y2) / 2;
                    const isHighlighted =
                      highlightedIds.has(item.node.id) &&
                      item.parentId &&
                      highlightedIds.has(item.parentId);

                    return (
                      <g key={`edge_${item.node.id}`}>
                        <path
                          d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                          fill="none"
                          stroke={isHighlighted ? '#2563EB' : '#CBD5E1'}
                          strokeWidth={isHighlighted ? 2.5 : 1.5}
                        />
                        {item.edgeLabel && (
                          <g transform={`translate(${(x1 + x2) / 2}, ${midY})`}>
                            <rect
                              x={-54}
                              y={-11}
                              width={108}
                              height={22}
                              rx={4}
                              fill="#FFFFFF"
                              stroke={isHighlighted ? '#93C5FD' : '#E2E8F0'}
                              strokeWidth={1}
                            />
                            <text
                              textAnchor="middle"
                              dominantBaseline="central"
                              className="text-[10px] font-mono"
                              fill={isHighlighted ? '#1D4ED8' : '#475569'}
                            >
                              {item.edgeLabel.length > 16
                                ? item.edgeLabel.slice(0, 15) + '…'
                                : item.edgeLabel}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* HTML Node Cards Layer */}
                {layout.nodes.map((item) => {
                  const n = item.node;
                  const style = classColorMap[n.predictedClass] ?? {
                    hex: '#2563EB',
                    softBg: '#EFF6FF',
                    text: '#1D4ED8',
                    border: '#BFDBFE',
                  };
                  const isHighlighted = highlightedIds.has(n.id);
                  const isSelected = activeNodeId === n.id;

                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setSelectedNodeId(n.id)}
                      style={{
                        position: 'absolute',
                        left: item.x - NODE_W / 2,
                        top: item.y,
                        width: NODE_W,
                        height: NODE_H,
                      }}
                      className={`text-left rounded-lg p-2.5 bg-white transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'ring-2 ring-blue-600 border border-blue-600 shadow-sm'
                          : isHighlighted
                          ? 'border border-blue-400 shadow-xs'
                          : 'border border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {/* Top Header: Rule or Leaf */}
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 font-mono">
                          <span>{n.isLeaf ? 'HOJA' : `NODO · N${n.depth}`}</span>
                          <span className="tabular-nums">n={n.samples}</span>
                        </div>
                        <p
                          className="text-xs font-semibold text-slate-900 truncate mt-0.5"
                          title={
                            n.isLeaf
                              ? `Predicción: ${n.predictedClass}`
                              : n.splitType === 'numeric'
                              ? `${n.splitFeature} <= ${n.splitThreshold}`
                              : `${n.splitFeature} == ${n.splitCategory}`
                          }
                        >
                          {n.isLeaf
                            ? `Clase: ${n.predictedClass}`
                            : n.splitType === 'numeric'
                            ? `${n.splitFeature} <= ${n.splitThreshold}`
                            : `${n.splitFeature} == "${n.splitCategory}"`}
                        </p>
                      </div>

                      {/* Middle: Purity & Predicted Class */}
                      <div className="flex items-center justify-between text-[11px] mt-1">
                        <span
                          className="font-semibold truncate max-w-[122px]"
                          style={{ color: style.text }}
                        >
                          {n.predictedClass}
                        </span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {(n.purity * 100).toFixed(1)}% pureza
                        </span>
                      </div>

                      {/* Bottom: Proportional Class Bar */}
                      <div className="w-full h-2 bg-slate-100 rounded-sm overflow-hidden flex">
                        {classes.map((cls) => {
                          const cnt = n.classCounts[cls] ?? 0;
                          if (cnt === 0) return null;
                          const pct = (cnt / Math.max(1, n.samples)) * 100;
                          return (
                            <div
                              key={cls}
                              style={{
                                width: `${pct}%`,
                                backgroundColor: classColorMap[cls]?.hex ?? '#2563EB',
                              }}
                              className="h-full"
                            />
                          );
                        })}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-sm text-slate-500">
            Selecciona una variable objetivo y al menos una predictora para entrenar el árbol.
          </div>
        )}

        {/* Selected Node Rule Inspector */}
        {selectedPositioned && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Ruta del nodo seleccionado: </span>
              {selectedPathRules.length > 0 ? (
                <span className="font-mono text-blue-800">
                  SI {selectedPathRules.join(' Y ')} → {selectedPositioned.node.predictedClass}
                </span>
              ) : (
                <span className="font-mono text-slate-600">
                  Nodo Raíz ({selectedPositioned.node.samples} muestras de entrenamiento)
                </span>
              )}
            </div>
            <div className="text-xs font-mono text-slate-600 tabular-nums">
              Pureza: {(selectedPositioned.node.purity * 100).toFixed(1)}%
              <span className="mx-1.5" aria-hidden="true">·</span>
              Muestras: {selectedPositioned.node.samples} (
              {((selectedPositioned.node.samples / Math.max(1, trainSize)) * 100).toFixed(1)}%)
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
