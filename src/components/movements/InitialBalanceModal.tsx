"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { AlertCircle, Info, Loader2, Trash2 } from "lucide-react";
import {
  saveInitialBalance,
  type InitialBalanceActionState,
} from "@/app/balance-inicial/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import type { BudgetCurrency } from "@/lib/budgets";
import { formatArsFromNumber, formatCurrency, formatUsd } from "@/lib/format";
import { normalizeTagKey } from "@/lib/incomes";
import type { InitialBalance } from "@/lib/initial-balances";
import {
  getPaymentMethodIconKind,
  mergePaymentMethodSuggestions,
  SUGGESTED_INITIAL_BALANCE_PAYMENT_METHODS,
} from "@/lib/payment-methods";

const INITIAL_STATE: InitialBalanceActionState = {
  status: "idle",
  message: null,
};

interface InitialBalanceModalProps {
  open: boolean;
  existingPaymentMethods: string[];
  existingInitialBalances: InitialBalance[];
  defaultPaymentMethod?: string;
  editingBalance?: InitialBalance | null;
  onRequestDelete?: (balance: InitialBalance) => void;
  onClose: () => void;
}

export function InitialBalanceModal({
  open,
  existingPaymentMethods,
  existingInitialBalances,
  defaultPaymentMethod = "",
  editingBalance = null,
  onRequestDelete,
  onClose,
}: InitialBalanceModalProps) {
  const isEditing = Boolean(editingBalance);

  const [state, formAction, isPending] = useActionState(
    saveInitialBalance,
    INITIAL_STATE
  );

  const initialMethod = editingBalance?.payment_method ?? defaultPaymentMethod;
  const [paymentMethod, setPaymentMethod] = useState(initialMethod);
  const [currency, setCurrency] = useState<BudgetCurrency>(
    editingBalance?.currency ??
      (getPaymentMethodIconKind(initialMethod) === "dollar" ? "USD" : "ARS")
  );
  const [amount, setAmount] = useState(
    editingBalance ? formatArsFromNumber(Number(editingBalance.amount)) : ""
  );
  const [note, setNote] = useState(editingBalance?.note ?? "");

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const paymentSuggestions = useMemo(() => {
    const extras = [
      ...existingPaymentMethods,
      ...(editingBalance?.payment_method ? [editingBalance.payment_method] : []),
      ...(defaultPaymentMethod ? [defaultPaymentMethod] : []),
    ];
    return mergePaymentMethodSuggestions(
      SUGGESTED_INITIAL_BALANCE_PAYMENT_METHODS,
      extras
    );
  }, [existingPaymentMethods, editingBalance, defaultPaymentMethod]);

  const normalizedPaymentMethod = normalizeTagKey(paymentMethod);

  const existingMatch = useMemo(() => {
    if (!normalizedPaymentMethod) return null;
    const match = existingInitialBalances.find(
      (b) =>
        normalizeTagKey(b.payment_method) === normalizedPaymentMethod &&
        b.currency === currency
    );
    if (!match) return null;
    if (editingBalance && match.id === editingBalance.id) return null;
    return match;
  }, [existingInitialBalances, normalizedPaymentMethod, currency, editingBalance]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar balance inicial" : "Cargar balance inicial"}
      description="Plata con la que arrancás en este medio. No se registra como ingreso."
    >
      <form action={formAction} className="space-y-4">
        {editingBalance ? (
          <input type="hidden" name="id" value={editingBalance.id} />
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

        {/* Medio / Cuenta (selección cerrada para mantener consistencia) */}
        <div className="space-y-2">
          <input type="hidden" name="payment_method" value={paymentMethod} />
          <input type="hidden" name="currency" value={currency} />
          <span className="block text-xs font-medium text-foreground">
            Medio de pago / Cuenta
          </span>

          <div className="grid grid-cols-2 gap-2">
            {paymentSuggestions.map((method) => {
              const selected =
                normalizeTagKey(method) === normalizedPaymentMethod;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(method);
                    if (!isEditing) {
                      setCurrency(
                        getPaymentMethodIconKind(method) === "dollar"
                          ? "USD"
                          : "ARS"
                      );
                    }
                  }}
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

          {!paymentMethod ? (
            <p className="text-[11px] text-muted">
              Elegí un medio de pago para asignarle su saldo inicial.
            </p>
          ) : null}

          {existingMatch ? (
            <div className="flex items-start gap-2 rounded-xl bg-pill/80 border border-border px-3 py-2 text-xs text-muted">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-foreground" />
              <span>
                <span className="font-semibold text-foreground">
                  {existingMatch.payment_method}
                </span>{" "}
                ya tiene un balance inicial en {existingMatch.currency} de{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {existingMatch.currency === "USD"
                    ? formatUsd(existingMatch.amount)
                    : formatCurrency(existingMatch.amount)}
                </span>
                .{" "}
                {isEditing
                  ? "Elegí otro nombre o editá directamente ese medio."
                  : "Al guardar se actualizará con el nuevo monto."}
              </span>
            </div>
          ) : null}
        </div>

        {/* Monto inicial + Moneda */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="initial-balance-amount"
              className="block text-xs font-medium text-foreground"
            >
              Saldo inicial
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
            id="initial-balance-amount"
            name="amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={amount}
            onChange={setAmount}
            placeholder="0"
          />
        </div>

        {/* Nota opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="initial-balance-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="initial-balance-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: Saldo al empezar a usar FinTrack"
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
        </div>

        <div className="pt-2 flex items-center justify-between gap-2">
          {editingBalance && onRequestDelete ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => onRequestDelete(editingBalance)}
              className="h-11 px-3.5 rounded-xl text-sm font-medium text-brand-red hover:bg-brand-red-soft transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              <span>Eliminar</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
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
              disabled={isPending || !paymentMethod}
              className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium flex items-center justify-center gap-2 hover:bg-ink-soft active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <span>
                  {isEditing ? "Guardar cambios" : "Guardar balance"}
                </span>
              )}
            </button>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
