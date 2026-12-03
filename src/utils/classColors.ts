export interface ClassColorStyle {
  hex: string;
  softBg: string;
  text: string;
  border: string;
}

const PALETTE: ClassColorStyle[] = [
  { hex: '#2563EB', softBg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' }, // Cobalt
  { hex: '#059669', softBg: '#ECFDF5', text: '#047857', border: '#A7F3D0' }, // Emerald
  { hex: '#D97706', softBg: '#FFFBEB', text: '#B45309', border: '#FDE68A' }, // Amber
  { hex: '#DC2626', softBg: '#FEF2F2', text: '#B91C1C', border: '#FECACA' }, // Crimson
  { hex: '#7C3AED', softBg: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' }, // Violet
  { hex: '#0D9488', softBg: '#F0FDFA', text: '#0F766E', border: '#99F6E4' }, // Teal
];

const POSITIVE_RISK_REGEX = /alto|fuga|elevado|moros|rechaz|no compr|sin respuesta/i;
const SAFE_REGEX = /bajo|retenido|normal|aprob|compró|compro|convirtió|convirtio/i;
const MODERATE_REGEX = /medio|moderado|revisi/i;

export function getClassColorMap(classes: string[]): Record<string, ClassColorStyle> {
  const map: Record<string, ClassColorStyle> = {};
  const usedIndices = new Set<number>();

  // First pass: semantic assignment for recognizable business outcomes
  classes.forEach((cls) => {
    if (POSITIVE_RISK_REGEX.test(cls) && !usedIndices.has(3)) {
      map[cls] = PALETTE[3]; // Crimson for churn/high risk
      usedIndices.add(3);
    } else if (SAFE_REGEX.test(cls) && !usedIndices.has(1)) {
      map[cls] = PALETTE[1]; // Emerald for safe/converted/retained
      usedIndices.add(1);
    } else if (MODERATE_REGEX.test(cls) && !usedIndices.has(2)) {
      map[cls] = PALETTE[2]; // Amber for medium/moderate
      usedIndices.add(2);
    }
  });

  // Second pass: assign remaining classes deterministically
  let fallbackIdx = 0;
  classes.forEach((cls) => {
    if (!map[cls]) {
      while (usedIndices.has(fallbackIdx % PALETTE.length) && fallbackIdx < PALETTE.length * 2) {
        fallbackIdx++;
      }
      const idx = fallbackIdx % PALETTE.length;
      map[cls] = PALETTE[idx];
      usedIndices.add(idx);
      fallbackIdx++;
    }
  });

  return map;
}
