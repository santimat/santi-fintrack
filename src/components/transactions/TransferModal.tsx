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
  ArrowUpDown,
  Check,
  PenLine,
} from "lucide-react";
import {
  createTransaction,
  type TransactionActionState,
} from "@/app/transacciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { DatePicker } from "@/components/DatePicker";
import { GlassButton, GlassSelectRow } from "@/components/ui";
import { WalletIcon } from "@/components/WalletIcon";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import { getTodayArgentinaTime } from "@/lib/transactions";
import {
  makePositionKey,
  type Currency,
  type ReserveWithBalances,
  type WalletWithBalances,
} from "@/lib/wallets";

const INITIAL_STATE: TransactionActionState = {
  status: "idle",
  message: null,
};

export interface TransferPrefill {
  currency?: Currency;
  fromWalletId?: string;
  fromReserveId?: string;
  toWalletId?: string;
  toReserveId?: string;
  amount?: number | null;
  name?: string;
}

interface TransferModalProps {
  open: boolean;
  defaultDate: string;
  wallets: WalletWithBalances[];
  reserves: ReserveWithBalances[];
  positionsByKey: Map<string, { ars: number; usd: number }>;
  prefill?: TransferPrefill;
  onClose: () => void;
}

interface EndpointChoice {
  key: string;
  walletId: string;
  reserveId: string;
  walletName: string;
  walletColor: string;
  walletKind: WalletWithBalances["kind"];
  reserveName: string | null;
  reserveColor: string | null;
  label: string;
  balance: number;
}

function fmtMoney(val: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(val) : formatCurrency(val);
}

