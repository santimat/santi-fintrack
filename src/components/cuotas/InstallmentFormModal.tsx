"use client";

import { useActionState, useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Layers,
  Minus,
  Plus,
} from "lucide-react";
import {
  createInstallment,
  updateInstallment,
  type InstallmentActionState,
} from "@/app/cuotas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { usePushNotifications } from "@/components/PushNotificationsManager";
import { SelectField } from "@/components/SelectField";
import { GlassButton } from "@/components/ui";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import {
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

function formatCompactReminderLabel(days: number): string {
  if (days <= 0) return "El día";
  if (days === 3) return "3d antes";
  return `${days}d`;
}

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
  const formId = useId();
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
  const numericAmountStr = parseArsInput(installmentAmount);
  const parsedAmount = Number(numericAmountStr) || 0;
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
            ? Math.round(editingInstallment.installment_amount * usdRate * 100) /
              100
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

  const isCustomProvider =
    provider.trim().length > 0 &&
    !SUGGESTED_PROVIDERS.includes(
      provider as (typeof SUGGESTED_PROVIDERS)[number]
    );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar compra en cuotas" : "Nueva compra en cuotas"}
      description="Se suma a tu Deuda pendiente y recién descuenta de tu billetera cuando pagás cada cuota."
      footer={
        <div className="flex items-center justify-end gap-2.5">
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
            tone="primary"
            size="md"
            loading={isPending}
            icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
            label={isEditing ? "Guardar cambios" : "Agregar compra"}
          />
        </div>
      }
    >
      <form id={formId} action={formAction} className="space-y-3">
        {editingInstallment ? (
          <input type="hidden" name="id" value={editingInstallment.id} />
        ) : null}
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="wallet_id" value={walletId} />
        <input type="hidden" name="reserve_id" value={reserveId} />
        <input type="hidden" name="installment_amount" value={numericAmountStr} />
        <input
          type="hidden"
          name="reminder_enabled"
          value={reminderEnabled ? "true" : "false"}
        />
        <input
          type="hidden"
          name="reminder_days_before"
          value={reminderDaysBefore}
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
            className="flex items-start gap-2 rounded-[12px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Compra */}
        <div className="space-y-1.5">
          <label
            htmlFor="inst-name"
            className="block text-[11.5px] font-semibold text-foreground pl-0.5"
          >
            Compra
          </label>
          <div className="relative">
            <Layers className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
            <input
              id="inst-name"
              name="name"
              type="text"
              required
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Monitor Samsung, Zapatillas..."
              className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-glass-border shadow-[0_2px_8px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] text-[13px] font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
            />
          </div>
        </div>

        {/* Financiación / proveedor */}
        <div className="space-y-1.5">
          <label
            htmlFor="inst-provider"
            className="block text-[11.5px] font-semibold text-foreground pl-0.5"
          >
            Financiación{" "}
            <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_PROVIDERS.map((p) => {
              const active = provider === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  className={`h-[26px] px-2.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                    active
                      ? "bg-foreground text-background border-transparent shadow-[0_2px_6px_rgba(74,62,54,0.10)]"
                      : "bg-pill text-foreground border-transparent hover:bg-border/75"
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
          <input
            id="inst-provider"
            name="provider"
            type="text"
            autoComplete="off"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            placeholder="Otra financiación (ej: Banco Galicia...)"
            className={`w-full h-9 px-3 rounded-[12px] bg-glass-subtle border text-[12px] font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all ${
              isCustomProvider ? "border-brand-red/50" : "border-glass-border"
            }`}
          />
        </div>

        {/* Cuotas + Monto por cuota (2-column hero well) */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.15fr] gap-2.5">
          {/* Cantidad de cuotas */}
          <div className="glass-well rounded-[14px] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="inst-count"
                className="text-[11px] font-semibold text-foreground"
              >
                Cantidad de cuotas
              </label>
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
                aria-label="Cantidad de cuotas personalizada"
                className="w-14 h-7 px-2 rounded-[8px] bg-glass-strong border border-glass-border text-center font-mono text-[12px] font-bold tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {QUICK_INSTALLMENT_OPTIONS.map((opt) => {
                const active = parsedCount === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setInstallmentsCount(String(opt));
                      if (initialPaidCount > opt) setInitialPaidCount(opt);
                    }}
                    className={`h-[24px] px-2 rounded-full font-mono text-[10.5px] font-bold tabular-nums border transition-all cursor-pointer ${
                      active
                        ? "bg-foreground text-background border-transparent"
                        : "bg-pill text-foreground border-transparent hover:bg-border/75"
                    }`}
                  >
                    {opt}x
                  </button>
                );
              })}
            </div>

            <div className="mt-auto font-mono text-[11px] text-muted tabular-nums">
              Seleccionado:{" "}
              <strong className="text-foreground">
                {parsedCount} {parsedCount === 1 ? "cuota" : "cuotas"}
              </strong>
            </div>
          </div>

          {/* Monto de cada cuota */}
          <div className="glass-well rounded-[14px] p-3 flex flex-col justify-between gap-2 focus-within:ring-2 focus-within:ring-brand-red/30 transition-all">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="inst-amount"
                className="text-[11px] font-semibold text-foreground"
              >
                Monto de cada cuota
              </label>
              <div className="inline-flex p-0.5 rounded-full bg-pill gap-0.5">
                {(["ARS", "USD"] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`h-6 px-2.5 rounded-full font-mono text-[10px] font-bold transition-all cursor-pointer ${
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

            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-[18px] font-bold text-brand-red select-none shrink-0">
                {currency === "USD" ? "US$" : "$"}
              </span>
              <input
                id="inst-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                value={installmentAmount}
                onChange={(e) =>
                  setInstallmentAmount(formatArsInput(e.target.value))
                }
                placeholder="0"
                className="w-full min-w-0 bg-transparent font-mono text-[24px] font-bold tracking-[-0.03em] text-foreground placeholder:text-muted/45 tabular-nums focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
              {calculatedTotal !== null ? (
                <>
                  <span className="truncate">
                    Total ({parsedCount} × {formatMoney(parsedAmount)})
                  </span>
                  <strong className="font-mono text-foreground shrink-0">
                    {formatMoney(calculatedTotal)}
                  </strong>
                </>
              ) : (
                <span>Ingresá el valor de la cuota</span>
              )}
            </div>
          </div>
        </div>

        {/* Live Limit Warning Preview */}
        {limitWarningPreview ? (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-[12px] border px-3 py-2.5 text-[11.5px] leading-snug ${
              limitWarningPreview.status === "exceeded"
                ? "bg-brand-red-soft border-brand-red/22 text-brand-red"
                : "bg-warning-soft border-warning/25 text-warning"
            }`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Con esta compra llegás al{" "}
              <strong className="font-mono">
                {limitWarningPreview.progress}%
              </strong>{" "}
              de tu límite mensual (
              <strong className="font-mono">
                {formatCurrency(limitWarningPreview.projectedMonthly)} /{" "}
                {formatCurrency(limitWarningPreview.limit)}
              </strong>
              ). Igual podés guardarla.
            </span>
          </div>
        ) : null}

        {/* Cuotas ya pagas stepper */}
        {!isEditing && parsedCount > 0 ? (
          <div className="glass-well rounded-[14px] px-3 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11.5px] font-semibold text-foreground">
                  Cuotas que ya tenés pagas
                </p>
                <p className="text-[10.5px] text-muted">
                  No descuentan de tu saldo actual.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setInitialPaidCount((c) => Math.max(0, c - 1))
                  }
                  disabled={clampedInitialPaid <= 0}
                  aria-label="Restar cuota paga"
                  className="h-7 w-7 rounded-[8px] border border-border/80 bg-pill text-foreground inline-flex items-center justify-center disabled:opacity-40 cursor-pointer hover:bg-border/70 transition-colors"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-9 text-center font-mono text-[13px] font-bold tabular-nums text-foreground">
                  {clampedInitialPaid}/{parsedCount}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInitialPaidCount((c) => Math.min(parsedCount, c + 1))
                  }
                  disabled={clampedInitialPaid >= parsedCount}
                  aria-label="Sumar cuota paga"
                  className="h-7 w-7 rounded-[8px] border border-border/80 bg-pill text-foreground inline-flex items-center justify-center disabled:opacity-40 cursor-pointer hover:bg-border/70 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            {clampedInitialPaid > 0 && remainingPreviewAmount !== null ? (
              <p className="text-[11px] font-semibold text-income tabular-nums">
                Deuda restante: {remainingPreviewCount} cuotas (
                {formatMoney(remainingPreviewAmount)})
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Billetera & Reserva habitual */}
        {activeWallets.length > 0 || reserves.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {activeWallets.length > 0 ? (
              <div className="space-y-1">
                <label
                  htmlFor="inst-wallet"
                  className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-muted pl-0.5"
                >
                  Billetera habitual
                </label>
                <SelectField
                  id="inst-wallet"
                  compact
                  surface="surface"
                  value={walletId}
                  onChange={setWalletId}
                  ariaLabel="Billetera habitual para pagar"
                  options={[
                    { value: "", label: "Ninguna", muted: true },
                    ...activeWallets.map((w) => ({
                      value: w.id,
                      label: w.name,
                      color: w.color,
                      walletKind: w.kind,
                    })),
                  ]}
                />
              </div>
            ) : null}

            {reserves.length > 0 ? (
              <div className="space-y-1">
                <label
                  htmlFor="inst-reserve"
                  className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-muted pl-0.5"
                >
                  Reserva habitual
                </label>
                <SelectField
                  id="inst-reserve"
                  compact
                  surface="surface"
                  value={reserveId}
                  onChange={setReserveId}
                  ariaLabel="Reserva habitual"
                  options={[
                    { value: "", label: "Sin reserva", muted: true },
                    ...reserves.map((r) => ({
                      value: r.id,
                      label: r.name,
                      color: r.color,
                    })),
                  ]}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Día de vencimiento + Nota */}
        <div className="grid grid-cols-1 sm:grid-cols-[0.85fr_1.35fr] gap-2.5">
          <div className="space-y-1">
            <label
              htmlFor="inst-due-day"
              className="block text-[11.5px] font-semibold text-foreground pl-0.5"
            >
              Día vencimiento{" "}
              <span className="text-muted font-normal">
                {reminderEnabled ? "(req.)" : "(opc.)"}
              </span>
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
              <input
                id="inst-due-day"
                name="due_day"
                type="number"
                min={1}
                max={31}
                required={reminderEnabled}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="1 - 31"
                className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-glass-border shadow-[0_2px_8px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] font-mono text-[13px] font-semibold tabular-nums text-foreground placeholder:text-muted/70 placeholder:font-sans placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="inst-note"
              className="block text-[11.5px] font-semibold text-foreground pl-0.5"
            >
              Nota <span className="text-muted font-normal">(opcional)</span>
            </label>
            <input
              id="inst-note"
              name="note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Sin interés, Mercado Libre..."
              className="w-full h-10 px-3 rounded-[12px] bg-glass-strong border border-glass-border shadow-[0_2px_8px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] text-[13px] font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
            />
          </div>
        </div>

        {/* Push reminder toggle card */}
        <div className="glass-well rounded-[14px] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 min-w-0">
              <Bell className="h-[15px] w-[15px] text-warning shrink-0" />
              <span className="text-[11.5px] font-semibold text-foreground">
                Recordatorio push antes del vencimiento
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={reminderEnabled}
              aria-label="Activar recordatorio push"
              onClick={() => setReminderEnabled((prev) => !prev)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/50 ${
                reminderEnabled ? "bg-brand-red" : "bg-pill border border-border"
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(74,62,54,0.16)] transition-transform ${
                  reminderEnabled ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {reminderEnabled ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--glass-divider)]">
              <div className="flex flex-wrap gap-1">
                {QUICK_REMINDER_DAYS_OPTIONS.map((days) => {
                  const active = Number(reminderDaysBefore) === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setReminderDaysBefore(String(days))}
                      className={`h-[24px] px-2 rounded-full text-[10.5px] font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-warning text-on-accent shadow-[0_3px_8px_rgba(184,110,20,0.25)]"
                          : "bg-pill text-foreground hover:bg-border/75"
                      }`}
                    >
                      {formatCompactReminderLabel(days)}
                    </button>
                  );
                })}
              </div>

              {push.support === "ready" && !push.isSubscribed ? (
                <button
                  type="button"
                  onClick={() => void push.subscribe()}
                  disabled={push.busy}
                  className="h-6 px-2.5 rounded-full bg-foreground text-background text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-ink-soft disabled:opacity-50"
                >
                  <BellRing className="h-3 w-3 text-brand-red" />
                  <span>Activar push</span>
                </button>
              ) : push.isSubscribed ? (
                <span className="text-[10.5px] font-semibold text-income inline-flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Push activas</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

      </form>
    </BottomSheet>
  );
}
