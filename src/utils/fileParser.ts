import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { CellValue, ColumnSchema, ColumnType, DataRow } from '../types/ml';

function normalizeCellValue(raw: unknown): CellValue {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'boolean') {
    return raw ? 'Sí' : 'No';
  }
  const str = String(raw).trim();
  if (
    str === '' ||
    str.toLowerCase() === 'null' ||
    str.toLowerCase() === 'na' ||
    str.toLowerCase() === 'nan' ||
    str.toLowerCase() === 'n/a'
  ) {
    return null;
  }
  // Handle European/Latin comma decimal numbers only when unambiguous like "12,5"
  const normalizedNum =
    /^-?\d+,\d+$/.test(str) ? Number(str.replace(',', '.')) : Number(str);
  if (!Number.isNaN(normalizedNum) && Number.isFinite(normalizedNum) && /^-?\d+([.,]\d+)?$/.test(str)) {
    return normalizedNum;
  }
  return str;
}

function cleanRows(rawRows: Record<string, unknown>[]): DataRow[] {
  if (!rawRows || rawRows.length === 0) return [];
  const columns = Object.keys(rawRows[0]).filter((k) => k && !k.startsWith('__EMPTY'));
  if (columns.length === 0) return [];

  const cleaned: DataRow[] = [];
  for (const r of rawRows) {
    const row: DataRow = {};
    let hasAnyValue = false;
    for (const col of columns) {
      const val = normalizeCellValue(r[col]);
      row[col] = val;
      if (val !== null) hasAnyValue = true;
    }
    if (hasAnyValue) {
      cleaned.push(row);
    }
  }
  return cleaned;
}

export function inferColumnSchemas(rows: DataRow[]): ColumnSchema[] {
  if (rows.length === 0) return [];
  const columns = Object.keys(rows[0]);

  return columns.map((col) => {
    const values = rows.map((r) => r[col]);
    const nonNull = values.filter((v): v is string | number => v !== null && v !== '');
    const nullCount = values.length - nonNull.length;
    const uniqueSet = new Set(nonNull.map((v) => String(v)));
    const uniqueCount = uniqueSet.size;

    const allNumeric =
      nonNull.length > 0 && nonNull.every((v) => typeof v === 'number' && Number.isFinite(v));

    // Per specification: treat text and numeric columns with few unique values (< 10) as categorical/factor
    const inferredType: ColumnType =
      allNumeric && uniqueCount >= 10 ? 'numeric' : 'categorical';

    return {
      name: col,
      inferredType,
      type: inferredType,
      uniqueCount,
      nullCount,
      sampleValues: values.slice(0, 5),
    };
  });
}

export async function parseUploadedFile(file: File): Promise<{
  rows: DataRow[];
  fileName: string;
}> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('El archivo Excel no contiene hojas de cálculo legibles.');
    }
    const worksheet = workbook.Sheets[firstSheetName];
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
      defval: null,
    });
    const rows = cleanRows(jsonRows);
    if (rows.length < 10) {
      throw new Error('El dataset debe contener al menos 10 filas válidas y encabezados.');
    }
    return { rows, fileName: file.name };
  }

  if (ext === 'csv' || ext === 'txt' || ext === 'tsv') {
    const text = await file.text();
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, unknown>>(text, {
        header: true,
        skipEmptyLines: 'greedy',
        dynamicTyping: false,
        delimitersToGuess: [',', ';', '\t', '|'],
        complete: (results) => {
          const rows = cleanRows(results.data);
          if (rows.length < 10) {
            reject(
              new Error(
                'No se detectaron suficientes registros válidos (mínimo 10 filas con encabezados).'
              )
            );
            return;
          }
          resolve({ rows, fileName: file.name });
        },
        error: (err: Error) => {
          reject(new Error(`Error al leer el archivo: ${err.message}`));
        },
      });
    });
  }

  throw new Error('Formato no soportado. Sube un archivo .csv, .txt, .xlsx o .xls.');
}
