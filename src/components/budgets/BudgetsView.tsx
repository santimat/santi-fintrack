"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  DollarSign,
  Layers,
  PieChart,
  Plus,
  Repeat,
  Wallet,
} from "lucide-react";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import { BudgetFormModal } from "@/components/budgets/BudgetFormModal";
import {
  computeAllBudgetsBalances,
  type Budget,
  type BudgetMovement,
  type BudgetSubscription,
} from "@/lib/budgets";
import type { DolarBlueQuote } from "@/lib/dolar";
import { formatCurrency, formatUsd } from "@/lib/format";
import type {
  BudgetInstallment,
  BudgetInstallmentPayment,
} from "@/lib/installments";

interface BudgetsViewProps {
  budgets: Budget[];
  movements: BudgetMovement[];
  subscriptions: BudgetSubscription[];
  installments: BudgetInstallment[];
  installmentPayments: BudgetInstallmentPayment[];
  totalIncomesArs: number;
  spentByBudgetId: Record<string, number>;
  spentThisMonthByBudgetId: Record<string, number>;
  unallocatedExpensesArs: number;
  existingPaymentMethods?: string[];
  currentMonthKey: string;
  todayIso: string;
  dolarBlue: DolarBlueQuote | null;
  subscriptionUsdRate: number | null;
}

