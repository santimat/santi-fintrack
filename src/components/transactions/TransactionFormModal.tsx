"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Info,
  Loader2,
  PenLine,
  RefreshCw,
  Tag,
} from "lucide-react";
import {
  createTransaction,
  updateTransaction,
  type TransactionActionState,
} from "@/app/transacciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { WalletIcon } from "@/components/WalletIcon";
import {
  formatArsFromNumber,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import { normalizeKey } from "@/lib/transactions";
import {
  computeReserveLimitMetrics,
  makePositionKey,
  type Currency,
  type ReserveWithBalances,
  type Transaction,
  type WalletWithBalances,
} from "@/lib/wallets";

export type FormTransactionType = "expense" | "income" | "transfer" | "exchange";

const INITIAL_STATE: TransactionActionState = {
  status: "idle",
  message: null,
};

export interface TransactionFormPrefill {
  type?: FormTransactionType;
  currency?: Currency;
  name?: string;
  category?: string;
  fromWalletId?: string;
  fromReserveId?: string;
  toWalletId?: string;
  toReserveId?: string;
  amount?: number | null;
}

interface TransactionFormModalProps {
  open: boolean;
  defaultDate: string;
  wallets: WalletWithBalances[];
  reserves: ReserveWithBalances[];
  positionsByKey: Map<string, { ars: number; usd: number }>;
  existingIncomeTags: string[];
  existingExpenseCategories: string[];
  prefill?: TransactionFormPrefill;
  editingTransaction?: Transaction | null;
  onClose: () => void;
}

const TABS: ReadonlyArray<{
  id: FormTransactionType;
  label: string;
}> = [
  { id: "expense", label: "Gasto" },
  { id: "income", label: "Ingreso" },
  { id: "transfer", label: "Transferir" },
  { id: "exchange", label: "Cambio" },
];

export function TransactionFormModal({
  open,
  defaultDate,
  wallets,
  reserves,
  positionsByKey,
  existingIncomeTags,
  existingExpenseCategories,
  prefill,
  editingTransaction = null,
  onClose,
}: TransactionFormModalProps) {
  const isEditing = Boolean(editingTransaction);
  const activeWallets = useMemo(
    () =>
      wallets.filter(
        (w) =>
          !w.archived ||
          w.id === editingTransaction?.from_wallet_id ||
          w.id === editingTransaction?.to_wallet_id ||
          w.id === prefill?.fromWalletId ||
          w.id === prefill?.toWalletId
      ),
    [wallets, editingTransaction, prefill]
  );

  const fallbackWalletId = activeWallets[0]?.id ?? "";

  const initialType: FormTransactionType =
    editingTransaction && editingTransaction.type !== "adjustment"
      ? editingTransaction.type
      : (prefill?.type ?? "expense");

  const [state, formAction, isPending] = useActionState(
    isEditing ? updateTransaction : createTransaction,
    INITIAL_STATE
  );

  const [type, setType] = useState<FormTransactionType>(initialType);
  const [name, setName] = useState(
    editingTransaction?.name ?? prefill?.name ?? ""
  );
  const [category, setCategory] = useState(
    editingTransaction?.category ?? prefill?.category ?? ""
  );
  const [currency, setCurrency] = useState<Currency>(
    editingTransaction?.currency ?? prefill?.currency ?? "ARS"
  );
  const [amount, setAmount] = useState(
    editingTransaction
      ? formatArsFromNumber(editingTransaction.amount)
      : prefill?.amount
        ? formatArsFromNumber(prefill.amount)
        : ""
  );
  const [toAmount, setToAmount] = useState(
    editingTransaction?.to_amount
      ? formatArsFromNumber(editingTransaction.to_amount)
      : ""
  );
  const [exchangeRate, setExchangeRate] = useState(
    editingTransaction?.exchange_rate
      ? formatArsFromNumber(editingTransaction.exchange_rate)
      : ""
  );

  const [fromWalletId, setFromWalletId] = useState(
    editingTransaction?.from_wallet_id ?? prefill?.fromWalletId ?? fallbackWalletId
  );
  const [fromReserveId, setFromReserveId] = useState(
    editingTransaction?.from_reserve_id ?? prefill?.fromReserveId ?? ""
  );
  const [toWalletId, setToWalletId] = useState(
    editingTransaction?.to_wallet_id ??
      prefill?.toWalletId ??
      prefill?.fromWalletId ??
      fallbackWalletId
  );
  const [toReserveId, setToReserveId] = useState(
    editingTransaction?.to_reserve_id ?? prefill?.toReserveId ?? ""
  );
  const [date, setDate] = useState(
    editingTransaction?.transaction_date ?? defaultDate
  );
  const [note, setNote] = useState(editingTransaction?.note ?? "");

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const parsedAmount = Number(parseArsInput(amount)) || 0;
  const parsedToAmount = Number(parseArsInput(toAmount)) || 0;
  const parsedRate = Number(parseArsInput(exchangeRate)) || 0;

  const toCurrency: Currency = currency === "ARS" ? "USD" : "ARS";

  const formatMoney = (val: number, cur: Currency) =>
    cur === "USD" ? formatUsd(val) : formatCurrency(val);

  // Position balance for selected (fromWalletId, fromReserveId, currency)
  const selectedFromReserveBalance = useMemo(() => {
    if (!fromWalletId || !fromReserveId) return 0;
    const pos = positionsByKey.get(makePositionKey(fromWalletId, fromReserveId));
    let bal = pos ? (currency === "USD" ? pos.usd : pos.ars) : 0;
    // When editing an existing tx that already deducted from this exact position, add it back for preview
    if (
      editingTransaction &&
      editingTransaction.from_wallet_id === fromWalletId &&
      editingTransaction.from_reserve_id === fromReserveId &&
      editingTransaction.currency === currency
    ) {
      const deducted =
        editingTransaction.type === "expense"
          ? (editingTransaction.reserve_amount ?? editingTransaction.amount)
          : editingTransaction.amount;
      bal += deducted;
    }
    return Math.max(0, Math.round(bal * 100) / 100);
  }, [positionsByKey, fromWalletId, fromReserveId, currency, editingTransaction]);

  const fromWallet = useMemo(
    () => activeWallets.find((w) => w.id === fromWalletId) ?? null,
    [activeWallets, fromWalletId]
  );

  // Q7 overflow preview for expenses paid from a reserve
  const expenseOverflowPreview = useMemo(() => {
    if (type !== "expense" || !fromReserveId || !fromWallet || parsedAmount <= 0) {
      return null;
    }
    if (parsedAmount <= selectedFromReserveBalance + 0.005) return null;
    const fromRes = selectedFromReserveBalance;
    const fromAvail = Math.round((parsedAmount - fromRes) * 100) / 100;
    const reserveName =
      reserves.find((r) => r.id === fromReserveId)?.name ?? "la reserva";
    return { fromRes, fromAvail, reserveName, walletName: fromWallet.name };
  }, [type, fromReserveId, fromWallet, parsedAmount, selectedFromReserveBalance, reserves]);

  // Spending limit preview for ARS expenses from reserve
  const limitPreview = useMemo(() => {
    if (
      type !== "expense" ||
      currency !== "ARS" ||
      !fromReserveId ||
      parsedAmount <= 0
    ) {
      return null;
    }
    const target = reserves.find((r) => r.id === fromReserveId);
    if (!target?.spending_limit) return null;

    const currentMonthKey = defaultDate.slice(0, 7);
    const txMonth = date.slice(0, 7);
    if (
      target.spending_limit_period === "monthly" &&
      currentMonthKey &&
      txMonth &&
      txMonth !== currentMonthKey
    ) {
      return null;
    }

    let baseSpent = target.limitSpentArs;
    if (
      editingTransaction &&
      editingTransaction.type === "expense" &&
      editingTransaction.from_reserve_id === target.id &&
      editingTransaction.currency === "ARS"
    ) {
      const counts =
        target.spending_limit_period === "total" ||
        editingTransaction.transaction_date.startsWith(currentMonthKey);
      if (counts) baseSpent = Math.max(0, baseSpent - editingTransaction.amount);
    }

    const projected = baseSpent + parsedAmount;
    const { limitProgress, limitStatus } = computeReserveLimitMetrics(
      target.spending_limit,
      target.spending_limit_alert_pct,
      projected
    );

    if (limitStatus !== "warning" && limitStatus !== "exceeded") return null;

    return {
      name: target.name,
      limit: target.spending_limit,
      periodLabel: target.spending_limit_period === "monthly" ? "mensual" : "total",
      projected,
      progress: Math.round(limitProgress ?? 0),
      status: limitStatus,
    };
  }, [type, currency, fromReserveId, parsedAmount, reserves, date, defaultDate, editingTransaction]);

  // Helper: sync exchange fields cleanly
  function handleExchangeAmountChange(val: string) {
    setAmount(val);
    const num = Number(parseArsInput(val));
    if (num > 0 && parsedRate > 0) {
      const computed =
        currency === "ARS"
          ? Math.round((num / parsedRate) * 100) / 100
          : Math.round(num * parsedRate * 100) / 100;
      setToAmount(formatArsFromNumber(computed));
    }
  }

  function handleExchangeToAmountChange(val: string) {
    setToAmount(val);
    const num = Number(parseArsInput(val));
    if (num > 0 && parsedAmount > 0) {
      const rate =
        currency === "ARS"
          ? Math.round((parsedAmount / num) * 100) / 100
          : Math.round((num / parsedAmount) * 100) / 100;
      setExchangeRate(formatArsFromNumber(rate));
    }
  }

  function handleExchangeRateChange(val: string) {
    setExchangeRate(val);
    const rate = Number(parseArsInput(val));
    if (rate > 0 && parsedAmount > 0) {
      const computed =
        currency === "ARS"
          ? Math.round((parsedAmount / rate) * 100) / 100
          : Math.round(parsedAmount * rate * 100) / 100;
      setToAmount(formatArsFromNumber(computed));
    } else if (rate > 0 && parsedToAmount > 0) {
      const computed =
        currency === "ARS"
          ? Math.round(parsedToAmount * rate * 100) / 100
          : Math.round((parsedToAmount / rate) * 100) / 100;
      setAmount(formatArsFromNumber(computed));
    }
  }

  const chips =
    type === "income" ? existingIncomeTags : existingExpenseCategories;
  const normalizedCat = normalizeKey(category);

  const title = isEditing
    ? "Editar transacción"
    : type === "expense"
      ? "Nuevo gasto"
      : type === "income"
        ? "Nuevo ingreso"
        : type === "transfer"
          ? "Nueva transferencia"
          : "Cambio de moneda";

  const description =
    type === "expense"
      ? "Descuenta de la billetera elegida (Disponible o Reserva)."
      : type === "income"
        ? "Suma dinero externo a tu billetera (Disponible o directo a una Reserva)."
        : type === "transfer"
          ? "Mové dinero entre billeteras o entre Disponible y Reservas sin cambiar tu patrimonio."
          : "Convertí ARS ↔ USD eligiendo de dónde sale y dónde queda guardado.";

  if (activeWallets.length === 0) {
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        title="Primero creá una billetera"
        description="Necesitás al menos una billetera (como Mercado Pago o Efectivo) para registrar transacciones."
      >
        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={title}
      description={description}
    >
      <form action={formAction} className="space-y-4">
        {editingTransaction ? (
          <input type="hidden" name="id" value={editingTransaction.id} />
        ) : null}
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="currency" value={currency} />

        {/* Selector de tipo */}
        {!isEditing ? (
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-pill p-1">
            {TABS.map((tab) => {
              const active = type === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setType(tab.id);
                    if (tab.id === "income" || tab.id === "expense") {
                      setCategory("");
                    }
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    active
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {tab.id === "expense" ? (
                    <ArrowUpRight className={`h-3.5 w-3.5 ${active ? "text-brand-red" : ""}`} />
                  ) : tab.id === "income" ? (
                    <ArrowDownLeft className={`h-3.5 w-3.5 ${active ? "text-income" : ""}`} />
                  ) : tab.id === "transfer" ? (
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* MONTO + MONEDA (para Gasto, Ingreso, Transferencia) */}
        {type !== "exchange" ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="tx-amount" className="text-xs font-medium text-foreground">
                Monto
              </label>
              <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold">
                {(["ARS", "USD"] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`px-2.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                      currency === cur
                        ? "bg-foreground text-background"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
            <CurrencyInput
              id="tx-amount"
              name="amount"
              prefix={currency === "USD" ? "US$" : "$"}
              required
              value={amount}
              onChange={setAmount}
            />
          </div>
        ) : (
          /* CAMBIO DE MONEDA: dirección + montos + cotización */
          <div className="space-y-3 rounded-xl bg-background/70 border border-border p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {currency === "ARS" ? "Comprar dólares (ARS → USD)" : "Vender dólares (USD → ARS)"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setCurrency(currency === "ARS" ? "USD" : "ARS");
                  setAmount("");
                  setToAmount("");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-pill text-[11px] font-semibold text-foreground hover:bg-border transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Invertir</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="tx-ex-from" className="text-[11px] font-medium text-muted">
                  Entregás ({currency})
                </label>
                <CurrencyInput
                  id="tx-ex-from"
                  name="amount"
                  prefix={currency === "USD" ? "US$" : "$"}
                  required
                  value={amount}
                  onChange={handleExchangeAmountChange}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="tx-ex-rate" className="text-[11px] font-medium text-muted">
                  Cotización ($/USD)
                </label>
                <CurrencyInput
                  id="tx-ex-rate"
                  name="exchange_rate"
                  prefix="$"
                  value={exchangeRate}
                  onChange={handleExchangeRateChange}
                  placeholder="Ej: 1.200"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="tx-ex-to" className="text-[11px] font-medium text-muted">
                  Recibís ({toCurrency})
                </label>
                <CurrencyInput
                  id="tx-ex-to"
                  name="to_amount"
                  prefix={toCurrency === "USD" ? "US$" : "$"}
                  required
                  value={toAmount}
                  onChange={handleExchangeToAmountChange}
                />
              </div>
            </div>
          </div>
        )}

        {/* ORIGEN (para Gasto, Transferencia y Cambio) */}
        {type === "expense" || type === "transfer" || type === "exchange" ? (
          <div className="space-y-2 rounded-xl bg-background/60 border border-border p-3">
            <input type="hidden" name="from_wallet_id" value={fromWalletId} />
            <input type="hidden" name="from_reserve_id" value={fromReserveId} />

            <span className="block text-xs font-semibold text-foreground">
              {type === "expense" ? "¿De qué billetera sale?" : "Origen (de dónde sale)"}
            </span>

            <div className="grid grid-cols-2 gap-1.5">
              {activeWallets.map((w) => {
                const selected = fromWalletId === w.id;
                const avail = currency === "USD" ? w.availableUsd : w.availableArs;
                return (
                  <button
                    key={`from-w-${w.id}`}
                    type="button"
                    onClick={() => setFromWalletId(w.id)}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer min-w-0 ${
                      selected
                        ? "bg-foreground text-background border-foreground"
                        : "bg-surface text-foreground border-border hover:bg-pill"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <WalletIcon kind={w.kind} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{w.name}</span>
                    </span>
                    <span
                      className={`text-[10px] tabular-nums shrink-0 ${
                        selected ? "text-background/75" : "text-muted"
                      }`}
                    >
                      {formatMoney(avail, currency)}
                    </span>
                  </button>
                );
              })}
            </div>

            {reserves.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <span className="block text-[11px] font-medium text-muted">
                  Bolsillo de origen:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFromReserveId("")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      fromReserveId === ""
                        ? "bg-foreground text-background border-foreground"
                        : "bg-surface text-foreground border-border hover:bg-pill"
                    }`}
                  >
                    Disponible
                  </button>
                  {reserves.map((r) => {
                    const pos = positionsByKey.get(makePositionKey(fromWalletId, r.id));
                    const bal = pos ? (currency === "USD" ? pos.usd : pos.ars) : 0;
                    const selected = fromReserveId === r.id;
                    // For transfer/exchange, only show reserves that have > 0 in this wallet (or currently selected)
                    if (type !== "expense" && bal <= 0.005 && !selected) return null;
                    return (
                      <button
                        key={`from-r-${r.id}`}
                        type="button"
                        onClick={() => setFromReserveId(r.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                          selected
                            ? "bg-foreground text-background border-foreground"
                            : "bg-surface text-foreground border-border hover:bg-pill"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: r.color }}
                        />
                        <span>{r.name}</span>
                        <span
                          className={`text-[10px] tabular-nums ${
                            selected ? "text-background/75" : "text-muted"
                          }`}
                        >
                          · {formatMoney(bal, currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {expenseOverflowPreview ? (
              <div className="flex items-start gap-2 rounded-lg bg-warning-soft border border-warning/25 px-3 py-2 text-[11px] text-warning">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  <strong>{expenseOverflowPreview.reserveName}</strong> tiene{" "}
                  {formatMoney(expenseOverflowPreview.fromRes, currency)} en{" "}
                  {expenseOverflowPreview.walletName}. Se usará ese monto de la reserva y
                  los{" "}
                  <strong>{formatMoney(expenseOverflowPreview.fromAvail, currency)}</strong>{" "}
                  restantes saldrán de tu Saldo Disponible.
                </span>
              </div>
            ) : null}

            {limitPreview ? (
              <div
                className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                  limitPreview.status === "exceeded"
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                    : "bg-warning-soft border-warning/25 text-warning"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  Con este gasto llegás al {limitPreview.progress}% del límite{" "}
                  {limitPreview.periodLabel} de <strong>{limitPreview.name}</strong> (
                  {formatCurrency(limitPreview.projected)} / {formatCurrency(limitPreview.limit)}).
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Flecha visual en transferencias / cambios */}
        {type === "transfer" || type === "exchange" ? (
          <div className="flex items-center justify-center -my-1.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-pill text-muted">
              <ArrowRight className="h-3.5 w-3.5 rotate-90" />
            </span>
          </div>
        ) : null}

        {/* DESTINO (para Ingreso, Transferencia y Cambio) */}
        {type === "income" || type === "transfer" || type === "exchange" ? (
          <div className="space-y-2 rounded-xl bg-background/60 border border-border p-3">
            <input type="hidden" name="to_wallet_id" value={toWalletId} />
            <input type="hidden" name="to_reserve_id" value={toReserveId} />

            <span className="block text-xs font-semibold text-foreground">
              {type === "income" ? "¿A qué billetera ingresó?" : "Destino (adónde va)"}
            </span>

            <div className="grid grid-cols-2 gap-1.5">
              {activeWallets.map((w) => {
                const selected = toWalletId === w.id;
                const displayCur = type === "exchange" ? toCurrency : currency;
                const avail = displayCur === "USD" ? w.availableUsd : w.availableArs;
                return (
                  <button
                    key={`to-w-${w.id}`}
                    type="button"
                    onClick={() => setToWalletId(w.id)}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer min-w-0 ${
                      selected
                        ? "bg-foreground text-background border-foreground"
                        : "bg-surface text-foreground border-border hover:bg-pill"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <WalletIcon kind={w.kind} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{w.name}</span>
                    </span>
                    <span
                      className={`text-[10px] tabular-nums shrink-0 ${
                        selected ? "text-background/75" : "text-muted"
                      }`}
                    >
                      {formatMoney(avail, displayCur)}
                    </span>
                  </button>
                );
              })}
            </div>

            {reserves.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <span className="block text-[11px] font-medium text-muted">
                  Bolsillo de destino:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setToReserveId("")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      toReserveId === ""
                        ? "bg-foreground text-background border-foreground"
                        : "bg-surface text-foreground border-border hover:bg-pill"
                    }`}
                  >
                    Disponible
                  </button>
                  {reserves.map((r) => {
                    const selected = toReserveId === r.id;
                    return (
                      <button
                        key={`to-r-${r.id}`}
                        type="button"
                        onClick={() => setToReserveId(r.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                          selected
                            ? "bg-foreground text-background border-foreground"
                            : "bg-surface text-foreground border-border hover:bg-pill"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: r.color }}
                        />
                        <span>{r.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* NOMBRE + CATEGORÍA / ETIQUETA */}
        {type === "expense" || type === "income" ? (
          <>
            <div className="space-y-1.5">
              <label htmlFor="tx-name" className="block text-xs font-medium text-foreground">
                Nombre <span className="text-muted font-normal">(opcional si usás etiqueta)</span>
              </label>
              <div className="relative">
                <PenLine className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
                <input
                  id="tx-name"
                  name="name"
                  type="text"
                  autoComplete="off"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    type === "income"
                      ? "Ej: Sueldo, Venta, Regalo..."
                      : "Ej: Supermercado, Café, Zapatillas..."
                  }
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="tx-category" className="block text-xs font-medium text-foreground">
                {type === "income" ? "Etiqueta / Origen" : "Categoría"}{" "}
                <span className="text-muted font-normal">(opcional si ponés nombre)</span>
              </label>
              <div className="relative">
                <Tag className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
                <input
                  id="tx-category"
                  name="category"
                  type="text"
                  autoComplete="off"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={
                    type === "income"
                      ? "Ej: Trabajo, Freelance, Regalo..."
                      : "Ej: Comida, Transporte, Servicios..."
                  }
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              </div>

              {chips.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                  {chips.map((item) => {
                    const selected = normalizeKey(item) === normalizedCat;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCategory(selected ? "" : item)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? "bg-foreground text-background"
                            : "bg-pill text-foreground hover:bg-border"
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <div className="space-y-1.5">
            <label htmlFor="tx-name" className="block text-xs font-medium text-foreground">
              Descripción <span className="text-muted font-normal">(opcional)</span>
            </label>
            <input
              id="tx-name"
              name="name"
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                type === "transfer"
                  ? "Ej: Aporte mensual, Retiro a efectivo..."
                  : "Ej: Compra USD MEP / Blue..."
              }
              className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        )}

        {/* FECHA + NOTA */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="tx-date" className="block text-xs font-medium text-foreground">
              Fecha
            </label>
            <DatePicker
              id="tx-date"
              name="transaction_date"
              required
              value={date}
              onChange={setDate}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tx-note" className="block text-xs font-medium text-foreground">
              Nota <span className="text-muted font-normal">(opcional)</span>
            </label>
            <input
              id="tx-note"
              name="note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Detalle adicional..."
              className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="h-11 px-4 rounded-xl text-sm font-medium text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium flex items-center justify-center gap-2 hover:bg-ink-soft active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <span>{isEditing ? "Guardar cambios" : "Guardar transacción"}</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
