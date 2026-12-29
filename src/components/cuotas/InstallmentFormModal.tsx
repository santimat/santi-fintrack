"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellRing,
  Calendar,
  CheckCircle2,
  Layers,
  Loader2,
  Minus,
  Plus,
} from "lucide-react";
import {
  createInstallment,
  updateInstallment,
  type InstallmentActionState,
} from "@/app/cuotas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { usePushNotifications } from "@/components/PushNotificationsManager";
import { WalletIcon } from "@/components/WalletIcon";
import {
  formatArsFromNumber,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import {
  formatReminderDaysLabel,
  QUICK_INSTALLMENT_OPTIONS,
  QUICK_REMINDER_DAYS_OPTIONS,
  type Installment,
  type InstallmentSettings,
} from "@/lib/installments";
import {
  computeReserveLimitMetrics,
  type Currency,
  type Reserve,
  type Wallet,
} from "@/lib/wallets";

const INITIAL_STATE: InstallmentActionState = {
  status: "idle",
  message: null,
};

const SUGGESTED_PROVIDERS = [
  "Mercado Crédito",
  "Naranja X",
  "Tarjeta de crédito",
  "Préstamo personal",
] as const;

interface InstallmentFormModalProps {
  open: boolean;
  wallets: Wallet[];
  reserves: Reserve[];
  usdRate: number | null;
  usdRateLabel: string | null;
  settings: InstallmentSettings;
  currentMonthlyArs: number;
  editingInstallment?: Installment | null;
  onClose: () => void;
}

export function InstallmentFormModal({
  open,
  wallets,
  reserves,
  usdRate,
  settings,
  currentMonthlyArs,
  editingInstallment = null,
  onClose,
}: InstallmentFormModalProps) {
  const isEditing = Boolean(editingInstallment);
  const activeWallets = wallets.filter(
    (w) => !w.archived || w.id === editingInstallment?.wallet_id
  );

  const [state, formAction, isPending] = useActionState(
    isEditing ? updateInstallment : createInstallment,
    INITIAL_STATE
  );

  const [name, setName] = useState(editingInstallment?.name ?? "");
  const [installmentsCount, setInstallmentsCount] = useState(
    editingInstallment ? String(editingInstallment.installments_count) : "6"
  );
  const [currency, setCurrency] = useState<Currency>(
    editingInstallment?.currency ?? "ARS"
  );
  const [installmentAmount, setInstallmentAmount] = useState(
    editingInstallment
      ? formatArsFromNumber(Number(editingInstallment.installment_amount))
      : ""
  );
  const [initialPaidCount, setInitialPaidCount] = useState(0);
  const [dueDay, setDueDay] = useState(
    editingInstallment?.due_day ? String(editingInstallment.due_day) : ""
  );
  const [reminderEnabled, setReminderEnabled] = useState(
    editingInstallment?.reminder_enabled ?? false
  );
  const [reminderDaysBefore, setReminderDaysBefore] = useState(
    editingInstallment ? String(editingInstallment.reminder_days_before) : "3"
  );
  const [provider, setProvider] = useState(
    editingInstallment?.provider ?? "Mercado Crédito"
  );
  const [walletId, setWalletId] = useState(
    editingInstallment?.wallet_id ?? activeWallets[0]?.id ?? ""
  );
  const [reserveId, setReserveId] = useState(
    editingInstallment?.reserve_id ?? ""
  );
  const [note, setNote] = useState(editingInstallment?.note ?? "");

  const push = usePushNotifications();

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const parsedCount = Math.max(0, Math.floor(Number(installmentsCount) || 0));
  const parsedAmount = Number(parseArsInput(installmentAmount)) || 0;
  const calculatedTotal =
    parsedCount > 0 && parsedAmount > 0
      ? Math.round(parsedCount * parsedAmount * 100) / 100
      : null;

  const clampedInitialPaid = Math.min(initialPaidCount, parsedCount);
  const remainingPreviewCount = Math.max(0, parsedCount - clampedInitialPaid);
  const remainingPreviewAmount =
    parsedAmount > 0
      ? Math.round(remainingPreviewCount * parsedAmount * 100) / 100
      : null;

  const limitWarningPreview = useMemo(() => {
    if (!settings.monthly_limit || settings.monthly_limit <= 0) return null;
    if (parsedAmount <= 0) return null;
    if (!isEditing && clampedInitialPaid >= parsedCount && parsedCount > 0) {
      return null;
    }

    const newCuotaArs =
      currency === "USD"
        ? usdRate && usdRate > 0
          ? Math.round(parsedAmount * usdRate * 100) / 100
          : 0
        : parsedAmount;

    if (newCuotaArs <= 0) return null;

    let baseMonthly = currentMonthlyArs;
    if (editingInstallment) {
      const prevCuotaArs =
        editingInstallment.currency === "USD"
          ? usdRate && usdRate > 0
            ? Math.round(editingInstallment.installment_amount * usdRate * 100) / 100
            : 0
          : editingInstallment.installment_amount;
      baseMonthly = Math.max(0, baseMonthly - prevCuotaArs);
    }

    const projectedMonthly = Math.round((baseMonthly + newCuotaArs) * 100) / 100;
    const { limitProgress, limitStatus } = computeReserveLimitMetrics(
      settings.monthly_limit,
      settings.alert_pct,
      projectedMonthly
    );

    if (limitStatus !== "warning" && limitStatus !== "exceeded") return null;

    return {
      projectedMonthly,
      limit: settings.monthly_limit,
      progress: Math.round(limitProgress ?? 0),
      status: limitStatus,
    };
  }, [
    settings,
    parsedAmount,
    isEditing,
    clampedInitialPaid,
    parsedCount,
    currency,
    usdRate,
    currentMonthlyArs,
    editingInstallment,
  ]);

  const formatMoney = (val: number) =>
    currency === "USD" ? formatUsd(val) : formatCurrency(val);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar compra en cuotas" : "Nueva compra en cuotas"}
      description="Se suma a tu Deuda pendiente y recién descuenta de tu billetera cuando pagás cada cuota."
    >
      <form action={formAction} className="space-y-4">
        {editingInstallment ? (
          <input type="hidden" name="id" value={editingInstallment.id} />
        ) : null}
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="wallet_id" value={walletId} />
        <input type="hidden" name="reserve_id" value={reserveId} />
        <input
          type="hidden"
          name="reminder_enabled"
          value={reminderEnabled ? "true" : "false"}
        />
        {!isEditing ? (
          <input
            type="hidden"
            name="initial_paid_count"
            value={String(clampedInitialPaid)}
          />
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

        <div className="space-y-1.5">
          <label htmlFor="inst-name" className="block text-xs font-medium text-foreground">
            Compra
          </label>
          <div className="relative">
            <Layers className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="inst-name"
              name="name"
              type="text"
              required
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Perfume, Bordado, Zapatillas..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Financiación / proveedor */}
        <div className="space-y-1.5">
          <label htmlFor="inst-provider" className="block text-xs font-medium text-foreground">
            Financiación <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="inst-provider"
            name="provider"
            type="text"
            autoComplete="off"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            placeholder="Ej: Mercado Crédito, Tarjeta..."
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_PROVIDERS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProvider(p)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer ${
                  provider === p
                    ? "bg-foreground text-background"
                    : "bg-pill text-foreground hover:bg-border"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Cantidad de cuotas */}
        <div className="space-y-2">
          <label htmlFor="inst-count" className="block text-xs font-medium text-foreground">
            Cantidad de cuotas
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_INSTALLMENT_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setInstallmentsCount(String(opt));
                  if (initialPaidCount > opt) setInitialPaidCount(opt);
                }}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums cursor-pointer ${
                  parsedCount === opt
                    ? "bg-foreground text-background"
                    : "bg-pill text-foreground hover:bg-border"
                }`}
              >
                {opt}x
              </button>
            ))}
          </div>
          <input
            id="inst-count"
            name="installments_count"
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            required
            value={installmentsCount}
            onChange={(e) => {
              setInstallmentsCount(e.target.value);
              const nextNum = Math.floor(Number(e.target.value) || 0);
              if (nextNum >= 0 && initialPaidCount > nextNum) {
                setInitialPaidCount(nextNum);
              }
            }}
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm font-medium tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40"
          />
        </div>

        {/* Monto por cuota + moneda */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="inst-amount" className="block text-xs font-medium text-foreground">
              Monto de cada cuota
            </label>
            <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold">
              {(["ARS", "USD"] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-2 py-0.5 rounded-md cursor-pointer ${
                    currency === cur ? "bg-foreground text-background" : "text-muted"
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
          <CurrencyInput
            id="inst-amount"
            name="installment_amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={installmentAmount}
            onChange={setInstallmentAmount}
          />
        </div>

        {calculatedTotal !== null ? (
          <div className="rounded-xl bg-background border border-border px-3.5 py-3 flex items-center justify-between gap-2 text-xs">
            <span className="text-muted">
              Total ({parsedCount} × {formatMoney(parsedAmount)})
            </span>
            <span className="text-base font-bold tabular-nums text-foreground">
              {formatMoney(calculatedTotal)}
            </span>
          </div>
        ) : null}

        {limitWarningPreview ? (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              limitWarningPreview.status === "exceeded"
                ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                : "bg-warning-soft border-warning/25 text-warning"
            }`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Con esta compra llegás al {limitWarningPreview.progress}% de tu límite
              mensual en cuotas ({formatCurrency(limitWarningPreview.projectedMonthly)} /{" "}
              {formatCurrency(limitWarningPreview.limit)}). Igual podés guardarla.
            </span>
          </div>
        ) : null}

        {!isEditing && parsedCount > 0 ? (
          <div className="rounded-xl bg-background/70 border border-border px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-foreground">
                  Cuotas que ya tenés pagas
                </p>
                <p className="text-[11px] text-muted">
                  No descuentan de tu saldo actual.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setInitialPaidCount((c) => Math.max(0, c - 1))}
                  disabled={clampedInitialPaid <= 0}
                  className="h-8 w-8 rounded-lg bg-pill text-foreground inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-10 text-center text-sm font-bold tabular-nums">
                  {clampedInitialPaid}/{parsedCount}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInitialPaidCount((c) => Math.min(parsedCount, c + 1))
                  }
                  disabled={clampedInitialPaid >= parsedCount}
                  className="h-8 w-8 rounded-lg bg-pill text-foreground inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            {clampedInitialPaid > 0 && remainingPreviewAmount !== null ? (
              <p className="text-[11px] font-medium text-income tabular-nums">
                Deuda restante: {remainingPreviewCount} cuotas ({formatMoney(remainingPreviewAmount)})
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Billetera habitual de pago */}
        {activeWallets.length > 0 ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              Billetera habitual para pagar <span className="text-muted font-normal">(opcional)</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {activeWallets.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWalletId(walletId === w.id ? "" : w.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    walletId === w.id
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <WalletIcon kind={w.kind} className="h-3.5 w-3.5 shrink-0" />
                  <span>{w.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {reserves.length > 0 ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              Reserva habitual <span className="text-muted font-normal">(opcional)</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setReserveId("")}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                  reserveId === ""
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-foreground border-border hover:bg-pill"
                }`}
              >
                Sin reserva
              </button>
              {reserves.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setReserveId(r.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    reserveId === r.id
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  <span>{r.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Día de vencimiento + recordatorio */}
        <div className="space-y-1.5">
          <label htmlFor="inst-due-day" className="block text-xs font-medium text-foreground">
            Día de vencimiento del mes{" "}
            <span className="text-muted font-normal">
              {reminderEnabled ? "(requerido)" : "(opcional)"}
            </span>
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="inst-due-day"
              name="due_day"
              type="number"
              min={1}
              max={31}
              required={reminderEnabled}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              placeholder="Ej: 11 (del 1 al 31)"
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40"
            />
          </div>
        </div>

        <div className="rounded-xl bg-background/70 border border-border p-3.5 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
            <span className="flex items-center gap-2 min-w-0">
              <Bell className="h-4 w-4 text-warning shrink-0" />
              <span className="text-xs font-semibold text-foreground">
                Recordatorio push antes del vencimiento
              </span>
            </span>
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="h-4 w-4 accent-brand-red rounded cursor-pointer shrink-0"
            />
          </label>

          {reminderEnabled ? (
            <div className="space-y-2 pt-2 border-t border-border/70">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_REMINDER_DAYS_OPTIONS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setReminderDaysBefore(String(days))}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      Number(reminderDaysBefore) === days
                        ? "bg-warning text-white"
                        : "bg-pill text-foreground hover:bg-border"
                    }`}
                  >
                    {formatReminderDaysLabel(days)}
                  </button>
                ))}
              </div>
              <input
                type="hidden"
                name="reminder_days_before"
                value={reminderDaysBefore}
              />
              {push.support === "ready" && !push.isSubscribed ? (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-surface border border-border px-3 py-2">
                  <span className="text-[11px] text-muted">
                    Activá push en este dispositivo:
                  </span>
                  <button
                    type="button"
                    onClick={() => void push.subscribe()}
                    disabled={push.busy}
                    className="h-7 px-2.5 rounded-lg bg-foreground text-background text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BellRing className="h-3 w-3 text-brand-red" />
                    <span>Activar</span>
                  </button>
                </div>
              ) : push.isSubscribed ? (
                <p className="text-[11px] text-income inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Push activas</span>
                </p>
              ) : null}
            </div>
          ) : (
            <input
              type="hidden"
              name="reminder_days_before"
              value={reminderDaysBefore}
            />
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="inst-note" className="block text-xs font-medium text-foreground">
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="inst-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: Sin interés, Mercado Libre..."
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="h-11 px-4 rounded-xl text-sm font-medium text-muted hover:bg-pill cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium flex items-center gap-2 hover:bg-ink-soft disabled:opacity-60 cursor-pointer"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{isEditing ? "Guardar cambios" : "Agregar compra"}</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
