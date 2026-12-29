"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Repeat,
} from "lucide-react";
import {
  createBudgetSubscription,
  updateBudgetSubscription,
  type BudgetActionState,
} from "@/app/reservas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import { usePushNotifications } from "@/components/PushNotificationsManager";
import {
  addDaysToIsoDate,
  QUICK_TRIAL_DURATION_DAYS,
  type BudgetCurrency,
  type BudgetSubscription,
} from "@/lib/budgets";
import {
  formatArsFromNumber,
  formatCurrency,
  formatDate,
  getTodayIsoDate,
  parseArsInput,
} from "@/lib/format";
import { normalizeTagKey } from "@/lib/incomes";
import {
  diffIsoDatesInDays,
  formatReminderDaysLabel,
  QUICK_REMINDER_DAYS_OPTIONS,
} from "@/lib/installments";
import {
  mergePaymentMethodSuggestions,
  SUGGESTED_EXPENSE_PAYMENT_METHODS,
} from "@/lib/payment-methods";

const INITIAL_STATE: BudgetActionState = {
  status: "idle",
  message: null,
};

const POPULAR_SERVICES = [
  "Spotify",
  "Netflix",
  "YouTube",
  "iCloud",
  "ChatGPT",
  "Disney+",
  "Amazon Prime",
  "Gimnasio",
] as const;

interface BudgetSubscriptionModalProps {
  open: boolean;
  budgetId: string;
  budgetName: string;
  todayIso?: string;
  existingPaymentMethods?: string[];
  subscriptionUsdRate: number | null;
  subscriptionUsdRateLabel: string | null;
  editingSubscription?: BudgetSubscription | null;
  onClose: () => void;
}

