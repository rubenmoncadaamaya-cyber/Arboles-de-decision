import { DataRow, SectorId, SectorInfo } from '../types/ml';

export const SECTORS: SectorInfo[] = [
  {
    id: 'telecom',
    label: 'Telecomunicaciones / Churn',
    shortLabel: 'Telecom (Churn)',
    description:
      'Predicción de fuga de clientes según antigüedad, tipo de contrato, llamadas a soporte, cargos mensuales y satisfacción.',
    defaultTarget: 'Fuga_Cliente',
  },
  {
    id: 'banca',
    label: 'Banca y Riesgo Crediticio',
    shortLabel: 'Banca y Riesgo',
    description:
      'Evaluación de riesgo crediticio (Bajo, Medio, Alto) basada en ingresos, ratio deuda/ingreso, historial de morosidad y score de buró.',
    defaultTarget: 'Riesgo_Crediticio',
  },
  {
    id: 'ecommerce',
    label: 'E-commerce / Conversión',
    shortLabel: 'E-commerce',
    description:
      'Propensión de compra en tienda online según páginas vistas, tiempo en sitio, valor del carrito, cupones y dispositivo.',
    defaultTarget: 'Conversion_Compra',
  },
  {
    id: 'salud',
    label: 'Salud / Diagnóstico',
    shortLabel: 'Salud y Diagnóstico',
    description:
      'Estratificación de riesgo cardiometabólico (Normal, Moderado, Elevado) a partir de glucosa, IMC, presión sistólica y hábitos.',
    defaultTarget: 'Riesgo_Cardiometabolico',
  },
  {
    id: 'marketing',
    label: 'Marketing Digital / Campañas',
    shortLabel: 'Marketing Digital',
    description:
      'Conversión de campañas multicanal considerando interacciones de email, clics, descargas de contenido y recencia de contacto.',
    defaultTarget: 'Respuesta_Campana',
  },
];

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

function normalSample(rng: () => number, mean: number, std: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * std;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function pickWeighted<T>(rng: () => number, items: Array<{ value: T; weight: number }>): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let r = rng() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item.value;
  }
  return items[items.length - 1].value;
}

