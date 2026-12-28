"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { AlertCircle, Calendar, Loader2, Repeat } from "lucide-react";
import {
  createBudgetSubscription,
  updateBudgetSubscription,
  type BudgetActionState,
} from "@/app/budgets/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import type { BudgetCurrency, BudgetSubscription } from "@/lib/budgets";
import {
  formatArsFromNumber,
  formatCurrency,
  parseArsInput,
} from "@/lib/format";
import { normalizeTagKey } from "@/lib/incomes";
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
  existingPaymentMethods = [],
  subscriptionUsdRate,
  subscriptionUsdRateLabel,
  editingSubscription = null,
  onClose,
}: BudgetSubscriptionModalProps) {
  const isEditing = Boolean(editingSubscription);
  const actionFn = isEditing
    ? updateBudgetSubscription
    : createBudgetSubscription;

  const [state, formAction, isPending] = useActionState(
    actionFn,
    INITIAL_STATE
  );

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
  const [paymentMethod, setPaymentMethod] = useState(
    editingSubscription?.payment_method ?? ""
  );
  const [active, setActive] = useState(editingSubscription?.active ?? true);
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
              Suscripción activa (se suma al total mensual del budget)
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