export function TransferModal({
  open,
  defaultDate,
  wallets,
  reserves,
  positionsByKey,
  prefill,
  onClose,
}: TransferModalProps) {
  const formId = useId();
  const activeWallets = useMemo(
    () =>
      wallets.filter(
        (w) =>
          !w.archived ||
          w.id === prefill?.fromWalletId ||
          w.id === prefill?.toWalletId
      ),
    [wallets, prefill]
  );

  const fallbackWalletId = activeWallets[0]?.id ?? "";

  const [state, formAction, isPending] = useActionState(
    createTransaction,
    INITIAL_STATE
  );

  const [currency, setCurrency] = useState<Currency>(prefill?.currency ?? "ARS");
  const [amount, setAmount] = useState(
    prefill?.amount ? formatArsFromNumber(prefill.amount) : ""
  );
  const [fromWalletId, setFromWalletId] = useState(
    prefill?.fromWalletId ?? fallbackWalletId
  );
  const [fromReserveId, setFromReserveId] = useState(prefill?.fromReserveId ?? "");
  const [toWalletId, setToWalletId] = useState(
    prefill?.toWalletId ?? prefill?.fromWalletId ?? fallbackWalletId
  );
  const [toReserveId, setToReserveId] = useState(
    prefill?.toReserveId ?? ""
  );
  const [name, setName] = useState(prefill?.name ?? "");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState(() => getTodayArgentinaTime());
  const [pickerOpen, setPickerOpen] = useState<"from" | "to" | null>(null);
  const [swapCount, setSwapCount] = useState(0);
  const fromCardRef = useRef<HTMLDivElement>(null);
  const toCardRef = useRef<HTMLDivElement>(null);
  const prevSwapRectsRef = useRef<{ from: DOMRect; to: DOMRect } | null>(null);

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

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const originChoices = useMemo<EndpointChoice[]>(() => {
    const items: EndpointChoice[] = [];
    for (const w of activeWallets) {
      const avail = currency === "USD" ? w.availableUsd : w.availableArs;
      items.push({
        key: `${w.id}:`,
        walletId: w.id,
        reserveId: "",
        walletName: w.name,
        walletColor: w.color,
        walletKind: w.kind,
        reserveName: null,
        reserveColor: null,
        label: `${w.name} · Libre`,
        balance: avail,
      });

      for (const r of reserves) {
        const pos = positionsByKey.get(makePositionKey(w.id, r.id));
        const bal = pos ? (currency === "USD" ? pos.usd : pos.ars) : 0;
        if (bal > 0.005 || (fromWalletId === w.id && fromReserveId === r.id)) {
          items.push({
            key: `${w.id}:${r.id}`,
            walletId: w.id,
            reserveId: r.id,
            walletName: w.name,
            walletColor: w.color,
            walletKind: w.kind,
            reserveName: r.name,
            reserveColor: r.color,
            label: `${w.name} · Reserva ${r.name}`,
            balance: bal,
          });
        }
      }
    }
    return items;
  }, [activeWallets, reserves, positionsByKey, currency, fromWalletId, fromReserveId]);

  const destinationChoices = useMemo<EndpointChoice[]>(() => {
    const items: EndpointChoice[] = [];
    for (const w of activeWallets) {
      const avail = currency === "USD" ? w.availableUsd : w.availableArs;
      items.push({
        key: `${w.id}:`,
        walletId: w.id,
        reserveId: "",
        walletName: w.name,
        walletColor: w.color,
        walletKind: w.kind,
        reserveName: null,
        reserveColor: null,
        label: `${w.name} · Libre`,
        balance: avail,
      });

      for (const r of reserves) {
        const pos = positionsByKey.get(makePositionKey(w.id, r.id));
        const bal = pos ? (currency === "USD" ? pos.usd : pos.ars) : 0;
        items.push({
          key: `${w.id}:${r.id}`,
          walletId: w.id,
          reserveId: r.id,
          walletName: w.name,
          walletColor: w.color,
          walletKind: w.kind,
          reserveName: r.name,
          reserveColor: r.color,
          label: `${w.name} · Reserva ${r.name}`,
          balance: bal,
        });
      }
    }
    return items;
  }, [activeWallets, reserves, positionsByKey, currency]);

  const selectedOrigin =
    originChoices.find(
      (c) => c.walletId === fromWalletId && c.reserveId === fromReserveId
    ) ?? originChoices[0] ?? null;

  const selectedDest =
    destinationChoices.find(
      (c) => c.walletId === toWalletId && c.reserveId === toReserveId
    ) ?? destinationChoices[0] ?? null;

  const isSameEndpoint =
    fromWalletId === toWalletId && fromReserveId === toReserveId;

  const numericAmount = parseArsInput(amount);

  if (activeWallets.length === 0) {
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        title="Primero creá una billetera"
        description="Necesitás al menos una billetera para realizar transferencias o reservas."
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
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title="Transferir o reservar"
      description="Mové dinero entre billeteras o apartá en una reserva"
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
              disabled={isSameEndpoint}
              icon={<Check className="h-4 w-4" strokeWidth={2.4} />}
              label={isPending ? "Confirmando..." : "Confirmar transferencia"}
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
              disabled={isSameEndpoint}
              icon={<Check className="h-4 w-4" strokeWidth={2.4} />}
              label={isPending ? "Confirmando..." : "Confirmar transferencia"}
              className="h-12 text-[14px]"
            />
          </div>
        </>
      }
    >
      <form id={formId} action={formAction} className="space-y-4">
        <input type="hidden" name="type" value="transfer" />
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="amount" value={numericAmount} />
        <input type="hidden" name="from_wallet_id" value={fromWalletId} />
        <input type="hidden" name="from_reserve_id" value={fromReserveId} />
        <input type="hidden" name="to_wallet_id" value={toWalletId} />
        <input type="hidden" name="to_reserve_id" value={toReserveId} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Hero Monto */}
        <div className="rounded-[var(--radius-lg)] bg-glass-subtle border border-glass-border shadow-[inset_0_1px_0_var(--glass-inset)] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="transfer-amount"
              className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted"
            >
              Monto a transferir
            </label>
            <div className="inline-flex rounded-full bg-pill p-0.5 text-[11px] font-bold">
              {(["ARS", "USD"] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                    currency === cur
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[22px] sm:text-[26px] font-bold text-muted select-none">
              {currency === "USD" ? "US$" : "$"}
            </span>
            <input
              id="transfer-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              value={amount}
              onChange={(e) => setAmount(formatArsInput(e.target.value))}
              placeholder="0"
              className="w-full min-w-0 bg-transparent font-mono text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-[1.08] tabular-nums text-foreground placeholder:text-muted/40 focus:outline-none"
            />
          </div>
        </div>

        {/* Origen -> Destino */}
        <div className="relative space-y-2">
          <div ref={fromCardRef} className="space-y-1.5">
            <GlassSelectRow
              id="transfer-origin"
              label="Origen · De dónde sale"
              value={selectedOrigin?.label ?? "Seleccionar"}
              meta={selectedOrigin ? fmtMoney(selectedOrigin.balance, currency) : undefined}
              accentColor={selectedOrigin?.walletColor}
              icon={
                selectedOrigin ? (
                  <WalletIcon
                    kind={selectedOrigin.walletKind}
                    name={selectedOrigin.walletName}
                    className="h-4 w-4"
                  />
                ) : undefined
              }
              expanded={pickerOpen === "from"}
              onClick={() => setPickerOpen((prev) => (prev === "from" ? null : "from"))}
            />

            {pickerOpen === "from" ? (
              <div
                role="listbox"
                aria-label="Elegir origen"
                onTouchStart={(e) => e.stopPropagation()}
                className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover border border-glass-border backdrop-blur-xl p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-48 overflow-y-auto space-y-0.5"
              >
                {originChoices.map((c) => {
                  const active =
                    c.walletId === fromWalletId && c.reserveId === fromReserveId;
                  return (
                    <button
                      key={`from-${c.key}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setFromWalletId(c.walletId);
                        setFromReserveId(c.reserveId);
                        setPickerOpen(null);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-foreground text-background"
                          : "text-foreground hover:bg-pill"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {!c.reserveColor ? (
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                              active ? "ring-1 ring-background/30" : ""
                            }`}
                            style={{ backgroundColor: c.walletColor, color: "#FFFBF7" }}
                          >
                            <WalletIcon
                              kind={c.walletKind}
                              name={c.walletName}
                              className="h-3 w-3 shrink-0"
                            />
                          </span>
                        ) : (
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.reserveColor }}
                          />
                        )}
                        <span className="truncate">{c.label}</span>
                      </span>
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                          active ? "text-background/80" : "text-muted"
                        }`}
                      >
                        {fmtMoney(c.balance, currency)}
                      </span>
                    </button>
                  );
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
                setPickerOpen(null);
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
              id="transfer-destination"
              label="Destino · Adónde va"
              value={selectedDest?.label ?? "Seleccionar"}
              meta={selectedDest ? fmtMoney(selectedDest.balance, currency) : undefined}
              accentColor={selectedDest?.walletColor}
              icon={
                selectedDest ? (
                  <WalletIcon
                    kind={selectedDest.walletKind}
                    name={selectedDest.walletName}
                    className="h-4 w-4"
                  />
                ) : undefined
              }
              expanded={pickerOpen === "to"}
              onClick={() => setPickerOpen((prev) => (prev === "to" ? null : "to"))}
            />

            {pickerOpen === "to" ? (
              <div
                role="listbox"
                aria-label="Elegir destino"
                onTouchStart={(e) => e.stopPropagation()}
                className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover border border-glass-border backdrop-blur-xl p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-48 overflow-y-auto space-y-0.5"
              >
                {destinationChoices.map((c) => {
                  const active =
                    c.walletId === toWalletId && c.reserveId === toReserveId;
                  return (
                    <button
                      key={`to-${c.key}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setToWalletId(c.walletId);
                        setToReserveId(c.reserveId);
                        setPickerOpen(null);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-foreground text-background"
                          : "text-foreground hover:bg-pill"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {!c.reserveColor ? (
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                              active ? "ring-1 ring-background/30" : ""
                            }`}
                            style={{ backgroundColor: c.walletColor, color: "#FFFBF7" }}
                          >
                            <WalletIcon
                              kind={c.walletKind}
                              name={c.walletName}
                              className="h-3 w-3 shrink-0"
                            />
                          </span>
                        ) : (
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.reserveColor }}
                          />
                        )}
                        <span className="truncate">{c.label}</span>
                      </span>
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                          active ? "text-background/80" : "text-muted"
                        }`}
                      >
                        {fmtMoney(c.balance, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        {isSameEndpoint ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-sm)] bg-warning-soft border border-warning/25 px-3 py-2 text-[11px] font-medium text-warning">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>Elegí una billetera o reserva diferente para el destino.</span>
          </div>
        ) : null}

        {/* Descripción + Fecha + Hora */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="transfer-name"
              className="block text-xs font-semibold text-foreground"
            >
              Descripción{" "}
              <span className="text-muted font-normal">(opcional)</span>
            </label>
            <div className="relative">
              <PenLine className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
              <input
                id="transfer-name"
                name="name"
                type="text"
                autoComplete="off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Aporte mensual vacaciones"
                className="w-full h-11 pl-10 pr-3.5 rounded-[14px] bg-glass-strong border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
              />
            </div>
          </div>

          <div className="grid grid-cols-[1fr_118px] items-end gap-3">
            <div className="space-y-1.5 min-w-0">
              <label
                htmlFor="transfer-date"
                className="block text-xs font-semibold text-foreground"
              >
                Fecha
              </label>
              <DatePicker
                id="transfer-date"
                name="transaction_date"
                required
                value={date}
                onChange={setDate}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="transfer-time"
                className="block text-xs font-semibold text-foreground"
              >
                Hora
              </label>
              <input
                id="transfer-time"
                name="transaction_time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full h-11 px-3 rounded-[14px] bg-surface/80 border border-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] font-mono text-sm tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
              />
            </div>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
