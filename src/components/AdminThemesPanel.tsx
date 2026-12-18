import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  LayoutGrid,
  Moon,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
} from 'lucide-react';
import { DEFAULT_THEME_SETTINGS } from '../data/seedCatalog.ts';
import {
  applyOfferTopUpPaletteToRoot,
  buildOfferTopUpPalette,
  writeCachedThemeSnapshot,
} from '../lib/themePalette.ts';
import type { ThemeSettings } from '../types.ts';

export interface ThemePresetDefinition {
  id: string;
  name: string;
  subtitle: string;
  fontLabel: string;
  previewBg: string;
  previewHeroBg: string;
  previewCardBg: string;
  previewText: string;
  swatches: [string, string, string];
  themePatch: Partial<ThemeSettings>;
}

export const STOREFRONT_THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'offertopup-emerald-green',
    name: 'OfferTopUp Organic Green',
    subtitle: 'All-green OfferTopUp gradient builder across navbar, hero, cards & login',
    fontLabel: 'Poppins & Bengali',
    previewBg: '#F4FBF6',
    previewHeroBg: '#16A34A',
    previewCardBg: '#FFFFFF',
    previewText: '#052E16',
    swatches: ['#16A34A', '#15803D', '#F59E0B'],
    themePatch: {
      themePresetId: 'offertopup-emerald-green',
      primaryColor: '#16A34A',
      secondaryColor: '#15803D',
      accentColor: '#F59E0B',
      canvasColor: '#F4FBF6',
      surfaceColor: '#FFFFFF',
      headerBgColor: '#FFFFFF',
      themeStyle: 'modern-market',
      typography: 'poppins-inter',
      buttonStyle: 'rounded',
      productCardDensity: 'compact',
      headerLayout: 'classic',
      darkMode: false,
    },
  },
  {
    id: 'offertopup-purple',
    name: 'OfferTopUp Signature Violet',
    subtitle: 'Signature OfferTopUp royal violet with dynamic gradient marquee & badges',
    fontLabel: 'Poppins & Bengali',
    previewBg: '#F8FAFC',
    previewHeroBg: '#663CBC',
    previewCardBg: '#FFFFFF',
    previewText: '#081149',
    swatches: ['#663CBC', '#081149', '#F56B01'],
    themePatch: {
      themePresetId: 'offertopup-purple',
      primaryColor: '#663cbc',
      secondaryColor: '#081149',
      accentColor: '#F56B01',
      canvasColor: '#F8FAFC',
      surfaceColor: '#FFFFFF',
      headerBgColor: '#FFFFFF',
      themeStyle: 'modern-market',
      typography: 'poppins-inter',
      buttonStyle: 'rounded',
      productCardDensity: 'compact',
      headerLayout: 'classic',
      darkMode: false,
    },
  },
  {
    id: 'crystal-clean-marketplace',
    name: 'Crystal Clean Studio',
    subtitle: 'Sharp pure-white canvas, deep slate ink & vivid orange callouts',
    fontLabel: 'Plus Jakarta & Bengali',
    previewBg: '#F8FAFC',
    previewHeroBg: '#0F172A',
    previewCardBg: '#FFFFFF',
    previewText: '#0F172A',
    swatches: ['#0F172A', '#15803D', '#FF6A00'],
    themePatch: {
      themePresetId: 'crystal-clean-marketplace',
      primaryColor: '#0F172A',
      secondaryColor: '#15803D',
      accentColor: '#FF6A00',
      canvasColor: '#F8FAFC',
      surfaceColor: '#FFFFFF',
      headerBgColor: '#FFFFFF',
      themeStyle: 'modern-market',
      typography: 'poppins-inter',
      buttonStyle: 'rounded',
      productCardDensity: 'compact',
      headerLayout: 'classic',
      darkMode: false,
    },
  },
  {
    id: 'alibaba-organic-marketplace',
    name: 'Alibaba Organic Marketplace',
    subtitle: 'High-contrast sourcing orange & verified organic green marketplace',
    fontLabel: 'Plus Jakarta & Bengali',
    previewBg: '#F4F5F7',
    previewHeroBg: '#FF6A00',
    previewCardBg: '#FFFFFF',
    previewText: '#111827',
    swatches: ['#FF6A00', '#15803D', '#F59E0B'],
    themePatch: {
      themePresetId: 'alibaba-organic-marketplace',
      primaryColor: '#FF6A00',
      secondaryColor: '#15803D',
      accentColor: '#F59E0B',
      canvasColor: '#F4F5F7',
      surfaceColor: '#FFFFFF',
      headerBgColor: '#FFFFFF',
      themeStyle: 'modern-market',
      typography: 'poppins-inter',
      buttonStyle: 'rounded',
      productCardDensity: 'compact',
      headerLayout: 'classic',
      darkMode: false,
    },
  },
  {
    id: 'organic-emerald-light',
    name: 'Organic Emerald Light',
    subtitle: 'Natural emerald harvest aesthetic with warm gold accents',
    fontLabel: 'Fraunces & Plus Jakarta',
    previewBg: '#F6F8F6',
    previewHeroBg: '#15803D',
    previewCardBg: '#FFFFFF',
    previewText: '#111827',
    swatches: ['#15803D', '#16A34A', '#FBBF24'],
    themePatch: {
      themePresetId: 'organic-emerald-light',
      primaryColor: '#15803D',
      secondaryColor: '#16A34A',
      accentColor: '#FBBF24',
      canvasColor: '#F6F9F7',
      surfaceColor: '#FFFFFF',
      headerBgColor: '#FFFFFF',
      themeStyle: 'organic-minimal',
      typography: 'editorial',
      buttonStyle: 'rounded',
      productCardDensity: 'comfortable',
      headerLayout: 'classic',
      darkMode: false,
    },
  },
  {
    id: 'minimalist-pure-white',
    name: 'Minimalist Pure White',
    subtitle: 'Clean high-contrast pure white catalog with slate tones',
    fontLabel: 'Poppins & Inter',
    previewBg: '#FAFAFA',
    previewHeroBg: '#111827',
    previewCardBg: '#FFFFFF',
    previewText: '#111827',
    swatches: ['#111827', '#16A34A', '#F59E0B'],
    themePatch: {
      themePresetId: 'minimalist-pure-white',
      primaryColor: '#111827',
      secondaryColor: '#16A34A',
      accentColor: '#F59E0B',
      canvasColor: '#FAFAFA',
      surfaceColor: '#FFFFFF',
      headerBgColor: '#FFFFFF',
      themeStyle: 'modern-market',
      typography: 'poppins-inter',
      buttonStyle: 'sharp',
      productCardDensity: 'compact',
      headerLayout: 'centered',
      darkMode: false,
    },
  },
  {
    id: 'dark-luxury-gourmet',
    name: 'Dark Luxury Gourmet',
    subtitle: 'Rich obsidian & saffron gold palette for reserve batches',
    fontLabel: 'Fraunces & DM Sans',
    previewBg: '#111512',
    previewHeroBg: '#1E2923',
    previewCardBg: '#19211C',
    previewText: '#F3F4F6',
    swatches: ['#1E3A2F', '#D4AF37', '#0F1713'],
    themePatch: {
      themePresetId: 'dark-luxury-gourmet',
      primaryColor: '#1E3A2F',
      secondaryColor: '#22C55E',
      accentColor: '#D4AF37',
      canvasColor: '#0B1410',
      surfaceColor: '#122019',
      headerBgColor: '#122019',
      themeStyle: 'heritage-editorial',
      typography: 'editorial',
      buttonStyle: 'rounded',
      productCardDensity: 'comfortable',
      headerLayout: 'classic',
      darkMode: true,
    },
  },
  {
    id: 'ramadan-festive-promo',
    name: 'Ramadan Festive Promo',
    subtitle: 'Deep teal-emerald & warm amber festive dates collection',
    fontLabel: 'DM Sans & Bengali',
    previewBg: '#F4FAF7',
    previewHeroBg: '#065F46',
    previewCardBg: '#FFFFFF',
    previewText: '#064E3B',
    swatches: ['#065F46', '#D97706', '#FEF3C7'],
    themePatch: {
      themePresetId: 'ramadan-festive-promo',
      primaryColor: '#065F46',
      secondaryColor: '#10B981',
      accentColor: '#F59E0B',
      canvasColor: '#F4FAF7',
      surfaceColor: '#FFFFFF',
      headerBgColor: '#FFFFFF',
      themeStyle: 'heritage-editorial',
      typography: 'dm-sans-inter',
      buttonStyle: 'pill',
      productCardDensity: 'comfortable',
      headerLayout: 'classic',
      darkMode: false,
    },
  },
];

