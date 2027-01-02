"use client";

import { useActionState, useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  FileText,
  PiggyBank,
  RefreshCw,
  Tag,
} from "lucide-react";
import {
  createTransaction,
  type TransactionActionState,
} from "@/app/transacciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { DatePicker } from "@/components/DatePicker";
import { WalletIcon } from "@/components/WalletIcon";
import { FilterPill, GlassButton, GlassSelectRow } from "@/components/ui";
import type { DolarBlueQuote } from "@/lib/dolar";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import { getTodayArgentinaTime } from "@/lib/transactions";
import {
  computeReserveLimitMetrics,
  makePositionKey,
  type Currency,
  type ReserveWithBalances,
  type WalletWithBalances,
} from "@/lib/wallets";

export type ReserveActionMode = "reserve" | "release" | "exchange" | "spend";

const INITIAL_STATE: TransactionActionState = {
  status: "idle",
  message: null,
};

interface ReserveActionModalProps {
  open: boolean;
  mode: ReserveActionMode;
  reserve: ReserveWithBalances;
  wallets: WalletWithBalances[];
  positionsByKey: Map<string, { ars: number; usd: number }>;
  existingExpenseCategories: string[];
  defaultDate: string;
  dolarBlue: DolarBlueQuote | null;
  /** Permite elegir a qué reserva se aparta dinero cuando se abre desde el listado */
  reserves?: ReserveWithBalances[];
  onClose: () => void;
}

function fmtMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

