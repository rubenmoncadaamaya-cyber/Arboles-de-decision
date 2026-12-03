import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Table as TableIcon,
} from 'lucide-react';
import { ColumnSchema, DataRow } from '../types/ml';
import {
  computeCategoryFrequencies,
  computeNumericStats,
} from '../utils/eda';
import { getClassColorMap } from '../utils/classColors';

interface TabExploratoryAnalysisProps {
  rows: DataRow[];
  schemas: ColumnSchema[];
  targetColumn: string;
  onProceedNext: () => void;
}

export const TabExploratoryAnalysis: React.FC<TabExploratoryAnalysisProps> = ({
  rows,
  schemas,
  targetColumn,
  onProceedNext,
}) => {
  const numericCols = useMemo(
    () => schemas.filter((s) => s.type === 'numeric'),
    [schemas]
  );
  const categoricalCols = useMemo(
    () => schemas.filter((s) => s.type === 'categorical'),
    [schemas]
  );

  const numericStats = useMemo(
    () => computeNumericStats(rows, schemas),
    [rows, schemas]
  );

  const totalNulls = useMemo(
    () => schemas.reduce((sum, s) => sum + s.nullCount, 0),
    [schemas]
  );

  const [selectedCatCol, setSelectedCatCol] = useState<string>(
    categoricalCols[0]?.name ?? ''
  );
  const [showTargetOverlay, setShowTargetOverlay] = useState<boolean>(true);
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);

  // Keep selectedCatCol synchronized when dataset changes
  const activeCatCol =
    categoricalCols.some((c) => c.name === selectedCatCol)
      ? selectedCatCol
      : categoricalCols[0]?.name ?? '';

  const targetClasses = useMemo(() => {
    if (!targetColumn) return [];
    const set = new Set<string>();
    for (const r of rows) {
      const v = r[targetColumn];
      if (v !== null && v !== undefined && v !== '') set.add(String(v));
    }
    return Array.from(set).sort();
  }, [rows, targetColumn]);

  const classColorMap = useMemo(
    () => getClassColorMap(targetClasses),
    [targetClasses]
  );

  const allCatCharts = useMemo(() => {
    return categoricalCols.map((col) => ({
      column: col.name,
      frequencies: computeCategoryFrequencies(
        rows,
        col.name,
        col.name !== targetColumn ? targetColumn : undefined
      ),
    }));
  }, [categoricalCols, rows, targetColumn]);

  const focusedChart = allCatCharts.find((c) => c.column === activeCatCol) ?? allCatCharts[0];

  const fmt = (n: number) =>
    n.toLocaleString('es-ES', { maximumFractionDigits: 2 });

  return (
    <div className="space-y-8">
      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total de Registros</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {rows.length.toLocaleString('es-ES')}
          </p>
          <p className="text-xs text-slate-500 mt-1">100% procesados en memoria</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Variables Numéricas</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {numericCols.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Con estadísticos de dispersión</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Variables Categóricas / Factor</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {categoricalCols.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Incluye variable objetivo</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Valores Nulos Totales</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {totalNulls.toLocaleString('es-ES')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {((totalNulls / Math.max(1, rows.length * schemas.length)) * 100).toFixed(2)}% del total de celdas
          </p>
        </div>
      </div>

      {/* Numeric Descriptive Statistics */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <TableIcon className="w-5 h-5 text-slate-400" />
              Estadística Descriptiva — Variables Numéricas
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Resumen completo de tendencia central, cuartiles y valores faltantes por columna numérica.
            </p>
          </div>
          <button
            type="button"
            onClick={onProceedNext}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ir a Árbol y Poda
          </button>
        </div>

        {numericStats.length > 0 ? (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Variable</th>
                  <th className="py-2.5 px-3 text-right">Conteo</th>
                  <th className="py-2.5 px-3 text-right">Nulos</th>
                  <th className="py-2.5 px-3 text-right">Media</th>
                  <th className="py-2.5 px-3 text-right">Mediana</th>
                  <th className="py-2.5 px-3 text-right">Desv. Est.</th>
                  <th className="py-2.5 px-3 text-right">Mín</th>
                  <th className="py-2.5 px-3 text-right">Q1 (25%)</th>
                  <th className="py-2.5 px-3 text-right">Q3 (75%)</th>
                  <th className="py-2.5 px-3 text-right">Máx</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {numericStats.map((st) => (
                  <tr key={st.column} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-medium text-slate-900 text-xs whitespace-nowrap">
                      {st.column}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {st.count.toLocaleString('es-ES')}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                      <span className={st.nulls > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}>
                        {st.nulls}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-900 font-medium tabular-nums">
                      {fmt(st.mean)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {fmt(st.median)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {fmt(st.std)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {fmt(st.min)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {fmt(st.q1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {fmt(st.q3)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {fmt(st.max)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 border border-dashed border-slate-200 rounded-lg text-center text-sm text-slate-500">
            No hay columnas configuradas como Numéricas. Cambia el tipo en la pestaña «Datos y Tipos» si deseas estadísticas numéricas.
          </div>
        )}
      </section>

      {/* Categorical / Factor Interactive Histograms */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-slate-400" />
              Distribución de Frecuencias — Variables Categóricas / Factor
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Explora conteos, porcentajes y cruce visual con la variable objetivo ({targetColumn || 'sin definir'}).
            </p>
          </div>

          {targetColumn && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showTargetOverlay}
                onChange={(e) => setShowTargetOverlay(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              Desglosar barras por clase de {targetColumn}
            </label>
          )}
        </div>

        {categoricalCols.length > 0 && focusedChart ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Variable selector list */}
            <div className="lg:col-span-3 space-y-1.5">
              <p className="text-xs font-medium text-slate-500 mb-2">
                Variables categóricas ({categoricalCols.length})
              </p>
              {categoricalCols.map((col) => {
                const active = col.name === activeCatCol;
                return (
                  <button
                    key={col.name}
                    type="button"
                    onClick={() => setSelectedCatCol(col.name)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-800 border border-blue-200'
                        : 'bg-slate-50/70 text-slate-700 border border-transparent hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">
                      {col.name}
                      {col.name === targetColumn ? ' (Y)' : ''}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {col.uniqueCount}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Interactive SVG Horizontal Bar Chart + Tooltip */}
            <div className="lg:col-span-9 border border-slate-200 rounded-lg p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {focusedChart.column}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {focusedChart.frequencies.length} categorías observadas
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {rows.length.toLocaleString('es-ES')} registros totales
                  </p>
                </div>

                {showTargetOverlay && focusedChart.column !== targetColumn && targetClasses.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {targetClasses.map((cls) => (
                      <div key={cls} className="inline-flex items-center gap-1.5 text-slate-700">
                        <span
                          className="w-2.5 h-2.5 rounded-sm inline-block"
                          style={{ backgroundColor: classColorMap[cls]?.hex ?? '#2563EB' }}
                        />
                        <span>{cls}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3.5">
                {focusedChart.frequencies.slice(0, 14).map((item) => {
                  const maxCount = Math.max(
                    1,
                    ...focusedChart.frequencies.map((f) => f.count)
                  );
                  const barWidthPct = (item.count / maxCount) * 100;
                  const isHovered = hoveredCategory === item.value;
                  const isTargetItself = focusedChart.column === targetColumn;

                  return (
                    <div
                      key={item.value}
                      onMouseEnter={() => setHoveredCategory(item.value)}
                      onMouseLeave={() => setHoveredCategory(null)}
                      className="group"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-800 truncate max-w-[60%]">
                          {item.value}
                        </span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {item.count.toLocaleString('es-ES')} ({item.percentage.toFixed(1)}%)
                        </span>
                      </div>

                      <div className="w-full h-7 bg-slate-100 rounded-md overflow-hidden flex items-center">
                        {showTargetOverlay &&
                        !isTargetItself &&
                        item.targetBreakdown &&
                        targetClasses.length > 0 ? (
                          <div
                            className="h-full flex transition-all duration-200"
                            style={{ width: `${barWidthPct}%` }}
                          >
                            {targetClasses.map((cls) => {
                              const clsCount = item.targetBreakdown?.[cls] ?? 0;
                              if (clsCount === 0) return null;
                              const segPct = (clsCount / item.count) * 100;
                              return (
                                <div
                                  key={cls}
                                  style={{
                                    width: `${segPct}%`,
                                    backgroundColor: classColorMap[cls]?.hex ?? '#2563EB',
                                  }}
                                  className="h-full border-r border-white/30 last:border-r-0 transition-opacity group-hover:opacity-90"
                                  title={`${item.value} → ${cls}: ${clsCount} (${segPct.toFixed(1)}%)`}
                                />
                              );
                            })}
                          </div>
                        ) : (
                          <div
                            className="h-full rounded-r-sm transition-all duration-200"
                            style={{
                              width: `${barWidthPct}%`,
                              backgroundColor: isTargetItself
                                ? classColorMap[item.value]?.hex ?? '#2563EB'
                                : '#2563EB',
                              opacity: isHovered ? 0.88 : 1,
                            }}
                          />
                        )}
                      </div>

                      {isHovered &&
                        showTargetOverlay &&
                        !isTargetItself &&
                        item.targetBreakdown && (
                          <div className="mt-1 flex flex-wrap gap-3 text-[11px] font-mono text-slate-600 tabular-nums">
                            {targetClasses.map((cls) => {
                              const cnt = item.targetBreakdown?.[cls] ?? 0;
                              const pct = item.count > 0 ? (cnt / item.count) * 100 : 0;
                              return (
                                <span key={cls}>
                                  {cls}: {cnt} ({pct.toFixed(1)}%)
                                </span>
                              );
                            })}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 border border-dashed border-slate-200 rounded-lg text-center text-sm text-slate-500">
            No se encontraron variables categóricas en el dataset actual.
          </div>
        )}
      </section>
    </div>
  );
};
