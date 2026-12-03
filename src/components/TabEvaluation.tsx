import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { EvaluationResult, FeatureImportance } from '../types/ml';
import { getClassColorMap } from '../utils/classColors';

interface TabEvaluationProps {
  evaluation: EvaluationResult | null;
  featureImportances: FeatureImportance[];
  targetColumn: string;
  onProceedNext: () => void;
}

export const TabEvaluation: React.FC<TabEvaluationProps> = ({
  evaluation,
  featureImportances,
  targetColumn,
  onProceedNext,
}) => {
  const [hoveredCell, setHoveredCell] = useState<{
    actualIdx: number;
    predIdx: number;
  } | null>(null);

  const classColorMap = useMemo(
    () => getClassColorMap(evaluation?.classes ?? []),
    [evaluation?.classes]
  );

  if (!evaluation) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
        No hay un modelo evaluado todavía. Configura la variable objetivo y entrena el árbol.
      </div>
    );
  }

  const gap = evaluation.trainAccuracy - evaluation.accuracy;
  const overfitStatus =
    gap > 0.08
      ? { label: 'Posible sobreajuste detectado', tone: 'text-amber-700', icon: AlertTriangle }
      : { label: 'Buena capacidad de generalización', tone: 'text-emerald-700', icon: CheckCircle2 };

  const OverfitIcon = overfitStatus.icon;

  // Max value in confusion matrix for heatmap normalization
  const maxMatrixVal = Math.max(
    1,
    ...evaluation.confusionMatrix.flatMap((row) => row)
  );

  const fmtPct = (v: number) => `${(v * 100).toFixed(1)}%`;

  return (
    <div className="space-y-8">
      {/* Split Provenance & Next Step */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl px-6 py-4">
        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-slate-900">Evaluación Estricta Fuera de Muestra</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Entrenamiento (70%): {evaluation.trainSize.toLocaleString('es-ES')} registros
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-blue-700 font-medium">
            Prueba (30%): {evaluation.testSize.toLocaleString('es-ES')} registros
          </span>
          <span aria-hidden="true">·</span>
          <span>Objetivo: {targetColumn}</span>
        </div>

        <button
          type="button"
          onClick={onProceedNext}
          className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Continuar a Estrategia y Marketing
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Accuracy (Prueba 30%)</p>
          <p className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            {fmtPct(evaluation.accuracy)}
          </p>
          <p className={`text-xs mt-2 flex items-center gap-1.5 ${overfitStatus.tone}`}>
            <OverfitIcon className="w-3.5 h-3.5 shrink-0" />
            <span>
              Train: {fmtPct(evaluation.trainAccuracy)} ({overfitStatus.label})
            </span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Precision (Macro)</p>
          <p className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            {fmtPct(evaluation.macroPrecision)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Exactitud promedio de predicciones positivas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Recall / Sensibilidad (Macro)</p>
          <p className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            {fmtPct(evaluation.macroRecall)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Cobertura real promedio por clase
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">F1-Score (Macro / Ponderado)</p>
          <p className="text-3xl font-bold text-blue-700 font-mono tabular-nums mt-2">
            {fmtPct(evaluation.macroF1)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-2">
            F1 Ponderado: {fmtPct(evaluation.weightedF1)}
          </p>
        </div>
      </div>

      {/* Confusion Matrix & Feature Importance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Confusion Matrix Heatmap */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                <Activity className="w-5 h-5 text-slate-400" />
                Matriz de Confusión (Dataset de Prueba 30%)
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Filas representan la clase real; columnas representan la predicción del árbol podado.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="p-2.5 text-left font-medium text-slate-500 border-b border-slate-200">
                    Real \ Predicho
                  </th>
                  {evaluation.classes.map((predCls) => (
                    <th
                      key={predCls}
                      className="p-2.5 text-center font-semibold text-slate-800 border-b border-slate-200"
                    >
                      {predCls}
                    </th>
                  ))}
                  <th className="p-2.5 text-right font-medium text-slate-500 border-b border-slate-200">
                    Total Real
                  </th>
                </tr>
              </thead>
              <tbody>
                {evaluation.classes.map((actualCls, rIdx) => {
                  const rowTotal = evaluation.confusionMatrix[rIdx].reduce((s, v) => s + v, 0);
                  return (
                    <tr key={actualCls} className="border-b border-slate-100 last:border-b-0">
                      <td className="p-3 font-semibold text-slate-800 whitespace-nowrap">
                        <span
                          className="inline-block w-2 h-2 rounded-sm mr-2"
                          style={{ backgroundColor: classColorMap[actualCls]?.hex ?? '#2563EB' }}
                        />
                        {actualCls}
                      </td>
                      {evaluation.classes.map((predCls, cIdx) => {
                        const count = evaluation.confusionMatrix[rIdx][cIdx];
                        const rowPct = rowTotal > 0 ? (count / rowTotal) * 100 : 0;
                        const intensity = count / maxMatrixVal;
                        const isDiagonal = rIdx === cIdx;

                        const bgStyle = isDiagonal
                          ? `rgba(37, 99, 235, ${0.1 + intensity * 0.72})`
                          : count > 0
                          ? `rgba(220, 38, 38, ${0.06 + intensity * 0.45})`
                          : '#F8FAFC';

                        const textColor =
                          isDiagonal && intensity > 0.55 ? '#FFFFFF' : '#0F172A';

                        return (
                          <td key={predCls} className="p-1.5">
                            <div
                              onMouseEnter={() =>
                                setHoveredCell({ actualIdx: rIdx, predIdx: cIdx })
                              }
                              onMouseLeave={() => setHoveredCell(null)}
                              style={{ backgroundColor: bgStyle, color: textColor }}
                              className="rounded-lg py-4 px-3 text-center transition-transform border border-slate-200/70"
                            >
                              <div className="text-lg font-bold font-mono tabular-nums">
                                {count}
                              </div>
                              <div
                                className="text-[11px] font-mono tabular-nums mt-0.5"
                                style={{
                                  opacity: isDiagonal && intensity > 0.55 ? 0.9 : 0.7,
                                }}
                              >
                                {rowPct.toFixed(1)}%
                              </div>
                            </div>
                          </td>
                        );
                      })}
                      <td className="p-3 text-right font-mono font-semibold text-slate-700 tabular-nums">
                        {rowTotal}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 min-h-[28px] text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between">
            {hoveredCell ? (
              <span>
                {hoveredCell.actualIdx === hoveredCell.predIdx ? (
                  <strong className="text-blue-700">Acierto (Verdadero Positivo): </strong>
                ) : (
                  <strong className="text-red-700">Error de clasificación: </strong>
                )}
                {evaluation.confusionMatrix[hoveredCell.actualIdx][hoveredCell.predIdx]} casos reales de{' '}
                <strong>{evaluation.classes[hoveredCell.actualIdx]}</strong> fueron clasificados como{' '}
                <strong>{evaluation.classes[hoveredCell.predIdx]}</strong>.
              </span>
            ) : (
              <span>
                Pasa el cursor sobre cualquier celda para ver el detalle de Verdaderos Positivos y errores.
              </span>
            )}
          </div>
        </section>

        {/* Feature Importance */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-slate-400" />
              Importancia de Variables
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Contribución relativa de cada variable en la reducción de impureza del árbol podado.
            </p>
          </div>

          {featureImportances.length > 0 ? (
            <div className="space-y-3.5">
              {featureImportances.map((feat) => {
                const pct = feat.importance * 100;
                const maxPct = Math.max(1, featureImportances[0].importance * 100);
                return (
                  <div key={feat.feature}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 truncate max-w-[70%]">
                        {feat.feature}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-300"
                        style={{ width: `${(pct / maxPct) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              El árbol actual solo tiene el nodo raíz; aumenta la profundidad para ver divisiones.
            </p>
          )}
        </section>
      </div>

      {/* Per-Class Breakdown Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">
          Desglose de Métricas por Clase (Conjunto de Prueba 30%)
        </h2>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Clase ({targetColumn})</th>
                <th className="py-2.5 px-4 text-right">Precision</th>
                <th className="py-2.5 px-4 text-right">Recall</th>
                <th className="py-2.5 px-4 text-right">F1-Score</th>
                <th className="py-2.5 px-4 text-right">Soporte (Test)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {evaluation.perClass.map((cls) => (
                <tr key={cls.label} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-semibold text-slate-900 text-xs">
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-sm mr-2 align-middle"
                      style={{ backgroundColor: classColorMap[cls.label]?.hex ?? '#2563EB' }}
                    />
                    {cls.label}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                    {fmtPct(cls.precision)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                    {fmtPct(cls.recall)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-blue-700 tabular-nums">
                    {fmtPct(cls.f1)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                    {cls.support.toLocaleString('es-ES')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
