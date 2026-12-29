"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeftRight,
  ChevronRight,
  Clock,
  DollarSign,
  PieChart,
  RefreshCw,
} from "lucide-react";
import type { DolarQuote } from "@/lib/dolar";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";

type RateSide = "venta" | "compra" | "promedio";

const FEATURED_CASAS = ["oficial", "bolsa", "cripto", "tarjeta"] as const;
const QUICK_USD_AMOUNTS = [50, 100, 200, 500, 1000] as const;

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
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getDisplayName(quote: DolarQuote): string {
  if (quote.casa === "bolsa") return "MEP (Bolsa)";
  if (quote.casa === "contadoconliqui") return "CCL";
  return quote.nombre;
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
      quotes.find((q) => q.casa === selectedCasa) ?? blueQuote ?? quotes[0] ?? null,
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

  function handleChangeSide(nextSide: RateSide) {
    setRateSide(nextSide);
    const nextRate = computeRateFor(activeQuote, nextSide);
    const numUsd = Number(parseArsInput(usdInput));
    if (numUsd > 0 && nextRate > 0) {
      setArsInput(formatArsFromNumber(Math.round(numUsd * nextRate * 100) / 100));
    }
  }

  function handleSelectCasa(casa: string) {
    setSelectedCasa(casa);
    const nextQuote = quotes.find((q) => q.casa === casa) ?? null;
    const nextRate = computeRateFor(nextQuote, rateSide);
    const numUsd = Number(parseArsInput(usdInput));
    if (numUsd > 0 && nextRate > 0) {
      setArsInput(formatArsFromNumber(Math.round(numUsd * nextRate * 100) / 100));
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

  return (
    <div className="space-y-5">
      {/* Sección 1: Card principal Dólar Blue */}
      <section
        aria-label="Cotización Dólar Blue"
        className="rounded-2xl bg-surface border border-border overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-border/80 flex items-center justify-between gap-2 bg-background/40">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-income shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
              Dólar Blue
            </span>
            {blueQuote?.fechaActualizacion ? (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-muted">
                <Clock className="h-3 w-3" />
                {formatUpdatedAt(blueQuote.fechaActualizacion)}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="h-8 px-3 rounded-lg bg-pill text-xs font-semibold text-foreground inline-flex items-center gap-1.5 hover:bg-border transition-colors disabled:opacity-60 cursor-pointer shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>{refreshing ? "Actualizando..." : "Actualizar"}</span>
          </button>
        </div>

        {refreshError ? (
          <div className="px-4 sm:px-5 py-2.5 bg-brand-red-soft text-brand-red text-xs flex items-center gap-2 border-b border-brand-red/20">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{refreshError}</span>
          </div>
        ) : null}

        {!blueQuote ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-sm font-medium text-foreground">
              No pudimos cargar la cotización del Dólar Blue.
            </p>
            <p className="text-xs text-muted">
              Verificá tu conexión e intentá tocar &ldquo;Actualizar&rdquo;.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 divide-x divide-border/80">
              {/* Compra */}
              <div className="p-4 sm:p-6 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-muted">
                    Compra
                  </span>
                  <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-pill text-foreground shrink-0">
                    <DollarSign className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight tabular-nums text-foreground truncate">
                  {formatCurrency(blueQuote.compra)}
                </p>
                <p className="mt-1 text-[11px] sm:text-xs text-muted">
                  Si vendés dólares
                </p>
              </div>

              {/* Venta */}
              <div className="p-4 sm:p-6 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-muted">
                    Venta
                  </span>
                  <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-income-soft text-income shrink-0">
                    <DollarSign className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight tabular-nums text-income truncate">
                  {formatCurrency(blueQuote.venta)}
                </p>
                <p className="mt-1 text-[11px] sm:text-xs text-muted">
                  Si comprás dólares
                </p>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-2.5 border-t border-border/80 bg-background/50 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-muted">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                {spreadArs !== null && spreadPct !== null ? (
                  <span>
                    Spread:{" "}
                    <span className="font-semibold text-foreground">
                      {formatCurrency(spreadArs)} ({spreadPct.toFixed(1)}%)
                    </span>
                  </span>
                ) : null}
                {brechaOficialPct !== null ? (
                  <span>
                    Brecha vs Oficial:{" "}
                    <span className="font-semibold text-foreground">
                      {brechaOficialPct >= 0 ? "+" : ""}
                      {brechaOficialPct.toFixed(1)}%
                    </span>
                  </span>
                ) : null}
              </div>

              <span className="sm:hidden inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {formatUpdatedAt(blueQuote.fechaActualizacion)}
              </span>
            </div>
          </>
        )}
      </section>

      {/* Sección 2: Conversor rápido ARS <-> USD */}
      {activeQuote ? (
        <section
          aria-label="Conversor rápido"
          className="rounded-2xl bg-surface border border-border p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-muted" />
              <h2 className="text-sm font-semibold text-foreground">
                Conversor · {getDisplayName(activeQuote)}
              </h2>
            </div>

            <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold">
              {(
                [
                  { id: "venta", label: "Venta" },
                  { id: "compra", label: "Compra" },
                  { id: "promedio", label: "Prom." },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleChangeSide(option.id)}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    rateSide === option.id
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Input USD */}
            <div className="space-y-1.5">
              <label
                htmlFor="conv-usd"
                className="block text-xs font-medium text-muted"
              >
                Dólares (USD)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">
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
                  className="w-full h-11 pl-12 pr-3.5 rounded-xl bg-background border border-border text-sm font-semibold tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              </div>
            </div>

            {/* Input ARS */}
            <div className="space-y-1.5">
              <label
                htmlFor="conv-ars"
                className="block text-xs font-medium text-muted"
              >
                Pesos argentinos (ARS)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">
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
                  className="w-full h-11 pl-8 pr-3.5 rounded-xl bg-background border border-border text-sm font-semibold tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              </div>
            </div>
          </div>

          {/* Atajos rápidos en USD */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_USD_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    recalculateFromUsd(String(preset), activeRate)
                  }
                  className="px-2.5 py-1 rounded-full bg-pill text-xs font-medium text-foreground hover:bg-border transition-colors cursor-pointer tabular-nums"
                >
                  US$ {preset}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-muted tabular-nums">
              1 USD = {formatCurrency(activeRate)}
            </span>
          </div>
        </section>
      ) : null}

      {/* Sección 3: Tus dólares totales en Billeteras y Reservas (si > 0) */}
      {totalUsdBalance > 0 && blueQuote ? (
        <Link
          href="/"
          className="group rounded-2xl bg-surface border border-border p-4 sm:p-5 flex items-center justify-between gap-3 hover:border-foreground/30 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-income-soft text-income shrink-0">
              <PieChart className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">
                Tus dólares totales
              </p>
              <p className="text-base sm:text-lg font-bold tabular-nums text-foreground truncate">
                {formatUsd(totalUsdBalance)}{" "}
                <span className="text-xs sm:text-sm font-semibold text-income">
                  ≈ {formatCurrency(Math.round(totalUsdBalance * blueQuote.compra))}
                </span>
              </p>
              <p className="text-[11px] text-muted tabular-nums">
                Libre {formatUsd(availableUsdBalance)} · Reservado{" "}
                {formatUsd(reservedUsdBalance)} · Blue compra (
                {formatCurrency(blueQuote.compra)})
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
        </Link>
      ) : null}

      {/* Sección 4: Otras cotizaciones de referencia */}
      {otherQuotes.length > 0 ? (
        <section aria-label="Otras cotizaciones" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              Otras referencias
            </h2>
            <span className="text-xs text-muted">
              Tocá una para usarla en el conversor
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[...(blueQuote ? [blueQuote] : []), ...otherQuotes].map((q) => {
              const selected = activeQuote?.casa === q.casa;
              return (
                <button
                  key={q.casa}
                  type="button"
                  onClick={() => handleSelectCasa(q.casa)}
                  className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
                    selected
                      ? "bg-foreground text-background border-foreground shadow-xs"
                      : "bg-surface text-foreground border-border hover:border-foreground/30"
                  }`}
                >
                  <p className="text-xs font-semibold truncate">
                    {getDisplayName(q)}
                  </p>
                  <div className="mt-2.5 space-y-1 tabular-nums">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={
                          selected ? "text-background/70" : "text-muted"
                        }
                      >
                        Compra
                      </span>
                      <span className="font-medium">
                        {formatCurrency(q.compra)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={
                          selected ? "text-background/70" : "text-muted"
                        }
                      >
                        Venta
                      </span>
                      <span
                        className={`font-bold ${
                          selected ? "text-background" : "text-income"
                        }`}
                      >
                        {formatCurrency(q.venta)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
