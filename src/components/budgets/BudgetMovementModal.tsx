"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import {
  addBudgetMovement,
  updateBudgetMovement,
  type BudgetActionState,
} from "@/app/reservas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import type {
  BudgetCurrency,
  BudgetMovement,
  BudgetMovementType,
} from "@/lib/budgets";
import {
  formatArsFromNumber,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import { normalizeTagKey } from "@/lib/incomes";
import {
  mergePaymentMethodSuggestions,
  SUGGESTED_INITIAL_BALANCE_PAYMENT_METHODS,
} from "@/lib/payment-methods";

const INITIAL_STATE: BudgetActionState = {
  status: "idle",
  message: null,
};

const MOVEMENT_TABS: Array<{
  type: BudgetMovementType;
  label: string;
}> = [
  { type: "add_ars", label: "+ Pesos" },
  { type: "buy_usd", label: "+ Dólares" },
  { type: "withdraw_ars", label: "− Pesos" },
  { type: "withdraw_usd", label: "− Dólares" },
];

interface BudgetMovementModalProps {
  open: boolean;
  budgetId: string;
  budgetName: string;
  initialType: BudgetMovementType;
  defaultDate: string;
  availableArsFromIncomes: number;
  currentBudgetArs: number;
  currentBudgetUsd: number;
  monthlyAmount?: number | null;
  monthlyCurrency?: BudgetCurrency;
  defaultPaymentMethod?: string;
  existingPaymentMethods?: string[];
  editingMovement?: BudgetMovement | null;
  onClose: () => void;
}

export function BudgetMovementModal({
  open,
  budgetId,
  budgetName,
  initialType,
  defaultDate,
  availableArsFromIncomes,
  currentBudgetArs,
  currentBudgetUsd,
  monthlyAmount = null,
  monthlyCurrency = "ARS",
  defaultPaymentMethod = "",
  existingPaymentMethods = [],
  editingMovement = null,
  onClose,
}: BudgetMovementModalProps) {
  const isEditing = Boolean(editingMovement);
  const [state, formAction, isPending] = useActionState(
    isEditing ? updateBudgetMovement : addBudgetMovement,
    INITIAL_STATE
  );
  const [type, setType] = useState<BudgetMovementType>(
    editingMovement?.type ?? initialType
  );
  const [amountArs, setAmountArs] = useState(
    editingMovement && Number(editingMovement.amount_ars) > 0
      ? formatArsFromNumber(Number(editingMovement.amount_ars))
      : ""
  );
  const [amountUsd, setAmountUsd] = useState(
    editingMovement && Number(editingMovement.amount_usd) > 0
      ? formatArsFromNumber(Number(editingMovement.amount_usd))
      : ""
  );
  const [usdRate, setUsdRate] = useState(
    editingMovement?.usd_rate
      ? formatArsFromNumber(Number(editingMovement.usd_rate))
      : ""
  );
  const [deductFromBudgetArs, setDeductFromBudgetArs] = useState(
    editingMovement
      ? Number(editingMovement.amount_ars) > 0
      : currentBudgetArs > 0
  );
  const [movementDate, setMovementDate] = useState(
    editingMovement?.movement_date ?? defaultDate
  );
  const [paymentMethod, setPaymentMethod] = useState(
    editingMovement?.payment_method ?? defaultPaymentMethod ?? ""
  );
  const [sourcePaymentMethod, setSourcePaymentMethod] = useState(
    editingMovement?.source_payment_method ?? ""
  );
  const [affectsBalance, setAffectsBalance] = useState(
    editingMovement ? editingMovement.affects_balance !== false : true
  );
  const [note, setNote] = useState(editingMovement?.note ?? "");

  const paymentSuggestions = useMemo(() => {
    const extras = [
      ...existingPaymentMethods,
      ...(editingMovement?.payment_method
        ? [editingMovement.payment_method]
        : []),
      ...(editingMovement?.source_payment_method
        ? [editingMovement.source_payment_method]
        : []),
      ...(defaultPaymentMethod ? [defaultPaymentMethod] : []),
    ];
    return mergePaymentMethodSuggestions(
      SUGGESTED_INITIAL_BALANCE_PAYMENT_METHODS,
      extras
    );
  }, [existingPaymentMethods, editingMovement, defaultPaymentMethod]);
  const normalizedPaymentMethod = normalizeTagKey(paymentMethod);
  const normalizedSourcePaymentMethod = normalizeTagKey(sourcePaymentMethod);

  const parsedUsd = Number(parseArsInput(amountUsd));
  const parsedRate = Number(parseArsInput(usdRate));
  const estimatedArs =
    parsedUsd > 0 && parsedRate > 0 ? Math.round(parsedUsd * parsedRate * 100) / 100 : null;

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const descriptionByType: Record<BudgetMovementType, string> = {
    add_ars: `Destiná pesos de tus ingresos hacia "${budgetName}".`,
    buy_usd: `Registrá dólares comprados para "${budgetName}".`,
    withdraw_ars: `Retirá o liberá pesos reservados en "${budgetName}".`,
    withdraw_usd: `Retirá o usá dólares guardados en "${budgetName}".`,
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar movimiento" : "Nuevo movimiento"}
      description={
        isEditing
          ? `Modificá los datos de este movimiento en "${budgetName}".`
          : descriptionByType[type]
      }
    >
      <form action={formAction} className="space-y-4">
        {editingMovement ? (
          <input type="hidden" name="id" value={editingMovement.id} />
        ) : null}
        <input type="hidden" name="budget_id" value={budgetId} />
        <input type="hidden" name="type" value={type} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Selector de tipo */}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-pill p-1">
          {MOVEMENT_TABS.map((tab) => {
            const active = type === tab.type;
            return (
              <button
                key={tab.type}
                type="button"
                onClick={() => setType(tab.type)}
                className={`py-2 px-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-foreground text-background shadow-xs"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Campos de monto según el tipo */}
        {type === "add_ars" || type === "withdraw_ars" ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="mov-ars"
                className="block text-xs font-medium text-foreground"
              >
                {type === "add_ars" ? "Pesos a destinar" : "Pesos a retirar"}
              </label>
              {type === "add_ars" &&
              monthlyAmount &&
              monthlyAmount > 0 &&
              monthlyCurrency === "ARS" ? (
                <button
                  type="button"
                  onClick={() =>
                    setAmountArs(formatArsFromNumber(monthlyAmount))
                  }
                  className="text-[11px] font-semibold text-income hover:underline cursor-pointer tabular-nums"
                >
                  Usar aporte mensual ({formatCurrency(monthlyAmount)})
                </button>
              ) : null}
            </div>
            <CurrencyInput
              id="mov-ars"
              name="amount_ars"
              prefix="$"
              required
              value={amountArs}
              onChange={setAmountArs}
            />
            <p className="text-[11px] text-muted">
              {type === "add_ars"
                ? `Ingresos sin asignar: ${formatCurrency(availableArsFromIncomes)}`
                : `Acumulado actual en esta reserva: ${formatCurrency(currentBudgetArs)}`}
            </p>
          </div>
        ) : null}

        {type === "buy_usd" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="mov-usd-buy"
                    className="block text-xs font-medium text-foreground"
                  >
                    Dólares comprados
                  </label>
                  {monthlyAmount &&
                  monthlyAmount > 0 &&
                  monthlyCurrency === "USD" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setAmountUsd(formatArsFromNumber(monthlyAmount))
                      }
                      className="text-[11px] font-semibold text-income hover:underline cursor-pointer tabular-nums"
                    >
                      Usar ({formatUsd(monthlyAmount)})
                    </button>
                  ) : null}
                </div>
                <CurrencyInput
                  id="mov-usd-buy"
                  name="amount_usd"
                  prefix="US$"
                  required
                  value={amountUsd}
                  onChange={setAmountUsd}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mov-usd-rate"
                  className="block text-xs font-medium text-foreground"
                >
                  Cotización{" "}
                  <span className="text-muted font-normal">(opcional)</span>
                </label>
                <CurrencyInput
                  id="mov-usd-rate"
                  name="usd_rate"
                  prefix="$"
                  value={usdRate}
                  onChange={setUsdRate}
                  placeholder="Ej: 1.180"
                />
              </div>
            </div>

            <div className="rounded-xl bg-background border border-border p-3 space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={deductFromBudgetArs}
                  onChange={(e) => {
                    setDeductFromBudgetArs(e.target.checked);
                    if (!e.target.checked) setAmountArs("");
                  }}
                  className="mt-0.5 h-4 w-4 accent-brand-red rounded cursor-pointer"
                />
                <span className="text-xs text-foreground leading-snug">
                  Descontar los pesos usados de esta reserva
                  <span className="block text-[11px] text-muted mt-0.5">
                    Reservados ahora: {formatCurrency(currentBudgetArs)}
                  </span>
                </span>
              </label>

              {deductFromBudgetArs ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="mov-ars-used"
                      className="block text-[11px] font-medium text-muted"
                    >
                      Pesos utilizados para esta compra
                    </label>
                    {estimatedArs ? (
                      <button
                        type="button"
                        onClick={() =>
                          setAmountArs(formatArsFromNumber(estimatedArs))
                        }
                        className="text-[11px] font-semibold text-income hover:underline cursor-pointer"
                      >
                        Usar {formatCurrency(estimatedArs)}
                      </button>
                    ) : null}
                  </div>
                  <CurrencyInput
                    id="mov-ars-used"
                    name="amount_ars"
                    prefix="$"
                    value={amountArs}
                    onChange={setAmountArs}
                  />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {type === "withdraw_usd" ? (
          <div className="space-y-1.5">
            <label
              htmlFor="mov-usd-withdraw"
              className="block text-xs font-medium text-foreground"
            >
              Dólares a retirar
            </label>
            <CurrencyInput
              id="mov-usd-withdraw"
              name="amount_usd"
              prefix="US$"
              required
              value={amountUsd}
              onChange={setAmountUsd}
            />
            <p className="text-[11px] text-muted">
              Dólares actuales en esta reserva: {formatUsd(currentBudgetUsd)}
            </p>
          </div>
        ) : null}

        {/* Medio de origen (de dónde sale la plata al ingresar dinero) */}
        {type === "add_ars" || (type === "buy_usd" && deductFromBudgetArs) ? (
          <div className="space-y-2">
            <input
              type="hidden"
              name="source_payment_method"
              value={sourcePaymentMethod}
            />
            <span className="block text-xs font-medium text-foreground">
              ¿De qué medio sale la plata?{" "}
              <span className="text-muted font-normal">(opcional)</span>
            </span>

            <div className="grid grid-cols-2 gap-2">
              {paymentSuggestions.map((method) => {
                const selected =
                  normalizeTagKey(method) === normalizedSourcePaymentMethod;
                return (
                  <button
                    key={`src-${method}`}
                    type="button"
                    onClick={() =>
                      setSourcePaymentMethod(selected ? "" : method)
                    }
                    aria-pressed={selected}
                    className={`inline-flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer text-left min-w-0 ${
                      selected
                        ? "bg-foreground text-background border-foreground shadow-xs"
                        : "bg-background text-foreground border-border hover:bg-pill"
                    }`}
                  >
                    <PaymentMethodIcon
                      method={method}
                      className={`h-4 w-4 shrink-0 ${
                        selected ? "text-background" : "text-muted"
                      }`}
                    />
                    <span className="truncate">{method}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Medio / Cuenta destino (selección cerrada para vincular con Balance) */}
        <div className="space-y-2">
          <input type="hidden" name="payment_method" value={paymentMethod} />
          <span className="block text-xs font-medium text-foreground">
            {type === "buy_usd"
              ? "¿Dónde guardás los USD / medio?"
              : type === "add_ars"
                ? "¿A qué medio se destina?"
                : "Medio / Cuenta"}{" "}
            <span className="text-muted font-normal">(opcional)</span>
          </span>

          <div className="grid grid-cols-2 gap-2">
            {paymentSuggestions.map((method) => {
              const selected =
                normalizeTagKey(method) === normalizedPaymentMethod;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(selected ? "" : method)}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer text-left min-w-0 ${
                    selected
                      ? "bg-foreground text-background border-foreground shadow-xs"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <PaymentMethodIcon
                    method={method}
                    className={`h-4 w-4 shrink-0 ${
                      selected ? "text-background" : "text-muted"
                    }`}
                  />
                  <span className="truncate">{method}</span>
                </button>
              );
            })}
          </div>
          {paymentMethod || sourcePaymentMethod ? (
            <label className="flex items-start gap-2.5 rounded-xl bg-background border border-border px-3 py-2.5 cursor-pointer select-none">
              <input
                type="hidden"
                name="affects_balance"
                value={affectsBalance ? "true" : "false"}
              />
              <input
                type="checkbox"
                checked={affectsBalance}
                onChange={(e) => setAffectsBalance(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-brand-red rounded cursor-pointer shrink-0"
              />
              <span className="text-xs text-foreground leading-snug">
                Impactar en el balance del medio
                <span className="block text-[11px] text-muted mt-0.5">
                  {!affectsBalance
                    ? "Solo se registra en esta reserva sin modificar el balance (útil si esa plata ya está en tu balance inicial)."
                    : type === "add_ars"
                      ? sourcePaymentMethod && paymentMethod
                        ? `Se descuenta de ${sourcePaymentMethod} y se suma en ${paymentMethod}.`
                        : sourcePaymentMethod
                          ? `Se descuenta del balance de ${sourcePaymentMethod}.`
                          : `Este monto se sumará al balance de ${paymentMethod}.`
                      : type === "withdraw_ars"
                        ? `Este monto se descontará del balance de ${paymentMethod}.`
                        : sourcePaymentMethod && paymentMethod
                          ? `Sale de ${sourcePaymentMethod} y se guarda en ${paymentMethod}.`
                          : sourcePaymentMethod
                            ? `Los pesos usados se descuentan de ${sourcePaymentMethod}.`
                            : `Vinculado al balance de ${paymentMethod}.`}
                </span>
              </span>
            </label>
          ) : (
            <input
              type="hidden"
              name="affects_balance"
              value={affectsBalance ? "true" : "false"}
            />
          )}
        </div>

        {/* Fecha */}
        <div className="space-y-1.5">
          <label
            htmlFor="mov-date"
            className="block text-xs font-medium text-foreground"
          >
            Fecha
          </label>
          <DatePicker
            id="mov-date"
            name="movement_date"
            required
            value={movementDate}
            onChange={setMovementDate}
          />
        </div>

        {/* Nota opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="mov-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <textarea
            id="mov-note"
            name="note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              type === "buy_usd"
                ? "Ej: Comprados a $ 1.180 (MEP / cueva)..."
                : "Detalle opcional..."
            }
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
              <span>
                {isEditing ? "Guardar cambios" : "Guardar movimiento"}
              </span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
