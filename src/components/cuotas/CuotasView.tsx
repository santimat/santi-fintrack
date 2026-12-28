"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  deleteInstallment,
  payInstallmentCuotaWithExpense,
  toggleInstallmentCuota,
} from "@/app/cuotas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DatePicker } from "@/components/DatePicker";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import { PushReminderBanner } from "@/components/PushNotificationsManager";
import { InstallmentFormModal } from "@/components/cuotas/InstallmentFormModal";
import { InstallmentLimitModal } from "@/components/cuotas/InstallmentLimitModal";
import { computeBudgetLimitMetrics } from "@/lib/budgets";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";
import {
  formatDueStatusLabel,
  formatReminderDaysLabel,
  summarizeInstallments,
  type BudgetInstallment,
  type BudgetInstallmentComputed,
  type BudgetInstallmentPayment,
  type InstallmentSettings,
} from "@/lib/installments";

type CuotasFilterTab = "active" | "completed" | "all";

interface CuotasViewProps {
  installments: BudgetInstallment[];
  installmentPayments: BudgetInstallmentPayment[];
  settings: InstallmentSettings;
  existingPaymentMethods: string[];
  currentMonthKey: string;
  todayIso: string;
  usdRate: number | null;
  usdRateLabel: string | null;
}

export function CuotasView({
  installments,
  installmentPayments,
  settings,
  existingPaymentMethods,
  currentMonthKey,
  todayIso,
  usdRate,
  usdRateLabel,
}: CuotasViewProps) {
  const [filterTab, setFilterTab] = useState<CuotasFilterTab>("active");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKey, setModalKey] = useState(0);
  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [limitModalKey, setLimitModalKey] = useState(0);
  const [editingPlan, setEditingPlan] = useState<BudgetInstallment | null>(
    null
  );
  const [planToDelete, setPlanToDelete] = useState<BudgetInstallment | null>(
    null
  );
  const [unmarkLinkedTarget, setUnmarkLinkedTarget] = useState<{
    plan: BudgetInstallment;
    installmentNumber: number;
  } | null>(null);
  const [cuotaSheet, setCuotaSheet] = useState<{
    item: BudgetInstallmentComputed;
    cuotaNumber: number;
    existingPayment: BudgetInstallmentPayment | null;
    recordExpense: boolean;
    paidAt: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const { computedPlans, summary } = useMemo(
    () =>
      summarizeInstallments(
        installments,
        installmentPayments,
        usdRate,
        todayIso,
        currentMonthKey
      ),
    [installments, installmentPayments, usdRate, todayIso, currentMonthKey]
  );

  const hasActiveReminders = useMemo(
    () =>
      computedPlans.some(
        (item) =>
          !item.isCompleted &&
          item.plan.reminder_enabled &&
          Boolean(item.plan.due_day)
      ),
    [computedPlans]
  );

  const upcomingPlans = useMemo(
    () =>
      computedPlans.filter(
        (item) =>
          !item.isCompleted &&
          item.isDueSoon &&
          item.daysUntilDue !== null &&
          item.nextInstallmentNumber !== null
      ),
    [computedPlans]
  );

  const visiblePlans = useMemo(() => {
    if (filterTab === "active") {
      return computedPlans.filter((p) => !p.isCompleted);
    }
    if (filterTab === "completed") {
      return computedPlans.filter((p) => p.isCompleted);
    }
    return computedPlans;
  }, [computedPlans, filterTab]);

  const { limitProgress, limitStatus } = useMemo(
    () =>
      computeBudgetLimitMetrics(
        settings.monthly_limit,
        settings.alert_pct,
        summary.totalMonthlyEstimatedArs
      ),
    [settings.monthly_limit, settings.alert_pct, summary.totalMonthlyEstimatedArs]
  );

  function openNewModal() {
    setEditingPlan(null);
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  function openLimitModal() {
    setLimitModalKey((k) => k + 1);
    setLimitModalOpen(true);
  }

  function openEditModal(plan: BudgetInstallment) {
    setEditingPlan(plan);
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  useHeaderAction({
    label: "Nueva compra en cuotas",
    onClick: openNewModal,
  });

  function confirmDeletePlan() {
    if (!planToDelete) return;
    const targetId = planToDelete.id;
    startTransition(async () => {
      const res = await deleteInstallment(targetId);
      if (res.error) setActionError(res.error);
      setPlanToDelete(null);
    });
  }

  function openCuotaSheet(
    item: BudgetInstallmentComputed,
    cuotaNumber: number,
    defaultRecordExpense: boolean
  ) {
    setActionError(null);
    const existingPayment = item.paymentsByNumber[cuotaNumber] ?? null;
    setCuotaSheet({
      item,
      cuotaNumber,
      existingPayment,
      recordExpense: existingPayment ? false : defaultRecordExpense,
      paidAt: existingPayment?.paid_at ?? todayIso,
    });
  }

  function handleSaveCuotaSheet() {
    if (!cuotaSheet) return;
    setActionError(null);
    const { item, cuotaNumber, existingPayment, recordExpense, paidAt } =
      cuotaSheet;
    const { plan } = item;

    if (!existingPayment && recordExpense) {
      const amountArs =
        plan.currency === "USD"
          ? usdRate && usdRate > 0
            ? Math.round(plan.installment_amount * usdRate * 100) / 100
            : 0
          : plan.installment_amount;

      if (amountArs <= 0) {
        setActionError(
          "No pudimos obtener la cotización del dólar para convertir esta cuota a pesos."
        );
        return;
      }

      const note =
        plan.currency === "USD" && usdRate
          ? `Cuota ${cuotaNumber}/${plan.installments_count} (${formatUsd(plan.installment_amount)} · ${usdRateLabel ?? "Dólar"} ${formatCurrency(usdRate)})`
          : plan.note
            ? `Cuota ${cuotaNumber}/${plan.installments_count} · ${plan.note}`
            : `Cuota ${cuotaNumber}/${plan.installments_count}`;

      startTransition(async () => {
        const res = await payInstallmentCuotaWithExpense({
          installmentId: plan.id,
          installmentNumber: cuotaNumber,
          installmentsCount: plan.installments_count,
          purchaseName: plan.name,
          amountArs,
          paymentMethod: plan.payment_method,
          note,
          paidAt: paidAt || todayIso,
        });
        if (res.error) setActionError(res.error);
        else setCuotaSheet(null);
      });
      return;
    }

    startTransition(async () => {
      const res = await toggleInstallmentCuota({
        installmentId: plan.id,
        installmentNumber: cuotaNumber,
        paid: true,
        paidAt: paidAt || todayIso,
      });
      if (res.error) setActionError(res.error);
      else setCuotaSheet(null);
    });
  }

  function handleUnmarkFromSheet() {
    if (!cuotaSheet || !cuotaSheet.existingPayment) return;
    const { item, cuotaNumber, existingPayment } = cuotaSheet;
    if (existingPayment.expense_id) {
      setCuotaSheet(null);
      setUnmarkLinkedTarget({
        plan: item.plan,
        installmentNumber: cuotaNumber,
      });
      return;
    }

    startTransition(async () => {
      const res = await toggleInstallmentCuota({
        installmentId: item.plan.id,
        installmentNumber: cuotaNumber,
        paid: false,
      });
      if (res.error) setActionError(res.error);
      else setCuotaSheet(null);
    });
  }

  function confirmUnmarkLinkedCuota() {
    if (!unmarkLinkedTarget) return;
    const { plan, installmentNumber } = unmarkLinkedTarget;
    startTransition(async () => {
      const res = await toggleInstallmentCuota({
        installmentId: plan.id,
        installmentNumber,
        paid: false,
      });
      if (res.error) setActionError(res.error);
      setUnmarkLinkedTarget(null);
    });
  }

  return (
    <div className="space-y-5">
      {/* Resumen superior de Cuotas */}
      <section
        aria-label="Resumen de cuotas"
        className="rounded-2xl bg-surface border border-border overflow-hidden"
      >
        <div className="grid grid-cols-1 min-[360px]:grid-cols-3 divide-y min-[360px]:divide-y-0 min-[360px]:divide-x divide-border/80">
          {/* Total mensual */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                Por mes
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-pill text-foreground">
                <CalendarClock className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums text-foreground truncate">
              {summary.totalMonthlyEstimatedArs > 0
                ? formatCurrency(summary.totalMonthlyEstimatedArs)
                : summary.monthlyUsdSum > 0
                  ? formatUsd(summary.monthlyUsdSum)
                  : formatCurrency(0)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              {summary.activePlansCount}{" "}
              {summary.activePlansCount === 1
                ? "compra activa"
                : "compras activas"}
              {summary.monthlyUsdSum > 0
                ? ` · ${formatUsd(summary.monthlyUsdSum)}`
                : ""}
            </p>
          </div>

          {/* Progreso */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                Progreso
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-income-soft text-income">
                <CheckCircle2 className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums text-income truncate">
              {summary.overallProgressPct !== null
                ? `${Math.round(summary.overallProgressPct)}%`
                : "0%"}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate tabular-nums">
              {summary.totalPaidInstallments}/{summary.totalInstallmentsCount}{" "}
              cuotas pagas
            </p>
          </div>

          {/* Restante total */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                Restante
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-brand-red-soft text-brand-red">
                <Layers className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums text-brand-red truncate">
              {formatCurrency(summary.totalRemainingAmountArs)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate tabular-nums">
              {summary.totalRemainingInstallments}{" "}
              {summary.totalRemainingInstallments === 1
                ? "cuota pendiente"
                : "cuotas pendientes"}
            </p>
          </div>
        </div>

        {/* Barra de límite mensual configurable (solo advertencia) */}
        <div className="px-4 sm:px-5 py-3 border-t border-border/80 bg-background/40">
          {settings.monthly_limit ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground min-w-0">
                  <ShieldAlert
                    className={`h-3.5 w-3.5 shrink-0 ${
                      limitStatus === "exceeded"
                        ? "text-brand-red"
                        : limitStatus === "warning"
                          ? "text-warning"
                          : "text-muted"
                    }`}
                  />
                  <span className="truncate">
                    Límite mensual:{" "}
                    <strong className="tabular-nums">
                      {formatCurrency(summary.totalMonthlyEstimatedArs)}
                    </strong>{" "}
                    /{" "}
                    <span className="tabular-nums text-muted">
                      {formatCurrency(settings.monthly_limit)}
                    </span>{" "}
                    <span
                      className={`font-semibold tabular-nums ${
                        limitStatus === "exceeded"
                          ? "text-brand-red"
                          : limitStatus === "warning"
                            ? "text-warning"
                            : "text-muted"
                      }`}
                    >
                      ({Math.round(limitProgress ?? 0)}%)
                    </span>
                  </span>
                </span>

                <button
                  type="button"
                  onClick={openLimitModal}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer shrink-0"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Editar</span>
                </button>
              </div>

              <div className="h-1.5 w-full rounded-full bg-pill overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    limitStatus === "exceeded"
                      ? "bg-brand-red"
                      : limitStatus === "warning"
                        ? "bg-warning"
                        : "bg-income"
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(limitProgress ?? 0, summary.totalMonthlyEstimatedArs > 0 ? 3 : 0))}%`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted min-w-0">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Sin límite mensual configurado (opcional para advertir)
                </span>
              </span>
              <button
                type="button"
                onClick={openLimitModal}
                className="inline-flex items-center gap-1 rounded-lg bg-pill px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-border transition-colors cursor-pointer shrink-0"
              >
                <span>Configurar límite</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Advertencia si el límite mensual está cerca o superado */}
      {settings.monthly_limit &&
      (limitStatus === "warning" || limitStatus === "exceeded") ? (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
            limitStatus === "exceeded"
              ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
              : "bg-warning-soft border-warning/25 text-warning"
          }`}
        >
          <span className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {limitStatus === "exceeded"
                ? summary.totalMonthlyEstimatedArs > settings.monthly_limit
                  ? `Superaste tu límite mensual en cuotas por ${formatCurrency(summary.totalMonthlyEstimatedArs - settings.monthly_limit)} (${Math.round(limitProgress ?? 0)}%).`
                  : `Alcanzaste el 100% de tu límite mensual en cuotas (${formatCurrency(settings.monthly_limit)}).`
                : `Estás cerca de tu límite mensual en cuotas (${Math.round(limitProgress ?? 0)}% · te quedan ${formatCurrency(Math.max(0, settings.monthly_limit - summary.totalMonthlyEstimatedArs))} de margen).`}
            </span>
          </span>
        </div>
      ) : null}

      {/* Banner para activar notificaciones push */}
      <PushReminderBanner hasActiveReminders={hasActiveReminders} />

      {/* Próximos vencimientos */}
      {upcomingPlans.length > 0 ? (
        <section
          aria-label="Próximos vencimientos de cuotas"
          className="space-y-2"
        >
          {upcomingPlans.map((item) => {
            const amountLabel =
              item.plan.currency === "USD"
                ? formatUsd(item.plan.installment_amount)
                : formatCurrency(item.plan.installment_amount);
            return (
              <div
                key={`upcoming-${item.plan.id}`}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
                  item.isOverdue || item.daysUntilDue === 0
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                    : "bg-warning-soft border-warning/25 text-warning"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Bell className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    <span className="font-semibold">{item.plan.name}</span>{" "}
                    (Cuota {item.nextInstallmentNumber}/
                    {item.plan.installments_count} · {amountLabel}):{" "}
                    {formatDueStatusLabel(item.daysUntilDue!)}
                  </span>
                </span>
              </div>
            );
          })}
        </section>
      ) : null}

      {/* Filtro Activas / Completadas / Todas + Botón agregar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-pill p-1 w-full sm:w-auto sm:min-w-[290px]">
          {(
            [
              {
                id: "active",
                label: `Activas (${summary.activePlansCount})`,
              },
              {
                id: "completed",
                label: `Pagas (${summary.completedPlansCount})`,
              },
              {
                id: "all",
                label: `Todas (${summary.totalPlansCount})`,
              },
            ] as const
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`h-9 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer truncate ${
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

        <button
          type="button"
          onClick={openNewModal}
          className="hidden sm:inline-flex h-9 px-3.5 rounded-xl bg-foreground text-background text-xs font-semibold items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer shrink-0"
        >
          <Plus className="h-3.5 w-3.5 text-brand-red" strokeWidth={2.5} />
          <span>Nueva compra</span>
        </button>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {/* Listado de compras en cuotas */}
      {visiblePlans.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-pill text-foreground">
            <Layers className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-base font-semibold text-foreground">
            {computedPlans.length === 0
              ? "Todavía no cargaste compras en cuotas"
              : filterTab === "active"
                ? "No tenés cuotas pendientes"
                : "Todavía no completaste ninguna compra en cuotas"}
          </h3>
          <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
            {computedPlans.length === 0
              ? "Cargá cada compra con su cantidad de cuotas y monto mensual para calcular el total, llevar control de las cuotas pagas y recibir recordatorios en tu celu."
              : filterTab === "active"
                ? "¡Todas tus compras en cuotas están al día!"
                : "Cuando termines de pagar todas las cuotas de una compra, va a aparecer acá."}
          </p>
          {computedPlans.length === 0 ? (
            <button
              type="button"
              onClick={openNewModal}
              className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
              <span>Agregar primera compra</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {visiblePlans.map((item) => {
            const { plan } = item;
            const formatPlanMoney = (val: number) =>
              plan.currency === "USD" ? formatUsd(val) : formatCurrency(val);
            const estCuotaArs =
              plan.currency === "USD" && usdRate && usdRate > 0
                ? Math.round(plan.installment_amount * usdRate * 100) / 100
                : null;

            return (
              <article
                key={plan.id}
                className={`rounded-2xl bg-surface border overflow-hidden transition-colors ${
                  item.isCompleted
                    ? "border-border/70 opacity-85"
                    : item.isOverdue || item.daysUntilDue === 0
                      ? "border-brand-red/35"
                      : item.isDueSoon
                        ? "border-warning/40"
                        : "border-border"
                }`}
              >
                <div className="p-4 sm:p-5 space-y-3.5">
                  {/* Fila superior */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
                          {plan.name}
                        </h3>

                        {item.isCompleted ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-income-soft text-income px-2.5 py-0.5 text-[11px] font-semibold">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Completada</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-pill text-foreground px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
                            Faltan {item.remainingCount}{" "}
                            {item.remainingCount === 1 ? "cuota" : "cuotas"}
                          </span>
                        )}

                        {!item.isCompleted &&
                        item.daysUntilDue !== null &&
                        item.isDueSoon ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              item.isOverdue || item.daysUntilDue === 0
                                ? "bg-brand-red-soft text-brand-red"
                                : "bg-warning-soft text-warning"
                            }`}
                          >
                            <Bell className="h-3 w-3 shrink-0" />
                            <span>
                              {formatDueStatusLabel(item.daysUntilDue)}
                            </span>
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                        {plan.due_day ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-pill px-2 py-0.5 font-medium text-muted tabular-nums">
                            <Calendar className="h-3 w-3" />
                            <span>Vence día {plan.due_day}</span>
                          </span>
                        ) : null}

                        {plan.reminder_enabled && plan.due_day ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft/80 text-warning px-2 py-0.5 font-medium">
                            <Bell className="h-3 w-3" />
                            <span>
                              Aviso:{" "}
                              {formatReminderDaysLabel(
                                plan.reminder_days_before
                              )}
                            </span>
                          </span>
                        ) : null}

                        {plan.payment_method ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-pill px-2 py-0.5 font-medium text-foreground">
                            <PaymentMethodIcon
                              method={plan.payment_method}
                              className="h-3 w-3 text-muted shrink-0"
                            />
                            <span>{plan.payment_method}</span>
                          </span>
                        ) : null}
                      </div>

                      {plan.note ? (
                        <p className="text-xs text-muted">{plan.note}</p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <div className="text-left sm:text-right tabular-nums mr-1">
                        <p className="text-base sm:text-lg font-bold text-foreground">
                          {formatPlanMoney(plan.installment_amount)}
                          <span className="text-[11px] font-medium text-muted ml-1">
                            / cuota
                          </span>
                        </p>
                        {estCuotaArs !== null ? (
                          <p className="text-[11px] text-muted">
                            ≈ {formatCurrency(estCuotaArs)} / cuota
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        {!item.isCompleted &&
                        item.nextInstallmentNumber !== null ? (
                          <button
                            type="button"
                            onClick={() =>
                              openCuotaSheet(
                                item,
                                item.nextInstallmentNumber!,
                                true
                              )
                            }
                            disabled={isPending}
                            title="Registrar el pago de la próxima cuota (podés elegir la fecha)"
                            className="h-8 px-2.5 rounded-lg bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1 hover:bg-ink-soft transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <Receipt className="h-3 w-3" />
                            <span>Pagar #{item.nextInstallmentNumber}</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => openEditModal(plan)}
                          aria-label={`Editar ${plan.name}`}
                          title="Editar"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setPlanToDelete(plan)}
                          aria-label={`Eliminar ${plan.name}`}
                          title="Eliminar"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-brand-red-soft hover:text-brand-red transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Totales y barra de progreso */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs tabular-nums">
                      <span className="text-muted">
                        Total:{" "}
                        <span className="font-semibold text-foreground">
                          {formatPlanMoney(item.totalAmount)}
                        </span>
                        {" · "}
                        Pagado:{" "}
                        <span className="font-semibold text-income">
                          {formatPlanMoney(item.paidAmount)}
                        </span>
                        {!item.isCompleted ? (
                          <>
                            {" · "}
                            Falta:{" "}
                            <span className="font-semibold text-brand-red">
                              {formatPlanMoney(item.remainingAmount)}
                            </span>
                          </>
                        ) : null}
                      </span>
                      <span className="font-semibold text-foreground">
                        {item.paidCount}/{plan.installments_count} pagas
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-pill overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.max(item.progressPct, item.paidCount > 0 ? 3 : 0))}%`,
                          backgroundColor: item.isCompleted
                            ? "var(--income)"
                            : "var(--foreground)",
                        }}
                      />
                    </div>
                  </div>

                  {/* Selector interactivo de cuotas */}
                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-muted">
                        Tocá una cuota para marcarla o desmarcarla como ya paga
                      </span>
                      {item.nextDueDate && !item.isCompleted ? (
                        <span className="text-[11px] text-muted tabular-nums shrink-0">
                          Próx.: {formatDate(item.nextDueDate)}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(
                        { length: plan.installments_count },
                        (_, idx) => {
                          const num = idx + 1;
                          const payment = item.paymentsByNumber[num];
                          const isPaid = Boolean(payment);
                          const isNext = item.nextInstallmentNumber === num;
                          const cuotaKey = `${plan.id}:${num}`;

                          return (
                            <button
                              key={cuotaKey}
                              type="button"
                              disabled={isPending}
                              onClick={() => openCuotaSheet(item, num, false)}
                              title={
                                isPaid
                                  ? `Cuota ${num} paga el ${formatDate(payment.paid_at)} · Tocá para editar fecha o desmarcar`
                                  : `Marcar cuota ${num} como paga`
                              }
                              aria-pressed={isPaid}
                              className={`h-8 min-w-9 px-2 rounded-lg text-xs font-semibold tabular-nums inline-flex items-center justify-center gap-1 border transition-all cursor-pointer disabled:opacity-50 ${
                                isPaid
                                  ? "bg-income-soft text-income border-income/30 hover:bg-income-soft/70"
                                  : isNext
                                    ? "bg-background text-foreground border-foreground/40 border-dashed hover:bg-pill"
                                    : "bg-pill/60 text-muted border-transparent hover:bg-pill hover:text-foreground"
                              }`}
                            >
                              {isPaid ? (
                                <Check
                                  className="h-3 w-3 shrink-0"
                                  strokeWidth={2.75}
                                />
                              ) : null}
                              <span>{num}</span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <InstallmentFormModal
        key={`inst-modal-${modalKey}`}
        open={modalOpen}
        existingPaymentMethods={existingPaymentMethods}
        usdRate={usdRate}
        usdRateLabel={usdRateLabel}
        settings={settings}
        currentMonthlyArs={summary.totalMonthlyEstimatedArs}
        editingInstallment={editingPlan}
        onClose={() => setModalOpen(false)}
      />

      <InstallmentLimitModal
        key={`limit-modal-${limitModalKey}`}
        open={limitModalOpen}
        settings={settings}
        currentMonthlyArs={summary.totalMonthlyEstimatedArs}
        onClose={() => setLimitModalOpen(false)}
      />

      <BottomSheet
        open={Boolean(cuotaSheet)}
        onClose={() => setCuotaSheet(null)}
        disabled={isPending}
        title={
          cuotaSheet
            ? cuotaSheet.existingPayment
              ? `Cuota #${cuotaSheet.cuotaNumber} · ${cuotaSheet.item.plan.name}`
              : `Registrar cuota #${cuotaSheet.cuotaNumber}`
            : ""
        }
        description={
          cuotaSheet
            ? cuotaSheet.existingPayment
              ? "Podés cambiar la fecha en que la pagaste o desmarcarla."
              : `${cuotaSheet.item.plan.name} · ${
                  cuotaSheet.item.plan.currency === "USD"
                    ? formatUsd(cuotaSheet.item.plan.installment_amount)
                    : formatCurrency(cuotaSheet.item.plan.installment_amount)
                }`
            : undefined
        }
      >
        {cuotaSheet ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cuota-paid-at"
                className="block text-xs font-medium text-foreground"
              >
                Fecha de pago{" "}
                <span className="text-muted font-normal">
                  (opcional · por defecto hoy)
                </span>
              </label>
              <DatePicker
                id="cuota-paid-at"
                name="paid_at"
                value={cuotaSheet.paidAt}
                onChange={(nextDate) =>
                  setCuotaSheet((prev) =>
                    prev ? { ...prev, paidAt: nextDate } : null
                  )
                }
              />
            </div>

            {!cuotaSheet.existingPayment ? (
              <label className="flex items-start gap-2.5 rounded-xl bg-background/70 border border-border p-3.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cuotaSheet.recordExpense}
                  onChange={(e) =>
                    setCuotaSheet((prev) =>
                      prev ? { ...prev, recordExpense: e.target.checked } : null
                    )
                  }
                  className="mt-0.5 h-4 w-4 accent-brand-red rounded cursor-pointer shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-foreground">
                    Registrar también como gasto
                  </span>
                  <span className="block text-[11px] text-muted">
                    Descuenta esta cuota de tu balance con la fecha elegida.
                  </span>
                </span>
              </label>
            ) : null}

            <div className="pt-2 flex items-center justify-between gap-2">
              {cuotaSheet.existingPayment ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleUnmarkFromSheet}
                  className="h-11 px-3.5 rounded-xl text-sm font-medium text-brand-red hover:bg-brand-red-soft transition-colors cursor-pointer disabled:opacity-50"
                >
                  Desmarcar
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCuotaSheet(null)}
                  disabled={isPending}
                  className="h-11 px-4 rounded-xl text-sm font-medium text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={
                    isPending ||
                    (!cuotaSheet.existingPayment &&
                      cuotaSheet.recordExpense &&
                      cuotaSheet.item.plan.currency === "USD" &&
                      !usdRate)
                  }
                  onClick={handleSaveCuotaSheet}
                  className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-ink-soft transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <span>
                      {cuotaSheet.existingPayment
                        ? "Guardar fecha"
                        : "Confirmar pago"}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(planToDelete)}
        title="Eliminar compra en cuotas"
        description={
          planToDelete
            ? `¿Seguro que querés eliminar "${planToDelete.name}" (${planToDelete.installments_count} cuotas)? Los gastos ya registrados en tu historial no se borran.`
            : "¿Seguro que querés eliminar esta compra?"
        }
        confirmLabel="Eliminar"
        loading={isPending}
        onConfirm={confirmDeletePlan}
        onCancel={() => setPlanToDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(unmarkLinkedTarget)}
        title="Desmarcar cuota paga"
        description={
          unmarkLinkedTarget
            ? `La cuota #${unmarkLinkedTarget.installmentNumber} de "${unmarkLinkedTarget.plan.name}" se registró con un gasto en tu historial. Desmarcarla solo cambia el estado de la cuota (el gasto queda en tu historial). ¿Continuar?`
            : "¿Seguro que querés desmarcar esta cuota?"
        }
        confirmLabel="Desmarcar"
        loading={isPending}
        onConfirm={confirmUnmarkLinkedCuota}
        onCancel={() => setUnmarkLinkedTarget(null)}
      />
    </div>
  );
}
