"use client";

import { useCallback, useRef, useState } from "react";
import { Pipette } from "lucide-react";
import { BUDGET_TAG_COLORS, normalizeHexColor } from "@/lib/constants";

interface Hsv {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number) =>
    clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function hexToHsv(hex: string): Hsv {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / d) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / d + 2);
    } else {
      h = 60 * ((rn - gn) / d + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;

  return { h, s, v };
}

function hsvToHex(h: number, s: number, v: number): string {
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const hn = ((h % 360) + 360) % 360;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;

  let r = 0;
  let g = 0;
  let b = 0;

  if (hn < 60) {
    r = c;
    g = x;
  } else if (hn < 120) {
    r = x;
    g = c;
  } else if (hn < 180) {
    g = c;
    b = x;
  } else if (hn < 240) {
    g = x;
    b = c;
  } else if (hn < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function getContrastIconColor(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#141211" : "#FFFFFF";
}

const PRESET_HEX_SET = new Set<string>(
  BUDGET_TAG_COLORS.map((c) => c.hex.toUpperCase())
);

interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  label?: string;
}

export function ColorPicker({
  value,
  onChange,
  label = "Color",
}: ColorPickerProps) {
  const normalizedValue = normalizeHexColor(value, BUDGET_TAG_COLORS[5].hex);
  const isCustomColor = !PRESET_HEX_SET.has(normalizedValue);

  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(normalizedValue));
  const [hexDraft, setHexDraft] = useState<string | null>(null);

  const svAreaRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);

  const applyHsv = useCallback(
    (next: Hsv) => {
      setHsv(next);
      setHexDraft(null);
      onChange(hsvToHex(next.h, next.s, next.v));
    },
    [onChange]
  );

  const updateSvFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const rect = svAreaRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
      const v = clamp(100 - ((clientY - rect.top) / rect.height) * 100, 0, 100);
      applyHsv({ h: hsv.h, s, v });
    },
    [hsv.h, applyHsv]
  );

  const updateHueFromClient = useCallback(
    (clientX: number) => {
      const rect = hueBarRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      const h = clamp(((clientX - rect.left) / rect.width) * 360, 0, 360);
      applyHsv({ h, s: hsv.s, v: hsv.v });
    },
    [hsv.s, hsv.v, applyHsv]
  );

  function handleSelectPreset(hex: string) {
    const normalized = hex.toUpperCase();
    setHsv(hexToHsv(normalized));
    setHexDraft(null);
    setOpen(false);
    onChange(normalized);
  }

  function handleToggleCustom() {
    if (!open) {
      setHsv(hexToHsv(normalizedValue));
      setHexDraft(null);
    }
    setOpen((prev) => !prev);
  }

  function handleHexInputChange(raw: string) {
    const cleaned = raw.replace(/[^#0-9A-Fa-f]/g, "").slice(0, 7);
    setHexDraft(cleaned);

    const candidate = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
    if (/^#[0-9A-Fa-f]{6}$/.test(candidate)) {
      const normalized = candidate.toUpperCase();
      setHsv(hexToHsv(normalized));
      onChange(normalized);
    }
  }

  function handleSvPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSvFromClient(e.clientX, e.clientY);
  }

  function handleSvPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateSvFromClient(e.clientX, e.clientY);
  }

  function handleHuePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateHueFromClient(e.clientX);
  }

  function handleHuePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateHueFromClient(e.clientX);
  }

  function handleHueKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 15 : 5;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      applyHsv({ ...hsv, h: (hsv.h + step) % 360 });
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      applyHsv({ ...hsv, h: (hsv.h - step + 360) % 360 });
    }
  }

  const pureHueCss = `hsl(${Math.round(hsv.h)}, 100%, 50%)`;

  return (
    <div className="space-y-2">
      <span className="block text-xs font-medium text-foreground">{label}</span>

      <div className="flex flex-wrap items-center gap-2">
        {BUDGET_TAG_COLORS.map((c) => {
          const selected = normalizedValue === c.hex.toUpperCase();
          return (
            <button
              key={c.hex}
              type="button"
              onClick={() => handleSelectPreset(c.hex)}
              aria-label={c.label}
              aria-pressed={selected}
              className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                selected
                  ? "ring-2 ring-offset-2 ring-offset-surface ring-foreground scale-110"
                  : "hover:scale-105"
              }`}
              style={{ backgroundColor: c.hex }}
            />
          );
        })}

        <button
          type="button"
          onClick={handleToggleCustom}
          aria-label="Elegir color personalizado"
          aria-expanded={open}
          aria-pressed={isCustomColor}
          title="Color personalizado"
          className={`relative h-7 w-7 rounded-full inline-flex items-center justify-center transition-transform cursor-pointer ${
            isCustomColor
              ? "ring-2 ring-offset-2 ring-offset-surface ring-foreground scale-110"
              : open
                ? "ring-2 ring-offset-2 ring-offset-surface ring-foreground/60 scale-105"
                : "hover:scale-105"
          }`}
          style={{
            background: isCustomColor
              ? normalizedValue
              : "conic-gradient(from 0deg, #E11D48, #F59E0B, #10B981, #0EA5E9, #8B5CF6, #E11D48)",
          }}
        >
          {isCustomColor ? (
            <Pipette
              className="h-3.5 w-3.5"
              style={{ color: getContrastIconColor(normalizedValue) }}
            />
          ) : (
            <span className="h-[22px] w-[22px] rounded-full bg-surface inline-flex items-center justify-center">
              <Pipette className="h-3 w-3 text-foreground" />
            </span>
          )}
        </button>
      </div>

      {open ? (
        <div
          role="dialog"
          aria-label="Selector de color libre"
          className="animate-grow-up rounded-[var(--radius-md)] bg-glass-subtle backdrop-blur-xl border border-border p-3.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] space-y-3"
        >
          {/* Área de saturación y brillo */}
          <div
            ref={svAreaRef}
            onTouchStart={(e) => e.stopPropagation()}
            onPointerDown={handleSvPointerDown}
            onPointerMove={handleSvPointerMove}
            className="relative h-36 w-full rounded-xl overflow-hidden border border-border/60 touch-none select-none cursor-crosshair"
            style={{ backgroundColor: pureHueCss }}
          >
            <div
              className="absolute inset-0"
              style={{
                background: "linear-gradient(to right, #FFFFFF, transparent)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background: "linear-gradient(to top, #000000, transparent)",
              }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
              style={{
                left: `${hsv.s}%`,
                top: `${100 - hsv.v}%`,
                backgroundColor: normalizedValue,
              }}
            />
          </div>

          {/* Barra de matiz (Hue) */}
          <div
            ref={hueBarRef}
            role="slider"
            tabIndex={0}
            aria-label="Matiz"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(hsv.h)}
            onTouchStart={(e) => e.stopPropagation()}
            onPointerDown={handleHuePointerDown}
            onPointerMove={handleHuePointerMove}
            onKeyDown={handleHueKeyDown}
            className="relative h-3.5 w-full rounded-full touch-none select-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-red/40"
            style={{
              background:
                "linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
              style={{
                left: `${(hsv.h / 360) * 100}%`,
                backgroundColor: pureHueCss,
              }}
            />
          </div>

          {/* Vista previa, código HEX editable y cierre */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-8 w-8 rounded-lg border border-border shrink-0"
                style={{ backgroundColor: normalizedValue }}
              />
              <input
                type="text"
                inputMode="text"
                spellCheck={false}
                aria-label="Código hexadecimal del color"
                value={hexDraft ?? normalizedValue}
                onChange={(e) => handleHexInputChange(e.target.value)}
                onBlur={() => setHexDraft(null)}
                placeholder="#2E2A28"
                className="h-8 w-24 px-2.5 rounded-[var(--radius-sm)] bg-glass-strong border border-border text-xs font-mono uppercase text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
              />
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-8 px-3 rounded-[var(--radius-sm)] bg-pill text-xs font-semibold text-foreground hover:bg-border transition-colors cursor-pointer"
            >
              Listo
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
