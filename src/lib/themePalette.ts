export interface DynamicPaletteTokens {
  primaryHex: string;
  rgbTuple: string;
  lightAccentHex: string;
  darkAccentHex: string;
  shade50: string;
  shade100: string;
  shade200: string;
  shade300: string;
  shade400: string;
  shade500: string;
  shade600: string;
  shade700: string;
  shade800: string;
  shade900: string;
  shade950: string;
  softBgHex: string;
  softBorderHex: string;
  gradientPrimary: string;
  gradientHero: string;
  gradientDeep: string;
}

function normalizeHex(input?: string, fallback = '#663cbc'): string {
  const raw = (input || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const r = raw[1];
    const g = raw[2];
    const b = raw[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    r1 * (1 - w) + r2 * w,
    g1 * (1 - w) + g2 * w,
    b1 * (1 - w) + b2 * w
  );
}

export function buildOfferTopUpPalette(primaryColor?: string): DynamicPaletteTokens {
  const primaryHex = normalizeHex(primaryColor, '#663cbc');
  const [r, g, b] = hexToRgb(primaryHex);
  const rgbTuple = `${r}, ${g}, ${b}`;

  const shade50 = mixHex(primaryHex, '#ffffff', 0.93);
  const shade100 = mixHex(primaryHex, '#ffffff', 0.85);
  const shade200 = mixHex(primaryHex, '#ffffff', 0.7);
  const shade300 = mixHex(primaryHex, '#ffffff', 0.5);
  const shade400 = mixHex(primaryHex, '#ffffff', 0.28);
  const shade500 = primaryHex;
  const shade600 = mixHex(primaryHex, '#0b1220', 0.14);
  const shade700 = mixHex(primaryHex, '#08101c', 0.28);
  const shade800 = mixHex(primaryHex, '#050b14', 0.44);
  const shade900 = mixHex(primaryHex, '#030712', 0.62);
  const shade950 = mixHex(primaryHex, '#020617', 0.78);

  const [hr, hg, hb] = hexToRgb(shade950);

  return {
    primaryHex,
    rgbTuple,
    lightAccentHex: shade300,
    darkAccentHex: shade700,
    shade50,
    shade100,
    shade200,
    shade300,
    shade400,
    shade500,
    shade600,
    shade700,
    shade800,
    shade900,
    shade950,
    softBgHex: shade50,
    softBorderHex: shade200,
    gradientPrimary: `linear-gradient(125deg, ${primaryHex} 0%, ${shade700} 100%)`,
    gradientDeep: `linear-gradient(135deg, ${shade600} 0%, ${shade800} 100%)`,
    gradientHero: `linear-gradient(96deg, rgba(${hr}, ${hg}, ${hb}, 0.90) 0%, rgba(${r}, ${g}, ${b}, 0.56) 52%, rgba(${r}, ${g}, ${b}, 0.08) 100%)`,
  };
}

export function applyOfferTopUpPaletteToRoot(
  primaryColor?: string,
  options?: {
    secondaryColor?: string;
    accentColor?: string;
    canvasColor?: string;
    surfaceColor?: string;
    isDarkMode?: boolean;
  }
): DynamicPaletteTokens {
  const palette = buildOfferTopUpPalette(primaryColor);
  if (typeof document === 'undefined') return palette;

  const root = document.documentElement;
  root.style.setProperty('--site-color', palette.primaryHex);
  root.style.setProperty('--ku-primary', palette.primaryHex);
  root.style.setProperty('--ku-primary-rgb', palette.rgbTuple);
  root.style.setProperty('--site-color-rgb', palette.rgbTuple);
  root.style.setProperty('--ku-primary-light', palette.lightAccentHex);
  root.style.setProperty('--ku-primary-dark', palette.darkAccentHex);
  root.style.setProperty('--ku-primary-soft', palette.softBgHex);
  root.style.setProperty('--ku-primary-soft-border', palette.softBorderHex);
  root.style.setProperty('--ku-gradient-primary', palette.gradientPrimary);
  root.style.setProperty('--ku-gradient-deep', palette.gradientDeep);
  root.style.setProperty('--ku-gradient-hero', palette.gradientHero);

  // Full Tailwind/OfferTopUp 50..950 scale
  const scale: Array<[string, string]> = [
    ['50', palette.shade50],
    ['100', palette.shade100],
    ['200', palette.shade200],
    ['300', palette.shade300],
    ['400', palette.shade400],
    ['500', palette.shade500],
    ['600', palette.shade600],
    ['700', palette.shade700],
    ['800', palette.shade800],
    ['900', palette.shade900],
    ['950', palette.shade950],
  ];

  scale.forEach(([step, hex]) => {
    root.style.setProperty(`--ku-primary-${step}`, hex);
    root.style.setProperty(`--color-primary-${step}`, hex);
  });
  root.style.setProperty('--color-primary-DEFAULT', palette.primaryHex);

  if (options?.secondaryColor) {
    root.style.setProperty('--ku-secondary', options.secondaryColor);
  }
  if (options?.accentColor) {
    root.style.setProperty('--ku-accent', options.accentColor);
  }

  if (!options?.isDarkMode) {
    root.style.setProperty('--ku-bg', options?.canvasColor || '#F5F7FC');
    root.style.setProperty('--ku-card', options?.surfaceColor || '#FFFFFF');
    root.style.setProperty('--ku-surface-alt', '#F1F5F9');
    root.style.setProperty('--ku-text', '#081149');
    root.style.setProperty('--ku-body', '#263244');
    root.style.setProperty('--ku-muted', '#50607A');
    root.style.setProperty('--ku-border', '#DFE6EE');
  } else {
    root.style.setProperty('--ku-bg', '#0B1117');
    root.style.setProperty('--ku-card', '#111923');
    root.style.setProperty('--ku-surface-alt', '#18222E');
    root.style.setProperty('--ku-text', '#E8EDF8');
    root.style.setProperty('--ku-body', '#CBD5E1');
    root.style.setProperty('--ku-muted', '#8A9BB5');
    root.style.setProperty('--ku-border', '#233040');
  }

  return palette;
}