export function generateSyntheticDataset(
  sector: Exclude<SectorId, 'custom'>,
  sampleSize: number,
  seedOffset = 0
): { rows: DataRow[]; datasetName: string; defaultTarget: string } {
  const n = clamp(Math.round(sampleSize), 200, 3000);
  const sectorSeeds: Record<Exclude<SectorId, 'custom'>, number> = {
    telecom: 104729,
    banca: 204833,
    ecommerce: 307169,
    salud: 409931,
    marketing: 512009,
  };
  const rng = createSeededRng(sectorSeeds[sector] + seedOffset * 97 + n);
  const rows: DataRow[] = [];

  if (sector === 'telecom') {
    for (let i = 0; i < n; i++) {
      const contrato = pickWeighted(rng, [
        { value: 'Mensual', weight: 0.52 },
        { value: 'Anual', weight: 0.28 },
        { value: 'Bienal', weight: 0.2 },
      ]);
      const antiguedad = Math.round(
        clamp(
          contrato === 'Mensual'
            ? normalSample(rng, 14, 11)
            : contrato === 'Anual'
            ? normalSample(rng, 28, 14)
            : normalSample(rng, 44, 15),
          1,
          72
        )
      );
      const fibra = pickWeighted(rng, [
        { value: 'Fibra Óptica', weight: 0.48 },
        { value: 'DSL', weight: 0.34 },
        { value: 'Sin Internet', weight: 0.18 },
      ]);
      const cargoMensual = Number(
        clamp(
          (fibra === 'Fibra Óptica' ? 84 : fibra === 'DSL' ? 56 : 31) + normalSample(rng, 0, 14),
          20,
          128
        ).toFixed(2)
      );
      const llamadasSoporte = Math.round(
        clamp(
          (contrato === 'Mensual' ? 2.4 : 1.1) +
            (fibra === 'Fibra Óptica' ? 0.8 : 0) +
            normalSample(rng, 0, 1.4),
          0,
          9
        )
      );
      const metodoPago = pickWeighted(rng, [
        { value: 'Factura Electrónica', weight: 0.38 },
        { value: 'Débito Automático', weight: 0.36 },
        { value: 'Transferencia', weight: 0.26 },
      ]);
      const consumoGb =
        rng() < 0.015
          ? null
          : Number(
              clamp(
                (fibra === 'Fibra Óptica' ? 190 : fibra === 'DSL' ? 85 : 18) +
                  normalSample(rng, 0, 45),
                5,
                420
              ).toFixed(1)
            );
      const satisfaccion = Math.round(
        clamp(
          3.9 -
            llamadasSoporte * 0.35 -
            (contrato === 'Mensual' ? 0.5 : 0) +
            normalSample(rng, 0, 0.85),
          1,
          5
        )
      );

      // Clear decision boundaries + realistic noise
      let churnScore = 0.08;
      if (contrato === 'Mensual') churnScore += 0.32;
      if (antiguedad <= 12) churnScore += 0.28;
      if (llamadasSoporte >= 4) churnScore += 0.32;
      if (cargoMensual > 78 && satisfaccion <= 3) churnScore += 0.24;
      if (contrato === 'Bienal' && antiguedad > 24) churnScore -= 0.22;
      if (metodoPago === 'Factura Electrónica' && contrato === 'Mensual') churnScore += 0.12;
      churnScore += normalSample(rng, 0, 0.08);

      const fuga = churnScore >= 0.52 ? 'Fuga' : 'Retenido';

      rows.push({
        Antiguedad_Meses: antiguedad,
        Tipo_Contrato: contrato,
        Servicio_Internet: fibra,
        Cargo_Mensual: cargoMensual,
        Llamadas_Soporte: llamadasSoporte,
        Metodo_Pago: metodoPago,
        Consumo_Datos_GB: consumoGb,
        Satisfaccion_1a5: satisfaccion,
        Fuga_Cliente: fuga,
      });
    }
    return {
      rows,
      datasetName: `Telecomunicaciones_Churn_${n}.csv`,
      defaultTarget: 'Fuga_Cliente',
    };
  }

  if (sector === 'banca') {
    for (let i = 0; i < n; i++) {
      const edad = Math.round(clamp(normalSample(rng, 39, 11), 21, 72));
      const ingresos = Math.round(clamp(normalSample(rng, 3400, 1450), 850, 9800));
      const ratioDeuda = Number(clamp(normalSample(rng, 0.34, 0.16), 0.05, 0.85).toFixed(2));
      const antiguedadLaboral = Math.round(clamp(normalSample(rng, 6.5, 4.8), 0, 32));
      const morosidad = pickWeighted(rng, [
        { value: 'Sin Morosidad', weight: 0.68 },
        { value: 'Atraso Leve (1-30d)', weight: 0.2 },
        { value: 'Morosidad Grave (>60d)', weight: 0.12 },
      ]);
      const vivienda = pickWeighted(rng, [
        { value: 'Propia', weight: 0.42 },
        { value: 'Hipotecada', weight: 0.27 },
        { value: 'Alquilada', weight: 0.31 },
      ]);
      const scoreBuro =
        rng() < 0.015
          ? null
          : Math.round(
              clamp(
                715 -
                  ratioDeuda * 210 -
                  (morosidad === 'Morosidad Grave (>60d)'
                    ? 145
                    : morosidad === 'Atraso Leve (1-30d)'
                    ? 55
                    : 0) +
                  antiguedadLaboral * 4.5 +
                  normalSample(rng, 0, 38),
                320,
                850
              )
            );
      const productos = Math.round(clamp(normalSample(rng, 2.6, 1.2), 1, 6));

      const effectiveScore = scoreBuro ?? 640;
      let riskPoints = 0;
      if (morosidad === 'Morosidad Grave (>60d)') riskPoints += 42;
      else if (morosidad === 'Atraso Leve (1-30d)') riskPoints += 18;
      if (ratioDeuda > 0.45) riskPoints += 28;
      else if (ratioDeuda > 0.33) riskPoints += 12;
      if (effectiveScore < 580) riskPoints += 32;
      else if (effectiveScore < 660) riskPoints += 14;
      if (ingresos < 1800) riskPoints += 16;
      if (antiguedadLaboral >= 6 && vivienda === 'Propia') riskPoints -= 14;
      riskPoints += normalSample(rng, 0, 7);

      const riesgo =
        riskPoints >= 48 ? 'Alto' : riskPoints >= 22 ? 'Medio' : 'Bajo';

      rows.push({
        Edad: edad,
        Ingresos_Mensuales: ingresos,
        Ratio_Deuda_Ingreso: ratioDeuda,
        Antiguedad_Laboral: antiguedadLaboral,
        Historial_Morosidad: morosidad,
        Tipo_Vivienda: vivienda,
        Score_Buro: scoreBuro,
        Productos_Activos: productos,
        Riesgo_Crediticio: riesgo,
      });
    }
    return {
      rows,
      datasetName: `Banca_Riesgo_Crediticio_${n}.csv`,
      defaultTarget: 'Riesgo_Crediticio',
    };
  }

  if (sector === 'ecommerce') {
    for (let i = 0; i < n; i++) {
      const dispositivo = pickWeighted(rng, [
        { value: 'Desktop', weight: 0.44 },
        { value: 'Móvil', weight: 0.47 },
        { value: 'Tablet', weight: 0.09 },
      ]);
      const fuente = pickWeighted(rng, [
        { value: 'Orgánico', weight: 0.34 },
        { value: 'Email Marketing', weight: 0.24 },
        { value: 'Ads Pagos', weight: 0.27 },
        { value: 'Social Media', weight: 0.15 },
      ]);
      const paginasVistas = Math.round(clamp(normalSample(rng, 7.5, 4.2), 1, 28));
      const tiempoMin =
        rng() < 0.012
          ? null
          : Number(clamp(paginasVistas * 0.95 + normalSample(rng, 1.5, 2.6), 0.4, 38).toFixed(1));
      const valorCarrito = Number(clamp(normalSample(rng, 118, 68), 12, 480).toFixed(2));
      const cupon = pickWeighted(rng, [
        { value: 'Si', weight: 0.35 },
        { value: 'No', weight: 0.65 },
      ]);
      const comprasPrevias = Math.round(clamp(normalSample(rng, 2.2, 2.1), 0, 12));
      const abandonos = Math.round(clamp(normalSample(rng, 1.2, 1.1), 0, 5));

      let convScore = 0.12;
      if (paginasVistas >= 8) convScore += 0.24;
      if ((tiempoMin ?? 6) >= 6.5) convScore += 0.2;
      if (cupon === 'Si') convScore += 0.22;
      if (comprasPrevias >= 2) convScore += 0.18;
      if (fuente === 'Email Marketing') convScore += 0.12;
      if (valorCarrito > 240 && cupon === 'No') convScore -= 0.18;
      if (dispositivo === 'Móvil' && paginasVistas < 4) convScore -= 0.15;
      convScore += normalSample(rng, 0, 0.07);

      const conversion = convScore >= 0.54 ? 'Compró' : 'No Compró';

      rows.push({
        Paginas_Vistas: paginasVistas,
        Tiempo_Sitio_Min: tiempoMin,
        Valor_Carrito_USD: valorCarrito,
        Dispositivo: dispositivo,
        Fuente_Trafico: fuente,
        Cupon_Aplicado: cupon,
        Compras_Previas: comprasPrevias,
        Abandonos_Previos: abandonos,
        Conversion_Compra: conversion,
      });
    }
    return {
      rows,
      datasetName: `Ecommerce_Conversion_${n}.csv`,
      defaultTarget: 'Conversion_Compra',
    };
  }

  if (sector === 'salud') {
    for (let i = 0; i < n; i++) {
      const edad = Math.round(clamp(normalSample(rng, 47, 14), 20, 82));
      const imc = Number(clamp(normalSample(rng, 26.8, 4.7), 17.5, 44).toFixed(1));
      const presion = Math.round(clamp(112 + (edad - 35) * 0.45 + (imc - 25) * 1.4 + normalSample(rng, 0, 11), 90, 195));
      const glucosa =
        rng() < 0.015
          ? null
          : Math.round(clamp(88 + (imc - 24) * 1.9 + (edad - 40) * 0.4 + normalSample(rng, 0, 18), 65, 230));
      const colesterol = Math.round(clamp(184 + (edad - 38) * 0.65 + normalSample(rng, 0, 32), 115, 320));
      const actividad = pickWeighted(rng, [
        { value: 'Alta', weight: 0.28 },
        { value: 'Moderada', weight: 0.44 },
        { value: 'Sedentaria', weight: 0.28 },
      ]);
      const fumador = pickWeighted(rng, [
        { value: 'No', weight: 0.77 },
        { value: 'Sí', weight: 0.23 },
      ]);
      const antecedentes = pickWeighted(rng, [
        { value: 'No', weight: 0.64 },
        { value: 'Sí', weight: 0.36 },
      ]);

      const glucVal = glucosa ?? 100;
      let score = 0;
      if (glucVal >= 126) score += 40;
      else if (glucVal >= 105) score += 18;
      if (presion >= 140) score += 30;
      else if (presion >= 128) score += 14;
      if (imc >= 31) score += 20;
      if (edad >= 55) score += 14;
      if (fumador === 'Sí') score += 15;
      if (actividad === 'Sedentaria') score += 12;
      else if (actividad === 'Alta') score -= 14;
      if (antecedentes === 'Sí') score += 10;
      score += normalSample(rng, 0, 6);

      const riesgo = score >= 54 ? 'Elevado' : score >= 25 ? 'Moderado' : 'Normal';

      rows.push({
        Edad: edad,
        IMC: imc,
        Presion_Sistolica: presion,
        Glucosa_Ayunas: glucosa,
        Colesterol_Total: colesterol,
        Actividad_Fisica: actividad,
        Habito_Fumar: fumador,
        Antecedentes_Familiares: antecedentes,
        Riesgo_Cardiometabolico: riesgo,
      });
    }
    return {
      rows,
      datasetName: `Salud_Diagnostico_${n}.csv`,
      defaultTarget: 'Riesgo_Cardiometabolico',
    };
  }

  // marketing
  for (let i = 0; i < n; i++) {
    const canal = pickWeighted(rng, [
      { value: 'LinkedIn Ads', weight: 0.28 },
      { value: 'Email Nurturing', weight: 0.31 },
      { value: 'Google Search', weight: 0.25 },
      { value: 'Meta Ads', weight: 0.16 },
    ]);
    const interaccionesEmail = Math.round(clamp(normalSample(rng, 3.8, 2.5), 0, 12));
    const clicksAnuncio = Math.round(clamp(normalSample(rng, 2.9, 2.1), 0, 10));
    const cac = Number(clamp(normalSample(rng, 42, 18), 8, 115).toFixed(2));
    const segmentoEdad = pickWeighted(rng, [
      { value: '18-29', weight: 0.26 },
      { value: '30-44', weight: 0.42 },
      { value: '45-59', weight: 0.22 },
      { value: '60+', weight: 0.1 },
    ]);
    const descargas = Math.round(clamp(normalSample(rng, 1.5, 1.3), 0, 6));
    const diasUltimoContacto =
      rng() < 0.015
        ? null
        : Math.round(clamp(normalSample(rng, 16, 12), 1, 60));
    const frecuenciaWeb = Math.round(clamp(normalSample(rng, 4.4, 3.0), 1, 18));

    let respScore = 0.1;
    if (interaccionesEmail >= 4) respScore += 0.26;
    if (descargas >= 2) respScore += 0.25;
    if ((diasUltimoContacto ?? 15) <= 10) respScore += 0.22;
    if (frecuenciaWeb >= 5) respScore += 0.16;
    if (canal === 'Email Nurturing' || canal === 'Google Search') respScore += 0.1;
    if (clicksAnuncio >= 3 && segmentoEdad === '30-44') respScore += 0.12;
    respScore += normalSample(rng, 0, 0.07);

    const respuesta = respScore >= 0.56 ? 'Convirtió' : 'Sin Respuesta';

    rows.push({
      Canal_Adquisicion: canal,
      Interacciones_Email: interaccionesEmail,
      Clicks_Anuncio: clicksAnuncio,
      Costo_Adquisicion_USD: cac,
      Segmento_Edad: segmentoEdad,
      Descargas_Contenido: descargas,
      Dias_Ultimo_Contacto: diasUltimoContacto,
      Visitas_Web_Mes: frecuenciaWeb,
      Respuesta_Campana: respuesta,
    });
  }

  return {
    rows,
    datasetName: `Marketing_Campanas_${n}.csv`,
    defaultTarget: 'Respuesta_Campana',
  };
}
