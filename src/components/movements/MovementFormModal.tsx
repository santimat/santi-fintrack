"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Layers,
  Loader2,
  PenLine,
  Tag,
} from "lucide-react";
import {
  createExpense,
  updateExpense,
  type ExpenseActionState,
} from "@/app/gastos/actions";
import {
  createIncome,
  updateIncome,
  type IncomeActionState,
} from "@/app/ingresos/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import {
  computeBudgetLimitMetrics,
  type BudgetWithBalances,
} from "@/lib/budgets";
import type { Expense } from "@/lib/expenses";
import {
  formatArsFromNumber,
  formatCurrency,
  getCurrentArgentinaMonthKey,
  parseArsInput,
} from "@/lib/format";
import { normalizeTagKey, type Income } from "@/lib/incomes";
import {
  mergePaymentMethodSuggestions,
  QUICK_INSTALLMENT_OPTIONS,
  SUGGESTED_EXPENSE_PAYMENT_METHODS,
  SUGGESTED_INCOME_PAYMENT_METHODS,
} from "@/lib/payment-methods";

export type MovementKind = "expense" | "income";

const INITIAL_INCOME_STATE: IncomeActionState = {
  status: "idle",
  message: null,
};

const INITIAL_EXPENSE_STATE: ExpenseActionState = {
  status: "idle",
  message: null,
};

interface MovementFormModalProps {
  open: boolean;
  initialKind: MovementKind;
  defaultDate: string;
  defaultBudgetId?: string;
  defaultPaymentMethod?: string;
  hideKindSwitch?: boolean;
  existingIncomeTags: string[];
  existingExpenseCategories: string[];
  existingPaymentMethods: string[];
  budgets: BudgetWithBalances[];
  editingIncome?: Income | null;
  editingExpense?: Expense | null;
  onClose: () => void;
}

