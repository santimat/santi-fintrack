"use client";

import {
  useActionState,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  FileText,
  Info,
  PenLine,
  Plus,
  RefreshCw,
  Wallet as WalletLucide,
} from "lucide-react";
import {
  createTransaction,
  updateTransaction,
  type TransactionActionState,
} from "@/app/transacciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import {
  CategoryIconGlyph,
  CategoryIconSelectorModal,
  inferCategoryIcon,
} from "@/components/transactions/CategoryIconSelectorModal";
import { GlassButton, GlassSelectRow, SegmentedControl } from "@/components/ui";
import { WalletIcon } from "@/components/WalletIcon";
import { normalizeHexColor } from "@/lib/constants";
import {
  formatArsFromNumber,
  formatArsInputWithCaret,
  formatCurrency,
  formatUsd,
  isValidArsBeforeInput,
  parseArsInput,
} from "@/lib/format";
import {
  getTodayArgentinaTime,
  normalizeKey,
  type CategoryIconName,
  type TransactionCategory,
} from "@/lib/transactions";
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
  savedCategories?: TransactionCategory[];
  onCategoryCreated?: (category: TransactionCategory) => void;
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

function getContrastTextColor(hex: string): string {
  const clean = normalizeHexColor(hex, "#234E6B").replace("#", "");
  const num = Number.parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65 ? "#141211" : "#FFFBF7";
}