export function BudgetsView({
  budgets,
  movements,
  subscriptions,
  installments,
  installmentPayments,
  totalIncomesArs,
  spentByBudgetId,
  spentThisMonthByBudgetId,
  unallocatedExpensesArs,
  existingPaymentMethods = [],
  currentMonthKey,
  todayIso,
  dolarBlue,
  subscriptionUsdRate,
}: BudgetsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKey, setModalKey] = useState(0);

  const {
    budgetsWithBalances,
    totalAllocatedArs,
    totalCommittedArs,
    totalSavedUsd,
    totalMonthlyArs,
    totalMonthlyUsd,
  } = useMemo(
    () =>
      computeAllBudgetsBalances(
        budgets,
        movements,
        spentByBudgetId,
        spentThisMonthByBudgetId,
        currentMonthKey,
        subscriptions,
        subscriptionUsdRate,
        installments,
        installmentPayments,
        todayIso
      ),
    [
      budgets,
      movements,
      spentByBudgetId,
      spentThisMonthByBudgetId,
      currentMonthKey,
      subscriptions,
      subscriptionUsdRate,
      installments,
      installmentPayments,
      todayIso,
    ]
  );

  const alertedBudgets = useMemo(
    () =>
      budgetsWithBalances.filter(
        (b) => b.limitStatus === "exceeded" || b.limitStatus === "warning"
      ),
    [budgetsWithBalances]
  );

  const trialAlertedBudgets = useMemo(
    () =>
      budgetsWithBalances.filter(
        (b) =>
          b.kind === "subscriptions" &&
          b.upcomingTrialAlertsCount > 0 &&
          b.nextTrialEndsInDays !== null
      ),
    [budgetsWithBalances]
  );

  const availableArs =
    totalIncomesArs - totalCommittedArs - unallocatedExpensesArs;

  const totalEquivUsd =
    dolarBlue && dolarBlue.venta > 0
      ? totalSavedUsd + totalAllocatedArs / dolarBlue.venta
      : null;
  const totalEquivArs =
    dolarBlue && dolarBlue.compra > 0
      ? totalAllocatedArs + totalSavedUsd * dolarBlue.compra
      : null;

  function openNewBudget() {
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  useHeaderAction({
    label: "Nueva reserva",
    onClick: openNewBudget,
  });

  return (
    <div className="space-y-6">
      {/* Card resumen superior */}
      <section
        aria-label="Resumen de reservas"
        className="rounded-2xl bg-surface border border-border overflow-hidden"
      >
        <div className="grid grid-cols-1 min-[360px]:grid-cols-3 divide-y min-[360px]:divide-y-0 min-[360px]:divide-x divide-border/80">
          {/* Plan mensual total */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                <span className="sm:hidden">Por mes</span>
                <span className="hidden sm:inline">Plan mensual</span>
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-pill text-foreground">
                <CalendarClock className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums text-foreground truncate">
              {totalMonthlyArs > 0
                ? formatCurrency(totalMonthlyArs)
                : totalMonthlyUsd > 0
                  ? formatUsd(totalMonthlyUsd)
                  : formatCurrency(0)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              {totalMonthlyArs > 0 && totalMonthlyUsd > 0
                ? `+ ${formatUsd(totalMonthlyUsd)} / mes`
                : `${budgets.length} ${budgets.length === 1 ? "reserva" : "reservas"} · mes a mes`}
            </p>
          </div>

          {/* Acumulado en pesos */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                <span className="sm:hidden">Acum. ARS</span>
                <span className="hidden sm:inline">Acumulado ARS</span>
              </span>
              <span
                className={`inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg ${
                  availableArs < 0
                    ? "bg-brand-red-soft text-brand-red"
                    : "bg-income-soft text-income"
                }`}
              >
                <Wallet className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums text-foreground truncate">
              {formatCurrency(totalAllocatedArs)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              Sin asignar:{" "}
              <span
                className={
                  availableArs < 0
                    ? "text-brand-red font-medium"
                    : "text-income font-medium"
                }
              >
                {formatCurrency(availableArs)}
              </span>
            </p>
          </div>

          {/* Acumulado en dólares */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                <span className="sm:hidden">Acum. USD</span>
                <span className="hidden sm:inline">Acumulado USD</span>
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-warning-soft text-warning">
                <DollarSign className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums text-income truncate">
              {formatUsd(totalSavedUsd)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              <span className="sm:hidden">En reservas</span>
              <span className="hidden sm:inline">Acumulado en tus reservas</span>
            </p>
          </div>
        </div>

        {/* Valuación estimada al Dólar Blue en vivo */}
        {dolarBlue && totalEquivUsd !== null && totalEquivArs !== null ? (
          <div className="px-4 sm:px-5 py-2.5 border-t border-border/80 bg-background/50 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className="text-muted">
              Blue hoy:{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {formatCurrency(dolarBlue.venta)}
              </span>
            </span>
            <span className="text-muted tabular-nums">
              Total reservas ≈{" "}
              <span className="font-semibold text-income">
                {formatUsd(Math.round(totalEquivUsd * 100) / 100)}
              </span>{" "}
              <span className="hidden sm:inline">
                ({formatCurrency(Math.round(totalEquivArs))})
              </span>
            </span>
          </div>
        ) : null}
      </section>

      {/* Alertas de límites de gasto */}
      {alertedBudgets.length > 0 ? (
        <section
          aria-label="Alertas de límites de gasto"
          className="space-y-2"
        >
          {alertedBudgets.map((b) => {
            const isExceeded = b.limitStatus === "exceeded";
            const pct = Math.round(b.limitProgress ?? 0);
            const periodText =
              b.spending_limit_period === "monthly" ? "mensual" : "total";
            return (
              <Link
                key={`alert-${b.id}`}
                href={`/reservas/${b.id}`}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm transition-opacity hover:opacity-90 ${
                  isExceeded
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                    : "bg-warning-soft border-warning/25 text-warning"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    <span className="font-semibold">{b.name}</span>:{" "}
                    {isExceeded
                      ? `límite ${periodText} alcanzado (${pct}% · ${formatCurrency(b.limitSpentArs)} / ${formatCurrency(b.spending_limit ?? 0)})`
                      : `cerca del límite ${periodText} (${pct}% · ${formatCurrency(b.limitSpentArs)} / ${formatCurrency(b.spending_limit ?? 0)})`}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            );
          })}
        </section>
      ) : null}

      {/* Alertas de pruebas gratis por vencer */}
      {trialAlertedBudgets.length > 0 ? (
        <section
          aria-label="Alertas de suscripciones de prueba"
          className="space-y-2"
        >
          {trialAlertedBudgets.map((b) => {
            const days = b.nextTrialEndsInDays ?? 0;
            const isUrgent = days <= 1;
            const whenText =
              days < 0
                ? "prueba vencida"
                : days === 0
                  ? "una prueba termina hoy"
                  : days === 1
                    ? "una prueba termina mañana"
                    : `una prueba termina en ${days} días`;
            return (
              <Link
                key={`trial-alert-${b.id}`}
                href={`/reservas/${b.id}`}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm transition-opacity hover:opacity-90 ${
                  isUrgent
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                    : "bg-warning-soft border-warning/25 text-warning"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    <span className="font-semibold">{b.name}</span>:{" "}
                    {whenText} — recordá desactivarla antes del cobro
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            );
          })}
        </section>
      ) : null}

      {/* Lista / Grilla de Budgets */}
      <section aria-label="Tus reservas" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Tus reservas
          </h2>
          {budgetsWithBalances.length > 0 ? (
            <span className="text-xs text-muted">
              Tocá una reserva para cargar pesos o USD
            </span>
          ) : null}
        </div>

        {budgetsWithBalances.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pill text-foreground">
              <PieChart className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              Todavía no tenés reservas creadas
            </h3>
            <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
              Armá tu primera reserva (por ejemplo &ldquo;Macbook&rdquo; o
              &ldquo;Viaje&rdquo;) para destinar pesos de tus ingresos y llevar
              control de tus dólares comprados.
            </p>
            <button
              type="button"
              onClick={openNewBudget}
              className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
              <span>Crear primera reserva</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {budgetsWithBalances.map((budget) => {
              const isSubs = budget.kind === "subscriptions";
              const isInst = budget.kind === "installments";
              const monthDone =
                !isSubs &&
                !isInst &&
                Boolean(budget.effectiveMonthlyAmount) &&
                budget.monthlyProgress !== null &&
                budget.monthlyProgress >= 100;

              const instAllDone =
                isInst &&
                budget.installmentsTotalPlansCount > 0 &&
                budget.installmentsRemainingCount === 0;

              const hasLimitAlert =
                budget.limitStatus === "exceeded" ||
                budget.limitStatus === "warning";

              const hasUpcomingDue =
                isInst &&
                budget.installmentsUpcomingCount > 0 &&
                budget.nextUpcomingDueDays !== null;

              const accumParts: string[] = [];
              if (budget.allocatedArs !== 0) {
                accumParts.push(formatCurrency(budget.allocatedArs));
              }
              if (budget.savedUsd !== 0) {
                accumParts.push(formatUsd(budget.savedUsd));
              }
              const accumText =
                accumParts.length > 0
                  ? accumParts.join(" · ")
                  : formatCurrency(0);

              // Show at most one slim bar: limit alert takes priority, otherwise installments progress, goal, or normal limit
              const barPct = hasLimitAlert
                ? budget.limitProgress
                : isInst && budget.installmentsProgressPct !== null
                  ? budget.installmentsProgressPct
                  : budget.goal_amount && budget.goalProgress !== null
                    ? budget.goalProgress
                    : budget.spending_limit && budget.limitProgress !== null
                      ? budget.limitProgress
                      : null;

              const barColor = hasLimitAlert
                ? budget.limitStatus === "exceeded"
                  ? "var(--brand-red)"
                  : "var(--warning)"
                : instAllDone
                  ? "var(--income)"
                  : budget.color;

              const hasUpcomingTrial =
                isSubs &&
                budget.upcomingTrialAlertsCount > 0 &&
                budget.nextTrialEndsInDays !== null;

              const badgeText = hasLimitAlert
                ? `Límite ${Math.round(budget.limitProgress ?? 0)}%`
                : hasUpcomingTrial && budget.nextTrialEndsInDays !== null
                  ? budget.nextTrialEndsInDays < 0
                    ? "Prueba vencida"
                    : budget.nextTrialEndsInDays === 0
                      ? "Prueba hoy"
                      : `Prueba ${budget.nextTrialEndsInDays}d`
                  : hasUpcomingDue && budget.nextUpcomingDueDays !== null
                    ? budget.nextUpcomingDueDays < 0
                      ? "Vencida"
                      : budget.nextUpcomingDueDays === 0
                        ? "Hoy"
                        : `En ${budget.nextUpcomingDueDays}d`
                    : isInst && budget.installmentsTotalCount > 0
                      ? `${budget.installmentsPaidCount}/${budget.installmentsTotalCount}`
                      : budget.goal_amount && budget.goalProgress !== null
                        ? `Meta ${Math.round(budget.goalProgress)}%`
                        : null;

              const badgeClass = hasLimitAlert
                ? budget.limitStatus === "exceeded"
                  ? "text-brand-red"
                  : "text-warning"
                : hasUpcomingTrial && budget.nextTrialEndsInDays !== null
                  ? budget.nextTrialEndsInDays <= 1
                    ? "text-brand-red"
                    : "text-warning"
                  : hasUpcomingDue && budget.nextUpcomingDueDays !== null
                    ? budget.nextUpcomingDueDays <= 0
                      ? "text-brand-red"
                      : "text-warning"
                    : instAllDone
                      ? "text-income"
                      : "text-muted";

              const footerLeftText = isSubs
                ? budget.subscriptionsCount > 0
                  ? `${budget.subscriptionsCount} ${
                      budget.subscriptionsCount === 1 ? "servicio" : "servicios"
                    }${budget.subscriptionsUsdSum > 0 ? ` · ${formatUsd(budget.subscriptionsUsdSum)}` : ""}`
                  : "Tocá para agregar servicios"
                : isInst
                  ? budget.installmentsTotalPlansCount === 0
                    ? "Tocá para cargar compras"
                    : budget.installmentsRemainingCount === 0
                      ? "Todas las cuotas pagas"
                      : `${budget.installmentsActivePlansCount} ${
                          budget.installmentsActivePlansCount === 1
                            ? "compra"
                            : "compras"
                        } · faltan ${budget.installmentsRemainingCount}`
                  : budget.effectiveMonthlyAmount
                    ? `Acum.: ${accumText}`
                    : "Sin aporte mensual";

              return (
                <Link
                  key={budget.id}
                  href={`/reservas/${budget.id}`}
                  prefetch={true}
                  className="group rounded-2xl bg-surface border border-border overflow-hidden hover:border-foreground/30 transition-all cursor-pointer flex flex-col"
                >
                  <div
                    className="h-1 w-full"
                    style={{ backgroundColor: budget.color }}
                    aria-hidden="true"
                  />

                  <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-2.5">
                    {/* Nombre + estado */}
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isSubs ? (
                          <Repeat
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: budget.color }}
                            aria-hidden="true"
                          />
                        ) : isInst ? (
                          <Layers
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: budget.color }}
                            aria-hidden="true"
                          />
                        ) : (
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: budget.color }}
                            aria-hidden="true"
                          />
                        )}
                        <h3 className="text-xs sm:text-sm font-semibold text-foreground truncate">
                          {budget.name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {monthDone || instAllDone ? (
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-income"
                            aria-label={
                              instAllDone ? "Todo pago" : "Mes cumplido"
                            }
                          />
                        ) : null}
                        <ChevronRight className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                      </div>
                    </div>

                    {/* Monto principal: Aporte mensual (o suma de suscripciones / cuotas) */}
                    <div>
                      {budget.effectiveMonthlyAmount ? (
                        <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums text-foreground truncate">
                          {budget.effectiveMonthlyCurrency === "USD"
                            ? formatUsd(budget.effectiveMonthlyAmount)
                            : formatCurrency(budget.effectiveMonthlyAmount)}
                          <span className="text-[11px] font-medium text-muted ml-1">
                            / mes
                          </span>
                        </p>
                      ) : isSubs || isInst ? (
                        <p className="text-base sm:text-lg font-bold tracking-tight tabular-nums text-muted truncate">
                          {formatCurrency(0)}
                          <span className="text-[11px] font-medium text-muted ml-1">
                            / mes
                          </span>
                        </p>
                      ) : (
                        <p className="text-base sm:text-lg font-bold tracking-tight tabular-nums text-foreground truncate">
                          {accumText}
                        </p>
                      )}
                      {budget.payment_method ? (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted max-w-full">
                          <PaymentMethodIcon
                            method={budget.payment_method}
                            className="h-3 w-3 shrink-0"
                          />
                          <span className="truncate">
                            {budget.payment_method}
                          </span>
                        </p>
                      ) : null}
                    </div>

                    {/* Footer compacto */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5 text-[11px] tabular-nums">
                        <span className="text-muted truncate">
                          {footerLeftText}
                        </span>
                        {badgeText ? (
                          <span className={`font-semibold shrink-0 ${badgeClass}`}>
                            {badgeText}
                          </span>
                        ) : null}
                      </div>

                      {barPct !== null ? (
                        <div className="h-1 w-full rounded-full bg-pill overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.min(100, Math.max(barPct, 3))}%`,
                              backgroundColor: barColor,
                            }}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <BudgetFormModal
        key={modalKey}
        open={modalOpen}
        availableArs={availableArs}
        existingPaymentMethods={existingPaymentMethods}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
