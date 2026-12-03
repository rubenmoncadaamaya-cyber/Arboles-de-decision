import React, { useRef, useState } from 'react';
import {
  Check,
  Database,
  FileSpreadsheet,
  RefreshCw,
  Sparkles,
  Upload,
  AlertCircle,
} from 'lucide-react';
import {
  ColumnSchema,
  ColumnType,
  DataRow,
  SectorId,
  TargetSuggestion,
} from '../types/ml';
import { SECTORS } from '../utils/syntheticData';

interface TabDataAndTypesProps {
  rows: DataRow[];
  schemas: ColumnSchema[];
  datasetName: string;
  activeSector: SectorId;
  sampleSize: number;
  targetColumn: string;
  selectedPredictors: string[];
  targetSuggestions: TargetSuggestion[];
  onGenerateSynthetic: (sector: Exclude<SectorId, 'custom'>, size: number) => void;
  onUploadFile: (file: File) => Promise<void>;
  onChangeColumnType: (columnName: string, newType: ColumnType) => void;
  onSelectTarget: (columnName: string) => void;
  onTogglePredictor: (columnName: string) => void;
  onSelectAllPredictors: (selectAll: boolean) => void;
  onProceedNext: () => void;
}

export const TabDataAndTypes: React.FC<TabDataAndTypesProps> = ({
  rows,
  schemas,
  datasetName,
  activeSector,
  sampleSize,
  targetColumn,
  selectedPredictors,
  targetSuggestions,
  onGenerateSynthetic,
  onUploadFile,
  onChangeColumnType,
  onSelectTarget,
  onTogglePredictor,
  onSelectAllPredictors,
  onProceedNext,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedSector, setSelectedSector] = useState<Exclude<SectorId, 'custom'>>(
    activeSector === 'custom' ? 'telecom' : activeSector
  );
  const [pendingSize, setPendingSize] = useState<number>(sampleSize);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  const previewRows = rows.slice(0, 5);
  const columns = schemas.map((s) => s.name);

  const handleFileSelected = async (file?: File) => {
    if (!file) return;
    setUploadError(null);
    setIsParsing(true);
    try {
      await onUploadFile(file);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error al procesar el archivo.');
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Data Ingestion & Synthetic Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Synthetic Generator */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  01. Generador de Datos Sintéticos por Sector
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Genera escenarios realistas con relaciones no lineales entre variables predictoras y objetivo categórico.
                </p>
              </div>
              <Database className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
              <div>
                <label
                  htmlFor="sector-select"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Contexto / Sector Económico
                </label>
                <select
                  id="sector-select"
                  value={selectedSector}
                  onChange={(e) =>
                    setSelectedSector(e.target.value as Exclude<SectorId, 'custom'>)
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  {SECTORS.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="sample-size-range"
                    className="text-xs font-medium text-slate-700"
                  >
                    Tamaño de muestra
                  </label>
                  <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
                    {pendingSize.toLocaleString('es-ES')} registros
                  </span>
                </div>
                <div className="h-10 flex items-center">
                  <input
                    id="sample-size-range"
                    type="range"
                    min={200}
                    max={3000}
                    step={100}
                    value={pendingSize}
                    onChange={(e) => setPendingSize(Number(e.target.value))}
                    className="w-full studio-range"
                  />
                </div>
                <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>200</span>
                  <span>1,600</span>
                  <span>3,000</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-4 leading-relaxed">
              {SECTORS.find((s) => s.id === selectedSector)?.description}
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-500">
              Dataset activo: <span className="font-medium text-slate-800">{datasetName}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{rows.length.toLocaleString('es-ES')} filas</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{schemas.length} columnas</span>
            </div>
            <button
              type="button"
              onClick={() => onGenerateSynthetic(selectedSector, pendingSize)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Generar Dataset
            </button>
          </div>
        </section>

        {/* File Upload */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  02. Carga de Archivo Local
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Sube archivos <span className="font-mono text-xs">.csv</span>,{' '}
                  <span className="font-mono text-xs">.txt</span>,{' '}
                  <span className="font-mono text-xs">.xlsx</span> o{' '}
                  <span className="font-mono text-xs">.xls</span> con detección automática de separador y encabezados.
                </p>
              </div>
              <FileSpreadsheet className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`mt-3 border border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/50'
                  : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,.tsv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
              />
              <Upload className="w-6 h-6 text-slate-500 mx-auto mb-2.5" />
              <p className="text-sm font-medium text-slate-800">
                {isParsing ? 'Procesando archivo en navegador...' : 'Haz clic o arrastra un archivo aquí'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Procesamiento 100% local en memoria mediante SheetJS y PapaParse
              </p>
            </div>

            {uploadError && (
              <div className="mt-3 flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
            Formatos soportados: CSV / TXT (coma, punto y coma, tabulación) y Excel (primera hoja).
          </div>
        </section>
      </div>

      {/* Section 2: First 5 Records Preview */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              03. Vista Previa del Dataset (Primeros 5 Registros)
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Mostrando 5 de {rows.length.toLocaleString('es-ES')} filas cargadas
              <span className="mx-1.5" aria-hidden="true">·</span>
              {columns.length} variables detectadas
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="py-2.5 px-3 text-xs font-semibold text-slate-500 font-mono w-12">#</th>
                {schemas.map((col) => (
                  <th
                    key={col.name}
                    className={`py-2.5 px-3 text-xs font-semibold whitespace-nowrap ${
                      col.type === 'numeric' ? 'text-right' : 'text-left'
                    } ${col.name === targetColumn ? 'text-blue-700 bg-blue-50/40' : 'text-slate-700'}`}
                  >
                    <span>{col.name}</span>
                    {col.name === targetColumn && (
                      <span className="ml-1.5 text-[11px] font-normal text-blue-600">(Y)</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {previewRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-3 text-xs font-mono text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  {schemas.map((col) => {
                    const val = row[col.name];
                    const isNull = val === null || val === undefined || val === '';
                    return (
                      <td
                        key={col.name}
                        className={`py-2.5 px-3 text-xs whitespace-nowrap ${
                          col.type === 'numeric'
                            ? 'text-right font-mono tabular-nums text-slate-800'
                            : 'text-left text-slate-700'
                        } ${col.name === targetColumn ? 'bg-blue-50/20 font-medium text-slate-900' : ''}`}
                      >
                        {isNull ? (
                          <span className="text-slate-400 italic">null</span>
                        ) : (
                          String(val)
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Variable Typing & Target Variable Assistant */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Target Variable Assistant */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                04. Asistente de Variable Objetivo (Y)
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Evaluación automática de cardinalidad, balance de clases y relevancia de negocio.
              </p>
            </div>
            <Sparkles className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          </div>

          <div className="space-y-3 mt-4">
            {targetSuggestions.length > 0 ? (
              targetSuggestions.map((sugg, idx) => {
                const isSelected = sugg.column === targetColumn;
                return (
                  <div
                    key={sugg.column}
                    className={`p-3.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40'
                        : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <span className="font-mono text-xs text-slate-500">
                            #{idx + 1}
                          </span>
                          <span className="truncate">{sugg.column}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {sugg.reason}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 mt-1.5 tabular-nums">
                          {sugg.balanceSummary}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectTarget(sugg.column)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-600 text-white'
                            : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {isSelected ? 'Seleccionada (Y)' : 'Elegir como Y'}
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                No se encontraron variables categóricas con 2 a 10 clases. Convierte una columna a Categórica / Factor para usarla como objetivo.
              </p>
            )}
          </div>

          <div className="mt-5 pt-5 border-t border-slate-200">
            <label
              htmlFor="manual-target-select"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Confirmar o cambiar manualmente Variable Objetivo (Y)
            </label>
            <select
              id="manual-target-select"
              value={targetColumn}
              onChange={(e) => onSelectTarget(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {schemas
                .filter((s) => s.uniqueCount >= 2 && s.uniqueCount <= 15)
                .map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.uniqueCount} valores únicos · {s.type === 'categorical' ? 'Factor' : 'Numérica'})
                  </option>
                ))}
            </select>

            <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
              <span>
                Predictoras activas (X):{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  {selectedPredictors.length}
                </strong>{' '}
                de {Math.max(0, schemas.length - 1)}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectAllPredictors(true)}
                  className="text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAllPredictors(false)}
                  className="text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
                >
                  Ninguna
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Variable Schema & Typing Table */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                05. Tipado de Variables y Selección de Predictoras (X)
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Textos y variables con menos de 10 valores únicos se clasifican automáticamente como Categóricas / Factor.
              </p>
            </div>
            <button
              type="button"
              onClick={onProceedNext}
              disabled={!targetColumn || selectedPredictors.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Continuar a Análisis Exploratorio
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Rol / Usar X</th>
                  <th className="py-2.5 px-3">Variable</th>
                  <th className="py-2.5 px-3 text-right">Únicos</th>
                  <th className="py-2.5 px-3 text-right">Nulos</th>
                  <th className="py-2.5 px-3">Tipo de Dato</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schemas.map((col) => {
                  const isTarget = col.name === targetColumn;
                  const isPredictor = selectedPredictors.includes(col.name);
                  return (
                    <tr
                      key={col.name}
                      className={`transition-colors ${
                        isTarget ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        {isTarget ? (
                          <span className="text-xs font-semibold text-blue-700">
                            Objetivo (Y)
                          </span>
                        ) : (
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isPredictor}
                              onChange={() => onTogglePredictor(col.name)}
                              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                            />
                            <span className="text-xs text-slate-600">
                              {isPredictor ? 'Predictora (X)' : 'Excluida'}
                            </span>
                          </label>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 text-xs">
                        {col.name}
                        {col.type !== col.inferredType && (
                          <span className="ml-2 text-[11px] text-amber-700 font-normal">
                            · Editado
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {col.uniqueCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                        {col.nullCount}
                      </td>
                      <td className="py-2 px-3">
                        <select
                          aria-label={`Tipo de variable para ${col.name}`}
                          value={col.type}
                          onChange={(e) =>
                            onChangeColumnType(col.name, e.target.value as ColumnType)
                          }
                          className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        >
                          <option value="numeric">Numérica</option>
                          <option value="categorical">Categórica / Factor</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {selectedPredictors.length === 0 && (
            <p className="mt-3 text-xs text-red-600 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Selecciona al menos una variable predictora (X) para entrenar el árbol.
            </p>
          )}
          {targetColumn && selectedPredictors.length > 0 && (
            <p className="mt-3 text-xs text-emerald-700 flex items-center gap-1.5">
              <Check className="w-4 h-4 shrink-0" />
              Configuración lista: {selectedPredictors.length} variables predictoras explicarán a{' '}
              <strong>{targetColumn}</strong>.
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