// Color Conversion & Code Parser Utilities (Hex, RGB, HSL)
function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  const hh = ((h % 360) + 360) % 360;
  if (hh < 60) [r1, g1, b1] = [c, x, 0];
  else if (hh < 120) [r1, g1, b1] = [x, c, 0];
  else if (hh < 180) [r1, g1, b1] = [0, c, x];
  else if (hh < 240) [r1, g1, b1] = [0, x, c];
  else if (hh < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function parseColorCode(input: string): string | null {
  const raw = input.trim();
  const hexMatch = hexToRgb(raw);
  if (hexMatch) return rgbToHex(...hexMatch);

  const rgbMatch = raw.match(/^rgb\s*\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*\)$/i);
  if (rgbMatch) {
    return rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]));
  }

  const hslMatch = raw.match(/^hsl\s*\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})%?\s*[,\s]\s*(\d{1,3})%?\s*\)$/i);
  if (hslMatch) {
    const [r, g, b] = hslToRgb(Number(hslMatch[1]), Number(hslMatch[2]), Number(hslMatch[3]));
    return rgbToHex(r, g, b);
  }
  return null;
}

type ColorChannelKey =
  | 'primaryColor'
  | 'secondaryColor'
  | 'accentColor'
  | 'canvasColor'
  | 'surfaceColor';

