import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  GitBranch,
  Megaphone,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  EvaluationResult,
  ExtractedRule,
  FeatureImportance,
  SectorId,
  StrategyResponse,
} from '../types/ml';
import { SECTORS } from '../utils/syntheticData';
import { getClassColorMap } from '../utils/classColors';

interface TabStrategyMarketingProps {
  sector: SectorId;
  datasetName: string;
  sampleCount: number;
  targetColumn: string;
  rules: ExtractedRule[];
  evaluation: EvaluationResult | null;
  featureImportances: FeatureImportance[];
  strategy: StrategyResponse | null;
  onStrategyGenerated: (strategy: StrategyResponse) => void;
}

export const TabStrategyMarketing: React.FC<TabStrategyMarketingProps> = ({
  sector,
  datasetName,
  sampleCount,
  targetColumn,
  rules,
  evaluation,
  featureImportances,
  strategy,
  onStrategyGenerated,
}) => {
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const classes = evaluation?.classes ?? [];
  const classColorMap = useMemo(() => getClassColorMap(classes), [classes]);

  const filteredRules = useMemo(() => {
    if (classFilter === 'ALL') return rules;
    return rules.filter((r) => r.predictedClass === classFilter);
  }, [rules, classFilter]);

  const sectorLabel =
    sector === 'custom'
      ? `Dataset Personalizado (${datasetName})`
      : SECTORS.find((s) => s.id === sector)?.label ?? sector;

  const handleGenerateStrategy = async () => {
    if (!evaluation || rules.length === 0) return;
    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/strategy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sector: sectorLabel,
          targetVariable: targetColumn,
          targetClasses: evaluation.classes,
          sampleCount,
          metrics: {
            accuracy: evaluation.accuracy,
            macroPrecision: evaluation.macroPrecision,
            macroRecall: evaluation.macroRecall,
            macroF1: evaluation.macroF1,
            weightedF1: evaluation.weightedF1,
          },
          rules: rules.slice(0, 10),
          featureImportances,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo generar la estrategia con Gemini API.');
      }

      onStrategyGenerated(data as StrategyResponse);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al comunicarse con el servicio de estrategia.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!strategy) return;
    const md = [
      `# Plan Estratégico XAI — ${sectorLabel}`,
      `**Variable Objetivo:** ${targetColumn}`,
      '',
      `## Resumen Ejecutivo`,
      strategy.resumen_ejecutivo,
      '',
      `## 1. Segmentación y Estrategias de Marketing`,
      ...strategy.segmentacion_marketing.map(
        (s) =>
          `### ${s.segmento} (Prioridad: ${s.prioridad})\n- **Regla:** ${s.regla_asociada}\n- **Perfil:** ${s.perfil_cliente}\n- **Canal:** ${s.canal_recomendado}\n- **Acciones:**\n${s.acciones_marketing.map((a) => `  - ${a}`).join('\n')}`
      ),
      '',
      `## 2. Estrategia de Comunicación y Mensajes Clave`,
      ...strategy.estrategia_comunicacion.map(
        (c) =>
          `### ${c.segmento}\n- **Tono:** ${c.tono_comunicacion}\n- **Propuesta de Valor:** ${c.propuesta_valor}\n- **Mensaje Clave:** "${c.mensaje_clave}"\n- **Canales:** ${c.canales.join(', ')}`
      ),
      '',
      `## 3. Toma de Decisiones Comerciales y Retención`,
      ...strategy.decisiones_comerciales.map(
        (d) =>
          `### ${d.iniciativa} (${d.horizonte})\n- **Regla Disparadora:** ${d.regla_disparadora}\n- **Impacto Esperado:** ${d.impacto_esperado}\n- **KPI:** ${d.kpi_seguimiento}`
      ),
    ].join('\n');

    await navigator.clipboard.writeText(md);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Extracted Logical Rules from Pruned Tree */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-slate-400" />
              Reglas Lógicas Extraídas del Árbol Podado
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Rutas de decisión ordenadas por pureza y volumen de soporte para traducir el modelo en acciones comerciales.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setClassFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                classFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todas ({rules.length})
            </button>
            {classes.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  classFilter === cls
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
          {filteredRules.slice(0, 10).map((rule, idx) => {
            const clsStyle = classColorMap[rule.predictedClass];
            return (
              <div
                key={rule.id}
                className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
                    <span>Regla #{idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Pureza: {(rule.purity * 100).toFixed(1)}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      n = {rule.samples} ({(rule.trainSupportPct * 100).toFixed(1)}%)
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-mono text-slate-800 leading-relaxed">
                    <span className="text-slate-500 font-semibold">SI </span>
                    {rule.conditions.join(' Y ')}
                    <span className="text-slate-500 font-semibold"> ENTONCES </span>
                    <span
                      className="font-bold"
                      style={{ color: clsStyle?.text ?? '#1D4ED8' }}
                    >
                      {targetColumn} = {rule.predictedClass}
                    </span>
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Gemini AI Strategy Generator Trigger */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600" />
              Consultoría Estratégica de Negocio, Marketing y Comunicación (Gemini AI)
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Envía el contexto del sector ({sectorLabel}), métricas del 30% de prueba y las reglas exactas del árbol podado para generar un plan ejecutivo accionable.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {strategy && (
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado' : 'Copiar Plan Markdown'}
              </button>
            )}
            <button
              type="button"
              onClick={handleGenerateStrategy}
              disabled={isGenerating || rules.length === 0 || !evaluation}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {isGenerating
                ? 'Generando estrategia con IA...'
                : 'Generar Estrategia de Marketing y Comunicación con IA'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-5 flex items-start gap-2.5 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Error al generar estrategia</p>
              <p className="text-xs mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {isGenerating && (
          <div className="mt-6 space-y-6 animate-pulse">
            <div className="h-20 bg-slate-100 rounded-lg" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-44 bg-slate-100 rounded-lg" />
              <div className="h-44 bg-slate-100 rounded-lg" />
            </div>
          </div>
        )}

        {/* Empty State */}
        {!isGenerating && !strategy && !errorMsg && (
          <div className="mt-6 border border-dashed border-slate-200 rounded-lg p-8 text-center">
            <p className="text-sm font-medium text-slate-800">
              Listo para traducir {rules.length} reglas del árbol en un plan de negocio
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-xl mx-auto">
              Haz clic en el botón superior para obtener segmentación por ramas, mensajes clave por canal y decisiones comerciales priorizadas.
            </p>
          </div>
        )}

        {/* Generated Strategy Results */}
        {!isGenerating && strategy && (
          <div className="mt-8 space-y-8">
            {/* Executive Summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-5">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Resumen Ejecutivo
              </p>
              <p className="text-sm text-slate-800 leading-relaxed">
                {strategy.resumen_ejecutivo}
              </p>
            </div>

            {/* Pillar 1: Segmentación y Estrategias de Marketing */}
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-4">
                <Target className="w-4 h-4 text-blue-600" />
                1. Segmentación y Estrategias de Marketing
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {strategy.segmentacion_marketing.map((seg, i) => (
                  <div
                    key={i}
                    className="border border-slate-200 rounded-lg p-5 flex flex-col justify-between bg-white"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="text-sm font-semibold text-slate-900">
                          {seg.segmento}
                        </h4>
                        <span className="text-xs font-medium text-blue-700 shrink-0">
                          Prioridad {seg.prioridad}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-100 rounded px-2.5 py-1.5 mt-2.5">
                        {seg.regla_asociada}
                      </p>
                      <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                        {seg.perfil_cliente}
                      </p>
                      <ul className="mt-3 space-y-1.5 text-xs text-slate-800 list-disc list-inside">
                        {seg.acciones_marketing.map((act, idx) => (
                          <li key={idx}>{act}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                      Canal principal: <strong className="text-slate-800">{seg.canal_recomendado}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pillar 2: Estrategia de Comunicación y Mensajes Clave */}
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-4">
                <Megaphone className="w-4 h-4 text-blue-600" />
                2. Estrategia de Comunicación y Mensajes Clave
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {strategy.estrategia_comunicacion.map((com, i) => (
                  <div
                    key={i}
                    className="border border-slate-200 rounded-lg p-5 bg-white space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">{com.segmento}</h4>
                      <span className="text-xs text-slate-500">
                        Tono: {com.tono_comunicacion}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      <strong className="text-slate-800">Propuesta de valor: </strong>
                      {com.propuesta_valor}
                    </p>
                    <div className="bg-blue-50/50 border border-blue-100 rounded-lg p-3">
                      <p className="text-[11px] font-medium text-blue-800 mb-1">
                        Mensaje Clave Sugerido
                      </p>
                      <p className="text-xs text-slate-800 italic leading-relaxed">
                        “{com.mensaje_clave}”
                      </p>
                    </div>
                    <p className="text-xs text-slate-500">
                      Canales: <span className="text-slate-700">{com.canales.join(' · ')}</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Pillar 3: Toma de Decisiones Comerciales y Retención */}
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-4">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                3. Toma de Decisiones Comerciales y Retención
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Iniciativa Comercial</th>
                      <th className="py-2.5 px-4">Regla Disparadora</th>
                      <th className="py-2.5 px-4">Impacto Esperado</th>
                      <th className="py-2.5 px-4">KPI de Seguimiento</th>
                      <th className="py-2.5 px-4">Horizonte</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {strategy.decisiones_comerciales.map((dec, i) => (
                      <tr key={i} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 text-xs font-semibold text-slate-900">
                          {dec.iniciativa}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-700">
                          {dec.regla_disparadora}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {dec.impacto_esperado}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-blue-700">
                          {dec.kpi_seguimiento}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {dec.horizonte}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
