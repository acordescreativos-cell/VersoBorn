import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, RotateCcw, Sun, X } from 'lucide-react';
import {
  DEFAULT_THEME_PREFS,
  THEME_PRESETS,
  type ThemeMode,
  type ThemePreferences,
  type ThemePresetId,
} from '../utils/theme';

interface ThemeCustomizerButtonProps {
  prefs: ThemePreferences;
  onChange: (next: ThemePreferences) => void;
}

export function ThemeCustomizerButton({ prefs, onChange }: ThemeCustomizerButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const setMode = (mode: ThemeMode) => {
    onChange({ ...prefs, mode });
  };

  const setPreset = (preset: ThemePresetId) => {
    onChange({ ...prefs, preset });
  };

  const setCustomAccent = (hex: string) => {
    onChange({ ...prefs, preset: 'custom', customAccent: hex.toLowerCase() });
  };

  const isCustomized =
    prefs.mode !== DEFAULT_THEME_PREFS.mode || prefs.preset !== DEFAULT_THEME_PREFS.preset;

  return (
    <div ref={containerRef} className="relative flex items-center">
      {open && (
        <div
          role="dialog"
          aria-label="Personalizar tema"
          className="vb-theme-panel fixed right-3 left-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] sm:left-auto sm:right-5 sm:bottom-[4.5rem] sm:w-[290px] z-[65] rounded-2xl p-4 shadow-2xl border backdrop-blur-xl flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Palette className="w-4 h-4 shrink-0" style={{ color: 'var(--vb-accent-ui)' }} />
              <span className="font-display text-sm font-bold truncate">Tema visual</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar selector de tema"
              className="vb-theme-close h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Dark / Light mode toggle */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold vb-theme-muted">Apariencia</span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Modo de pantalla">
              <button
                type="button"
                onClick={() => setMode('dark')}
                aria-pressed={prefs.mode === 'dark'}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  prefs.mode === 'dark' ? 'vb-theme-chip-active' : 'vb-theme-chip'
                }`}
              >
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span>Oscuro</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('light')}
                aria-pressed={prefs.mode === 'light'}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  prefs.mode === 'light' ? 'vb-theme-chip-active' : 'vb-theme-chip'
                }`}
              >
                <Sun className="w-3.5 h-3.5 shrink-0" />
                <span>Claro</span>
              </button>
            </div>
          </div>

          {/* Curated color palettes */}
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold vb-theme-muted">Paleta de colores</span>
            <div className="grid grid-cols-3 gap-2">
              {THEME_PRESETS.map((preset) => {
                const active = prefs.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPreset(preset.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      active ? 'vb-theme-chip-active' : 'vb-theme-chip'
                    }`}
                  >
                    <span className="relative flex items-center justify-center">
                      <span
                        className="w-5 h-5 rounded-full shadow-inner border border-black/15"
                        style={{
                          background: `linear-gradient(135deg, ${preset.accent} 0%, ${preset.primary} 100%)`,
                        }}
                      />
                      {active && (
                        <Check className="w-3 h-3 text-white absolute drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]" />
                      )}
                    </span>
                    <span className="text-[10px] font-semibold leading-none">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom color picker */}
          <div className="flex items-center justify-between gap-3 pt-2 vb-theme-divider border-t">
            <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
              <span
                className="relative h-8 w-8 rounded-lg border border-black/20 shadow-inner overflow-hidden shrink-0"
                style={{
                  backgroundColor:
                    prefs.preset === 'custom' ? prefs.customAccent : 'var(--vb-accent)',
                }}
              >
                <input
                  type="color"
                  value={prefs.customAccent}
                  onChange={(e) => setCustomAccent(e.target.value)}
                  aria-label="Elegir color personalizado"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="text-xs font-semibold truncate">Color a tu gusto</span>
                <span className="text-[10px] font-mono vb-theme-muted uppercase">
                  {prefs.preset === 'custom' ? prefs.customAccent : 'Personalizar'}
                </span>
              </span>
            </label>

            {isCustomized && (
              <button
                type="button"
                onClick={() => onChange(DEFAULT_THEME_PREFS)}
                className="min-h-[34px] px-2.5 rounded-lg vb-theme-chip border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                title="Volver al tema original"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restablecer</span>
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Personalizar tema y modo claro/oscuro"
        title="Personalizar tema"
        aria-expanded={open}
        className="vb-theme-fab h-11 w-11 rounded-full backdrop-blur-md shadow-lg shadow-black/40 border flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2"
      >
        <Palette className="w-5 h-5" />
      </button>
    </div>
  );
}
