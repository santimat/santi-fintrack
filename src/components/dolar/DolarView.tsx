"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpDown,
  ChevronRight,
  Clock,
  RefreshCw,
} from "lucide-react";
import { HorizontalCardCarousel } from "@/components/HorizontalCardCarousel";
import { PageHeader } from "@/components/PageHeader";
import { GlassButton, SegmentedControl } from "@/components/ui";
import type { DolarQuote } from "@/lib/dolar";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";

type RateSide = "venta" | "compra" | "promedio";

const FEATURED_CASAS = ["oficial", "bolsa", "tarjeta", "cripto"] as const;
const QUICK_USD_AMOUNTS = [50, 100, 500, 1000] as const;
const RATE_SIDE_OPTIONS: readonly { value: RateSide; label: string }[] = [
  { value: "compra", label: "Compra" },
  { value: "venta", label: "Venta" },
  { value: "promedio", label: "Prom." },
];

interface DolarViewProps {
  initialQuotes: DolarQuote[];
  totalUsdBalance: number;
  availableUsdBalance: number;
  reservedUsdBalance: number;
}

function formatUpdatedAt(iso: string): string {
  if (!iso) return "Sin fecha";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Sin fecha";

  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getDisplayName(quote: DolarQuote): string {
  if (quote.casa === "bolsa") return "MEP (Bolsa)";
  if (quote.casa === "contadoconliqui") return "CCL";
  if (quote.casa === "oficial") return "Dólar Oficial";
  if (quote.casa === "tarjeta") return "Dólar Tarjeta";
  if (quote.casa === "cripto") return "Dólar Cripto";
  return quote.nombre;
}

function getShortTag(casa: string): { label: string; tone: string } {
  if (casa === "oficial") return { label: "BNA", tone: "text-muted" };
  if (casa === "bolsa") return { label: "MEP", tone: "text-income" };
  if (casa === "tarjeta") return { label: "+30%", tone: "text-warning" };
  if (casa === "cripto") return { label: "USDT", tone: "text-muted" };
  return { label: "REF", tone: "text-muted" };
}

function getSideLabel(side: RateSide): string {
  if (side === "compra") return "Compra";
  if (side === "promedio") return "Promedio";
  return "Venta";
}

export function DolarView({
  initialQuotes,
  totalUsdBalance,
  availableUsdBalance,
  reservedUsdBalance,
}: DolarViewProps) {
  const [quotes, setQuotes] = useState<DolarQuote[]>(initialQuotes);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const [selectedCasa, setSelectedCasa] = useState<string>("blue");
  const [rateSide, setRateSide] = useState<RateSide>("venta");
  const [isReversed, setIsReversed] = useState(false);
  const [swapCount, setSwapCount] = useState(0);
  const usdCardRef = useRef<HTMLLabelElement>(null);
  const arsCardRef = useRef<HTMLLabelElement>(null);
  const prevRectsRef = useRef<{ usd: DOMRect; ars: DOMRect } | null>(null);
  const [usdInput, setUsdInput] = useState("100");
  const [arsInput, setArsInput] = useState(() => {
    const blue = initialQuotes.find((q) => q.casa === "blue");
    return blue ? formatArsFromNumber(100 * blue.venta) : "";
  });

  const blueQuote = useMemo(
    () => quotes.find((q) => q.casa === "blue") ?? null,
    [quotes]
  );

  const oficialQuote = useMemo(
    () => quotes.find((q) => q.casa === "oficial") ?? null,
    [quotes]
  );

  const otherQuotes = useMemo(
    () =>
      FEATURED_CASAS.map((casa) => quotes.find((q) => q.casa === casa)).filter(
        (q): q is DolarQuote => Boolean(q)
      ),
    [quotes]
  );

  const activeQuote = useMemo(
    () =>
      quotes.find((q) => q.casa === selectedCasa) ??
      blueQuote ??
      quotes[0] ??
      null,
    [quotes, selectedCasa, blueQuote]
  );

  const activeRate = useMemo(() => {
    if (!activeQuote) return 0;
    if (rateSide === "compra") return activeQuote.compra;
    if (rateSide === "promedio") {
      return (activeQuote.compra + activeQuote.venta) / 2;
    }
    return activeQuote.venta;
  }, [activeQuote, rateSide]);

  function recalculateFromUsd(rawUsd: string, rate: number) {
    const formatted = formatArsInput(rawUsd);
    setUsdInput(formatted);
    const num = Number(parseArsInput(formatted));
    if (num > 0 && rate > 0) {
      setArsInput(formatArsFromNumber(Math.round(num * rate * 100) / 100));
    } else {
      setArsInput("");
    }
  }

  function recalculateFromArs(rawArs: string, rate: number) {
    const formatted = formatArsInput(rawArs);
    setArsInput(formatted);
    const num = Number(parseArsInput(formatted));
    if (num > 0 && rate > 0) {
      setUsdInput(formatArsFromNumber(Math.round((num / rate) * 100) / 100));
    } else {
      setUsdInput("");
    }
  }

  function computeRateFor(quote: DolarQuote | null, side: RateSide): number {
    if (!quote) return 0;
    if (side === "compra") return quote.compra;
    if (side === "promedio") return (quote.compra + quote.venta) / 2;
    return quote.venta;
  }

  function handleSwapCards() {
    const usdEl = usdCardRef.current;
    const arsEl = arsCardRef.current;
    if (usdEl && arsEl) {
      prevRectsRef.current = {
        usd: usdEl.getBoundingClientRect(),
        ars: arsEl.getBoundingClientRect(),
      };
    }
    setIsReversed((prev) => !prev);
    setSwapCount((c) => c + 1);
  }

  useLayoutEffect(() => {
    const prev = prevRectsRef.current;
    const usdEl = usdCardRef.current;
    const arsEl = arsCardRef.current;
    if (!prev || !usdEl || !arsEl) return;
    prevRectsRef.current = null;

    const pairs: Array<[HTMLLabelElement, DOMRect]> = [
      [usdEl, prev.usd],
      [arsEl, prev.ars],
    ];

    const cleanups: Array<() => void> = [];

    for (const [el, prevRect] of pairs) {
      const nextRect = el.getBoundingClientRect();
      const dx = prevRect.left - nextRect.left;
      const dy = prevRect.top - nextRect.top;
      if (dx === 0 && dy === 0) continue;

      el.style.transition = "none";
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      // Force reflow so the browser registers the inverted starting position
      el.getBoundingClientRect();
      el.style.transition = "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "translate3d(0, 0, 0)";

      const reset = () => {
        el.style.transition = "";
        el.style.transform = "";
      };
      const timer = window.setTimeout(reset, 360);
      el.addEventListener("transitionend", reset, { once: true });
      cleanups.push(() => {
        window.clearTimeout(timer);
        el.removeEventListener("transitionend", reset);
        reset();
      });
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [isReversed]);

  function handleChangeSide(nextSide: RateSide) {
    setRateSide(nextSide);
    const nextRate = computeRateFor(activeQuote, nextSide);
    const numUsd = Number(parseArsInput(usdInput));
    if (numUsd > 0 && nextRate > 0) {
      setArsInput(
        formatArsFromNumber(Math.round(numUsd * nextRate * 100) / 100)
      );
    }
  }

  function handleSelectCasa(casa: string) {
    setSelectedCasa(casa);
    const nextQuote = quotes.find((q) => q.casa === casa) ?? null;
    const nextRate = computeRateFor(nextQuote, rateSide);
    const numUsd = Number(parseArsInput(usdInput));
    if (numUsd > 0 && nextRate > 0) {
      setArsInput(
        formatArsFromNumber(Math.round(numUsd * nextRate * 100) / 100)
      );
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch("/api/dolar", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("No se pudo actualizar la cotización.");
      }
      const payload = (await res.json()) as { quotes?: DolarQuote[] };
      if (payload.quotes && payload.quotes.length > 0) {
        setQuotes(payload.quotes);
        const updatedActive =
          payload.quotes.find((q) => q.casa === selectedCasa) ??
          payload.quotes.find((q) => q.casa === "blue") ??
          payload.quotes[0];
        const nextRate = computeRateFor(updatedActive ?? null, rateSide);
        const numUsd = Number(parseArsInput(usdInput));
        if (numUsd > 0 && nextRate > 0) {
          setArsInput(
            formatArsFromNumber(Math.round(numUsd * nextRate * 100) / 100)
          );
        }
      }
    } catch {
      setRefreshError("No pudimos actualizar desde DolarAPI. Probá de nuevo.");
    } finally {
      setRefreshing(false);
    }
  }

  const spreadArs =
    blueQuote && blueQuote.venta > 0
      ? blueQuote.venta - blueQuote.compra
      : null;
  const spreadPct =
    blueQuote && blueQuote.compra > 0 && spreadArs !== null
      ? (spreadArs / blueQuote.compra) * 100
      : null;

  const brechaOficialPct =
    blueQuote && oficialQuote && oficialQuote.venta > 0
      ? ((blueQuote.venta - oficialQuote.venta) / oficialQuote.venta) * 100
      : null;

  const currentUsdNumeric = Number(parseArsInput(usdInput));
  const updatedTimeLabel = blueQuote?.fechaActualizacion
    ? formatUpdatedAt(blueQuote.fechaActualizacion)
    : null;

  const glassPanelClass =
    "rounded-[24px] sm:rounded-[var(--radius-xl)] bg-glass-strong border border-glass-border backdrop-blur-[20px] backdrop-saturate-[160%] shadow-[var(--glass-shadow-md),0_0_0_1px_var(--glass-ring),inset_0_1.5px_0_var(--glass-inset)]";
  const glassWellClass =
    "rounded-[14px] sm:rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 shadow-[inset_0_1px_0_var(--glass-inset)]";

  return (
    <div className="space-y-3.5 sm:space-y-4">
      <PageHeader
        title="Dólar hoy"
        description={
          updatedTimeLabel
            ? `Actualizado ${updatedTimeLabel}${brechaOficialPct !== null ? ` · Brecha ${brechaOficialPct >= 0 ? "+" : ""}${brechaOficialPct.toFixed(1)}%` : ""}`
            : "Cotizaciones en vivo, conversor rápido y valuación de tu tenencia en USD."
        }
        action={
          <div className="flex items-center gap-2.5">
            {updatedTimeLabel ? (
              <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-glass-subtle border border-border text-[11px] font-semibold text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-income" />
                Actualizado {updatedTimeLabel}
              </span>
            ) : null}
            <GlassButton
              tone="glass"
              size="sm"
              loading={refreshing}
              onClick={handleRefresh}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              label={refreshing ? "Actualizando..." : "Actualizar"}
            />
          </div>
        }
      />

      {refreshError ? (
        <div className="px-4 py-2.5 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 text-brand-red text-xs font-medium flex items-center gap-2">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{refreshError}</span>
        </div>
      ) : null}

      {/* Hero Bento: Dólar Blue + Tenencia en USD */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-3.5 sm:gap-4">
        {/* Dólar Blue Hero Card */}
        <section
          aria-label="Cotización Dólar Blue"
          className={`${glassPanelClass} p-4 sm:p-5 flex flex-col justify-between gap-3.5 sm:gap-4`}
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-8 w-8 sm:h-9 sm:w-9 rounded-[11px] bg-income-soft text-income inline-flex items-center justify-center font-mono text-sm sm:text-base font-extrabold shrink-0">
                $
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] sm:text-[17px] font-bold tracking-[-0.02em] text-foreground truncate">
                    Dólar Blue
                  </h2>
                  {updatedTimeLabel ? (
                    <span className="sm:hidden inline-flex items-center gap-1 text-[10px] text-muted">
                      <Clock className="h-2.5 w-2.5" />
                      {updatedTimeLabel}
                    </span>
                  ) : null}
                </div>
                <p className="hidden sm:block text-[11px] text-muted truncate">
                  Referencia usada en suscripciones, deudas y resumen
                </p>
              </div>
            </div>

            {brechaOficialPct !== null ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-pill text-[10px] sm:text-[11px] font-bold text-foreground shrink-0 tabular-nums">
                Brecha {brechaOficialPct >= 0 ? "+" : ""}
                {brechaOficialPct.toFixed(1)}%
              </span>
            ) : null}
          </div>

          {!blueQuote ? (
            <div className="py-6 text-center space-y-1.5">
              <p className="text-sm font-semibold text-foreground">
                No pudimos cargar la cotización del Dólar Blue.
              </p>
              <p className="text-xs text-muted">
                Verificá tu conexión e intentá tocar &ldquo;Actualizar&rdquo;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className={`${glassWellClass} p-3 sm:p-4 min-w-0`}>
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
                  Compra
                </p>
                <p className="mt-1 sm:mt-1.5 font-mono text-2xl sm:text-[32px] font-extrabold tracking-[-0.03em] leading-none text-foreground tabular-nums truncate">
                  {formatCurrency(blueQuote.compra)}
                </p>
                <p className="mt-1.5 text-[10px] sm:text-[11px] text-muted">
                  Para valuar tus USD
                </p>
              </div>

              <div className="rounded-[14px] sm:rounded-[var(--radius-md)] border border-income/30 bg-income-soft/45 p-3 sm:p-4 min-w-0 shadow-[inset_0_1px_0_var(--glass-inset)]">
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-income">
                  Venta
                </p>
                <p className="mt-1 sm:mt-1.5 font-mono text-2xl sm:text-[32px] font-extrabold tracking-[-0.03em] leading-none text-income tabular-nums truncate">
                  {formatCurrency(blueQuote.venta)}
                </p>
                <p className="mt-1.5 text-[10px] sm:text-[11px] text-muted tabular-nums">
                  {spreadArs !== null && spreadPct !== null
                    ? `Spread ${formatCurrency(spreadArs)} (+${spreadPct.toFixed(1)}%)`
                    : "Si comprás dólares"}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Tu tenencia en dólares */}
        {blueQuote ? (
          <Link
            href="/"
            className={`${glassPanelClass} group p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-[transform,translate,scale,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[var(--glass-shadow-lg),0_0_0_1px_var(--glass-ring-hover),inset_0_1.5px_0_var(--glass-inset-strong)]`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
                Tu tenencia en dólares
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pill text-[10px] font-bold text-muted">
                Al Blue compra
                <ChevronRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>

            <div>
              <p className="font-mono text-[26px] sm:text-[34px] font-extrabold tracking-[-0.03em] leading-none text-foreground tabular-nums">
                {formatUsd(totalUsdBalance)}
              </p>
              <p className="mt-1.5 font-mono text-xs sm:text-sm font-bold text-income tabular-nums">
                ≈ {formatCurrency(Math.round(totalUsdBalance * blueQuote.compra))}{" "}
                ARS
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
              <div className={`${glassWellClass} px-3 py-2.5`}>
                <p className="text-[10px] font-bold uppercase text-muted">
                  Libre
                </p>
                <p className="mt-0.5 font-mono text-sm sm:text-[15px] font-bold text-foreground tabular-nums">
                  {formatUsd(availableUsdBalance)}
                </p>
              </div>
              <div className={`${glassWellClass} px-3 py-2.5`}>
                <p className="text-[10px] font-bold uppercase text-muted">
                  Reservado
                </p>
                <p className="mt-0.5 font-mono text-sm sm:text-[15px] font-bold text-income tabular-nums">
                  {formatUsd(reservedUsdBalance)}
                </p>
              </div>
            </div>
          </Link>
        ) : null}
      </div>

      {/* Otras cotizaciones (carrusel en una sola fila) */}
      {otherQuotes.length > 0 ? (
        <section aria-label="Otras cotizaciones">
          <HorizontalCardCarousel
            variant="compact"
            ariaLabel="Otras cotizaciones del dólar"
          >
            {otherQuotes.map((q) => {
              const selected = activeQuote?.casa === q.casa;
              const tag = getShortTag(q.casa);
              return (
                <button
                  key={q.casa}
                  type="button"
                  onClick={() => handleSelectCasa(q.casa)}
                  className={`w-full text-left rounded-[16px] sm:rounded-[18px] p-3 sm:p-3.5 border backdrop-blur-[16px] backdrop-saturate-[160%] transition-all duration-200 cursor-pointer flex flex-col gap-2 ${
                    selected
                      ? "bg-foreground text-background border-transparent shadow-[0_3px_10px_rgba(74,62,54,0.12),inset_0_1px_0_rgba(255,255,255,0.2)]"
                      : "bg-glass-strong text-foreground border-glass-border shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] hover:-translate-y-0.5 hover:bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold truncate">
                      {getDisplayName(q)}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold shrink-0 ${
                        selected ? "text-background/70" : tag.tone
                      }`}
                    >
                      {tag.label}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <div>
                      <p
                        className={`text-[10px] ${
                          selected ? "text-background/65" : "text-muted"
                        }`}
                      >
                        Compra
                      </p>
                      <p className="font-mono text-sm sm:text-[15px] font-bold">
                        {formatCurrency(q.compra)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p
                        className={`text-[10px] ${
                          selected ? "text-background/65" : "text-muted"
                        }`}
                      >
                        Venta
                      </p>
                      <p
                        className={`font-mono text-sm sm:text-[15px] font-bold ${
                          selected ? "text-background" : "text-income"
                        }`}
                      >
                        {formatCurrency(q.venta)}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </HorizontalCardCarousel>
        </section>
      ) : null}

      {/* Conversor rápido */}
      {activeQuote ? (
        <section
          aria-label="Conversor rápido"
          className={`${glassPanelClass} p-4 sm:p-5 space-y-3.5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Conversor · {getDisplayName(activeQuote)}
              </h2>
              <p className="text-[11px] text-muted mt-0.5 tabular-nums">
                1 USD = {formatCurrency(activeRate)} ARS ({getSideLabel(rateSide)})
              </p>
            </div>

            <SegmentedControl
              size="xs"
              ariaLabel="Tipo de cotización"
              value={rateSide}
              onChange={handleChangeSide}
              options={RATE_SIDE_OPTIONS}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-2 md:gap-3">
            {/* Input USD */}
            <label
              ref={usdCardRef}
              htmlFor="conv-usd"
              className={`${
                isReversed ? "order-3" : "order-1"
              } rounded-[14px] sm:rounded-[var(--radius-md)] bg-surface border border-border px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-text focus-within:ring-2 focus-within:ring-brand-red/35 focus-within:border-brand-red transition-[border-color,box-shadow]`}
            >
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] font-bold uppercase text-muted">
                  Dólares (USD)
                </span>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-sm font-bold text-muted">
                    US$
                  </span>
                  <input
                    id="conv-usd"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={usdInput}
                    onChange={(e) =>
                      recalculateFromUsd(e.target.value, activeRate)
                    }
                    placeholder="0"
                    className="w-full bg-transparent font-mono text-xl sm:text-[22px] font-extrabold text-foreground tabular-nums focus:outline-none"
                  />
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-pill font-mono text-[11px] font-bold text-foreground shrink-0">
                USD
              </span>
            </label>

            {/* Swap button */}
            <div className="order-2 flex justify-center -my-3 md:my-0 z-10">
              <button
                type="button"
                onClick={handleSwapCards}
                aria-label="Intercambiar dólares y pesos"
                title="Intercambiar USD y ARS"
                className="h-8 w-8 rounded-full bg-foreground text-background inline-flex items-center justify-center shadow-[0_2px_8px_rgba(74,62,54,0.12)] cursor-pointer hover:scale-105 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40"
              >
                <ArrowUpDown
                  className="h-3.5 w-3.5 transition-transform duration-300 ease-out"
                  strokeWidth={2.2}
                  style={{ transform: `rotate(${swapCount * 180}deg)` }}
                />
              </button>
            </div>

            {/* Input ARS */}
            <label
              ref={arsCardRef}
              htmlFor="conv-ars"
              className={`${
                isReversed ? "order-1" : "order-3"
              } ${glassWellClass} px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-text focus-within:ring-2 focus-within:ring-brand-red/35 focus-within:border-brand-red transition-[border-color,box-shadow]`}
            >
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] font-bold uppercase text-muted">
                  Pesos argentinos (ARS)
                </span>
                <div className="mt-0.5 flex items-baseline gap-1">
                  <span className="font-mono text-sm font-bold text-income">
                    $
                  </span>
                  <input
                    id="conv-ars"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={arsInput}
                    onChange={(e) =>
                      recalculateFromArs(e.target.value, activeRate)
                    }
                    placeholder="0"
                    className="w-full bg-transparent font-mono text-xl sm:text-[22px] font-extrabold text-income tabular-nums focus:outline-none"
                  />
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-pill font-mono text-[11px] font-bold text-foreground shrink-0">
                ARS
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_USD_AMOUNTS.map((preset) => {
                const isActive = currentUsdNumeric === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      recalculateFromUsd(String(preset), activeRate)
                    }
                    className={`h-[26px] px-2.5 rounded-full border font-mono text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                      isActive
                        ? "bg-foreground text-background border-foreground"
                        : "bg-surface text-muted border-border hover:text-foreground hover:border-foreground/30"
                    }`}
                  >
                    US$ {preset.toLocaleString("es-AR")}
                  </button>
                );
              })}
            </div>

            {blueQuote && activeQuote.casa !== "blue" ? (
              <button
                type="button"
                onClick={() => handleSelectCasa("blue")}
                className="text-[11px] font-semibold text-muted hover:text-foreground cursor-pointer transition-colors"
              >
                Volver a Dólar Blue
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
