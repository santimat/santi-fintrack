"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  Check,
  Loader2,
  PiggyBank,
  Repeat,
  ShieldAlert,
  Tag,
} from "lucide-react";
import {
  createBudget,
  updateBudget,
  type BudgetActionState,
} from "@/app/reservas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import {
  BUDGET_ALERT_PCT_OPTIONS,
  type Budget,
  type BudgetCurrency,
  type BudgetKind,
  type BudgetLimitPeriod,
} from "@/lib/budgets";
import { BUDGET_TAG_COLORS } from "@/lib/constants";
import { formatArsFromNumber, formatCurrency } from "@/lib/format";
import { normalizeTagKey } from "@/lib/incomes";
import {
  mergePaymentMethodSuggestions,
  SUGGESTED_INITIAL_BALANCE_PAYMENT_METHODS,
} from "@/lib/payment-methods";

const INITIAL_STATE: BudgetActionState = {
  status: "idle",
  message: null,
};

interface BudgetFormModalProps {
  open: boolean;
  availableArs?: number;
  existingPaymentMethods?: string[];
  editingBudget?: Budget | null;
  onClose: () => void;
}

export function BudgetFormModal({
  open,
  availableArs,
  existingPaymentMethods = [],
  editingBudget = null,
  onClose,
}: BudgetFormModalProps) {
  const isEditing = Boolean(editingBudget);
  const actionFn = isEditing ? updateBudget : createBudget;

  const [state, formAction, isPending] = useActionState(
    actionFn,
    INITIAL_STATE
  );
  const [kind, setKind] = useState<BudgetKind>(
    editingBudget?.kind ?? "savings"
  );
  const [name, setName] = useState(editingBudget?.name ?? "");
  const [color, setColor] = useState<string>(
    editingBudget?.color ?? BUDGET_TAG_COLORS[3].hex
  );
  const [monthlyCurrency, setMonthlyCurrency] = useState<BudgetCurrency>(
    editingBudget?.monthly_currency ?? "ARS"
  );
  const [monthlyAmount, setMonthlyAmount] = useState(
    editingBudget?.monthly_amount
      ? formatArsFromNumber(Number(editingBudget.monthly_amount))
      : ""
  );
  const [initialArs, setInitialArs] = useState("");
  const [initialUsd, setInitialUsd] = useState("");
  const [initialUsdRate, setInitialUsdRate] = useState("");
  const [goalCurrency, setGoalCurrency] = useState<BudgetCurrency>(
    editingBudget?.goal_currency ?? "USD"
  );
  const [goalAmount, setGoalAmount] = useState(
    editingBudget?.goal_amount
      ? formatArsFromNumber(Number(editingBudget.goal_amount))
      : ""
  );
  const [spendingLimit, setSpendingLimit] = useState(
    editingBudget?.spending_limit
      ? formatArsFromNumber(Number(editingBudget.spending_limit))
      : ""
  );
  const [spendingLimitPeriod, setSpendingLimitPeriod] =
    useState<BudgetLimitPeriod>(
      editingBudget?.spending_limit_period ?? "monthly"
    );
  const [spendingLimitAlertPct, setSpendingLimitAlertPct] = useState<number>(
    editingBudget?.spending_limit_alert_pct ?? 80
  );
  const [paymentMethod, setPaymentMethod] = useState(
    editingBudget?.payment_method ?? ""
  );
  const [note, setNote] = useState(editingBudget?.note ?? "");

  const paymentSuggestions = useMemo(() => {
    const extras = [
      ...existingPaymentMethods,
      ...(editingBudget?.payment_method ? [editingBudget.payment_method] : []),
    ];
    return mergePaymentMethodSuggestions(
      SUGGESTED_INITIAL_BALANCE_PAYMENT_METHODS,
      extras
    );
  }, [existingPaymentMethods, editingBudget]);
  const normalizedPaymentMethod = normalizeTagKey(paymentMethod);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar reserva" : "Nueva reserva"}
      description={
        isEditing
          ? "Actualizá nombre, aporte mensual, color, meta o límite de gasto."
          : "Definí cuánto destinás mes a mes y llevá el acumulado en pesos y dólares."
      }
    >
      <form action={formAction} className="space-y-4">
        {editingBudget ? (
          <input type="hidden" name="id" value={editingBudget.id} />
        ) : null}
        <input type="hidden" name="color" value={color} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="monthly_currency" value={monthlyCurrency} />
        <input type="hidden" name="goal_currency" value={goalCurrency} />
        <input
          type="hidden"
          name="spending_limit_period"
          value={spendingLimitPeriod}
        />
        <input
          type="hidden"
          name="spending_limit_alert_pct"
          value={String(spendingLimitAlertPct)}
        />
        <input type="hidden" name="payment_method" value={paymentMethod} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Tipo de budget: Reserva / Suscripciones */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-foreground">
            Tipo de reserva
          </span>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-pill p-1">
            <button
              type="button"
              onClick={() => setKind("savings")}
              className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer px-2 ${
                kind === "savings"
                  ? "bg-foreground text-background shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <PiggyBank className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Reserva</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setKind("subscriptions");
                if (!isEditing && !name.trim()) {
                  setName("Suscripciones");
                }
              }}
              className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer px-2 ${
                kind === "subscriptions"
                  ? "bg-foreground text-background shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Repeat className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Suscripciones</span>
            </button>
          </div>
        </div>

        {/* Nombre */}
        <div className="space-y-1.5">
          <label
            htmlFor="budget-name"
            className="block text-xs font-medium text-foreground"
          >
            Nombre / Etiqueta
          </label>
          <div className="relative">
            <Tag className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="budget-name"
              name="name"
              type="text"
              required
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Macbook, Viaje, Fondo de emergencia..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Color */}
        <div className="space-y-2">
          <span className="block text-xs font-medium text-foreground">
            Color
          </span>
          <div className="grid grid-cols-6 gap-2">
            {BUDGET_TAG_COLORS.map((swatch) => {
              const selected = color === swatch.hex;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  onClick={() => setColor(swatch.hex)}
                  aria-label={swatch.label}
                  title={swatch.label}
                  aria-pressed={selected}
                  className={`h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                    selected
                      ? "ring-2 ring-foreground ring-offset-2 ring-offset-surface scale-[1.03]"
                      : "opacity-85 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                >
                  {selected ? (
                    <Check className="h-4 w-4 text-white" strokeWidth={2.75} />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Aporte mensual (para Reserva) o cálculo automático (para Suscripciones) */}
        {kind === "subscriptions" ? (
          <div className="rounded-xl bg-background/70 border border-border px-3.5 py-3 flex items-start gap-2.5 text-xs text-muted">
            <Repeat className="h-4 w-4 text-foreground shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              El monto mensual de esta reserva se calcula{" "}
              <span className="font-semibold text-foreground">
                automáticamente
              </span>{" "}
              sumando cada servicio que cargues adentro (y convirtiendo a pesos
              los que estén en USD).
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="budget-monthly-amount"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground"
              >
                <CalendarClock className="h-3.5 w-3.5 text-muted shrink-0" />
                <span>Aporte mensual</span>
              </label>
              <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setMonthlyCurrency("ARS")}
                  className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                    monthlyCurrency === "ARS"
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  ARS
                </button>
                <button
                  type="button"
                  onClick={() => setMonthlyCurrency("USD")}
                  className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                    monthlyCurrency === "USD"
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  USD
                </button>
              </div>
            </div>
            <CurrencyInput
              id="budget-monthly-amount"
              name="monthly_amount"
              prefix={monthlyCurrency === "USD" ? "US$" : "$"}
              value={monthlyAmount}
              onChange={setMonthlyAmount}
              placeholder={
                monthlyCurrency === "USD"
                  ? "Ej: 50 por mes"
                  : "Ej: 20.000 por mes"
              }
            />
            <p className="text-[11px] text-muted">
              Monto que planeás destinar mes a mes a esta reserva (se muestra como
              dato principal en la card).
            </p>
          </div>
        )}

        {/* Acumulado inicial (solo al crear en modo reserva) */}
        {!isEditing && kind === "savings" ? (
          <div className="space-y-3 pt-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Acumulado inicial (opcional)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="budget-initial-ars"
                  className="block text-xs font-medium text-foreground"
                >
                  Pesos acumulados{" "}
                  <span className="text-muted font-normal">(opc.)</span>
                </label>
                <CurrencyInput
                  id="budget-initial-ars"
                  name="initial_ars"
                  prefix="$"
                  value={initialArs}
                  onChange={setInitialArs}
                />
                {typeof availableArs === "number" ? (
                  <p className="text-[11px] text-muted">
                    Disponible sin asignar: {formatCurrency(availableArs)}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="budget-initial-usd"
                  className="block text-xs font-medium text-foreground"
                >
                  USD acumulados{" "}
                  <span className="text-muted font-normal">(opc.)</span>
                </label>
                <CurrencyInput
                  id="budget-initial-usd"
                  name="initial_usd"
                  prefix="US$"
                  value={initialUsd}
                  onChange={setInitialUsd}
                />
              </div>
            </div>

            {initialUsd ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="budget-initial-usd-rate"
                  className="block text-xs font-medium text-foreground"
                >
                  Cotización pagada por esos USD{" "}
                  <span className="text-muted font-normal">(opcional)</span>
                </label>
                <CurrencyInput
                  id="budget-initial-usd-rate"
                  name="initial_usd_rate"
                  prefix="$"
                  value={initialUsdRate}
                  onChange={setInitialUsdRate}
                  placeholder="Ej: 1.180"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Medio / Cuenta destino (opcional, solo en modo reserva) */}
        {kind === "savings" ? (
          <div className="space-y-2">
            <span className="block text-xs font-medium text-foreground">
              ¿A qué medio pertenece?{" "}
              <span className="text-muted font-normal">(opcional)</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {paymentSuggestions.map((method) => {
                const selected =
                  normalizeTagKey(method) === normalizedPaymentMethod;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(selected ? "" : method)}
                    aria-pressed={selected}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? "bg-foreground text-background"
                        : "bg-pill text-foreground hover:bg-border"
                    }`}
                  >
                    <PaymentMethodIcon
                      method={method}
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>{method}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-muted">
              Ej: Reservas (MP), Dólares o Efectivo. Se preselecciona al
              sumar plata a esta reserva.
            </p>
          </div>
        ) : null}

        {/* Meta opcional (solo en modo reserva) */}
        {kind === "savings" ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="budget-goal"
                className="block text-xs font-medium text-foreground"
              >
                Meta <span className="text-muted font-normal">(opcional)</span>
              </label>
              <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setGoalCurrency("ARS")}
                  className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                    goalCurrency === "ARS"
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  ARS
                </button>
                <button
                  type="button"
                  onClick={() => setGoalCurrency("USD")}
                  className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                    goalCurrency === "USD"
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  USD
                </button>
              </div>
            </div>
            <CurrencyInput
              id="budget-goal"
              name="goal_amount"
              prefix={goalCurrency === "USD" ? "US$" : "$"}
              value={goalAmount}
              onChange={setGoalAmount}
              placeholder={
                goalCurrency === "USD" ? "Ej: 1.500" : "Ej: 500.000"
              }
            />
          </div>
        ) : null}

        {/* Límite de gasto opcional */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="budget-spending-limit"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-warning shrink-0" />
              <span>
                Límite de gasto{" "}
                <span className="text-muted font-normal">(opcional)</span>
              </span>
            </label>
            <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setSpendingLimitPeriod("monthly")}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  spendingLimitPeriod === "monthly"
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                Mensual
              </button>
              <button
                type="button"
                onClick={() => setSpendingLimitPeriod("total")}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  spendingLimitPeriod === "total"
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                Total
              </button>
            </div>
          </div>

          <CurrencyInput
            id="budget-spending-limit"
            name="spending_limit"
            prefix="$"
            value={spendingLimit}
            onChange={setSpendingLimit}
            placeholder={
              spendingLimitPeriod === "monthly"
                ? "Ej: 150.000 por mes"
                : "Ej: 500.000 en total"
            }
          />

          {spendingLimit ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background/70 border border-border px-3 py-2">
              <span className="text-[11px] text-muted">
                Alerta preventiva al:
              </span>
              <div className="flex items-center gap-1.5">
                {BUDGET_ALERT_PCT_OPTIONS.map((pct) => {
                  const selected = spendingLimitAlertPct === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setSpendingLimitAlertPct(pct)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                        selected
                          ? "bg-warning text-white"
                          : "bg-pill text-foreground hover:bg-border"
                      }`}
                    >
                      {pct}%
                    </button>
                  );
                })}
                <span className="text-[11px] text-muted ml-0.5">+ 100%</span>
              </div>
            </div>
          ) : null}
        </div>

        {/* Nota opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="budget-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <textarea
            id="budget-note"
            name="note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: MacBook Air M4 16GB..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 resize-none focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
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
              <span>{isEditing ? "Guardar cambios" : "Crear reserva"}</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
