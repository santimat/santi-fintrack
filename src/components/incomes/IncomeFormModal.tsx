"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, PenLine, Tag } from "lucide-react";
import {
  createIncome,
  updateIncome,
  type IncomeActionState,
} from "@/app/ingresos/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import { formatArsFromNumber } from "@/lib/format";
import { normalizeTagKey, type Income } from "@/lib/incomes";
import {
  mergePaymentMethodSuggestions,
  SUGGESTED_INCOME_PAYMENT_METHODS,
} from "@/lib/payment-methods";

const INITIAL_STATE: IncomeActionState = {
  status: "idle",
  message: null,
};

interface IncomeFormModalProps {
  open: boolean;
  defaultDate: string;
  existingTags?: string[];
  existingPaymentMethods?: string[];
  lockedTag?: string;
  editingIncome?: Income | null;
  onClose: () => void;
}

export function IncomeFormModal({
  open,
  defaultDate,
  existingTags = [],
  existingPaymentMethods = [],
  lockedTag,
  editingIncome = null,
  onClose,
}: IncomeFormModalProps) {
  const isEditing = Boolean(editingIncome);
  const actionFn = isEditing ? updateIncome : createIncome;

  const [state, formAction, isPending] = useActionState(
    actionFn,
    INITIAL_STATE
  );
  const [name, setName] = useState(editingIncome?.name ?? "");
  const [tag, setTag] = useState(editingIncome?.tag ?? lockedTag ?? "");
  const [amount, setAmount] = useState(
    editingIncome ? formatArsFromNumber(Number(editingIncome.amount)) : ""
  );
  const [paymentMethod, setPaymentMethod] = useState(
    editingIncome?.payment_method ?? ""
  );
  const [incomeDate, setIncomeDate] = useState(
    editingIncome?.income_date ?? defaultDate
  );
  const [note, setNote] = useState(editingIncome?.note ?? "");

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const normalizedCurrentTag = normalizeTagKey(tag);
  const hideTagField = Boolean(lockedTag) && !isEditing;

  const paymentSuggestions = useMemo(
    () =>
      mergePaymentMethodSuggestions(
        SUGGESTED_INCOME_PAYMENT_METHODS,
        existingPaymentMethods
      ),
    [existingPaymentMethods]
  );
  const normalizedPaymentMethod = normalizeTagKey(paymentMethod);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar ingreso" : "Nuevo ingreso"}
      description={
        isEditing
          ? "Modificá nombre, etiqueta, medio, monto, fecha o nota de este registro."
          : lockedTag
            ? `Se registrará en la etiqueta "${lockedTag}".`
            : "Poné un nombre, una etiqueta o ambos."
      }
    >
      <form action={formAction} className="space-y-4">
        {editingIncome ? (
          <input type="hidden" name="id" value={editingIncome.id} />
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

        {/* Nombre opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="income-name"
            className="block text-xs font-medium text-foreground"
          >
            Nombre{" "}
            <span className="text-muted font-normal">
              {hideTagField ? "(opcional)" : "(opcional si usás etiqueta)"}
            </span>
          </label>
          <div className="relative">
            <PenLine className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="income-name"
              name="name"
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Sueldo diciembre, Bono, Venta monitor..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Etiqueta */}
        {hideTagField ? (
          <input type="hidden" name="tag" value={lockedTag} />
        ) : (
          <div className="space-y-2">
            <label
              htmlFor="income-tag"
              className="block text-xs font-medium text-foreground"
            >
              Etiqueta / Origen{" "}
              <span className="text-muted font-normal">
                (opcional si ponés nombre)
              </span>
            </label>
            <div className="relative">
              <Tag className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
              <input
                id="income-tag"
                name="tag"
                type="text"
                autoComplete="off"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Ej: Trabajo, Beca, Freelance..."
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
              />
            </div>

            {existingTags.length > 0 ? (
              <div className="pt-0.5">
                <p className="text-[11px] text-muted mb-1.5">
                  Etiquetas creadas:
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {existingTags.map((existing) => {
                    const selected =
                      normalizeTagKey(existing) === normalizedCurrentTag;
                    return (
                      <button
                        key={existing}
                        type="button"
                        onClick={() => setTag(selected ? "" : existing)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? "bg-foreground text-background"
                            : "bg-pill text-foreground hover:bg-border"
                        }`}
                      >
                        {existing}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Medio / Cuenta */}
        <div className="space-y-2">
          <label
            htmlFor="income-payment-method"
            className="block text-xs font-medium text-foreground"
          >
            ¿Dónde ingresó?{" "}
            <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <PaymentMethodIcon
              method={paymentMethod}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
            />
            <input
              id="income-payment-method"
              name="payment_method"
              type="text"
              autoComplete="off"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              placeholder="Ej: Mercado Pago, Efectivo, Banco, Ualá..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-0.5">
            {paymentSuggestions.map((method) => {
              const selected =
                normalizeTagKey(method) === normalizedPaymentMethod;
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
                  <PaymentMethodIcon method={method} className="h-3 w-3 shrink-0" />
                  <span>{method}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Monto y Fecha */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="income-amount"
              className="block text-xs font-medium text-foreground"
            >
              Monto
            </label>
            <CurrencyInput
              id="income-amount"
              name="amount"
              required
              value={amount}
              onChange={setAmount}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="income-date"
              className="block text-xs font-medium text-foreground"
            >
              Fecha
            </label>
            <DatePicker
              id="income-date"
              name="income_date"
              required
              value={incomeDate}
              onChange={setIncomeDate}
            />
          </div>
        </div>

        {/* Nota opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="income-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <textarea
            id="income-note"
            name="note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Detalle adicional sobre este ingreso..."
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
              <span>{isEditing ? "Guardar cambios" : "Guardar ingreso"}</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
