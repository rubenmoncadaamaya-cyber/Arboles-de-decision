import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface StrategyRequestBody {
  sector: string;
  targetVariable: string;
  targetClasses: string[];
  sampleCount: number;
  metrics: {
    accuracy: number;
    macroPrecision: number;
    macroRecall: number;
    macroF1: number;
    weightedF1: number;
  };
  rules: Array<{
    conditions: string[];
    predictedClass: string;
    samples: number;
    trainSupportPct: number;
    purity: number;
  }>;
  featureImportances: Array<{
    feature: string;
    importance: number;
  }>;
}

const strategyResponseSchema = {
  type: Type.OBJECT,
  properties: {
    resumen_ejecutivo: {
      type: Type.STRING,
      description:
        'Resumen ejecutivo conciso (2 a 3 oraciones) sobre los hallazgos del árbol de decisión y su potencial comercial.',
    },
    segmentacion_marketing: {
      type: Type.ARRAY,
      description:
        'Segmentos accionables derivados directamente de las reglas más relevantes del árbol.',
      items: {
        type: Type.OBJECT,
        properties: {
          segmento: { type: Type.STRING, description: 'Nombre claro del segmento.' },
          regla_asociada: {
            type: Type.STRING,
            description: 'Regla lógica del árbol que define al segmento.',
          },
          perfil_cliente: {
            type: Type.STRING,
            description: 'Descripción breve del comportamiento o perfil del segmento.',
          },
          acciones_marketing: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 a 3 acciones tácticas concretas para este segmento.',
          },
          canal_recomendado: {
            type: Type.STRING,
            description: 'Canal principal sugerido para activar la campaña.',
          },
          prioridad: {
            type: Type.STRING,
            description: 'Nivel de prioridad: Alta, Media o Crítica.',
          },
        },
        required: [
          'segmento',
          'regla_asociada',
          'perfil_cliente',
          'acciones_marketing',
          'canal_recomendado',
          'prioridad',
        ],
      },
    },
    estrategia_comunicacion: {
      type: Type.ARRAY,
      description:
        'Lineamientos de comunicación, tono, propuesta de valor y mensajes clave por segmento.',
      items: {
        type: Type.OBJECT,
        properties: {
          segmento: { type: Type.STRING, description: 'Segmento al que va dirigido.' },
          tono_comunicacion: {
            type: Type.STRING,
            description: 'Tono editorial y emocional recomendado.',
          },
          propuesta_valor: {
            type: Type.STRING,
            description: 'Propuesta de valor central adaptada al segmento.',
          },
          mensaje_clave: {
            type: Type.STRING,
            description: 'Ejemplo concreto de mensaje principal / copy listo para campaña.',
          },
          canales: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Canales de contacto óptimos (Email, WhatsApp, App Push, Ejecutivo, etc.).',
          },
        },
        required: [
          'segmento',
          'tono_comunicacion',
          'propuesta_valor',
          'mensaje_clave',
          'canales',
        ],
      },
    },
    decisiones_comerciales: {
      type: Type.ARRAY,
      description:
        'Decisiones comerciales, de retención y asignación de recursos basadas en el modelo.',
      items: {
        type: Type.OBJECT,
        properties: {
          iniciativa: {
            type: Type.STRING,
            description: 'Nombre de la iniciativa comercial o de retención.',
          },
          regla_disparadora: {
            type: Type.STRING,
            description: 'Condición del árbol que activa esta decisión operativa.',
          },
          impacto_esperado: {
            type: Type.STRING,
            description: 'Impacto comercial o financiero esperado.',
          },
          kpi_seguimiento: {
            type: Type.STRING,
            description: 'Métrica clave para medir el éxito de la iniciativa.',
          },
          horizonte: {
            type: Type.STRING,
            description: 'Horizonte de implementación (Inmediato, Corto Plazo, Trimestral).',
          },
        },
        required: [
          'iniciativa',
          'regla_disparadora',
          'impacto_esperado',
          'kpi_seguimiento',
          'horizonte',
        ],
      },
    },
  },
  required: [
    'resumen_ejecutivo',
    'segmentacion_marketing',
    'estrategia_comunicacion',
    'decisiones_comerciales',
  ],
};

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/strategy', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error:
            'No se encontró GEMINI_API_KEY en el entorno del servidor. Configúrala en el panel Settings > Secrets.',
        });
        return;
      }

      const body = req.body as StrategyRequestBody;
      if (!body || !body.targetVariable || !Array.isArray(body.rules) || body.rules.length === 0) {
        res.status(400).json({
          error: 'Faltan reglas del árbol o la variable objetivo para generar la estrategia.',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const formattedRules = body.rules
        .slice(0, 12)
        .map(
          (r, i) =>
            `${i + 1}. SI ${r.conditions.join(' Y ')} ENTONCES ${body.targetVariable} = "${r.predictedClass}" (Pureza: ${(r.purity * 100).toFixed(1)}%, Muestras entrenamiento: ${r.samples}, Soporte: ${(r.trainSupportPct * 100).toFixed(1)}%)`
        )
        .join('\n');

      const formattedImportances = (body.featureImportances || [])
        .slice(0, 6)
        .map((f) => `- ${f.feature}: ${(f.importance * 100).toFixed(1)}%`)
        .join('\n');

      const prompt = `
Contexto / Sector de negocio: ${body.sector}
Tamaño total del dataset analizado: ${body.sampleCount} registros (evaluación 70% entrenamiento / 30% prueba).
Variable Objetivo (Y): ${body.targetVariable} (Clases: ${body.targetClasses.join(', ')})

Métricas reales del modelo sobre el conjunto de prueba (30%):
- Accuracy: ${(body.metrics.accuracy * 100).toFixed(1)}%
- Precision Macro: ${(body.metrics.macroPrecision * 100).toFixed(1)}%
- Recall Macro: ${(body.metrics.macroRecall * 100).toFixed(1)}%
- F1-Score Macro: ${(body.metrics.macroF1 * 100).toFixed(1)}%
- F1-Score Ponderado: ${(body.metrics.weightedF1 * 100).toFixed(1)}%

Importancia de variables en el árbol podado:
${formattedImportances || 'No disponible'}

Reglas lógicas extraídas de las hojas principales del árbol podado:
${formattedRules}

Con base ESTRICTA en estas reglas exactas, sus umbrales numéricos o categorías y el rendimiento real del modelo en el 30% de prueba, elabora un plan estratégico accionable en español profesional.
      `.trim();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Eres un Director de Estrategia Comercial, Marketing Basado en Datos y Machine Learning Explicable (XAI). Tu tarea es traducir reglas exactas de un árbol de decisión en decisiones de negocio, segmentación de marketing y mensajes de comunicación claros, concretos y medibles. Cita explícitamente los umbrales y variables de las reglas provistas. Responde únicamente con JSON válido según el esquema solicitado.',
          responseMimeType: 'application/json',
          responseSchema: strategyResponseSchema,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'El modelo no devolvió contenido estructurado. Intenta nuevamente.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error: unknown) {
      const errObj = error as { status?: number; message?: string };
      console.error('Error calling Gemini API:', error);
      const statusCode = errObj?.status && errObj.status >= 400 && errObj.status < 600 ? errObj.status : 500;
      res.status(statusCode).json({
        error: errObj?.message || 'Error al generar la estrategia con Gemini API.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ÁrbolStudio XAI server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