const COLOR_CHANNELS: Array<{ key: ColorChannelKey; label: string; hint: string }> = [
  { key: 'primaryColor', label: 'Primary', hint: 'Buttons, hero & header' },
  { key: 'secondaryColor', label: 'Secondary', hint: 'Verified organic badges' },
  { key: 'accentColor', label: 'Accent', hint: 'Deals & highlights' },
  { key: 'canvasColor', label: 'Background', hint: 'Page canvas' },
  { key: 'surfaceColor', label: 'Card Surface', hint: 'Product cards & header' },
];

const QUICK_COLOR_SWATCHES = [
  '#663CBC',
  '#16A34A',
  '#0F766E',
  '#1D4ED8',
  '#FF6A00',
  '#E11D48',
  '#F59E0B',
  '#081149',
  '#F8F9FC',
  '#FFFFFF',
];

interface AdminThemesPanelProps {
  currentTheme?: ThemeSettings;
  onSaveTheme: (theme: ThemeSettings) => Promise<void>;
  onPreviewStorefront: () => void;
}

export const AdminThemesPanel: React.FC<AdminThemesPanelProps> = ({
  currentTheme,
  onSaveTheme,
  onPreviewStorefront,
}) => {
  const [draft, setDraft] = useState<ThemeSettings>({
    ...DEFAULT_THEME_SETTINGS,
    ...(currentTheme || {}),
  });
  const [selectedChannel, setSelectedChannel] = useState<ColorChannelKey>('primaryColor');
  const [codeInput, setCodeInput] = useState<string>(
    currentTheme?.primaryColor || DEFAULT_THEME_SETTINGS.primaryColor
  );
  const [codeCopied, setCodeCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    setDraft({
      ...DEFAULT_THEME_SETTINGS,
      ...(currentTheme || {}),
    });
  }, [currentTheme]);

  // Live OfferTopUp Color Scale & Gradient Builder sync when dialing color wheel
  const draftPalette = useMemo(
    () => buildOfferTopUpPalette(draft.primaryColor || DEFAULT_THEME_SETTINGS.primaryColor),
    [draft.primaryColor]
  );

  useEffect(() => {
    applyOfferTopUpPaletteToRoot(draft.primaryColor, {
      secondaryColor: draft.secondaryColor,
      accentColor: draft.accentColor,
      canvasColor: draft.canvasColor,
      surfaceColor: draft.surfaceColor,
      isDarkMode: draft.darkMode,
    });
  }, [draft.primaryColor, draft.secondaryColor, draft.accentColor, draft.canvasColor, draft.surfaceColor, draft.darkMode]);

  const currentChannelHex = useMemo(() => {
    const fallbackMap: Record<ColorChannelKey, string> = {
      primaryColor: DEFAULT_THEME_SETTINGS.primaryColor,
      secondaryColor: DEFAULT_THEME_SETTINGS.secondaryColor,
      accentColor: DEFAULT_THEME_SETTINGS.accentColor,
      canvasColor: DEFAULT_THEME_SETTINGS.canvasColor,
      surfaceColor: DEFAULT_THEME_SETTINGS.surfaceColor,
    };
    return (draft[selectedChannel] as string | undefined) || fallbackMap[selectedChannel];
  }, [draft, selectedChannel]);

  useEffect(() => {
    setCodeInput(currentChannelHex);
  }, [currentChannelHex]);

  const activeHsv = useMemo(() => {
    const rgb = hexToRgb(currentChannelHex) || [22, 163, 74];
    return rgbToHsv(rgb[0], rgb[1], rgb[2]);
  }, [currentChannelHex]);

  const currentRgbText = useMemo(() => {
    const rgb = hexToRgb(currentChannelHex) || [22, 163, 74];
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }, [currentChannelHex]);

  // Paint the interactive HSV Color Wheel onto <canvas>
  useEffect(() => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const size = 200;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const radius = size / 2;
    const image = ctx.createImageData(size, size);
    const data = image.data;
    const val = Math.max(0.15, activeHsv.v);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * size + x) * 4;
        if (dist <= radius) {
          let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (angle < 0) angle += 360;
          const sat = clamp(dist / radius, 0, 1);
          const [r, g, b] = hsvToRgb(angle, sat, val);
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = dist > radius - 1.2 ? Math.round((radius - dist + 1.2) * 200) : 255;
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }, [activeHsv.v]);

  const applyHexToChannel = useCallback(
    (hex: string) => {
      setDraft((prev) => ({
        ...prev,
        [selectedChannel]: hex,
        ...(selectedChannel === 'surfaceColor' ? { headerBgColor: hex } : {}),
      }));
    },
    [selectedChannel]
  );

  const pickColorFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = wheelCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const radius = rect.width / 2;
      const dx = clientX - (rect.left + radius);
      const dy = clientY - (rect.top + radius);
      const dist = Math.min(radius, Math.sqrt(dx * dx + dy * dy));
      let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (angle < 0) angle += 360;
      const sat = clamp(dist / radius, 0, 1);
      const [r, g, b] = hsvToRgb(angle, sat, Math.max(0.15, activeHsv.v));
      applyHexToChannel(rgbToHex(r, g, b));
    },
    [activeHsv.v, applyHexToChannel]
  );

  const handleBrightnessChange = (valPercent: number) => {
    const v = clamp(valPercent / 100, 0.05, 1);
    const [r, g, b] = hsvToRgb(activeHsv.h, activeHsv.s, v);
    applyHexToChannel(rgbToHex(r, g, b));
  };

  const handleCodeInputChange = (val: string) => {
    setCodeInput(val);
    const parsed = parseColorCode(val);
    if (parsed) {
      applyHexToChannel(parsed);
    }
  };

  const wheelHandlePos = useMemo(() => {
    const rad = (activeHsv.h * Math.PI) / 180;
    const rPct = activeHsv.s * 48; // keep indicator inside 200px ring
    return {
      left: `${50 + Math.cos(rad) * rPct}%`,
      top: `${50 + Math.sin(rad) * rPct}%`,
    };
  }, [activeHsv.h, activeHsv.s]);

  const activePresetId = draft.themePresetId || 'offertopup-emerald-green';

  const handleApplyPreset = async (preset: ThemePresetDefinition, previewAfter = false) => {
    const nextTheme: ThemeSettings = {
      ...draft,
      ...preset.themePatch,
      themePresetId: preset.id,
    };
    setDraft(nextTheme);
    writeCachedThemeSnapshot(nextTheme, Boolean(nextTheme.darkMode));
    setSaving(true);
    setNotice('');
    try {
      await onSaveTheme(nextTheme);
      setNotice(`Applied "${preset.name}" to live storefront.`);
      if (previewAfter) {
        onPreviewStorefront();
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not update theme.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCustom = async () => {
    writeCachedThemeSnapshot(draft, Boolean(draft.darkMode));
    setSaving(true);
    setNotice('');
    try {
      await onSaveTheme(draft);
      setNotice('Custom color wheel & theme settings saved live to storefront.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save theme settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft({ ...DEFAULT_THEME_SETTINGS });
    setNotice('Reset draft colors to OfferTopUp Organic Green palette. Click Save to publish.');
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-stone-900">
              Storefront Themes &amp; Color Wheel Studio
            </h2>
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-[var(--ku-primary)] text-[11px] font-semibold">
              {STOREFRONT_THEME_PRESETS.length} Marketplace Themes
            </span>
          </div>
          <p className="text-xs text-stone-500">
            Spin the interactive HSV Color Wheel or type any Hex / RGB / HSL color code to customize your storefront live.
          </p>
        </div>

        <button
          type="button"
          onClick={onPreviewStorefront}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold transition-opacity hover:opacity-95"
          style={{ background: 'var(--ku-gradient-primary)' }}
        >
          <Eye className="h-3.5 w-3.5" />
          View Live Store
        </button>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-[var(--ku-primary-dark)] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[var(--ku-primary)] shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Main Split: Presets (left 7 cols) + Interactive Color Wheel & Live Preview (right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {STOREFRONT_THEME_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <div
                key={preset.id}
                className={`bg-white rounded-2xl border p-4 flex flex-col justify-between transition-all ${
                  isActive
                    ? 'border-[var(--ku-primary)] ring-2 ring-[var(--ku-primary)]/20 shadow-sm'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div>
                  <div
                    className="rounded-xl border border-stone-200 overflow-hidden mb-3.5 p-2.5 space-y-2 relative"
                    style={{ backgroundColor: preset.previewBg }}
                  >
                    {isActive && (
                      <span className="absolute top-2 right-2 z-10 px-2 py-0.5 rounded-md bg-[var(--ku-primary)] text-white text-[10px] font-bold inline-flex items-center gap-1 shadow-xs">
                        <Check className="h-3 w-3" />
                        Active
                      </span>
                    )}

                    <div
                      className="h-4 rounded-md px-2 flex items-center justify-between"
                      style={{ backgroundColor: preset.previewCardBg }}
                    >
                      <span className="h-1.5 w-10 rounded-full" style={{ backgroundColor: preset.swatches[0] }} />
                      <div className="flex gap-1">
                        <span className="h-1.5 w-3 rounded-full bg-stone-300" />
                        <span className="h-1.5 w-3 rounded-full bg-stone-300" />
                        <span className="h-1.5 w-4 rounded-full" style={{ backgroundColor: preset.swatches[1] }} />
                      </div>
                    </div>

                    <div
                      className="h-14 rounded-lg p-2.5 flex flex-col justify-between"
                      style={{ backgroundColor: preset.previewHeroBg }}
                    >
                      <div className="space-y-1">
                        <div className="h-2 w-24 rounded bg-white/90" />
                        <div className="h-1.5 w-16 rounded bg-white/60" />
                      </div>
                      <span
                        className="h-3 w-12 rounded-md inline-block"
                        style={{ backgroundColor: preset.swatches[2] }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {[1, 2, 3].map((slot) => (
                        <div
                          key={slot}
                          className="rounded-md p-1.5 space-y-1 border border-black/5"
                          style={{ backgroundColor: preset.previewCardBg }}
                        >
                          <div className="h-5 rounded bg-stone-200/70" />
                          <div className="h-1.5 w-full rounded bg-stone-300/80" />
                          <div className="h-1.5 w-2/3 rounded" style={{ backgroundColor: preset.swatches[0] }} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-stone-900">{preset.name}</h3>
                    <p className="text-[11px] text-stone-500 leading-relaxed">{preset.subtitle}</p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5">
                      {preset.swatches.map((hex) => (
                        <span
                          key={hex}
                          title={hex}
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <span className="font-mono text-[10px] text-stone-500 ml-0.5">
                        {preset.swatches[0]}
                      </span>
                    </div>
                    <span className="text-stone-500 font-medium truncate max-w-[125px]">
                      {preset.fontLabel}
                    </span>
                  </div>
                </div>

                <div className="mt-3.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleApplyPreset(preset, true)}
                    className="flex-1 py-2 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleApplyPreset(preset, false)}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-[var(--ku-primary-soft)] text-[var(--ku-primary)] border border-[var(--ku-primary-soft-border)]'
                        : 'text-white hover:opacity-95'
                    }`}
                    style={isActive ? undefined : { background: 'var(--ku-gradient-primary)' }}
                  >
                    {isActive ? 'Applied' : 'Apply Theme'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Column: Interactive Color Wheel Studio & Live Controls */}
        <div className="xl:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--ku-primary)]" />
              <h3 className="text-sm font-bold text-stone-900">
                Color Wheel &amp; Code Studio
              </h3>
            </div>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-stone-900"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          {/* 5 Target Color Channels */}
          <div className="grid grid-cols-5 gap-1.5">
            {COLOR_CHANNELS.map((ch) => {
              const hexVal = (draft[ch.key] as string | undefined) || '#FFFFFF';
              const isSelected = selectedChannel === ch.key;
              return (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() => setSelectedChannel(ch.key)}
                  title={ch.hint}
                  className={`p-2 rounded-xl border text-center transition-all ${
                    isSelected
                      ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] ring-1 ring-[var(--ku-primary)]'
                      : 'border-stone-200 hover:border-stone-300 bg-white'
                  }`}
                >
                  <span
                    className="block h-5 w-5 rounded-full mx-auto border border-black/15 shadow-2xs"
                    style={{ backgroundColor: hexVal }}
                  />
                  <span className="block text-[10px] font-semibold text-stone-800 mt-1 truncate">
                    {ch.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Interactive Rotatable Canvas HSV Color Wheel */}
          <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4 flex flex-col items-center gap-4">
            <div className="w-full flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-700">
                Editing: <strong className="text-[var(--ku-primary)]">{COLOR_CHANNELS.find((c) => c.key === selectedChannel)?.label}</strong>
              </span>
              <span className="text-[11px] text-stone-500">
                Spin wheel or enter Hex/RGB/HSL
              </span>
            </div>

            <div className="relative h-[200px] w-[200px] select-none touch-none">
              <canvas
                ref={wheelCanvasRef}
                onPointerDown={(e) => {
                  draggingRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  pickColorFromPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!draggingRef.current) return;
                  pickColorFromPointer(e.clientX, e.clientY);
                }}
                onPointerUp={() => {
                  draggingRef.current = false;
                }}
                onPointerCancel={() => {
                  draggingRef.current = false;
                }}
                className="h-[200px] w-[200px] rounded-full cursor-crosshair shadow-inner ring-2 ring-white"
              />
              {/* Draggable Indicator Ring */}
              <span
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-5 w-5 rounded-full border-2 border-white shadow-md ring-1 ring-black/35"
                style={{
                  left: wheelHandlePos.left,
                  top: wheelHandlePos.top,
                  backgroundColor: currentChannelHex,
                }}
              />
            </div>

            {/* Brightness Slider */}
            <div className="w-full space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-stone-600">
                <span className="font-semibold">Brightness</span>
                <span className="font-mono tabular-nums">{Math.round(activeHsv.v * 100)}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                value={Math.round(activeHsv.v * 100)}
                aria-label="Color wheel brightness"
                onChange={(e) => handleBrightnessChange(Number(e.target.value))}
                className="w-full accent-[var(--ku-primary)] cursor-pointer"
              />
            </div>

            {/* Direct Hex / RGB / HSL Code Input */}
            <div className="w-full space-y-2">
              <label className="block text-[11px] font-semibold text-stone-700">
                Color Code (Hex, RGB, or HSL)
              </label>
              <div className="flex items-center gap-2">
                <span
                  className="h-9 w-9 rounded-lg border border-stone-300 shrink-0 shadow-2xs"
                  style={{ backgroundColor: currentChannelHex }}
                />
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => handleCodeInputChange(e.target.value)}
                  placeholder="#663CBC or rgb(102,60,188)"
                  className="flex-1 min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-mono uppercase text-stone-900 focus:outline-none focus:border-[var(--ku-primary)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(currentChannelHex).catch(() => {});
                      setCodeCopied(true);
                      setTimeout(() => setCodeCopied(false), 1500);
                    }
                  }}
                  title="Copy Hex Code"
                  className="h-9 px-2.5 rounded-lg border border-stone-300 bg-white text-stone-600 hover:text-stone-900"
                >
                  {codeCopied ? <Check className="h-3.5 w-3.5 text-[var(--ku-primary)]" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <p className="text-[10px] font-mono text-stone-500">
                Active: {currentChannelHex} · {currentRgbText} · Hue {Math.round(activeHsv.h)}°
              </p>

              {/* Quick Swatches */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => applyHexToChannel(hex)}
                    title={hex}
                    className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
                      currentChannelHex.toUpperCase() === hex
                        ? 'ring-2 ring-[var(--ku-primary)] border-white'
                        : 'border-stone-300'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Live Mini Storefront Preview + Dynamic OfferTopUp Gradient & Ramp */}
          <div
            className="rounded-xl border border-stone-200 p-3 space-y-2.5"
            style={{ backgroundColor: draft.canvasColor || '#F4F5F7' }}
          >
            <div
              className="rounded-lg px-3 py-2 flex items-center justify-between text-white"
              style={{ background: draftPalette.gradientPrimary }}
            >
              <span className="text-xs font-bold">
                OfferTopUp Dynamic Gradient Header
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/20 backdrop-blur">
                {draftPalette.primaryHex.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center gap-1 pt-0.5" title="Auto-generated 50–950 tint & gradient scale">
              {[
                draftPalette.shade50,
                draftPalette.shade100,
                draftPalette.shade200,
                draftPalette.shade300,
                draftPalette.shade400,
                draftPalette.shade500,
                draftPalette.shade600,
                draftPalette.shade700,
                draftPalette.shade800,
                draftPalette.shade900,
                draftPalette.shade950,
              ].map((hex, i) => (
                <span
                  key={`${hex}-${i}`}
                  title={hex}
                  className="h-3.5 flex-1 rounded-sm border border-black/10"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div
                className="rounded-lg p-2.5 border border-black/5 space-y-1"
                style={{
                  backgroundColor: draft.surfaceColor || '#FFFFFF',
                  borderBottom: `2px solid ${draftPalette.primaryHex}`,
                }}
              >
                <span
                  className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded"
                  style={{ backgroundColor: draftPalette.shade100, color: draftPalette.shade800 }}
                >
                  100% Pure
                </span>
                <p className="text-[11px] font-semibold text-stone-900">Sundarban Raw Honey</p>
                <p className="text-xs font-mono font-bold" style={{ color: draft.primaryColor }}>
                  ৳790 · MOQ 1
                </p>
              </div>
              <div
                className="rounded-lg p-2.5 border border-black/5 space-y-1"
                style={{
                  backgroundColor: draft.surfaceColor || '#FFFFFF',
                  borderBottom: `2px solid ${draftPalette.primaryHex}`,
                }}
              >
                <span
                  className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded text-stone-900"
                  style={{ backgroundColor: draft.accentColor }}
                >
                  Bulk Deal
                </span>
                <p className="text-[11px] font-semibold text-stone-900">Chuadanga Patali Gur</p>
                <p className="text-xs font-mono font-bold" style={{ color: draft.primaryColor }}>
                  ৳380 · Wholesale
                </p>
              </div>
            </div>
          </div>

          {/* Typography, Layout & Dark Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-stone-700 block">Typography</label>
              <select
                value={draft.typography}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    typography: e.target.value as ThemeSettings['typography'],
                  }))
                }
                className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs text-stone-800"
              >
                <option value="poppins-inter">Poppins &amp; Inter (Marketplace)</option>
                <option value="editorial">Fraunces &amp; Plus Jakarta</option>
                <option value="dm-sans-inter">DM Sans &amp; Noto Bengali</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-stone-700 flex items-center gap-1">
                <LayoutGrid className="h-3.5 w-3.5 text-stone-500" />
                Grid Density
              </label>
              <select
                value={draft.productCardDensity}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    productCardDensity: e.target.value as ThemeSettings['productCardDensity'],
                  }))
                }
                className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs text-stone-800"
              >
                <option value="compact">Dense Marketplace (4 Cols)</option>
                <option value="comfortable">Comfortable Grid (3 Cols)</option>
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer">
            <div className="flex items-center gap-2">
              {draft.darkMode ? (
                <Moon className="h-4 w-4 text-amber-500" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
              <span className="text-xs font-semibold text-stone-900">Default Dark Mode</span>
            </div>
            <input
              type="checkbox"
              checked={draft.darkMode}
              onChange={(e) => setDraft((prev) => ({ ...prev, darkMode: e.target.checked }))}
              className="h-4 w-4 accent-[var(--ku-primary)]"
            />
          </label>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveCustom()}
            className="w-full py-2.5 rounded-xl text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-opacity hover:opacity-95"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving Colors...' : 'Save Live Website Colors'}
          </button>

          <p className="text-[11px] text-stone-400 flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-[var(--ku-primary)]" />
            Updates CSS variables across the entire website immediately.
          </p>
        </div>
      </div>
    </div>
  );
};
