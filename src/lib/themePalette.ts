import type { ThemeSettings } from '../types.ts';

export const DEFAULT_BRAND_GREEN = '#16a34a';
export const DEFAULT_SECONDARY_GREEN = '#15803d';
export const DEFAULT_ACCENT_AMBER = '#f59e0b';
export const DEFAULT_CANVAS_GREEN = '#f4fbf6';
export const THEME_CACHE_KEY = 'ku_cached_theme_v1';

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

export interface CachedThemeSnapshot {
  theme: Partial<ThemeSettings>;
  darkMode: boolean;
  primaryColor: string;
  vars: Record<string, string>;
}

function normalizeHex(input?: string, fallback = DEFAULT_BRAND_GREEN): string {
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
  const primaryHex = normalizeHex(primaryColor, DEFAULT_BRAND_GREEN);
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

export function buildRootCssVars(
  primaryColor?: string,
  options?: {
    secondaryColor?: string;
    accentColor?: string;
    canvasColor?: string;
    surfaceColor?: string;
    isDarkMode?: boolean;
    buttonStyle?: ThemeSettings['buttonStyle'];
  }
): { palette: DynamicPaletteTokens; vars: Record<string, string> } {
  const palette = buildOfferTopUpPalette(primaryColor);
  const vars: Record<string, string> = {
    '--site-color': palette.primaryHex,
    '--ku-primary': palette.primaryHex,
    '--ku-primary-rgb': palette.rgbTuple,
    '--site-color-rgb': palette.rgbTuple,
    '--ku-primary-light': palette.lightAccentHex,
    '--ku-primary-dark': palette.darkAccentHex,
    '--ku-primary-soft': palette.softBgHex,
    '--ku-primary-soft-border': palette.softBorderHex,
    '--ku-gradient-primary': palette.gradientPrimary,
    '--ku-gradient-deep': palette.gradientDeep,
    '--ku-gradient-hero': palette.gradientHero,
    '--color-primary-DEFAULT': palette.primaryHex,
  };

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
    vars[`--ku-primary-${step}`] = hex;
    vars[`--color-primary-${step}`] = hex;
  });

  if (options?.secondaryColor) {
    vars['--ku-secondary'] = options.secondaryColor;
  }
  if (options?.accentColor) {
    vars['--ku-accent'] = options.accentColor;
  }
  if (options?.buttonStyle) {
    const radiusMap = {
      rounded: '0.5rem',
      pill: '9999px',
      sharp: '0.25rem',
    };
    vars['--ku-btn-radius'] = radiusMap[options.buttonStyle] || '0.5rem';
  }

  if (!options?.isDarkMode) {
    vars['--ku-bg'] = options?.canvasColor || DEFAULT_CANVAS_GREEN;
    vars['--ku-card'] = options?.surfaceColor || '#FFFFFF';
    vars['--ku-surface-alt'] = '#F1F5F9';
    vars['--ku-text'] = '#081149';
    vars['--ku-body'] = '#263244';
    vars['--ku-muted'] = '#50607A';
    vars['--ku-border'] = '#DFE6EE';
  } else {
    vars['--ku-bg'] = '#0B1117';
    vars['--ku-card'] = '#111923';
    vars['--ku-surface-alt'] = '#18222E';
    vars['--ku-text'] = '#E8EDF8';
    vars['--ku-body'] = '#CBD5E1';
    vars['--ku-muted'] = '#8A9BB5';
    vars['--ku-border'] = '#233040';
  }

  return { palette, vars };
}

export function applyOfferTopUpPaletteToRoot(
  primaryColor?: string,
  options?: {
    secondaryColor?: string;
    accentColor?: string;
    canvasColor?: string;
    surfaceColor?: string;
    isDarkMode?: boolean;
    buttonStyle?: ThemeSettings['buttonStyle'];
  }
): DynamicPaletteTokens {
  const { palette, vars } = buildRootCssVars(primaryColor, options);
  if (typeof document === 'undefined') return palette;

  const root = document.documentElement;
  Object.entries(vars).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });

  return palette;
}

export function readCachedThemeSnapshot(): Partial<ThemeSettings> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(THEME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedThemeSnapshot>;
    return parsed?.theme || null;
  } catch {
    return null;
  }
}

export function writeCachedThemeSnapshot(
  theme: Partial<ThemeSettings>,
  isDarkMode: boolean
): void {
  if (typeof window === 'undefined') return;
  try {
    const primaryColor = normalizeHex(theme.primaryColor, DEFAULT_BRAND_GREEN);
    const { vars } = buildRootCssVars(primaryColor, {
      secondaryColor: theme.secondaryColor || DEFAULT_SECONDARY_GREEN,
      accentColor: theme.accentColor || DEFAULT_ACCENT_AMBER,
      canvasColor: theme.canvasColor || DEFAULT_CANVAS_GREEN,
      surfaceColor: theme.surfaceColor || '#FFFFFF',
      isDarkMode,
      buttonStyle: theme.buttonStyle,
    });
    const snapshot: CachedThemeSnapshot = {
      theme: {
        primaryColor,
        secondaryColor: theme.secondaryColor || DEFAULT_SECONDARY_GREEN,
        accentColor: theme.accentColor || DEFAULT_ACCENT_AMBER,
        canvasColor: theme.canvasColor || DEFAULT_CANVAS_GREEN,
        surfaceColor: theme.surfaceColor || '#FFFFFF',
        headerBgColor: theme.headerBgColor || '#FFFFFF',
        themeStyle: theme.themeStyle,
        themePresetId: theme.themePresetId,
        typography: theme.typography,
        buttonStyle: theme.buttonStyle,
        productCardDensity: theme.productCardDensity,
        headerLayout: theme.headerLayout,
        footerLayout: theme.footerLayout,
        darkMode: Boolean(theme.darkMode),
        logoUrl: theme.logoUrl || '',
        faviconUrl: theme.faviconUrl || '/icon.svg',
      },
      darkMode: isDarkMode,
      primaryColor,
      vars,
    };
    window.localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage errors in private browsing or restricted contexts
  }
}

export function applyCachedThemeSnapshotSync(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const cached = readCachedThemeSnapshot();
    let darkOverride: boolean | null = null;
    try {
      const dm = window.localStorage.getItem('ku_dark_mode');
      darkOverride = dm === null ? null : dm === 'true';
    } catch {
      darkOverride = null;
    }

    const isDark =
      darkOverride !== null ? darkOverride : Boolean(cached?.darkMode);
    const primary = cached?.primaryColor || DEFAULT_BRAND_GREEN;

    applyOfferTopUpPaletteToRoot(primary, {
      secondaryColor: cached?.secondaryColor || DEFAULT_SECONDARY_GREEN,
      accentColor: cached?.accentColor || DEFAULT_ACCENT_AMBER,
      canvasColor: cached?.canvasColor || DEFAULT_CANVAS_GREEN,
      surfaceColor: cached?.surfaceColor || '#FFFFFF',
      isDarkMode: isDark,
      buttonStyle: cached?.buttonStyle,
    });

    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (themeMeta) {
      themeMeta.content = primary;
    }
  } catch {
    // Ignore pre-hydration sync errors
  }
}
