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
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import { usePushNotifications } from "@/components/PushNotificationsManager";
import { computeBudgetLimitMetrics, type BudgetCurrency } from "@/lib/budgets";
import {
  formatArsFromNumber,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import { normalizeTagKey } from "@/lib/incomes";
import {
  formatReminderDaysLabel,
  QUICK_REMINDER_DAYS_OPTIONS,
  type BudgetInstallment,
  type InstallmentSettings,
} from "@/lib/installments";
import {
  mergePaymentMethodSuggestions,
  QUICK_INSTALLMENT_OPTIONS,
  SUGGESTED_EXPENSE_PAYMENT_METHODS,
} from "@/lib/payment-methods";

const INITIAL_STATE: InstallmentActionState = {
  status: "idle",
  message: null,
};

interface InstallmentFormModalProps {
  open: boolean;
  existingPaymentMethods?: string[];
  usdRate: number | null;
  usdRateLabel: string | null;
  settings: InstallmentSettings;
  currentMonthlyArs: number;
  editingInstallment?: BudgetInstallment | null;
  onClose: () => void;
}

export function InstallmentFormModal({
  open,
  existingPaymentMethods = [],
  usdRate,
  usdRateLabel,
  settings,
  currentMonthlyArs,
  editingInstallment = null,
  onClose,
}: InstallmentFormModalProps) {
  const isEditing = Boolean(editingInstallment);
  const actionFn = isEditing ? updateInstallment : createInstallment;

  const [state, formAction, isPending] = useActionState(
    actionFn,
    INITIAL_STATE
  );

  const [name, setName] = useState(editingInstallment?.name ?? "");
  const [installmentsCount, setInstallmentsCount] = useState(
    editingInstallment ? String(editingInstallment.installments_count) : "6"
  );
  const [currency, setCurrency] = useState<BudgetCurrency>(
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
  const [paymentMethod, setPaymentMethod] = useState(
    editingInstallment?.payment_method ?? ""
  );
  const [note, setNote] = useState(editingInstallment?.note ?? "");

  const push = usePushNotifications();

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const paymentSuggestions = useMemo(
    () =>
      mergePaymentMethodSuggestions(
        SUGGESTED_EXPENSE_PAYMENT_METHODS,
        existingPaymentMethods
      ),
    [existingPaymentMethods]
  );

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

  const estimatedTotalArs =
    currency === "USD" && calculatedTotal && usdRate && usdRate > 0
      ? Math.round(calculatedTotal * usdRate * 100) / 100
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
    const { limitProgress, limitStatus } = computeBudgetLimitMetrics(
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
      description={
        isEditing
          ? "Modificá los datos, vencimiento o recordatorio de esta compra."
          : "Cargá las cuotas y el monto mensual. El total se calcula solo."
      }
    >
      <form action={formAction} className="space-y-4">
        {editingInstallment ? (
          <input type="hidden" name="id" value={editingInstallment.id} />
        ) : null}
        <input type="hidden" name="currency" value={currency} />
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

        {/* Nombre de la compra */}
        <div className="space-y-1.5">
          <label
            htmlFor="inst-name"
            className="block text-xs font-medium text-foreground"
          >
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
              placeholder="Ej: Heladera, Zapatillas Nike, Pasajes..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Cantidad de cuotas */}
        <div className="space-y-2">
          <label
            htmlFor="inst-count"
            className="block text-xs font-medium text-foreground"
          >
            Cantidad de cuotas
          </label>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_INSTALLMENT_OPTIONS.map((opt) => {
              const selected = parsedCount === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setInstallmentsCount(String(opt));
                    if (initialPaidCount > opt) setInitialPaidCount(opt);
                  }}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    selected
                      ? "bg-foreground text-background"
                      : "bg-pill text-foreground hover:bg-border"
                  }`}
                >
                  {opt}x
                </button>
              );
            })}
          </div>

          <input
            id="inst-count"
            name="installments_count"
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            step={1}
            required
            value={installmentsCount}
            onChange={(e) => {
              setInstallmentsCount(e.target.value);
              const nextNum = Math.floor(Number(e.target.value) || 0);
              if (nextNum >= 0 && initialPaidCount > nextNum) {
                setInitialPaidCount(nextNum);
              }
            }}
            placeholder="Ej: 12"
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm font-medium tabular-nums text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
        </div>

        {/* Monto por cuota + moneda */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="inst-amount"
              className="block text-xs font-medium text-foreground"
            >
              Monto de cada cuota
            </label>
            <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setCurrency("ARS")}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  currency === "ARS"
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                ARS
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  currency === "USD"
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                USD
              </button>
            </div>
          </div>

          <CurrencyInput
            id="inst-amount"
            name="installment_amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={installmentAmount}
            onChange={setInstallmentAmount}
            placeholder={currency === "USD" ? "Ej: 45" : "Ej: 25.000"}
          />
        </div>

        {/* Resumen total calculado automáticamente */}
        {calculatedTotal !== null ? (
          <div className="rounded-xl bg-background border border-border px-3.5 py-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted">
                Total calculado ({parsedCount}{" "}
                {parsedCount === 1 ? "cuota" : "cuotas"} ×{" "}
                {formatMoney(parsedAmount)})
              </span>
              <span className="text-base font-bold tabular-nums text-foreground">
                {formatMoney(calculatedTotal)}
              </span>
            </div>
            {estimatedTotalArs !== null && usdRate ? (
              <p className="text-[11px] text-muted tabular-nums text-right">
                ≈ {formatCurrency(estimatedTotalArs)} (
                {usdRateLabel ?? "Dólar"}: {formatCurrency(usdRate)})
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Advertencia preventiva de límite mensual (no bloqueante) */}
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
              {limitWarningPreview.status === "exceeded"
                ? limitWarningPreview.projectedMonthly >
                  limitWarningPreview.limit
                  ? `Advertencia: con esta compra superarías tu límite mensual en cuotas por ${formatCurrency(limitWarningPreview.projectedMonthly - limitWarningPreview.limit)} (${formatCurrency(limitWarningPreview.projectedMonthly)} / ${formatCurrency(limitWarningPreview.limit)}). Igual podés guardarla.`
                  : `Advertencia: con esta compra alcanzás el 100% de tu límite mensual en cuotas (${formatCurrency(limitWarningPreview.limit)}). Igual podés guardarla.`
                : `Advertencia: con esta compra llegás al ${limitWarningPreview.progress}% de tu límite mensual en cuotas (${formatCurrency(limitWarningPreview.projectedMonthly)} / ${formatCurrency(limitWarningPreview.limit)}).`}
            </span>
          </div>
        ) : null}

        {/* Cuotas ya pagas (solo al crear) */}
        {!isEditing && parsedCount > 0 ? (
          <div className="rounded-xl bg-background/70 border border-border px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-foreground">
                  Cuotas que ya tenés pagas
                </p>
                <p className="text-[11px] text-muted">
                  Se marcan como pagas sin sumar gasto a tu balance actual.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setInitialPaidCount((c) => Math.max(0, c - 1))
                  }
                  disabled={clampedInitialPaid <= 0}
                  aria-label="Restar cuota paga"
                  className="h-8 w-8 rounded-lg bg-pill text-foreground inline-flex items-center justify-center hover:bg-border disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-10 text-center text-sm font-bold tabular-nums text-foreground">
                  {clampedInitialPaid}/{parsedCount}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInitialPaidCount((c) => Math.min(parsedCount, c + 1))
                  }
                  disabled={clampedInitialPaid >= parsedCount}
                  aria-label="Sumar cuota paga"
                  className="h-8 w-8 rounded-lg bg-pill text-foreground inline-flex items-center justify-center hover:bg-border disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {clampedInitialPaid > 0 && remainingPreviewAmount !== null ? (
              <p className="text-[11px] font-medium text-income tabular-nums">
                {remainingPreviewCount === 0
                  ? "Todas las cuotas quedarían marcadas como pagas."
                  : `Te faltarían ${remainingPreviewCount} ${
                      remainingPreviewCount === 1 ? "cuota" : "cuotas"
                    } (${formatMoney(remainingPreviewAmount)})`}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Día de vencimiento del mes */}
        <div className="space-y-1.5">
          <label
            htmlFor="inst-due-day"
            className="block text-xs font-medium text-foreground"
          >
            Día de vencimiento del mes{" "}
            <span className="text-muted font-normal">
              {reminderEnabled ? "(requerido para recordar)" : "(opcional)"}
            </span>
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="inst-due-day"
              name="due_day"
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              step={1}
              required={reminderEnabled}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              placeholder="Ej: 10 (del 1 al 31)"
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm tabular-nums text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Recordatorio con X días de anticipación */}
        <div className="rounded-xl bg-background/70 border border-border p-3.5 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
            <span className="flex items-center gap-2 min-w-0">
              <Bell className="h-4 w-4 text-warning shrink-0" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-foreground">
                  Recordatorio en el celu
                </span>
                <span className="block text-[11px] text-muted">
                  Notificación push antes de cada vencimiento
                </span>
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
            <div className="space-y-2.5 pt-2 border-t border-border/70">
              <div className="space-y-1.5">
                <label
                  htmlFor="inst-reminder-days"
                  className="block text-xs font-medium text-foreground"
                >
                  Avisarme con anticipación
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REMINDER_DAYS_OPTIONS.map((days) => {
                    const selected = Number(reminderDaysBefore) === days;
                    return (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setReminderDaysBefore(String(days))}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                          selected
                            ? "bg-warning text-white"
                            : "bg-pill text-foreground hover:bg-border"
                        }`}
                      >
                        {formatReminderDaysLabel(days)}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <input
                    id="inst-reminder-days"
                    name="reminder_days_before"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={30}
                    step={1}
                    value={reminderDaysBefore}
                    onChange={(e) => setReminderDaysBefore(e.target.value)}
                    className="w-20 h-9 px-3 rounded-lg bg-surface border border-border text-xs font-semibold tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40"
                  />
                  <span className="text-xs text-muted">
                    días antes del vencimiento (0 = mismo día)
                  </span>
                </div>
              </div>

              {push.support === "ready" && !push.isSubscribed ? (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-surface border border-border px-3 py-2">
                  <span className="text-[11px] text-muted">
                    Activá las notificaciones en este dispositivo:
                  </span>
                  <button
                    type="button"
                    onClick={() => void push.subscribe()}
                    disabled={push.busy}
                    className="h-7 px-2.5 rounded-lg bg-foreground text-background text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {push.busy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <BellRing className="h-3 w-3 text-brand-red" />
                    )}
                    <span>Activar</span>
                  </button>
                </div>
              ) : push.isSubscribed ? (
                <p className="text-[11px] text-income font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Notificaciones push activas en este dispositivo.</span>
                </p>
              ) : null}

              {push.error ? (
                <p className="text-[11px] text-brand-red">{push.error}</p>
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

        {/* Medio de pago opcional */}
        <div className="space-y-2">
          <label
            htmlFor="inst-payment-method"
            className="block text-xs font-medium text-foreground"
          >
            Medio de pago{" "}
            <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <PaymentMethodIcon
              method={paymentMethod}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
            />
            <input
              id="inst-payment-method"
              name="payment_method"
              type="text"
              autoComplete="off"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              placeholder="Ej: Tarjeta de crédito, Visa, Mercado Pago..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-0.5">
            {paymentSuggestions.map((method) => {
              const selected =
                normalizeTagKey(method) === normalizeTagKey(paymentMethod);
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(selected ? "" : method)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    selected
                      ? "bg-foreground text-background"
                      : "bg-pill text-foreground hover:bg-border"
                  }`}
                >
                  <PaymentMethodIcon
                    method={method}
                    className="h-3 w-3 shrink-0"
                  />
                  <span>{method}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Nota opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="inst-note"
            className="block text-xs font-medium text-foreground"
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
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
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
              <span>{isEditing ? "Guardar cambios" : "Agregar compra"}</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
