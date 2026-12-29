export type ThemeMode = 'dark' | 'light';

export type ThemePresetId =
  | 'versoborn'
  | 'emerald'
  | 'ocean'
  | 'amethyst'
  | 'amber'
  | 'rose'
  | 'custom';

export interface ThemePreset {
  id: Exclude<ThemePresetId, 'custom'>;
  label: string;
  accent: string;
  accentSoft: string;
  accentInk: string;
  primary: string;
  primaryHover: string;
  primaryDark: string;
}

export interface ThemePreferences {
  mode: ThemeMode;
  preset: ThemePresetId;
  customAccent: string;
}

const STORAGE_KEY = 'vb_theme_prefs_v1';

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'versoborn',
    label: 'VersoBorn',
    accent: '#f4c96b',
    accentSoft: '#ffe5a6',
    accentInk: '#8f5d08',
    primary: '#dc323c',
    primaryHover: '#ee444f',
    primaryDark: '#b91f2a',
  },
  {
    id: 'emerald',
    label: 'Esmeralda',
    accent: '#34d399',
    accentSoft: '#a7f3d0',
    accentInk: '#047857',
    primary: '#059669',
    primaryHover: '#10b981',
    primaryDark: '#047857',
  },
  {
    id: 'ocean',
    label: 'Océano',
    accent: '#38bdf8',
    accentSoft: '#bae6fd',
    accentInk: '#0369a1',
    primary: '#2563eb',
    primaryHover: '#3b82f6',
    primaryDark: '#1d4ed8',
  },
  {
    id: 'amethyst',
    label: 'Amatista',
    accent: '#c084fc',
    accentSoft: '#e9d5ff',
    accentInk: '#7e22ce',
    primary: '#7c3aed',
    primaryHover: '#8b5cf6',
    primaryDark: '#6d28d9',
  },
  {
    id: 'amber',
    label: 'Ámbar',
    accent: '#fb923c',
    accentSoft: '#fed7aa',
    accentInk: '#c2410c',
    primary: '#ea580c',
    primaryHover: '#f97316',
    primaryDark: '#c2410c',
  },
  {
    id: 'rose',
    label: 'Rosa',
    accent: '#f472b6',
    accentSoft: '#fbcfe8',
    accentInk: '#be185d',
    primary: '#db2777',
    primaryHover: '#ec4899',
    primaryDark: '#be185d',
  },
] as const;

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  mode: 'dark',
  preset: 'versoborn',
  customAccent: '#38bdf8',
};

function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  const ar = parseInt(a.slice(0, 2), 16);
  const ag = parseInt(a.slice(2, 4), 16);
  const ab = parseInt(a.slice(4, 6), 16);
  const br = parseInt(b.slice(0, 2), 16);
  const bg = parseInt(b.slice(2, 4), 16);
  const bb = parseInt(b.slice(4, 6), 16);
  const t = Math.max(0, Math.min(1, ratioB));
  const r = clampByte(ar * (1 - t) + br * t);
  const g = clampByte(ag * (1 - t) + bg * t);
  const bl = clampByte(ab * (1 - t) + bb * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

export function loadThemePreferences(): ThemePreferences {
  if (typeof window === 'undefined') return DEFAULT_THEME_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFS;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const mode: ThemeMode = parsed.mode === 'light' ? 'light' : 'dark';
    const validPresetIds = new Set<string>([...THEME_PRESETS.map((p) => p.id), 'custom']);
    const preset: ThemePresetId =
      typeof parsed.preset === 'string' && validPresetIds.has(parsed.preset)
        ? (parsed.preset as ThemePresetId)
        : 'versoborn';
    const customAccent =
      typeof parsed.customAccent === 'string' && isHexColor(parsed.customAccent)
        ? parsed.customAccent.toLowerCase()
        : DEFAULT_THEME_PREFS.customAccent;
    return { mode, preset, customAccent };
  } catch {
    return DEFAULT_THEME_PREFS;
  }
}

export function saveThemePreferences(prefs: ThemePreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function resolvePaletteTokens(prefs: ThemePreferences) {
  if (prefs.preset === 'custom' && isHexColor(prefs.customAccent)) {
    const base = prefs.customAccent.toLowerCase();
    return {
      accent: base,
      accentSoft: mixHex(base, '#ffffff', 0.42),
      accentInk: mixHex(base, '#0b1020', 0.45),
      primary: mixHex(base, '#090b14', 0.14),
      primaryHover: mixHex(base, '#ffffff', 0.12),
      primaryDark: mixHex(base, '#000000', 0.34),
    };
  }
  const found = THEME_PRESETS.find((p) => p.id === prefs.preset) ?? THEME_PRESETS[0];
  return {
    accent: found.accent,
    accentSoft: found.accentSoft,
    accentInk: found.accentInk,
    primary: found.primary,
    primaryHover: found.primaryHover,
    primaryDark: found.primaryDark,
  };
}

export function applyThemeToDocument(prefs: ThemePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const tokens = resolvePaletteTokens(prefs);

  root.dataset.vbMode = prefs.mode;
  root.dataset.vbPreset = prefs.preset;
  root.dataset.vbCustomAccent = prefs.preset === 'versoborn' ? '0' : '1';

  root.style.setProperty('--vb-accent', tokens.accent);
  root.style.setProperty('--vb-accent-soft', tokens.accentSoft);
  root.style.setProperty('--vb-accent-ink', tokens.accentInk);
  root.style.setProperty('--vb-primary', tokens.primary);
  root.style.setProperty('--vb-primary-hover', tokens.primaryHover);
  root.style.setProperty('--vb-primary-dark', tokens.primaryDark);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', prefs.mode === 'light' ? '#F6F2EA' : '#090B14');
  }
}