export function TransactionFormModal({
  open,
  defaultDate,
  wallets,
  reserves,
  positionsByKey,
  existingIncomeTags,
  existingExpenseCategories,
  savedCategories = [],
  onCategoryCreated,
  prefill,
  editingTransaction = null,
  onClose,
}: TransactionFormModalProps) {
  const isEditing = Boolean(editingTransaction);
  const formId = useId();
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
  const [time, setTime] = useState(() =>
    editingTransaction
      ? (editingTransaction.transaction_time ?? "")
      : getTodayArgentinaTime()
  );
  const [note, setNote] = useState(editingTransaction?.note ?? "");

  const [openPicker, setOpenPicker] = useState<
    "from-wallet" | "from-reserve" | "to-wallet" | "to-reserve" | null
  >(null);
  const [localCategories, setLocalCategories] = useState<TransactionCategory[]>(
    []
  );
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryModalKey, setCategoryModalKey] = useState(0);
  const [swapCount, setSwapCount] = useState(0);
  const fromCardRef = useRef<HTMLDivElement>(null);
  const toCardRef = useRef<HTMLDivElement>(null);
  const prevSwapRectsRef = useRef<{ from: DOMRect; to: DOMRect } | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const amountCaretRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const prev = prevSwapRectsRef.current;
    const fromEl = fromCardRef.current;
    const toEl = toCardRef.current;
    if (!prev || !fromEl || !toEl) return;
    prevSwapRectsRef.current = null;

    const pairs: Array<[HTMLDivElement, DOMRect]> = [
      [fromEl, prev.to],
      [toEl, prev.from],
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
  }, [swapCount]);

  useLayoutEffect(() => {
    const input = amountInputRef.current;
    const caret = amountCaretRef.current;
    if (input && caret !== null && document.activeElement === input) {
      input.setSelectionRange(caret, caret);
    }
    amountCaretRef.current = null;
  }, [amount]);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const parsedAmount = Number(parseArsInput(amount)) || 0;
  const parsedToAmount = Number(parseArsInput(toAmount)) || 0;
  const parsedRate = Number(parseArsInput(exchangeRate)) || 0;
  const numericAmount = parseArsInput(amount);

  const toCurrency: Currency = currency === "ARS" ? "USD" : "ARS";
  const toDisplayCurrency: Currency = type === "exchange" ? toCurrency : currency;

  const formatMoney = (val: number, cur: Currency) =>
    cur === "USD" ? formatUsd(val) : formatCurrency(val);

  const fromWallet = useMemo(
    () => activeWallets.find((w) => w.id === fromWalletId) ?? activeWallets[0] ?? null,
    [activeWallets, fromWalletId]
  );

  const toWallet = useMemo(
    () => activeWallets.find((w) => w.id === toWalletId) ?? activeWallets[0] ?? null,
    [activeWallets, toWalletId]
  );

  const fromReserve = useMemo(
    () => (fromReserveId ? reserves.find((r) => r.id === fromReserveId) ?? null : null),
    [reserves, fromReserveId]
  );

  const toReserve = useMemo(
    () => (toReserveId ? reserves.find((r) => r.id === toReserveId) ?? null : null),
    [reserves, toReserveId]
  );

  const fromReserveOptions = useMemo(
    () =>
      reserves.filter((r) => {
        if (type === "expense" || fromReserveId === r.id) return true;
        const pos = positionsByKey.get(makePositionKey(fromWalletId, r.id));
        const bal = pos ? (currency === "USD" ? pos.usd : pos.ars) : 0;
        return bal > 0.005;
      }),
    [reserves, type, fromReserveId, positionsByKey, fromWalletId, currency]
  );

  // Position balance for selected (fromWalletId, fromReserveId, currency)
  const selectedFromReserveBalance = useMemo(() => {
    if (!fromWalletId || !fromReserveId) return 0;
    const pos = positionsByKey.get(makePositionKey(fromWalletId, fromReserveId));
    let bal = pos ? (currency === "USD" ? pos.usd : pos.ars) : 0;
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
  }, [
    type,
    fromReserveId,
    fromWallet,
    parsedAmount,
    selectedFromReserveBalance,
    reserves,
  ]);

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
  }, [
    type,
    currency,
    fromReserveId,
    parsedAmount,
    reserves,
    date,
    defaultDate,
    editingTransaction,
  ]);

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

  // Combinar categorías guardadas (con ícono + color) + categorías existentes del historial
  const categoryChips = useMemo(() => {
    const kind: "expense" | "income" = type === "income" ? "income" : "expense";
    const historical =
      kind === "income" ? existingIncomeTags : existingExpenseCategories;
    const saved = [...savedCategories, ...localCategories].filter(
      (c) => c.kind === kind
    );

    const byKey = new Map<
      string,
      { name: string; icon: CategoryIconName | null; color: string | null }
    >();

    for (const c of saved) {
      const key = normalizeKey(c.name);
      if (!byKey.has(key)) {
        byKey.set(key, { name: c.name, icon: c.icon, color: c.color });
      }
    }

    for (const label of historical) {
      const key = normalizeKey(label);
      if (!byKey.has(key)) {
        byKey.set(key, {
          name: label,
          icon: inferCategoryIcon(label),
          color: null,
        });
      }
    }

    if (category.trim() && !byKey.has(normalizeKey(category))) {
      byKey.set(normalizeKey(category), {
        name: category.trim(),
        icon: inferCategoryIcon(category),
        color: null,
      });
    }

    return Array.from(byKey.values());
  }, [
    type,
    existingIncomeTags,
    existingExpenseCategories,
    savedCategories,
    localCategories,
    category,
  ]);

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
  const description = isEditing
    ? "Actualizá los datos del movimiento en tus billeteras"
    : type === "expense"
      ? "Registrá un movimiento en tus billeteras"
      : type === "income"
        ? "Sumá dinero externo a tu billetera o reserva"
        : type === "transfer"
          ? "Mové dinero entre billeteras o apartá en una reserva"
          : "Convertí ARS ↔ USD entre tus billeteras";

  const amountLabel =
    type === "expense"
      ? "Monto del gasto"
      : type === "income"
        ? "Monto del ingreso"
        : "Monto a transferir";

  const amountPrefixColor =
    type === "expense"
      ? "text-brand-red"
      : type === "income"
        ? "text-income"
        : "text-muted";

  const submitLabel = isEditing
    ? "Guardar cambios"
    : type === "expense"
      ? "Guardar gasto"
      : type === "income"
        ? "Guardar ingreso"
        : type === "transfer"
          ? "Confirmar transferencia"
          : "Guardar cambio";

  if (activeWallets.length === 0) {
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        title="Primero creá una billetera"
        description="Necesitás al menos una billetera (como Mercado Pago o Efectivo) para registrar transacciones."
        footer={
          <div className="flex justify-end">
            <GlassButton tone="primary" onClick={onClose} label="Entendido" />
          </div>
        }
      >
        {null}
      </BottomSheet>
    );
  }

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        disabled={isPending}
        title={title}
        description={description}
        footer={
          <>
            <div className="hidden sm:flex items-center justify-end gap-2.5">
              <GlassButton
                tone="glass"
                size="md"
                onClick={onClose}
                disabled={isPending}
                label="Cancelar"
              />
              <GlassButton
                tone="primary"
                size="md"
                type="submit"
                form={formId}
                loading={isPending}
                icon={<Check className="h-4 w-4" strokeWidth={2.4} />}
                label={isPending ? "Guardando..." : submitLabel}
              />
            </div>

            <div className="sm:hidden">
              <GlassButton
                tone="primary"
                size="md"
                type="submit"
                form={formId}
                fullWidth
                loading={isPending}
                icon={<Check className="h-4 w-4" strokeWidth={2.4} />}
                label={isPending ? "Guardando..." : submitLabel}
                className="h-12 text-[14px]"
              />
            </div>
          </>
        }
      >
        <form id={formId} action={formAction} className="space-y-4">
          {editingTransaction ? (
            <input type="hidden" name="id" value={editingTransaction.id} />
          ) : null}
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="currency" value={currency} />

          {/* Selector de tipo (solo desktop; en mobile se elige desde el menú del botón +) */}
          {!isEditing ? (
            <div className="hidden min-[960px]:block">
              <SegmentedControl
                fullWidth
                ariaLabel="Tipo de transacción"
                value={type}
                onChange={(nextType) => {
                  setType(nextType);
                  setOpenPicker(null);
                  if (nextType === "income" || nextType === "expense") {
                    setCategory("");
                  }
                }}
                options={TABS.map((tab) => {
                  const active = type === tab.id;
                  return {
                    value: tab.id,
                    label: tab.label,
                    icon:
                      tab.id === "expense" ? (
                        <ArrowUpRight
                          className={`h-3.5 w-3.5 shrink-0 ${active ? "text-brand-red" : ""}`}
                          strokeWidth={2.2}
                        />
                      ) : tab.id === "income" ? (
                        <ArrowDownLeft
                          className={`h-3.5 w-3.5 shrink-0 ${active ? "text-income" : ""}`}
                          strokeWidth={2.2}
                        />
                      ) : tab.id === "transfer" ? (
                        <ArrowLeftRight
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={2}
                        />
                      ) : (
                        <RefreshCw
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={2}
                        />
                      ),
                  };
                })}
              />
            </div>
          ) : null}

          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{state.message}</span>
            </div>
          ) : null}

          {/* HERO MONTO + MONEDA */}
          {type !== "exchange" ? (
            <div className="rounded-[var(--radius-lg)] bg-glass-subtle border border-glass-border shadow-[inset_0_1px_0_var(--glass-inset)] p-4 space-y-2.5">
              <input type="hidden" name="amount" value={numericAmount} />
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="tx-amount"
                  className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted"
                >
                  {amountLabel}
                </label>
                <SegmentedControl
                  size="xs"
                  ariaLabel="Moneda"
                  value={currency}
                  onChange={setCurrency}
                  options={[
                    { value: "ARS", label: "ARS" },
                    { value: "USD", label: "USD" },
                  ]}
                />
              </div>

              <div className="flex items-center gap-2 h-11 sm:h-12">
                <span
                  className={`font-mono text-[24px] sm:text-[26px] font-bold leading-none select-none shrink-0 ${amountPrefixColor}`}
                >
                  {currency === "USD" ? "US$" : "$"}
                </span>
                <input
                  ref={amountInputRef}
                  id="tx-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  value={amount}
                  onBeforeInput={(e) => {
                    const data = (e.nativeEvent as InputEvent).data;
                    if (
                      typeof data === "string" &&
                      !isValidArsBeforeInput(
                        e.currentTarget.value,
                        e.currentTarget.selectionStart,
                        e.currentTarget.selectionEnd,
                        data
                      )
                    ) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    const { value: nextValue, caret } = formatArsInputWithCaret(
                      e.target.value,
                      e.target.selectionStart
                    );
                    amountCaretRef.current = caret;
                    setAmount(nextValue);
                  }}
                  placeholder="0"
                  className="w-full h-full min-w-0 bg-transparent font-mono text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-none tabular-nums text-foreground placeholder:text-muted/40 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-[var(--radius-lg)] bg-glass-subtle border border-glass-border shadow-[inset_0_1px_0_var(--glass-inset)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {currency === "ARS"
                    ? "Comprar dólares (ARS → USD)"
                    : "Vender dólares (USD → ARS)"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCurrency(currency === "ARS" ? "USD" : "ARS");
                    setAmount("");
                    setToAmount("");
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-glass-strong border border-glass-border text-[11px] font-semibold text-foreground hover:bg-surface transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Invertir</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="tx-ex-from"
                    className="text-[11px] font-medium text-muted"
                  >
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
                  <label
                    htmlFor="tx-ex-rate"
                    className="text-[11px] font-medium text-muted"
                  >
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
                  <label
                    htmlFor="tx-ex-to"
                    className="text-[11px] font-medium text-muted"
                  >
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

          {/* BILLETERA + BOLSILLO PARA GASTO / INGRESO (GlassSelectRow) */}
          {type === "expense" || type === "income" ? (
            <div className="space-y-2.5">
              {type === "expense" ? (
                <>
                  <input type="hidden" name="from_wallet_id" value={fromWalletId} />
                  <input type="hidden" name="from_reserve_id" value={fromReserveId} />
                </>
              ) : (
                <>
                  <input type="hidden" name="to_wallet_id" value={toWalletId} />
                  <input type="hidden" name="to_reserve_id" value={toReserveId} />
                </>
              )}

              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <GlassSelectRow
                    id="tx-single-wallet"
                    label={
                      type === "expense"
                        ? "¿De qué billetera sale?"
                        : "¿A qué billetera ingresó?"
                    }
                    value={
                      (type === "expense" ? fromWallet : toWallet)?.name ??
                      "Seleccionar"
                    }
                    meta={
                      type === "expense"
                        ? fromWallet
                          ? formatMoney(
                              currency === "USD"
                                ? fromWallet.availableUsd
                                : fromWallet.availableArs,
                              currency
                            )
                          : undefined
                        : toWallet
                          ? formatMoney(
                              currency === "USD"
                                ? toWallet.availableUsd
                                : toWallet.availableArs,
                              currency
                            )
                          : undefined
                    }
                    accentColor={
                      (type === "expense" ? fromWallet : toWallet)?.color
                    }
                    icon={
                      <WalletIcon
                        kind={
                          (type === "expense" ? fromWallet : toWallet)?.kind
                        }
                        name={
                          (type === "expense" ? fromWallet : toWallet)?.name
                        }
                        className="h-4 w-4"
                      />
                    }
                    expanded={
                      openPicker ===
                      (type === "expense" ? "from-wallet" : "to-wallet")
                    }
                    onClick={() => {
                      const target =
                        type === "expense" ? "from-wallet" : "to-wallet";
                      setOpenPicker((prev) => (prev === target ? null : target));
                    }}
                  />

                  {openPicker === "from-wallet" || openPicker === "to-wallet" ? (
                    <div
                      role="listbox"
                      aria-label="Seleccionar billetera"
                      onTouchStart={(e) => e.stopPropagation()}
                      className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover border border-glass-border backdrop-blur-xl p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-44 overflow-y-auto space-y-0.5"
                    >
                      {activeWallets.map((w) => {
                        const isFrom = openPicker === "from-wallet";
                        const selected = isFrom
                          ? w.id === fromWalletId
                          : w.id === toWalletId;
                        const bal =
                          currency === "USD" ? w.availableUsd : w.availableArs;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              if (isFrom) setFromWalletId(w.id);
                              else setToWalletId(w.id);
                              setOpenPicker(null);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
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
                                style={{ backgroundColor: w.color, color: "#FFFBF7" }}
                              >
                                <WalletIcon
                                  kind={w.kind}
                                  name={w.name}
                                  className="h-3 w-3 shrink-0"
                                />
                              </span>
                              <span className="truncate">{w.name}</span>
                            </span>
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                                selected ? "text-background/80" : "text-muted"
                              }`}
                            >
                              {formatMoney(bal, currency)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {reserves.length > 0 ? (
                  <div className="space-y-1.5">
                    <GlassSelectRow
                      id="tx-single-reserve"
                      label="Bolsillo"
                      value={
                        (type === "expense" ? fromReserve : toReserve)?.name ??
                        "Libre para gastar"
                      }
                      accent={
                        (type === "expense" ? fromReserve : toReserve)
                          ? undefined
                          : "neutral"
                      }
                      accentColor={
                        (type === "expense" ? fromReserve : toReserve)?.color
                      }
                      icon={
                        <WalletLucide className="h-4 w-4" strokeWidth={2} />
                      }
                      expanded={
                        openPicker ===
                        (type === "expense" ? "from-reserve" : "to-reserve")
                      }
                      onClick={() => {
                        const target =
                          type === "expense" ? "from-reserve" : "to-reserve";
                        setOpenPicker((prev) =>
                          prev === target ? null : target
                        );
                      }}
                    />

                    {openPicker === "from-reserve" ||
                    openPicker === "to-reserve" ? (
                      <div
                        role="listbox"
                        aria-label="Seleccionar bolsillo"
                        onTouchStart={(e) => e.stopPropagation()}
                        className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover border border-glass-border backdrop-blur-xl p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-44 overflow-y-auto space-y-0.5"
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={
                            openPicker === "from-reserve"
                              ? fromReserveId === ""
                              : toReserveId === ""
                          }
                          onClick={() => {
                            if (openPicker === "from-reserve")
                              setFromReserveId("");
                            else setToReserveId("");
                            setOpenPicker(null);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                            (
                              openPicker === "from-reserve"
                                ? fromReserveId === ""
                                : toReserveId === ""
                            )
                              ? "bg-foreground text-background"
                              : "text-foreground hover:bg-pill"
                          }`}
                        >
                          <span>Libre para gastar</span>
                        </button>
                        {(openPicker === "from-reserve"
                          ? fromReserveOptions
                          : reserves
                        ).map((r) => {
                          const isFrom = openPicker === "from-reserve";
                          const selected = isFrom
                            ? r.id === fromReserveId
                            : r.id === toReserveId;
                          const pos = positionsByKey.get(
                            makePositionKey(
                              isFrom ? fromWalletId : toWalletId,
                              r.id
                            )
                          );
                          const bal = pos
                            ? currency === "USD"
                              ? pos.usd
                              : pos.ars
                            : 0;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => {
                                if (isFrom) setFromReserveId(r.id);
                                else setToReserveId(r.id);
                                setOpenPicker(null);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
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
                                <span className="truncate">{r.name}</span>
                              </span>
                              <span
                                className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                                  selected ? "text-background/80" : "text-muted"
                                }`}
                              >
                                {formatMoney(bal, currency)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {expenseOverflowPreview ? (
                <div className="flex items-start gap-2 rounded-[var(--radius-sm)] bg-warning-soft border border-warning/25 px-3 py-2 text-[11px] text-warning">
                  <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    <strong>{expenseOverflowPreview.reserveName}</strong> tiene{" "}
                    {formatMoney(expenseOverflowPreview.fromRes, currency)} en{" "}
                    {expenseOverflowPreview.walletName}. Se usará ese monto de la
                    reserva y los{" "}
                    <strong>
                      {formatMoney(expenseOverflowPreview.fromAvail, currency)}
                    </strong>{" "}
                    restantes saldrán de tu Saldo Disponible.
                  </span>
                </div>
              ) : null}

              {limitPreview ? (
                <div
                  className={`flex items-start gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-[11px] ${
                    limitPreview.status === "exceeded"
                      ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                      : "bg-warning-soft border-warning/25 text-warning"
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    Con este gasto llegás al {limitPreview.progress}% del límite{" "}
                    {limitPreview.periodLabel} de{" "}
                    <strong>{limitPreview.name}</strong> (
                    {formatCurrency(limitPreview.projected)} /{" "}
                    {formatCurrency(limitPreview.limit)}).
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            /* ORIGEN -> DESTINO PARA TRANSFERENCIA / CAMBIO */
            <div className="relative space-y-2">
              <input type="hidden" name="from_wallet_id" value={fromWalletId} />
              <input type="hidden" name="from_reserve_id" value={fromReserveId} />
              <input type="hidden" name="to_wallet_id" value={toWalletId} />
              <input type="hidden" name="to_reserve_id" value={toReserveId} />

              <div ref={fromCardRef} className="space-y-1.5">
                <GlassSelectRow
                  id="tx-from-wallet"
                  label="Origen · De dónde sale"
                  value={
                    fromWallet
                      ? fromReserve
                        ? `${fromWallet.name} · ${fromReserve.name}`
                        : `${fromWallet.name} · Libre`
                      : "Seleccionar"
                  }
                  meta={
                    fromWallet
                      ? formatMoney(
                          currency === "USD"
                            ? fromWallet.availableUsd
                            : fromWallet.availableArs,
                          currency
                        )
                      : undefined
                  }
                  accentColor={fromWallet?.color}
                  icon={
                    <WalletIcon
                      kind={fromWallet?.kind}
                      name={fromWallet?.name}
                      className="h-4 w-4"
                    />
                  }
                  expanded={openPicker === "from-wallet"}
                  onClick={() =>
                    setOpenPicker((prev) =>
                      prev === "from-wallet" ? null : "from-wallet"
                    )
                  }
                />

                {openPicker === "from-wallet" ? (
                  <div
                    role="listbox"
                    aria-label="Seleccionar origen"
                    onTouchStart={(e) => e.stopPropagation()}
                    className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover border border-glass-border backdrop-blur-xl p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-48 overflow-y-auto space-y-0.5"
                  >
                    {activeWallets.flatMap((w) => {
                      const avail =
                        currency === "USD" ? w.availableUsd : w.availableArs;
                      const rows = [
                        {
                          key: `${w.id}:`,
                          walletId: w.id,
                          reserveId: "",
                          label: `${w.name} · Libre`,
                          color: w.color,
                          walletKind: w.kind,
                          walletName: w.name,
                          bal: avail,
                        },
                        ...reserves
                          .filter((r) => {
                            const pos = positionsByKey.get(
                              makePositionKey(w.id, r.id)
                            );
                            const bal = pos
                              ? currency === "USD"
                                ? pos.usd
                                : pos.ars
                              : 0;
                            return (
                              bal > 0.005 ||
                              (fromWalletId === w.id && fromReserveId === r.id)
                            );
                          })
                          .map((r) => {
                            const pos = positionsByKey.get(
                              makePositionKey(w.id, r.id)
                            );
                            return {
                              key: `${w.id}:${r.id}`,
                              walletId: w.id,
                              reserveId: r.id,
                              label: `${w.name} · ${r.name}`,
                              color: r.color,
                              walletKind: null,
                              walletName: "",
                              bal: pos
                                ? currency === "USD"
                                  ? pos.usd
                                  : pos.ars
                                : 0,
                            };
                          }),
                      ];
                      return rows.map((row) => {
                        const active =
                          row.walletId === fromWalletId &&
                          row.reserveId === fromReserveId;
                        return (
                          <button
                            key={`tx-from-${row.key}`}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setFromWalletId(row.walletId);
                              setFromReserveId(row.reserveId);
                              setOpenPicker(null);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? "bg-foreground text-background"
                                : "text-foreground hover:bg-pill"
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              {row.walletKind ? (
                                <span
                                  className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                                    active ? "ring-1 ring-background/30" : ""
                                  }`}
                                  style={{ backgroundColor: row.color, color: "#FFFBF7" }}
                                >
                                  <WalletIcon
                                    kind={row.walletKind}
                                    name={row.walletName}
                                    className="h-3 w-3 shrink-0"
                                  />
                                </span>
                              ) : (
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: row.color }}
                                />
                              )}
                              <span className="truncate">{row.label}</span>
                            </span>
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                                active ? "text-background/80" : "text-muted"
                              }`}
                            >
                              {formatMoney(row.bal, currency)}
                            </span>
                          </button>
                        );
                      });
                    })}
                  </div>
                ) : null}
              </div>

              <div className="flex justify-center -my-3 relative z-10">
                <button
                  type="button"
                  onClick={() => {
                    const fromEl = fromCardRef.current;
                    const toEl = toCardRef.current;
                    if (fromEl && toEl) {
                      prevSwapRectsRef.current = {
                        from: fromEl.getBoundingClientRect(),
                        to: toEl.getBoundingClientRect(),
                      };
                    }
                    const prevFromWallet = fromWalletId;
                    const prevFromReserve = fromReserveId;
                    setFromWalletId(toWalletId);
                    setFromReserveId(toReserveId);
                    setToWalletId(prevFromWallet);
                    setToReserveId(prevFromReserve);
                    setOpenPicker(null);
                    setSwapCount((c) => c + 1);
                  }}
                  aria-label="Intercambiar origen y destino"
                  title="Intercambiar origen y destino"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-foreground text-background border-2 border-surface shadow-[0_2px_8px_rgba(74,62,54,0.12)] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
                >
                  <ArrowUpDown
                    className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `rotate(${swapCount * 180}deg)` }}
                    strokeWidth={2.3}
                  />
                </button>
              </div>

              <div ref={toCardRef} className="space-y-1.5">
                <GlassSelectRow
                  id="tx-to-wallet"
                  label="Destino · Adónde va"
                  value={
                    toWallet
                      ? toReserve
                        ? `${toWallet.name} · ${toReserve.name}`
                        : `${toWallet.name} · Libre`
                      : "Seleccionar"
                  }
                  meta={
                    toWallet
                      ? formatMoney(
                          toDisplayCurrency === "USD"
                            ? toWallet.availableUsd
                            : toWallet.availableArs,
                          toDisplayCurrency
                        )
                      : undefined
                  }
                  accentColor={toWallet?.color}
                  icon={
                    <WalletIcon
                      kind={toWallet?.kind}
                      name={toWallet?.name}
                      className="h-4 w-4"
                    />
                  }
                  expanded={openPicker === "to-wallet"}
                  onClick={() =>
                    setOpenPicker((prev) =>
                      prev === "to-wallet" ? null : "to-wallet"
                    )
                  }
                />

                {openPicker === "to-wallet" ? (
                  <div
                    role="listbox"
                    aria-label="Seleccionar destino"
                    onTouchStart={(e) => e.stopPropagation()}
                    className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover border border-glass-border backdrop-blur-xl p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-48 overflow-y-auto space-y-0.5"
                  >
                    {activeWallets.flatMap((w) => {
                      const avail =
                        toDisplayCurrency === "USD"
                          ? w.availableUsd
                          : w.availableArs;
                      const rows = [
                        {
                          key: `${w.id}:`,
                          walletId: w.id,
                          reserveId: "",
                          label: `${w.name} · Libre`,
                          color: w.color,
                          walletKind: w.kind,
                          walletName: w.name,
                          bal: avail,
                        },
                        ...reserves.map((r) => {
                          const pos = positionsByKey.get(
                            makePositionKey(w.id, r.id)
                          );
                          return {
                            key: `${w.id}:${r.id}`,
                            walletId: w.id,
                            reserveId: r.id,
                            label: `${w.name} · ${r.name}`,
                            color: r.color,
                            walletKind: null,
                            walletName: "",
                            bal: pos
                              ? toDisplayCurrency === "USD"
                                ? pos.usd
                                : pos.ars
                              : 0,
                          };
                        }),
                      ];
                      return rows.map((row) => {
                        const active =
                          row.walletId === toWalletId &&
                          row.reserveId === toReserveId;
                        return (
                          <button
                            key={`tx-to-${row.key}`}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setToWalletId(row.walletId);
                              setToReserveId(row.reserveId);
                              setOpenPicker(null);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? "bg-foreground text-background"
                                : "text-foreground hover:bg-pill"
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              {row.walletKind ? (
                                <span
                                  className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                                    active ? "ring-1 ring-background/30" : ""
                                  }`}
                                  style={{ backgroundColor: row.color, color: "#FFFBF7" }}
                                >
                                  <WalletIcon
                                    kind={row.walletKind}
                                    name={row.walletName}
                                    className="h-3 w-3 shrink-0"
                                  />
                                </span>
                              ) : (
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: row.color }}
                                />
                              )}
                              <span className="truncate">{row.label}</span>
                            </span>
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                                active ? "text-background/80" : "text-muted"
                              }`}
                            >
                              {formatMoney(row.bal, toDisplayCurrency)}
                            </span>
                          </button>
                        );
                      });
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* CONCEPTO + CATEGORÍA (con ícono y + Otra) */}
          {type === "expense" || type === "income" ? (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="tx-name"
                  className="block text-xs font-semibold text-foreground"
                >
                  Concepto{" "}
                  <span className="text-muted font-normal">
                    (opcional si elegís categoría)
                  </span>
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
                        : "Ej: Supermercado Coto, Café..."
                    }
                    className="w-full h-11 pl-10 pr-3.5 rounded-[14px] bg-glass-strong border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-sm font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <input type="hidden" name="category" value={category} />
                <span className="block text-xs font-semibold text-foreground">
                  {type === "income" ? "Etiqueta / Origen" : "Categoría"}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {categoryChips.map((chip) => {
                    const selected = normalizeKey(chip.name) === normalizedCat;
                    const customSelectedStyle =
                      selected && chip.color
                        ? {
                            backgroundColor: chip.color,
                            color: getContrastTextColor(chip.color),
                            borderColor: "transparent",
                          }
                        : undefined;
                    return (
                      <button
                        key={normalizeKey(chip.name)}
                        type="button"
                        onClick={() =>
                          setCategory(selected ? "" : chip.name)
                        }
                        style={customSelectedStyle}
                        className={`inline-flex items-center gap-1.5 h-[34px] px-3 rounded-full text-[12px] font-semibold border transition-all duration-180 cursor-pointer active:scale-[0.97] ${
                          selected
                            ? chip.color
                              ? "shadow-[0_2px_8px_rgba(74,62,54,0.10)]"
                              : "bg-foreground text-background border-transparent shadow-[0_2px_8px_rgba(74,62,54,0.10)]"
                            : "bg-glass-strong border-glass-border text-foreground hover:bg-surface shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)]"
                        }`}
                      >
                        {chip.icon ? (
                          <CategoryIconGlyph
                            icon={chip.icon}
                            className="h-3.5 w-3.5 shrink-0"
                            strokeWidth={2}
                          />
                        ) : chip.color && !selected ? (
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: chip.color }}
                          />
                        ) : null}
                        <span className="truncate max-w-[140px]">
                          {chip.name}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setCategoryModalKey((k) => k + 1);
                      setCategoryModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 h-[34px] px-3 rounded-full text-[12px] font-semibold border border-dashed border-muted/45 bg-glass-subtle text-muted hover:text-foreground hover:bg-glass-strong transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
                    <span>Otra</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="tx-name"
                className="block text-xs font-semibold text-foreground"
              >
                Descripción{" "}
                <span className="text-muted font-normal">(opcional)</span>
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
                    type === "transfer"
                      ? "Ej: Aporte mensual, Retiro a efectivo..."
                      : "Ej: Compra USD MEP / Blue..."
                  }
                  className="w-full h-11 pl-10 pr-3.5 rounded-[14px] bg-glass-strong border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              </div>
            </div>
          )}

          {/* FECHA + HORA + NOTA */}
          <div className="space-y-3">
            <div className="grid grid-cols-[1fr_118px] items-end gap-3">
              <div className="space-y-1.5 min-w-0">
                <label
                  htmlFor="tx-date"
                  className="block text-xs font-semibold text-foreground"
                >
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
                <label
                  htmlFor="tx-time"
                  className="block text-xs font-semibold text-foreground"
                >
                  Hora
                </label>
                <input
                  id="tx-time"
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
                htmlFor="tx-note"
                className="block text-xs font-semibold text-foreground"
              >
                Nota <span className="text-muted font-normal">(opcional)</span>
              </label>
              <div className="relative">
                <FileText className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
                <input
                  id="tx-note"
                  name="note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nota opcional..."
                  className="w-full h-11 pl-10 pr-3.5 rounded-[14px] bg-glass-strong border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              </div>
            </div>
          </div>
        </form>
      </BottomSheet>

      <CategoryIconSelectorModal
        key={`cat-selector-${categoryModalKey}`}
        open={categoryModalOpen}
        kind={type === "income" ? "income" : "expense"}
        onClose={() => setCategoryModalOpen(false)}
        onCreated={(newCategory) => {
          setLocalCategories((prev) => {
            const key = normalizeKey(newCategory.name);
            if (prev.some((c) => c.kind === newCategory.kind && normalizeKey(c.name) === key)) {
              return prev;
            }
            return [...prev, newCategory];
          });
          setCategory(newCategory.name);
          onCategoryCreated?.(newCategory);
        }}
      />
    </>
  );
}