export function BudgetSubscriptionModal({
  open,
  budgetId,
  budgetName,
  todayIso,
  existingPaymentMethods = [],
  subscriptionUsdRate,
  subscriptionUsdRateLabel,
  editingSubscription = null,
  onClose,
}: BudgetSubscriptionModalProps) {
  const isEditing = Boolean(editingSubscription);
  const effectiveToday = todayIso || getTodayIsoDate();
  const actionFn = isEditing
    ? updateBudgetSubscription
    : createBudgetSubscription;

  const [state, formAction, isPending] = useActionState(
    actionFn,
    INITIAL_STATE
  );
  const push = usePushNotifications();

  const [name, setName] = useState(editingSubscription?.name ?? "");
  const [currency, setCurrency] = useState<BudgetCurrency>(
    editingSubscription?.currency ?? "ARS"
  );
  const [amount, setAmount] = useState(
    editingSubscription
      ? formatArsFromNumber(Number(editingSubscription.amount))
      : ""
  );
  const [billingDay, setBillingDay] = useState(
    editingSubscription?.billing_day
      ? String(editingSubscription.billing_day)
      : ""
  );
  const [billingReminderEnabled, setBillingReminderEnabled] = useState(
    editingSubscription?.billing_reminder_enabled ?? false
  );
  const [billingReminderDaysBefore, setBillingReminderDaysBefore] = useState(
    editingSubscription?.billing_reminder_days_before !== undefined
      ? String(editingSubscription.billing_reminder_days_before)
      : "3"
  );
  const [paymentMethod, setPaymentMethod] = useState(
    editingSubscription?.payment_method ?? ""
  );
  const [active, setActive] = useState(editingSubscription?.active ?? true);
  const [isTrial, setIsTrial] = useState(
    editingSubscription?.is_trial ?? false
  );
  const [trialStartedAt, setTrialStartedAt] = useState(
    editingSubscription?.trial_started_at ?? effectiveToday
  );
  const [trialEndsAt, setTrialEndsAt] = useState(
    editingSubscription?.trial_ends_at ??
      addDaysToIsoDate(
        editingSubscription?.trial_started_at ?? effectiveToday,
        30
      )
  );
  const [trialReminderEnabled, setTrialReminderEnabled] = useState(
    editingSubscription?.trial_reminder_enabled ?? true
  );
  const [trialReminderDaysBefore, setTrialReminderDaysBefore] = useState(
    editingSubscription?.trial_reminder_days_before !== undefined
      ? String(editingSubscription.trial_reminder_days_before)
      : "3"
  );
  const [note, setNote] = useState(editingSubscription?.note ?? "");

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

  const parsedAmount = Number(parseArsInput(amount));
  const estimatedArs =
    currency === "USD" &&
    parsedAmount > 0 &&
    subscriptionUsdRate &&
    subscriptionUsdRate > 0
      ? Math.round(parsedAmount * subscriptionUsdRate * 100) / 100
      : null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar servicio" : "Nuevo servicio"}
      description={
        isEditing
          ? `Modificá los datos de esta suscripción en "${budgetName}".`
          : `Agregá un servicio mensual a "${budgetName}". Se sumará automáticamente al total mensual.`
      }
    >
      <form action={formAction} className="space-y-4">
        {editingSubscription ? (
          <input type="hidden" name="id" value={editingSubscription.id} />
        ) : null}
        <input type="hidden" name="budget_id" value={budgetId} />
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="active" value={active ? "true" : "false"} />
        <input
          type="hidden"
          name="billing_reminder_enabled"
          value={!isTrial && billingReminderEnabled ? "true" : "false"}
        />
        <input type="hidden" name="is_trial" value={isTrial ? "true" : "false"} />
        <input
          type="hidden"
          name="trial_reminder_enabled"
          value={isTrial && trialReminderEnabled ? "true" : "false"}
        />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Nombre del servicio */}
        <div className="space-y-2">
          <label
            htmlFor="sub-name"
            className="block text-xs font-medium text-foreground"
          >
            Servicio
          </label>
          <div className="relative">
            <Repeat className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="sub-name"
              name="name"
              type="text"
              required
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Spotify, Netflix, iCloud, ChatGPT..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>

          {!isEditing ? (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {POPULAR_SERVICES.map((service) => {
                const selected =
                  normalizeTagKey(service) === normalizeTagKey(name);
                return (
                  <button
                    key={service}
                    type="button"
                    onClick={() => setName(service)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? "bg-foreground text-background"
                        : "bg-pill text-foreground hover:bg-border"
                    }`}
                  >
                    {service}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Monto mensual + Moneda */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="sub-amount"
              className="block text-xs font-medium text-foreground"
            >
              Monto mensual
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
            id="sub-amount"
            name="amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={amount}
            onChange={setAmount}
            placeholder={currency === "USD" ? "Ej: 20" : "Ej: 6.500"}
          />

          {estimatedArs !== null && subscriptionUsdRate ? (
            <p className="text-[11px] text-muted tabular-nums">
              Equivalente estimado:{" "}
              <span className="font-semibold text-foreground">
                ≈ {formatCurrency(estimatedArs)}
              </span>{" "}
              ({subscriptionUsdRateLabel ?? "Dólar"}:{" "}
              {formatCurrency(subscriptionUsdRate)})
            </p>
          ) : null}
        </div>

        {/* Día de cobro opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="sub-billing-day"
            className="block text-xs font-medium text-foreground"
          >
            Día de cobro del mes{" "}
            <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="sub-billing-day"
              name="billing_day"
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              step={1}
              value={billingDay}
              onChange={(e) => setBillingDay(e.target.value)}
              placeholder="Ej: 15 (del 1 al 31)"
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm tabular-nums text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Recordatorio de cobro mensual (cuando no está en prueba) */}
        {!isTrial ? (
          <div className="rounded-xl bg-background/70 border border-border p-3.5 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
              <span className="flex items-center gap-2 min-w-0">
                <Bell className="h-4 w-4 text-warning shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-foreground">
                    Recordatorio de cobro en el celu
                  </span>
                  <span className="block text-[11px] text-muted">
                    Notificación push antes de que se realice el cobro mensual
                  </span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={billingReminderEnabled}
                onChange={(e) => setBillingReminderEnabled(e.target.checked)}
                className="h-4 w-4 accent-brand-red rounded cursor-pointer shrink-0"
              />
            </label>

            {billingReminderEnabled ? (
              <div className="space-y-2.5 pt-2 border-t border-border/70">
                {!billingDay ? (
                  <p className="text-[11px] text-warning font-medium">
                    Indicá arriba el día de cobro (1 al 31) para activar el
                    recordatorio.
                  </p>
                ) : null}

                <div className="space-y-1.5">
                  <label
                    htmlFor="sub-billing-reminder-days"
                    className="block text-xs font-medium text-foreground"
                  >
                    Avisarme con anticipación
                  </label>

                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_REMINDER_DAYS_OPTIONS.map((days) => {
                      const selected =
                        Number(billingReminderDaysBefore) === days;
                      return (
                        <button
                          key={`billing-${days}`}
                          type="button"
                          onClick={() =>
                            setBillingReminderDaysBefore(String(days))
                          }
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
                      id="sub-billing-reminder-days"
                      name="billing_reminder_days_before"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={30}
                      step={1}
                      value={billingReminderDaysBefore}
                      onChange={(e) =>
                        setBillingReminderDaysBefore(e.target.value)
                      }
                      className="w-20 h-9 px-3 rounded-lg bg-surface border border-border text-xs font-semibold tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40"
                    />
                    <span className="text-xs text-muted">
                      días antes del cobro (0 = mismo día)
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
            ) : null}
          </div>
        ) : null}

        {/* Medio de pago opcional */}
        <div className="space-y-2">
          <label
            htmlFor="sub-payment-method"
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
              id="sub-payment-method"
              name="payment_method"
              type="text"
              autoComplete="off"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              placeholder="Ej: Tarjeta de crédito, Mercado Pago..."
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

        {/* Período de prueba gratis + aviso para desactivar */}
        <div className="rounded-xl bg-background/70 border border-border p-3.5 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
            <span className="flex items-center gap-2 min-w-0">
              <Clock className="h-4 w-4 text-warning shrink-0" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-foreground">
                  Suscripción de prueba gratis
                </span>
                <span className="block text-[11px] text-muted">
                  Activá un aviso para desactivarla antes de que te cobren
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              checked={isTrial}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsTrial(checked);
                if (checked) {
                  const baseStart = trialStartedAt || effectiveToday;
                  if (!trialStartedAt) setTrialStartedAt(baseStart);
                  if (!trialEndsAt) {
                    setTrialEndsAt(addDaysToIsoDate(baseStart, 30));
                  }
                }
              }}
              className="h-4 w-4 accent-brand-red rounded cursor-pointer shrink-0"
            />
          </label>

          {isTrial ? (
            <div className="space-y-3 pt-2.5 border-t border-border/70">
              {/* Fecha de inicio de la prueba */}
              <div className="space-y-1.5">
                <label
                  htmlFor="sub-trial-started-at"
                  className="block text-xs font-medium text-foreground"
                >
                  Fecha de inicio de la prueba
                </label>
                <DatePicker
                  id="sub-trial-started-at"
                  name="trial_started_at"
                  required={isTrial}
                  value={trialStartedAt}
                  onChange={(nextStart) => {
                    const prevDuration =
                      trialStartedAt && trialEndsAt
                        ? diffIsoDatesInDays(trialStartedAt, trialEndsAt)
                        : null;
                    setTrialStartedAt(nextStart);
                    if (
                      nextStart &&
                      prevDuration !== null &&
                      prevDuration >= 0
                    ) {
                      setTrialEndsAt(addDaysToIsoDate(nextStart, prevDuration));
                    }
                  }}
                />
              </div>

              {/* Duración rápida desde el inicio */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-foreground">
                  Duración de la prueba (desde el inicio)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TRIAL_DURATION_DAYS.map((days) => {
                    const baseStart = trialStartedAt || effectiveToday;
                    const targetDate = addDaysToIsoDate(baseStart, days);
                    const selected = trialEndsAt === targetDate;
                    return (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setTrialEndsAt(targetDate)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                          selected
                            ? "bg-foreground text-background"
                            : "bg-pill text-foreground hover:bg-border"
                        }`}
                      >
                        {days} días
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fecha de fin de prueba */}
              <div className="space-y-1.5">
                <label
                  htmlFor="sub-trial-ends-at"
                  className="block text-xs font-medium text-foreground"
                >
                  Fecha de fin de prueba / primer cobro
                </label>
                <DatePicker
                  id="sub-trial-ends-at"
                  name="trial_ends_at"
                  required={isTrial}
                  value={trialEndsAt}
                  onChange={setTrialEndsAt}
                />
                {trialEndsAt ? (
                  <p className="text-[11px] text-muted">
                    Te recordaremos desactivar{" "}
                    <span className="font-semibold text-foreground">
                      {name.trim() || "este servicio"}
                    </span>{" "}
                    antes del{" "}
                    <span className="font-semibold text-foreground">
                      {formatDate(trialEndsAt)}
                    </span>
                    .
                  </p>
                ) : null}
              </div>

              {/* Aviso push en el celu */}
              <div className="space-y-2.5 pt-2 border-t border-border/70">
                <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                  <span className="flex items-center gap-2 min-w-0">
                    <Bell className="h-3.5 w-3.5 text-warning shrink-0" />
                    <span className="text-xs font-medium text-foreground">
                      Notificación push antes de que venza
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={trialReminderEnabled}
                    onChange={(e) => setTrialReminderEnabled(e.target.checked)}
                    className="h-4 w-4 accent-brand-red rounded cursor-pointer shrink-0"
                  />
                </label>

                {trialReminderEnabled ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REMINDER_DAYS_OPTIONS.map((days) => {
                        const selected = Number(trialReminderDaysBefore) === days;
                        return (
                          <button
                            key={days}
                            type="button"
                            onClick={() =>
                              setTrialReminderDaysBefore(String(days))
                            }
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

                    <div className="flex items-center gap-2">
                      <input
                        id="sub-trial-reminder-days"
                        name="trial_reminder_days_before"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={30}
                        step={1}
                        value={trialReminderDaysBefore}
                        onChange={(e) =>
                          setTrialReminderDaysBefore(e.target.value)
                        }
                        className="w-20 h-9 px-3 rounded-lg bg-surface border border-border text-xs font-semibold tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/40"
                      />
                      <span className="text-xs text-muted">
                        días antes del fin de prueba (0 = mismo día)
                      </span>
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
                        <span>
                          Notificaciones push activas en este dispositivo.
                        </span>
                      </p>
                    ) : null}

                    {push.error ? (
                      <p className="text-[11px] text-brand-red">{push.error}</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {/* Estado activa/pausada (solo al editar) */}
        {isEditing ? (
          <label className="flex items-center gap-2.5 rounded-xl bg-background border border-border px-3.5 py-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="h-4 w-4 accent-brand-red rounded cursor-pointer"
            />
            <span className="text-xs text-foreground">
              Suscripción activa (se suma al total mensual de la reserva)
            </span>
          </label>
        ) : null}

        {/* Nota opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="sub-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="sub-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: Plan familiar, compartido con..."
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
              <span>{isEditing ? "Guardar cambios" : "Agregar servicio"}</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