export function MovementFormModal({
  open,
  initialKind,
  defaultDate,
  defaultBudgetId = "",
  defaultPaymentMethod = "",
  hideKindSwitch = false,
  existingIncomeTags,
  existingExpenseCategories,
  existingPaymentMethods,
  budgets,
  editingIncome = null,
  editingExpense = null,
  onClose,
}: MovementFormModalProps) {
  const isEditing = Boolean(editingIncome || editingExpense);
  const [kind, setKind] = useState<MovementKind>(
    editingIncome ? "income" : editingExpense ? "expense" : initialKind
  );

  const [incomeState, incomeFormAction, incomePending] = useActionState(
    editingIncome ? updateIncome : createIncome,
    INITIAL_INCOME_STATE
  );
  const [expenseState, expenseFormAction, expensePending] = useActionState(
    editingExpense ? updateExpense : createExpense,
    INITIAL_EXPENSE_STATE
  );

  const initialHasInstallments = Boolean(
    editingExpense?.installments_count &&
      editingExpense.installments_count >= 2 &&
      editingExpense.installment_amount &&
      editingExpense.installment_amount > 0
  );

  const [name, setName] = useState(
    editingIncome?.name ?? editingExpense?.name ?? ""
  );
  const [label, setLabel] = useState(
    editingIncome?.tag ?? editingExpense?.category ?? ""
  );
  const [amount, setAmount] = useState(
    editingIncome
      ? formatArsFromNumber(Number(editingIncome.amount))
      : editingExpense
        ? formatArsFromNumber(Number(editingExpense.amount))
        : ""
  );
  const [isInstallments, setIsInstallments] = useState(initialHasInstallments);
  const [installmentsCount, setInstallmentsCount] = useState(
    initialHasInstallments && editingExpense?.installments_count
      ? String(editingExpense.installments_count)
      : "3"
  );
  const [installmentAmount, setInstallmentAmount] = useState(
    initialHasInstallments && editingExpense?.installment_amount
      ? formatArsFromNumber(Number(editingExpense.installment_amount))
      : ""
  );
  const [paymentMethod, setPaymentMethod] = useState(
    editingIncome?.payment_method ??
      editingExpense?.payment_method ??
      defaultPaymentMethod
  );
  const [date, setDate] = useState(
    editingIncome?.income_date ?? editingExpense?.expense_date ?? defaultDate
  );
  const [budgetId, setBudgetId] = useState(
    editingExpense ? (editingExpense.budget_id ?? "") : defaultBudgetId
  );
  const [note, setNote] = useState(
    editingIncome?.note ?? editingExpense?.note ?? ""
  );

  const activeState = kind === "income" ? incomeState : expenseState;
  const isPending = incomePending || expensePending;

  useEffect(() => {
    if (incomeState.status === "success" || expenseState.status === "success") {
      onClose();
    }
  }, [incomeState, expenseState, onClose]);

  const chips =
    kind === "income" ? existingIncomeTags : existingExpenseCategories;
  const normalizedLabel = normalizeTagKey(label);

  const paymentSuggestions = useMemo(
    () =>
      mergePaymentMethodSuggestions(
        kind === "income"
          ? SUGGESTED_INCOME_PAYMENT_METHODS
          : SUGGESTED_EXPENSE_PAYMENT_METHODS,
        existingPaymentMethods
      ),
    [kind, existingPaymentMethods]
  );
  const normalizedPaymentMethod = normalizeTagKey(paymentMethod);

  const parsedCount = Number(installmentsCount);
  const parsedPerInstallment = Number(parseArsInput(installmentAmount));
  const hasValidInstallmentCalc =
    Number.isInteger(parsedCount) &&
    parsedCount >= 2 &&
    parsedCount <= 120 &&
    Number.isFinite(parsedPerInstallment) &&
    parsedPerInstallment > 0;
  const computedInstallmentsTotal = hasValidInstallmentCalc
    ? Math.round(parsedCount * parsedPerInstallment * 100) / 100
    : 0;

  const effectiveExpenseAmount = useMemo(() => {
    if (kind !== "expense") return 0;
    if (isInstallments) return computedInstallmentsTotal;
    const parsed = Number(parseArsInput(amount));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [kind, isInstallments, computedInstallmentsTotal, amount]);

  const selectedBudgetLimitPreview = useMemo(() => {
    if (kind !== "expense" || !budgetId || effectiveExpenseAmount <= 0) {
      return null;
    }
    const targetBudget = budgets.find((b) => b.id === budgetId);
    if (!targetBudget?.spending_limit) return null;

    const currentMonthKey = getCurrentArgentinaMonthKey();
    const expenseMonthKey = date.slice(0, 7);
    if (
      targetBudget.spending_limit_period === "monthly" &&
      currentMonthKey &&
      expenseMonthKey &&
      expenseMonthKey !== currentMonthKey
    ) {
      return null;
    }

    let baseSpent = targetBudget.limitSpentArs;
    if (editingExpense && editingExpense.budget_id === targetBudget.id) {
      const editingCountsInPeriod =
        targetBudget.spending_limit_period === "total" ||
        (Boolean(currentMonthKey) &&
          editingExpense.expense_date.startsWith(currentMonthKey));
      if (editingCountsInPeriod) {
        baseSpent = Math.max(0, baseSpent - Number(editingExpense.amount));
      }
    }

    const projectedSpent = baseSpent + effectiveExpenseAmount;
    const { limitProgress, limitStatus } = computeBudgetLimitMetrics(
      targetBudget.spending_limit,
      targetBudget.spending_limit_alert_pct,
      projectedSpent
    );

    if (limitStatus !== "warning" && limitStatus !== "exceeded") {
      return null;
    }

    return {
      budgetName: targetBudget.name,
      limit: targetBudget.spending_limit,
      periodLabel:
        targetBudget.spending_limit_period === "monthly" ? "mensual" : "total",
      projectedSpent,
      progress: Math.round(limitProgress ?? 0),
      status: limitStatus,
    };
  }, [
    kind,
    budgetId,
    effectiveExpenseAmount,
    budgets,
    date,
    editingExpense,
  ]);

  function handlePaymentModeChange(nextInstallments: boolean) {
    if (nextInstallments === isInstallments) return;
    if (!nextInstallments && computedInstallmentsTotal > 0) {
      setAmount(formatArsFromNumber(computedInstallmentsTotal));
    }
    setIsInstallments(nextInstallments);
  }

  const title = isEditing
    ? kind === "income"
      ? "Editar ingreso"
      : "Editar gasto"
    : kind === "income"
      ? "Nuevo ingreso"
      : "Nuevo gasto";

  const description = isEditing
    ? "Modificá los datos de este movimiento."
    : kind === "income"
      ? "Poné un nombre, una etiqueta o ambos, y dónde ingresó."
      : "Poné un nombre, una etiqueta o ambos, cómo pagaste y si fue en cuotas.";

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={title}
      description={description}
    >
      <form
        action={kind === "income" ? incomeFormAction : expenseFormAction}
        className="space-y-4"
      >
        {editingIncome ? (
          <input type="hidden" name="id" value={editingIncome.id} />
        ) : null}
        {editingExpense ? (
          <input type="hidden" name="id" value={editingExpense.id} />
        ) : null}

        {/* Switch Gasto / Ingreso (solo al crear y si no está bloqueado) */}
        {!isEditing && !hideKindSwitch ? (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-pill p-1">
            <button
              type="button"
              onClick={() => {
                setKind("expense");
                setLabel("");
              }}
              className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                kind === "expense"
                  ? "bg-foreground text-background shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <ArrowUpRight
                className={`h-3.5 w-3.5 ${
                  kind === "expense" ? "text-brand-red" : ""
                }`}
              />
              <span>Gasto</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setKind("income");
                setLabel("");
                setIsInstallments(false);
              }}
              className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                kind === "income"
                  ? "bg-foreground text-background shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <ArrowDownLeft
                className={`h-3.5 w-3.5 ${
                  kind === "income" ? "text-income" : ""
                }`}
              />
              <span>Ingreso</span>
            </button>
          </div>
        ) : null}

        {activeState.status === "error" && activeState.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{activeState.message}</span>
          </div>
        ) : null}

        {/* Nombre del gasto / ingreso (opcional si se elige etiqueta) */}
        <div className="space-y-1.5">
          <label
            htmlFor="movement-name"
            className="block text-xs font-medium text-foreground"
          >
            Nombre{" "}
            <span className="text-muted font-normal">
              (opcional si usás etiqueta)
            </span>
          </label>
          <div className="relative">
            <PenLine className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="movement-name"
              name="name"
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                kind === "income"
                  ? "Ej: Venta monitor, Sueldo diciembre, Devolución..."
                  : "Ej: Regalo cumpleaños, Café, Zapatillas..."
              }
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Categoría (gasto) o Etiqueta (ingreso) — opcional si se puso nombre */}
        <div className="space-y-2">
          <label
            htmlFor="movement-label"
            className="block text-xs font-medium text-foreground"
          >
            {kind === "income" ? "Etiqueta / Origen" : "Etiqueta / Categoría"}{" "}
            <span className="text-muted font-normal">
              (opcional si ponés nombre)
            </span>
          </label>
          <div className="relative">
            <Tag className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="movement-label"
              name={kind === "income" ? "tag" : "category"}
              type="text"
              autoComplete="off"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={
                kind === "income"
                  ? "Ej: Trabajo, Beca, Freelance..."
                  : "Ej: Comida, Supermercado, Transporte..."
              }
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>

          {chips.length > 0 ? (
            <div className="pt-0.5">
              <p className="text-[11px] text-muted mb-1.5">
                {kind === "income"
                  ? "Etiquetas usadas:"
                  : "Categorías usadas:"}
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {chips.map((item) => {
                  const selected = normalizeTagKey(item) === normalizedLabel;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setLabel(selected ? "" : item)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "bg-foreground text-background"
                          : "bg-pill text-foreground hover:bg-border"
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {/* Medio / Cuenta (Mercado Pago, Efectivo, Tarjeta, personalizado...) */}
        <div className="space-y-2">
          <label
            htmlFor="movement-payment-method"
            className="block text-xs font-medium text-foreground"
          >
            {kind === "income" ? "¿Dónde ingresó?" : "¿Cómo pagaste?"}{" "}
            <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <PaymentMethodIcon
              method={paymentMethod}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
            />
            <input
              id="movement-payment-method"
              name="payment_method"
              type="text"
              autoComplete="off"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              placeholder={
                kind === "income"
                  ? "Ej: Mercado Pago, Efectivo, Banco, Ualá..."
                  : "Ej: Efectivo, Mercado Pago, Tarjeta de crédito..."
              }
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

        {/* Monto (para Ingreso simple; para Gasto con switch Un pago / En cuotas) */}
        {kind === "income" ? (
          <div className="space-y-1.5">
            <label
              htmlFor="movement-amount"
              className="block text-xs font-medium text-foreground"
            >
              Monto
            </label>
            <CurrencyInput
              id="movement-amount"
              name="amount"
              required
              value={amount}
              onChange={setAmount}
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            <input
              type="hidden"
              name="is_installments"
              value={isInstallments ? "true" : "false"}
            />

            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={
                  isInstallments
                    ? "movement-installment-amount"
                    : "movement-amount"
                }
                className="text-xs font-medium text-foreground"
              >
                {isInstallments ? "Plan de cuotas" : "Monto"}
              </label>

              <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => handlePaymentModeChange(false)}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    !isInstallments
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  Un pago
                </button>
                <button
                  type="button"
                  onClick={() => handlePaymentModeChange(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    isInstallments
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  <span>En cuotas</span>
                </button>
              </div>
            </div>

            {!isInstallments ? (
              <CurrencyInput
                id="movement-amount"
                name="amount"
                required
                value={amount}
                onChange={setAmount}
              />
            ) : (
              <div className="rounded-xl bg-background/70 border border-border p-3.5 space-y-3">
                <input
                  type="hidden"
                  name="amount"
                  value={
                    computedInstallmentsTotal > 0
                      ? String(computedInstallmentsTotal)
                      : ""
                  }
                />

                {/* Chips rápidos de cantidad de cuotas */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted mr-0.5">Cuotas:</span>
                  {QUICK_INSTALLMENT_OPTIONS.map((opt) => {
                    const selected = installmentsCount === String(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setInstallmentsCount(String(opt))}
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

                {/* Cantidad de cuotas + Monto de cada cuota */}
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-4 space-y-1">
                    <label
                      htmlFor="movement-installments-count"
                      className="block text-[11px] font-medium text-muted"
                    >
                      Cantidad
                    </label>
                    <input
                      id="movement-installments-count"
                      name="installments_count"
                      type="number"
                      inputMode="numeric"
                      min={2}
                      max={120}
                      step={1}
                      required
                      value={installmentsCount}
                      onChange={(e) => setInstallmentsCount(e.target.value)}
                      placeholder="6"
                      className="w-full h-11 px-3 rounded-xl bg-background border border-border text-sm font-semibold tabular-nums text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                    />
                  </div>

                  <div className="col-span-8 space-y-1">
                    <label
                      htmlFor="movement-installment-amount"
                      className="block text-[11px] font-medium text-muted"
                    >
                      Monto por cuota
                    </label>
                    <CurrencyInput
                      id="movement-installment-amount"
                      name="installment_amount"
                      required
                      value={installmentAmount}
                      onChange={setInstallmentAmount}
                      placeholder="15.000"
                    />
                  </div>
                </div>

                {/* Total calculado automáticamente */}
                <div className="rounded-xl bg-surface border border-border/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                      Total calculado
                    </p>
                    <p className="text-xs text-muted truncate tabular-nums">
                      {hasValidInstallmentCalc
                        ? `${parsedCount} cuotas de ${formatCurrency(parsedPerInstallment)}`
                        : "Ingresá cuotas y valor por cuota"}
                    </p>
                  </div>
                  <span
                    className={`text-base sm:text-lg font-bold tabular-nums shrink-0 ${
                      hasValidInstallmentCalc
                        ? "text-brand-red"
                        : "text-muted/60"
                    }`}
                  >
                    {formatCurrency(computedInstallmentsTotal)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Selector de Budget (solo para Gasto) */}
        {kind === "expense" ? (
          <div className="space-y-2">
            <input type="hidden" name="budget_id" value={budgetId} />
            <span className="block text-xs font-medium text-foreground">
              ¿De qué reserva salió?
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setBudgetId("")}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  budgetId === ""
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-foreground border-border hover:bg-pill"
                }`}
              >
                Sin reserva (dinero libre)
              </button>

              {budgets.map((budget) => {
                const selected = budgetId === budget.id;
                return (
                  <button
                    key={budget.id}
                    type="button"
                    onClick={() => setBudgetId(budget.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? "bg-foreground text-background border-foreground"
                        : "bg-background text-foreground border-border hover:bg-pill"
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: budget.color }}
                      aria-hidden="true"
                    />
                    <span>{budget.name}</span>
                    <span
                      className={`text-[11px] tabular-nums ${
                        selected ? "text-background/75" : "text-muted"
                      }`}
                    >
                      · {formatCurrency(budget.allocatedArs)}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedBudgetLimitPreview ? (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                  selectedBudgetLimitPreview.status === "exceeded"
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                    : "bg-warning-soft border-warning/25 text-warning"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  {selectedBudgetLimitPreview.status === "exceeded"
                    ? selectedBudgetLimitPreview.projectedSpent >
                      selectedBudgetLimitPreview.limit
                      ? `Con este gasto superás el límite ${selectedBudgetLimitPreview.periodLabel} de ${selectedBudgetLimitPreview.budgetName} por ${formatCurrency(selectedBudgetLimitPreview.projectedSpent - selectedBudgetLimitPreview.limit)}.`
                      : `Con este gasto alcanzás el 100% del límite ${selectedBudgetLimitPreview.periodLabel} de ${selectedBudgetLimitPreview.budgetName}.`
                    : `Con este gasto llegás al ${selectedBudgetLimitPreview.progress}% del límite ${selectedBudgetLimitPreview.periodLabel} de ${selectedBudgetLimitPreview.budgetName} (${formatCurrency(selectedBudgetLimitPreview.projectedSpent)} / ${formatCurrency(selectedBudgetLimitPreview.limit)}).`}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Fecha */}
        <div className="space-y-1.5">
          <label
            htmlFor="movement-date"
            className="block text-xs font-medium text-foreground"
          >
            Fecha
          </label>
          <DatePicker
            id="movement-date"
            name={kind === "income" ? "income_date" : "expense_date"}
            required
            value={date}
            onChange={setDate}
          />
        </div>

        {/* Nota opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="movement-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <textarea
            id="movement-note"
            name="note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              kind === "income"
                ? "Detalle adicional sobre este ingreso..."
                : "Detalle opcional (local, producto, etc.)..."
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
                {isEditing
                  ? "Guardar cambios"
                  : kind === "income"
                    ? "Guardar ingreso"
                    : "Guardar gasto"}
              </span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