function parseNum(formatted: string): number {
  const n = Number(parseArsInput(formatted));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function formatRatePreview(n: number): string {
  return formatArsFromNumber(Math.round(n * 100) / 100);
}

interface WalletPickerListProps {
  options: Array<{
    id: string;
    name: string;
    color: string;
    kind: WalletWithBalances["kind"];
    meta: string;
  }>;
  selectedId: string;
  onSelect: (id: string) => void;
}

function WalletPickerList({
  options,
  selectedId,
  onSelect,
}: WalletPickerListProps) {
  return (
    <div
      role="listbox"
      onTouchStart={(e) => e.stopPropagation()}
      className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover backdrop-blur-xl border border-glass-border p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-48 overflow-y-auto overscroll-y-contain space-y-0.5"
    >
      {options.map((opt) => {
        const selected = opt.id === selectedId;
        return (
          <button
            key={opt.id}
            type="button"
            role="option"
            aria-selected={selected}
            onClick={() => onSelect(opt.id)}
            className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[10px] text-left transition-colors cursor-pointer ${
              selected
                ? "bg-foreground text-background"
                : "text-foreground hover:bg-pill"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                  selected ? "ring-1 ring-background/30" : ""
                }`}
                style={{ backgroundColor: opt.color, color: "#FFFBF7" }}
              >
                <WalletIcon kind={opt.kind} name={opt.name} className="h-3 w-3 shrink-0" />
              </span>
              <span className="text-xs font-semibold truncate">{opt.name}</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span
                className={`font-mono text-[11px] font-semibold tabular-nums ${
                  selected ? "text-background/75" : "text-muted"
                }`}
              >
                {opt.meta}
              </span>
              {selected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ReserveActionModal({
  open,
  mode,
  reserve: initialReserve,
  wallets,
  positionsByKey,
  existingExpenseCategories,
  defaultDate,
  dolarBlue,
  reserves,
  onClose,
}: ReserveActionModalProps) {
  const formId = useId();
  const [state, formAction, isPending] = useActionState(
    createTransaction,
    INITIAL_STATE
  );

  const [selectedReserveId, setSelectedReserveId] = useState(initialReserve.id);
  const reserve = useMemo(() => {
    if (reserves && reserves.length > 0) {
      return reserves.find((r) => r.id === selectedReserveId) ?? initialReserve;
    }
    return initialReserve;
  }, [reserves, selectedReserveId, initialReserve]);

  const activeWallets = useMemo(
    () => wallets.filter((w) => !w.archived),
    [wallets]
  );

  const firstFundedPosition = reserve.positions[0] ?? null;
  const fallbackWalletId =
    reserve.default_wallet_id ??
    firstFundedPosition?.walletId ??
    activeWallets[0]?.id ??
    "";

  const initialCurrency: Currency =
    mode === "reserve"
      ? reserve.monthly_currency
      : mode === "exchange"
        ? "ARS"
        : firstFundedPosition &&
            firstFundedPosition.ars <= 0 &&
            firstFundedPosition.usd > 0
          ? "USD"
          : "ARS";

  const [currency, setCurrency] = useState<Currency>(initialCurrency);
  const [amountInput, setAmountInput] = useState(() => {
    if (mode === "reserve" && reserve.monthly_amount) {
      return formatArsFromNumber(reserve.monthly_amount);
    }
    return "";
  });

  // Exchange state
  const [exchangeDir, setExchangeDir] = useState<"buy_usd" | "sell_usd">(
    "buy_usd"
  );
  const [rateInput, setRateInput] = useState(() => {
    if (dolarBlue && dolarBlue.venta > 0) {
      return formatRatePreview(dolarBlue.venta);
    }
    return "";
  });
  const [toAmountInput, setToAmountInput] = useState("");

  // Wallets
  const [fromWalletId, setFromWalletId] = useState(() => {
    if (mode === "reserve") return fallbackWalletId;
    return firstFundedPosition?.walletId ?? fallbackWalletId;
  });
  const [toWalletId, setToWalletId] = useState(() => {
    if (mode === "release") {
      return firstFundedPosition?.walletId ?? fallbackWalletId;
    }
    return fallbackWalletId;
  });

  // Common metadata
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState(() => getTodayArgentinaTime());
  const [note, setNote] = useState("");
  const [concept, setConcept] = useState("");
  const [category, setCategory] = useState(
    existingExpenseCategories[0] ?? ""
  );
  const [customCategoryOpen, setCustomCategoryOpen] = useState(false);
  const [customCategoryDraft, setCustomCategoryDraft] = useState("");

  // Inline selector dropdowns
  const [openPicker, setOpenPicker] = useState<
    "from" | "to" | "reserve" | null
  >(null);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const walletsById = useMemo(
    () => new Map(wallets.map((w) => [w.id, w])),
    [wallets]
  );

  const fromWallet = walletsById.get(fromWalletId) ?? activeWallets[0] ?? null;
  const toWallet = walletsById.get(toWalletId) ?? activeWallets[0] ?? null;

  const getPositionBalance = (walletId: string, cur: Currency): number => {
    const pos = positionsByKey.get(makePositionKey(walletId, reserve.id));
    if (!pos) return 0;
    return cur === "USD" ? Math.max(0, pos.usd) : Math.max(0, pos.ars);
  };

  const getWalletFreeBalance = (
    w: WalletWithBalances | null,
    cur: Currency
  ): number => {
    if (!w) return 0;
    return cur === "USD" ? w.availableUsd : w.availableArs;
  };

  const effectiveCurrency: Currency =
    mode === "exchange" ? (exchangeDir === "buy_usd" ? "ARS" : "USD") : currency;
  const exchangeTargetCurrency: Currency =
    exchangeDir === "buy_usd" ? "USD" : "ARS";

  const amountNum = parseNum(amountInput);
  const rateNum = parseNum(rateInput);
  const toAmountNum = parseNum(toAmountInput);

  // Sync exchange values cleanly
  function handleExchangeAmountChange(raw: string) {
    const formatted = formatArsInput(raw);
    setAmountInput(formatted);
    const n = parseNum(formatted);
    if (n > 0 && rateNum > 0) {
      const target =
        exchangeDir === "buy_usd" ? n / rateNum : n * rateNum;
      setToAmountInput(formatRatePreview(target));
    } else {
      setToAmountInput("");
    }
  }

  function handleExchangeToAmountChange(raw: string) {
    const formatted = formatArsInput(raw);
    setToAmountInput(formatted);
    const t = parseNum(formatted);
    if (t > 0 && amountNum > 0) {
      const computed =
        exchangeDir === "buy_usd" ? amountNum / t : t / amountNum;
      setRateInput(formatRatePreview(computed));
    }
  }

  function handleExchangeRateChange(raw: string) {
    const formatted = formatArsInput(raw);
    setRateInput(formatted);
    const r = parseNum(formatted);
    if (amountNum > 0 && r > 0) {
      const target = exchangeDir === "buy_usd" ? amountNum / r : amountNum * r;
      setToAmountInput(formatRatePreview(target));
    }
  }

  function handleSwitchExchangeDir(nextDir: "buy_usd" | "sell_usd") {
    if (nextDir === exchangeDir) return;
    setExchangeDir(nextDir);
    const suggestedRate =
      nextDir === "buy_usd" ? dolarBlue?.venta ?? 0 : dolarBlue?.compra ?? 0;
    const nextRateStr =
      suggestedRate > 0 ? formatRatePreview(suggestedRate) : rateInput;
    setRateInput(nextRateStr);
    const nextRate = parseNum(nextRateStr);
    if (amountNum > 0 && nextRate > 0) {
      const target =
        nextDir === "buy_usd" ? amountNum / nextRate : amountNum * nextRate;
      setToAmountInput(formatRatePreview(target));
    } else {
      setToAmountInput("");
    }
  }

  function handleApplyBlueToday() {
    const blue =
      exchangeDir === "buy_usd" ? dolarBlue?.venta ?? 0 : dolarBlue?.compra ?? 0;
    if (blue <= 0) return;
    setRateInput(formatRatePreview(blue));
    if (amountNum > 0) {
      const target =
        exchangeDir === "buy_usd" ? amountNum / blue : amountNum * blue;
      setToAmountInput(formatRatePreview(target));
    }
  }

  // Balances for live before → after preview
  const fromReservePos = fromWallet
    ? getPositionBalance(fromWallet.id, effectiveCurrency)
    : 0;
  const toReservePos = toWallet
    ? getPositionBalance(
        toWallet.id,
        mode === "exchange" ? exchangeTargetCurrency : effectiveCurrency
      )
    : 0;
  const fromWalletFree = getWalletFreeBalance(fromWallet, effectiveCurrency);
  const toWalletFree = getWalletFreeBalance(toWallet, effectiveCurrency);

  // Spend excess warning (ADR 0001)
  const spendOverflow =
    mode === "spend" && amountNum > fromReservePos + 0.005
      ? Math.round((amountNum - fromReservePos) * 100) / 100
      : 0;

  // Spending limit preview (ARS only)
  const projectedLimitMetrics = useMemo(() => {
    if (
      mode !== "spend" ||
      effectiveCurrency !== "ARS" ||
      !reserve.spending_limit ||
      amountNum <= 0
    ) {
      return null;
    }
    return computeReserveLimitMetrics(
      reserve.spending_limit,
      reserve.spending_limit_alert_pct,
      reserve.limitSpentArs + amountNum
    );
  }, [
    mode,
    effectiveCurrency,
    reserve.spending_limit,
    reserve.spending_limit_alert_pct,
    reserve.limitSpentArs,
    amountNum,
  ]);

  // Exchange source: deduct from reserve if funded in that currency, else from wallet free balance
  const exchangeFromReserveId =
    mode === "exchange" && fromReservePos > 0 ? reserve.id : "";

  // Mode UI configuration (mirrors Doop frames b-WC6TFLMB, KThLdzFE76, xLinexgR27, xyMfUImWQa)
  const modalMeta = {
    reserve: {
      title: "Reservar dinero",
      subtitle: "Apartá fondos desde tu saldo libre hacia esta reserva.",
      badge: reserve.name,
      wellClass:
        "border-income/30 shadow-[0_0_0_3px_rgba(30,107,69,0.07),0_4px_14px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)]",
      symbolClass: "text-income",
      ctaTone: "primary" as const,
      ctaIcon: <ArrowDownLeft className="h-4 w-4 text-income" />,
      ctaLabel:
        amountNum > 0
          ? `Reservar ${fmtMoney(amountNum, effectiveCurrency)}`
          : "Reservar dinero",
      txType: "transfer",
    },
    release: {
      title: "Liberar fondos",
      subtitle:
        "Devolvé dinero apartado al saldo libre de tu billetera sin registrar un gasto.",
      badge: reserve.name,
      wellClass:
        "border-tag-blue/30 shadow-[0_0_0_3px_rgba(35,78,107,0.07),0_4px_14px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)]",
      symbolClass: "text-tag-blue",
      ctaTone: "primary" as const,
      ctaIcon: <ArrowLeftRight className="h-4 w-4" />,
      ctaLabel: "Liberar a saldo libre",
      txType: "transfer",
    },
    exchange: {
      title: "Cambiar moneda",
      subtitle: `Convertí saldo de ${reserve.name} registrando la cotización.`,
      badge: "ARS ↔ USD",
      wellClass:
        "border-warning/30 shadow-[0_0_0_3px_rgba(184,110,20,0.07),0_4px_14px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)]",
      symbolClass: "text-warning",
      ctaTone: "primary" as const,
      ctaIcon: <RefreshCw className="h-4 w-4 text-warning" />,
      ctaLabel: "Confirmar cambio",
      txType: "exchange",
    },
    spend: {
      title: "Gastar desde reserva",
      subtitle: `Se descuenta de ${reserve.name} y queda en tu historial.`,
      badge: "Gasto",
      wellClass:
        "border-brand-red/30 shadow-[0_0_0_3px_rgba(168,35,35,0.07),0_4px_14px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)]",
      symbolClass: "text-brand-red",
      ctaTone: "danger" as const,
      ctaIcon: <ArrowUpRight className="h-4 w-4" />,
      ctaLabel: "Registrar gasto",
      txType: "expense",
    },
  }[mode];

  const txFromReserveId =
    mode === "release" || mode === "spend"
      ? reserve.id
      : mode === "exchange"
        ? exchangeFromReserveId
        : "";
  const txToReserveId =
    mode === "reserve" || mode === "exchange" ? reserve.id : "";

  const isMonthlyPrefill =
    mode === "reserve" &&
    Boolean(reserve.monthly_amount) &&
    effectiveCurrency === reserve.monthly_currency;

  const releaseOptions = activeWallets.filter(
    (w) => getPositionBalance(w.id, effectiveCurrency) > 0
  );
  const selectableFromWallets =
    mode === "release" && releaseOptions.length > 0
      ? releaseOptions
      : activeWallets;

  const effectiveCategory = customCategoryOpen
    ? customCategoryDraft.trim()
    : category;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={modalMeta.title}
      description={modalMeta.subtitle}
      footer={
        <>
          {/* Footer Desktop */}
          <div className="hidden sm:flex items-center justify-end gap-2.5">
            <GlassButton
              tone="glass"
              size="md"
              onClick={onClose}
              disabled={isPending}
              label="Cancelar"
            />
            <GlassButton
              type="submit"
              form={formId}
              tone={modalMeta.ctaTone}
              size="md"
              loading={isPending}
              icon={modalMeta.ctaIcon}
              label={isPending ? "Guardando..." : modalMeta.ctaLabel}
            />
          </div>

          {/* Footer Mobile */}
          <div className="flex sm:hidden flex-col gap-1.5">
            <GlassButton
              type="submit"
              form={formId}
              tone={modalMeta.ctaTone}
              size="md"
              fullWidth
              loading={isPending}
              icon={modalMeta.ctaIcon}
              label={isPending ? "Guardando..." : modalMeta.ctaLabel}
              className="h-12 text-[14px]"
            />
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="w-full h-[34px] text-[12px] font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </>
      }
    >
      <form id={formId} action={formAction} className="space-y-3.5">
        <input type="hidden" name="type" value={modalMeta.txType} />
        <input type="hidden" name="currency" value={effectiveCurrency} />
        <input type="hidden" name="amount" value={parseArsInput(amountInput)} />
        <input
          type="hidden"
          name="from_wallet_id"
          value={fromWallet?.id ?? ""}
        />
        <input type="hidden" name="from_reserve_id" value={txFromReserveId} />
        {mode !== "spend" ? (
          <>
            <input
              type="hidden"
              name="to_wallet_id"
              value={toWallet?.id ?? ""}
            />
            <input type="hidden" name="to_reserve_id" value={txToReserveId} />
          </>
        ) : null}
        {mode === "exchange" ? (
          <>
            <input
              type="hidden"
              name="to_currency"
              value={exchangeTargetCurrency}
            />
            <input
              type="hidden"
              name="to_amount"
              value={parseArsInput(toAmountInput)}
            />
            <input
              type="hidden"
              name="exchange_rate"
              value={parseArsInput(rateInput)}
            />
          </>
        ) : null}
        {mode === "spend" ? (
          <>
            <input type="hidden" name="category" value={effectiveCategory} />
          </>
        ) : null}

        {/* Contextual badge strip */}
        <div className="flex items-center gap-2 flex-wrap -mt-1">
          {mode === "reserve" || mode === "release" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-pill text-[11px] font-bold text-foreground">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: reserve.color }}
              />
              {modalMeta.badge}
            </span>
          ) : mode === "exchange" ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-warning-soft text-[11px] font-bold text-warning">
              {modalMeta.badge}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-red-soft text-[11px] font-bold text-brand-red">
              {modalMeta.badge}
            </span>
          )}
        </div>

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs font-medium text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Exchange direction switcher */}
        {mode === "exchange" ? (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-glass-subtle border border-glass-border">
            <button
              type="button"
              onClick={() => handleSwitchExchangeDir("buy_usd")}
              className={`h-8 rounded-full text-[11.5px] font-semibold transition-all cursor-pointer ${
                exchangeDir === "buy_usd"
                  ? "bg-foreground text-background shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Comprar USD (ARS → USD)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchExchangeDir("sell_usd")}
              className={`h-8 rounded-full text-[11.5px] font-semibold transition-all cursor-pointer ${
                exchangeDir === "sell_usd"
                  ? "bg-foreground text-background shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Vender USD (USD → ARS)
            </button>
          </div>
        ) : null}

        {/* Hero Amount Inner-Well */}
        {mode === "exchange" ? (
          <div
            className={`rounded-[var(--radius-md)] bg-glass-subtle border p-3.5 space-y-2.5 ${modalMeta.wellClass}`}
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="ram-from-amt"
                  className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted"
                >
                  Pagás en {effectiveCurrency}
                </label>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono text-base font-bold text-warning shrink-0">
                    {effectiveCurrency === "USD" ? "US$" : "$"}
                  </span>
                  <input
                    id="ram-from-amt"
                    type="text"
                    inputMode="decimal"
                    required
                    value={amountInput}
                    onChange={(e) => handleExchangeAmountChange(e.target.value)}
                    placeholder="0"
                    className="w-full bg-transparent font-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-foreground placeholder:text-muted/50 focus:outline-none"
                  />
                </div>
              </div>

              <div className="min-w-0 pl-3 border-l border-border">
                <label
                  htmlFor="ram-to-amt"
                  className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted"
                >
                  Recibís en {exchangeTargetCurrency}
                </label>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono text-sm font-bold text-income shrink-0">
                    {exchangeTargetCurrency === "USD" ? "US$" : "$"}
                  </span>
                  <input
                    id="ram-to-amt"
                    type="text"
                    inputMode="decimal"
                    required
                    value={toAmountInput}
                    onChange={(e) =>
                      handleExchangeToAmountChange(e.target.value)
                    }
                    placeholder="0"
                    className="w-full bg-transparent font-mono text-2xl font-bold tracking-[-0.03em] tabular-nums text-income placeholder:text-income/40 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border">
              <div className="flex items-center gap-1.5 min-w-0">
                <label
                  htmlFor="ram-rate"
                  className="text-[11px] font-semibold text-muted whitespace-nowrap"
                >
                  Cotización
                </label>
                {dolarBlue &&
                ((exchangeDir === "buy_usd" && dolarBlue.venta > 0) ||
                  (exchangeDir === "sell_usd" && dolarBlue.compra > 0)) ? (
                  <button
                    type="button"
                    onClick={handleApplyBlueToday}
                    className="px-2 py-0.5 rounded-full bg-pill text-[10px] font-bold text-foreground hover:bg-border transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Blue hoy
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <span className="font-mono text-xs font-bold text-muted">$</span>
                <input
                  id="ram-rate"
                  type="text"
                  inputMode="decimal"
                  value={rateInput}
                  onChange={(e) => handleExchangeRateChange(e.target.value)}
                  placeholder="1.215"
                  className="w-20 text-right bg-transparent font-mono text-[13px] font-bold tabular-nums text-foreground focus:outline-none border-b border-transparent focus:border-warning"
                />
                <span className="font-mono text-[11px] text-muted">/ USD</span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`rounded-[var(--radius-md)] bg-glass-subtle border p-3.5 space-y-2 ${modalMeta.wellClass}`}
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ram-amount"
                className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted"
              >
                {mode === "reserve"
                  ? "Monto a apartar"
                  : mode === "release"
                    ? "Monto a liberar"
                    : "Monto del gasto"}
              </label>
              <div className="inline-flex rounded-full bg-pill p-0.5 gap-0.5">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={`h-6 px-2.5 rounded-full font-mono text-[10px] font-bold transition-all cursor-pointer ${
                      currency === c
                        ? "bg-foreground text-background shadow-xs"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                <span
                  className={`font-mono text-2xl font-bold shrink-0 ${modalMeta.symbolClass}`}
                >
                  {effectiveCurrency === "USD" ? "US$" : "$"}
                </span>
                <input
                  id="ram-amount"
                  type="text"
                  inputMode="decimal"
                  required
                  autoComplete="off"
                  value={amountInput}
                  onChange={(e) =>
                    setAmountInput(formatArsInput(e.target.value))
                  }
                  placeholder="0"
                  className="w-full min-w-0 bg-transparent font-mono text-[32px] font-bold tracking-[-0.04em] leading-none tabular-nums text-foreground placeholder:text-muted/45 focus:outline-none"
                />
              </div>

              {mode === "reserve" && isMonthlyPrefill ? (
                <button
                  type="button"
                  onClick={() =>
                    setAmountInput(
                      formatArsFromNumber(reserve.monthly_amount ?? 0)
                    )
                  }
                  className="shrink-0 px-2.5 py-1 rounded-full bg-income-soft text-income text-[10px] font-bold hover:opacity-85 transition-opacity cursor-pointer"
                >
                  Aporte mensual
                </button>
              ) : mode === "release" && fromReservePos > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setAmountInput(formatArsFromNumber(fromReservePos))
                  }
                  className="shrink-0 h-6 px-2.5 rounded-full border border-border bg-surface text-foreground font-mono text-[10px] font-bold hover:bg-pill transition-colors cursor-pointer"
                >
                  Todo ({fmtMoney(fromReservePos, effectiveCurrency)})
                </button>
              ) : mode === "spend" ? (
                <span className="shrink-0 font-mono text-[11px] font-medium text-muted tabular-nums">
                  Disp.: {fmtMoney(fromReservePos, effectiveCurrency)}
                </span>
              ) : null}
            </div>
          </div>
        )}

        {/* Spend overflow warning (ADR 0001) */}
        {spendOverflow > 0 ? (
          <div className="flex items-start gap-2 rounded-[14px] bg-warning-soft border border-warning/25 px-3 py-2 text-[11.5px] font-medium text-warning">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Supera lo reservado en{" "}
              <strong>{fromWallet?.name ?? "esta billetera"}</strong>:{" "}
              {fmtMoney(fromReservePos, effectiveCurrency)} salen de la reserva
              y{" "}
              <strong className="font-mono">
                {fmtMoney(spendOverflow, effectiveCurrency)}
              </strong>{" "}
              del saldo libre.
            </span>
          </div>
        ) : null}

        {/* Limit warning preview */}
        {projectedLimitMetrics &&
        (projectedLimitMetrics.limitStatus === "exceeded" ||
          projectedLimitMetrics.limitStatus === "warning") ? (
          <div
            className={`flex items-center gap-2 rounded-[14px] border px-3 py-2 text-[11.5px] font-semibold ${
              projectedLimitMetrics.limitStatus === "exceeded"
                ? "bg-brand-red-soft border-brand-red/20 text-brand-red"
                : "bg-warning-soft border-warning/25 text-warning"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              Con este gasto alcanzás el{" "}
              {Math.round(projectedLimitMetrics.limitProgress ?? 0)}% de tu
              límite{" "}
              {reserve.spending_limit_period === "monthly"
                ? "mensual"
                : "total"}
              .
            </span>
          </div>
        ) : null}

        {/* Flow Selectors */}
        <div className="space-y-2">
          {/* Source wallet row */}
          <div className="space-y-1.5">
            <GlassSelectRow
              label={
                mode === "reserve"
                  ? "Sale del saldo libre de"
                  : mode === "release"
                    ? `Sale de la reserva (${fromWallet?.name ?? "Billetera"})`
                    : mode === "exchange"
                      ? `Salen ${effectiveCurrency} desde ${fromReservePos > 0 ? "(en esta reserva)" : "(saldo libre)"}`
                      : `Sale de ${reserve.name} en`
              }
              value={
                mode === "release"
                  ? reserve.name
                  : fromWallet?.name ?? "Elegir billetera"
              }
              accent={mode === "release" ? "blue" : "red"}
              accentColor={
                mode === "release" ? reserve.color : fromWallet?.color
              }
              icon={
                mode === "release" ? (
                  <PiggyBank className="h-4 w-4" />
                ) : (
                  <WalletIcon
                    kind={fromWallet?.kind}
                    name={fromWallet?.name}
                    className="h-4 w-4"
                  />
                )
              }
              meta={
                mode === "reserve"
                  ? `Libre: ${fmtMoney(fromWalletFree, effectiveCurrency)}`
                  : mode === "release" || mode === "spend"
                    ? amountNum > 0
                      ? `${fmtMoney(fromReservePos, effectiveCurrency)} → ${fmtMoney(Math.max(0, fromReservePos - amountNum), effectiveCurrency)}`
                      : `Disp: ${fmtMoney(fromReservePos, effectiveCurrency)}`
                    : `Disp: ${fmtMoney(
                        fromReservePos > 0 ? fromReservePos : fromWalletFree,
                        effectiveCurrency
                      )}`
              }
              expanded={openPicker === "from"}
              onClick={() =>
                setOpenPicker((p) => (p === "from" ? null : "from"))
              }
            />
            {openPicker === "from" ? (
              <WalletPickerList
                selectedId={fromWallet?.id ?? ""}
                onSelect={(id) => {
                  setFromWalletId(id);
                  if (mode === "reserve") setToWalletId(id);
                  setOpenPicker(null);
                }}
                options={selectableFromWallets.map((w) => {
                  const pos = getPositionBalance(w.id, effectiveCurrency);
                  const free = getWalletFreeBalance(w, effectiveCurrency);
                  return {
                    id: w.id,
                    name: w.name,
                    color: w.color,
                    kind: w.kind,
                    meta:
                      mode === "reserve"
                        ? fmtMoney(free, effectiveCurrency)
                        : fmtMoney(
                            mode === "exchange" && pos === 0 ? free : pos,
                            effectiveCurrency
                          ),
                  };
                })}
              />
            ) : null}
          </div>

          {/* Connector arrow (not shown on spend) */}
          {mode !== "spend" ? (
            <div className="flex justify-center -my-1 relative z-10">
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface border border-border shadow-xs ${
                  mode === "reserve"
                    ? "text-income"
                    : mode === "exchange"
                      ? "text-warning"
                      : "text-tag-blue"
                }`}
              >
                <ArrowDown className="h-3.5 w-3.5" strokeWidth={2.4} />
              </span>
            </div>
          ) : null}

          {/* Destination row */}
          {mode !== "spend" ? (
            <div className="space-y-1.5">
              <GlassSelectRow
                label={
                  mode === "reserve"
                    ? "Ingresa a la reserva en"
                    : mode === "release"
                      ? "Vuelve al saldo libre de"
                      : `Ingresan ${exchangeTargetCurrency} en (${reserve.name})`
                }
                value={
                  mode === "reserve"
                    ? reserve.name
                    : toWallet?.name ?? "Elegir billetera"
                }
                accent={
                  mode === "reserve"
                    ? "blue"
                    : mode === "exchange"
                      ? "income"
                      : "red"
                }
                accentColor={
                  mode === "reserve" ? reserve.color : toWallet?.color
                }
                icon={
                  mode === "reserve" ? (
                    <PiggyBank className="h-4 w-4" />
                  ) : (
                    <WalletIcon
                      kind={toWallet?.kind}
                      name={toWallet?.name}
                      className="h-4 w-4"
                    />
                  )
                }
                meta={
                  mode === "reserve"
                    ? amountNum > 0
                      ? `${fmtMoney(
                          getPositionBalance(
                            fromWallet?.id ?? "",
                            effectiveCurrency
                          ),
                          effectiveCurrency
                        )} → ${fmtMoney(
                          getPositionBalance(
                            fromWallet?.id ?? "",
                            effectiveCurrency
                          ) + amountNum,
                          effectiveCurrency
                        )}`
                      : `Actual: ${fmtMoney(
                          effectiveCurrency === "USD"
                            ? reserve.totalUsd
                            : reserve.totalArs,
                          effectiveCurrency
                        )}`
                    : mode === "release"
                      ? amountNum > 0
                        ? `${fmtMoney(toWalletFree, effectiveCurrency)} → ${fmtMoney(toWalletFree + amountNum, effectiveCurrency)}`
                        : `Libre: ${fmtMoney(toWalletFree, effectiveCurrency)}`
                      : toAmountNum > 0
                        ? `${fmtMoney(toReservePos, exchangeTargetCurrency)} → ${fmtMoney(toReservePos + toAmountNum, exchangeTargetCurrency)}`
                        : `Actual: ${fmtMoney(toReservePos, exchangeTargetCurrency)}`
                }
                expanded={openPicker === "to" || openPicker === "reserve"}
                onClick={() => {
                  if (mode === "reserve") {
                    if (reserves && reserves.length > 1) {
                      setOpenPicker((p) => (p === "reserve" ? null : "reserve"));
                    }
                  } else {
                    setOpenPicker((p) => (p === "to" ? null : "to"));
                  }
                }}
              />

              {mode === "reserve" &&
              openPicker === "reserve" &&
              reserves &&
              reserves.length > 1 ? (
                <div
                  role="listbox"
                  className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover backdrop-blur-xl border border-glass-border p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-48 overflow-y-auto space-y-0.5"
                >
                  {reserves.map((r) => {
                    const selected = r.id === reserve.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setSelectedReserveId(r.id);
                          setOpenPicker(null);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-left cursor-pointer ${
                          selected
                            ? "bg-foreground text-background"
                            : "text-foreground hover:bg-pill"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: r.color }}
                          />
                          <span className="text-xs font-semibold truncate">
                            {r.name}
                          </span>
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            selected ? "text-background/75" : "text-muted"
                          }`}
                        >
                          {formatCurrency(r.totalArs)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {mode !== "reserve" && openPicker === "to" ? (
                <WalletPickerList
                  selectedId={toWallet?.id ?? ""}
                  onSelect={(id) => {
                    setToWalletId(id);
                    setOpenPicker(null);
                  }}
                  options={activeWallets.map((w) => ({
                    id: w.id,
                    name: w.name,
                    color: w.color,
                    kind: w.kind,
                    meta:
                      mode === "release"
                        ? fmtMoney(
                            getWalletFreeBalance(w, effectiveCurrency),
                            effectiveCurrency
                          )
                        : fmtMoney(
                            getPositionBalance(w.id, exchangeTargetCurrency),
                            exchangeTargetCurrency
                          ),
                  }))}
                />
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Spend: Concepto + Categoría pills */}
        {mode === "spend" ? (
          <>
            <div className="space-y-1.5">
              <label
                htmlFor="ram-concept"
                className="block text-[11px] font-semibold text-foreground pl-0.5"
              >
                Concepto
              </label>
              <div className="relative">
                <Tag
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
                />
                <input
                  id="ram-concept"
                  name="name"
                  type="text"
                  required={!effectiveCategory}
                  value={concept}
                  onChange={(e) => setConcept(e.target.value)}
                  placeholder="Ej: Seña cabaña, pasajes, cena..."
                  className="w-full h-10 pl-9 pr-3 rounded-[13px] bg-glass-strong border border-glass-border text-[13px] font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-foreground pl-0.5">
                Categoría
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {existingExpenseCategories.slice(0, 6).map((cat) => (
                  <FilterPill
                    key={cat}
                    active={!customCategoryOpen && category === cat}
                    label={cat}
                    onClick={() => {
                      setCustomCategoryOpen(false);
                      setCategory(cat === category ? "" : cat);
                    }}
                    className="h-8 px-3 text-[11.5px]"
                  />
                ))}
                <FilterPill
                  active={customCategoryOpen}
                  label="+ Otra"
                  onClick={() => setCustomCategoryOpen((prev) => !prev)}
                  className="h-8 px-3 text-[11.5px]"
                />
              </div>
              {customCategoryOpen ? (
                <input
                  type="text"
                  value={customCategoryDraft}
                  onChange={(e) => setCustomCategoryDraft(e.target.value)}
                  placeholder="Nombre de la categoría..."
                  className="w-full h-9 px-3 rounded-[12px] bg-glass-strong border border-glass-border text-xs font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              ) : null}
            </div>
          </>
        ) : null}

        {/* Fecha + Hora + Nota */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-[1fr_118px] items-end gap-2.5">
            <div className="space-y-1.5 min-w-0">
              <label
                htmlFor="ram-date"
                className="block text-[11px] font-semibold text-foreground pl-0.5"
              >
                Fecha
              </label>
              <DatePicker
                id="ram-date"
                name="transaction_date"
                value={date}
                onChange={setDate}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ram-time"
                className="block text-[11px] font-semibold text-foreground pl-0.5"
              >
                Hora
              </label>
              <input
                id="ram-time"
                name="transaction_time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full h-11 px-3 rounded-[14px] bg-surface/80 border border-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] font-mono text-sm tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ram-note"
              className="block text-[11px] font-semibold text-foreground pl-0.5"
            >
              Nota <span className="font-normal text-muted">(opc.)</span>
            </label>
            <div className="relative">
              <FileText
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
              />
              <input
                id="ram-note"
                name="note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  mode === "reserve"
                    ? "Aporte mensual..."
                    : mode === "release"
                      ? "Reasignación temporal..."
                      : mode === "exchange"
                        ? "Compra dólar..."
                        : "Detalle opcional..."
                }
                className="w-full h-10 pl-9 pr-3 rounded-[13px] bg-glass-strong border border-glass-border text-[12px] text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
              />
            </div>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
