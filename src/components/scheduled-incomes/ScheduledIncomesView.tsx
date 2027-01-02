"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import {
  deleteScheduledIncome,
  skipScheduledIncomeOccurrence,
  toggleScheduledIncomeActive,
} from "@/app/ingresos-programados/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  useHeaderAction,
  useHeaderBack,
} from "@/components/HeaderActionContext";
import { ConfirmScheduledIncomeModal } from "@/components/scheduled-incomes/ConfirmScheduledIncomeModal";
import { ScheduledIncomeFormModal } from "@/components/scheduled-incomes/ScheduledIncomeFormModal";
import { GlassButton } from "@/components/ui/GlassButton";
import { PendingActionRow } from "@/components/ui/PendingActionRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";
import {
  collectPendingScheduledIncomes,
  computeScheduledIncomeState,
  formatFrequencyLabel,
  type ScheduledIncome,
  type ScheduledIncomeComputedState,
  type ScheduledIncomeDueItem,
  type ScheduledIncomeOccurrence,
} from "@/lib/scheduled-incomes";
import { getMonthLabel } from "@/lib/transactions";
import type { Reserve, Wallet } from "@/lib/wallets";

interface ScheduledIncomesViewProps {
  scheduledIncomes: ScheduledIncome[];
  occurrences: ScheduledIncomeOccurrence[];
  wallets: Wallet[];
  reserves: Reserve[];
  existingIncomeTags: string[];
  todayIso: string;
}

type RuleFilter = "all" | "active" | "paused";

function formatMoney(amount: number, currency: "ARS" | "USD"): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

export function ScheduledIncomesView({
  scheduledIncomes,
  occurrences,
  wallets,
  reserves,
  existingIncomeTags,
  todayIso,
}: ScheduledIncomesViewProps) {
  const [filter, setFilter] = useState<RuleFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editingIncome, setEditingIncome] = useState<ScheduledIncome | null>(
    null
  );
  const [confirmingItem, setConfirmingItem] =
    useState<ScheduledIncomeDueItem | null>(null);
  const [confirmModalKey, setConfirmModalKey] = useState(0);
  const [skippingItem, setSkippingItem] =
    useState<ScheduledIncomeDueItem | null>(null);
  const [deletingIncome, setDeletingIncome] = useState<ScheduledIncome | null>(
    null
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function openCreate() {
    setEditingIncome(null);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openEdit(income: ScheduledIncome) {
    setEditingIncome(income);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openConfirm(item: ScheduledIncomeDueItem) {
    setConfirmingItem(item);
    setConfirmModalKey((k) => k + 1);
  }

  useHeaderBack({ href: "/", label: "Inicio" });
  useHeaderAction({ label: "Nuevo", onClick: openCreate });

  const currentMonthPrefix = todayIso.slice(0, 7);
  const currentMonthLabel = getMonthLabel(currentMonthPrefix);

  const walletsById = useMemo(
    () => new Map(wallets.map((w) => [w.id, w])),
    [wallets]
  );
  const reservesById = useMemo(
    () => new Map(reserves.map((r) => [r.id, r])),
    [reserves]
  );

  const computedStates = useMemo<ScheduledIncomeComputedState[]>(
    () =>
      scheduledIncomes.map((inc) =>
        computeScheduledIncomeState(inc, occurrences, todayIso)
      ),
    [scheduledIncomes, occurrences, todayIso]
  );

  const pendingItems = useMemo(
    () => collectPendingScheduledIncomes(scheduledIncomes, occurrences, todayIso),
    [scheduledIncomes, occurrences, todayIso]
  );

  const activeStates = useMemo(
    () => computedStates.filter((s) => s.income.active && !s.isCompleted),
    [computedStates]
  );

  const inactiveStates = useMemo(
    () => computedStates.filter((s) => !s.income.active || s.isCompleted),
    [computedStates]
  );

  const summary = useMemo(() => {
    let pendingArs = 0;
    let pendingUsd = 0;
    let dueTodayCount = 0;
    let overdueCount = 0;

    for (const item of pendingItems) {
      if (item.scheduledIncome.currency === "USD") {
        pendingUsd += item.scheduledIncome.amount;
      } else {
        pendingArs += item.scheduledIncome.amount;
      }
      if (item.daysUntilExpected === 0) dueTodayCount += 1;
      else overdueCount += 1;
    }

    let confirmedMonthArs = 0;
    let confirmedMonthUsd = 0;
    const incomesById = new Map(scheduledIncomes.map((inc) => [inc.id, inc]));
    for (const occ of occurrences) {
      if (occ.status !== "confirmed") continue;
      if (!occ.expected_date.startsWith(currentMonthPrefix)) continue;
      const inc = incomesById.get(occ.scheduled_income_id);
      if (!inc) continue;
      if (inc.currency === "USD") confirmedMonthUsd += inc.amount;
      else confirmedMonthArs += inc.amount;
    }

    const totalMonthArs = confirmedMonthArs + pendingArs;
    const totalMonthUsd = confirmedMonthUsd + pendingUsd;
    const confirmedPct =
      totalMonthArs > 0
        ? Math.round((confirmedMonthArs / totalMonthArs) * 1000) / 10
        : totalMonthUsd > 0
          ? Math.round((confirmedMonthUsd / totalMonthUsd) * 1000) / 10
          : 0;
    const pendingPct =
      totalMonthArs > 0 || totalMonthUsd > 0
        ? Math.max(0, Math.round((100 - confirmedPct) * 10) / 10)
        : 0;

    const remindersCount = activeStates.filter(
      (s) => s.income.reminder_enabled
    ).length;

    return {
      pendingArs,
      pendingUsd,
      dueTodayCount,
      overdueCount,
      confirmedMonthArs,
      confirmedMonthUsd,
      totalMonthArs,
      totalMonthUsd,
      confirmedPct,
      pendingPct,
      remindersCount,
    };
  }, [
    pendingItems,
    scheduledIncomes,
    occurrences,
    currentMonthPrefix,
    activeStates,
  ]);

  const showActiveSection = filter === "all" || filter === "active";
  const showInactiveSection =
    (filter === "all" || filter === "paused") && inactiveStates.length > 0;

  function handleToggleActive(income: ScheduledIncome) {
    setActionError(null);
    startTransition(async () => {
      const res = await toggleScheduledIncomeActive(income.id, !income.active);
      if (res.error) setActionError(res.error);
    });
  }

  function handleConfirmSkip() {
    if (!skippingItem) return;
    setActionError(null);
    startTransition(async () => {
      const res = await skipScheduledIncomeOccurrence({
        scheduledIncomeId: skippingItem.scheduledIncome.id,
        occurrenceIndex: skippingItem.occurrenceIndex,
        expectedDate: skippingItem.expectedDate,
      });
      if (res.error) {
        setActionError(res.error);
      } else {
        setSkippingItem(null);
      }
    });
  }

  function handleConfirmDelete() {
    if (!deletingIncome) return;
    setActionError(null);
    startTransition(async () => {
      const res = await deleteScheduledIncome(deletingIncome.id);
      if (res.error) {
        setActionError(res.error);
      } else {
        setDeletingIncome(null);
      }
    });
  }

  return (
    <div className="space-y-4 sm:space-y-[22px] animate-glass-reveal">
      {/* Breadcrumb + Header (Desktop) */}
      <header className="hidden sm:flex flex-col gap-2.5 pt-0.5">
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <Link
            href="/"
            className="inline-flex items-center gap-1 font-semibold text-muted hover:text-foreground px-2.5 py-1 pl-[7px] rounded-full bg-glass-subtle border border-glass-border shadow-[0_2px_8px_rgba(54,44,38,0.06)] transition-colors no-underline"
          >
            <ChevronLeft className="h-[13px] w-[13px]" strokeWidth={2.2} />
            <span>Inicio</span>
          </Link>
          <span>/</span>
          <span className="font-semibold text-foreground">
            Ingresos programados
          </span>
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[26px] font-bold tracking-[-0.025em] leading-[1.15] text-foreground">
              Ingresos programados
            </h1>
            <p className="mt-1 text-[13px] text-muted max-w-[600px]">
              Sueldos, becas y cobros esperados · {currentMonthLabel}. Solo
              impactan tus saldos cuando confirmás que ingresó el dinero.
            </p>
          </div>
          <GlassButton
            tone="primary"
            size="md"
            onClick={openCreate}
            icon={<Plus className="h-4 w-4" strokeWidth={2.4} />}
            label="Nuevo ingreso"
          />
        </div>
      </header>

      {/* Hero Summary Glass Panel */}
      <section
        aria-label="Resumen mensual"
        className="glass-panel rounded-[var(--radius-xl)] p-3 sm:p-3 grid grid-cols-1 lg:grid-cols-[1.35fr_1fr_1fr] gap-3 items-stretch"
      >
        {/* Total mensual estimado */}
        <div className="flex flex-col justify-between p-1 sm:p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
              Total mensual estimado
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 sm:py-1 rounded-full bg-income-soft text-income font-mono text-[11px] sm:text-[12px] font-bold tabular-nums shrink-0">
              + {formatUsd(summary.totalMonthUsd)}
            </span>
          </div>

          <div className="my-2 sm:my-2.5">
            <div className="font-mono text-[30px] sm:text-[38px] font-bold tracking-[-0.04em] leading-[1.05] tabular-nums text-income">
              {formatCurrency(summary.totalMonthArs)}
            </div>
            <p className="mt-1 text-[11px] text-muted sm:hidden">
              {activeStates.length}{" "}
              {activeStates.length === 1 ? "activo" : "activos"} ·{" "}
              {summary.dueTodayCount}{" "}
              {summary.dueTodayCount === 1 ? "cobro hoy" : "cobros hoy"} ·{" "}
              {pendingItems.length} pend.
            </p>
          </div>

          <div className="hidden sm:block">
            <div className="h-1.5 rounded-full bg-pill overflow-hidden flex gap-0.5">
              {summary.confirmedPct > 0 ? (
                <div
                  className="bg-income rounded-full transition-all duration-300"
                  style={{ width: `${summary.confirmedPct}%` }}
                />
              ) : null}
              {summary.pendingPct > 0 ? (
                <div
                  className="bg-warning rounded-full transition-all duration-300"
                  style={{ width: `${summary.pendingPct}%` }}
                />
              ) : null}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[12px] text-muted tabular-nums">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span className="h-[7px] w-[7px] rounded-full bg-income shrink-0" />
                <span>
                  Confirmado{" "}
                  <strong className="font-mono text-foreground font-semibold">
                    {formatCurrency(summary.confirmedMonthArs)}
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span className="h-[7px] w-[7px] rounded-full bg-warning shrink-0" />
                <span>
                  Por confirmar{" "}
                  <strong className="font-mono text-warning font-semibold">
                    {formatCurrency(summary.pendingArs)}
                  </strong>
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* KPI Cards Row (1-col rows on mobile, 2-col on sm, separate grid items on lg+) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:contents gap-2.5">
          {/* Programados activos */}
          <div className="glass-well rounded-[14px] sm:rounded-[var(--radius-md)] px-3.5 py-3 sm:p-4 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <span className="block text-[10px] sm:text-[12px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Programados activos
                </span>
                <div className="sm:hidden mt-0.5 text-[11px] text-muted leading-tight truncate">
                  {inactiveStates.length > 0
                    ? `+ ${inactiveStates.length} ${
                        inactiveStates.length === 1
                          ? "pausado o fin."
                          : "pausados o fin."
                      }`
                    : "Todos activos"}
                </div>
              </div>
              <span className="hidden sm:inline-flex h-8 w-8 rounded-full bg-income-soft text-income items-center justify-center shrink-0">
                <CalendarClock className="h-4 w-4" strokeWidth={2.1} />
              </span>
            </div>
            <div className="sm:my-3 text-right sm:text-left shrink-0 sm:shrink min-w-0">
              <div className="font-mono text-[18px] sm:text-[28px] font-bold tracking-[-0.03em] leading-tight text-foreground tabular-nums whitespace-nowrap sm:truncate">
                {activeStates.length}
                <span className="sm:hidden font-sans font-semibold text-[13px] ml-1">
                  {activeStates.length === 1 ? "activo" : "activos"}
                </span>
              </div>
              <div className="hidden sm:block mt-0.5 text-[12px] text-muted">
                {inactiveStates.length > 0
                  ? `+ ${inactiveStates.length} ${
                      inactiveStates.length === 1
                        ? "pausado o fin."
                        : "pausados o fin."
                    }`
                  : "Todos activos"}
              </div>
            </div>
            <div className="hidden sm:block text-[12px] text-muted">
              {summary.remindersCount > 0
                ? `${summary.remindersCount} con aviso el día de cobro`
                : "Sin avisos activos"}
            </div>
          </div>

          {/* Pendientes este mes */}
          <div className="glass-well rounded-[14px] sm:rounded-[var(--radius-md)] px-3.5 py-3 sm:p-4 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <span className="block text-[10px] sm:text-[12px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Pendientes
                </span>
                <div className="sm:hidden mt-0.5 text-[11px] text-muted leading-tight truncate">
                  {pendingItems.length}{" "}
                  {pendingItems.length === 1
                    ? "por confirmar"
                    : "por confirmar"}
                </div>
              </div>
              <span className="hidden sm:inline-flex h-8 w-8 rounded-full bg-warning-soft text-warning items-center justify-center shrink-0">
                <Clock className="h-4 w-4" strokeWidth={2.1} />
              </span>
            </div>
            <div className="sm:my-3 text-right sm:text-left shrink-0 sm:shrink min-w-0">
              <div className="hidden sm:block font-mono text-[28px] font-bold tracking-[-0.03em] leading-tight text-warning tabular-nums">
                {pendingItems.length}
              </div>
              <div className="font-mono text-[18px] sm:text-[12px] font-bold sm:font-semibold text-warning tabular-nums sm:mt-0.5 whitespace-nowrap sm:truncate">
                {summary.pendingArs > 0 || summary.pendingUsd === 0
                  ? `+${formatCurrency(summary.pendingArs)}`
                  : `+${formatUsd(summary.pendingUsd)}`}
                {summary.pendingArs > 0 && summary.pendingUsd > 0
                  ? ` + ${formatUsd(summary.pendingUsd)}`
                  : ""}
              </div>
            </div>
            <div className="hidden sm:block text-[12px] text-muted">
              {pendingItems.length === 0
                ? "Todo al día"
                : summary.overdueCount > 0
                  ? `${summary.overdueCount} ${
                      summary.overdueCount === 1 ? "atrasado" : "atrasados"
                    }${
                      summary.dueTodayCount > 0
                        ? ` · ${summary.dueTodayCount} hoy`
                        : ""
                    }`
                  : `${summary.dueTodayCount} ${
                      summary.dueTodayCount === 1
                        ? "cobro estimado hoy"
                        : "cobros estimados hoy"
                    }`}
            </div>
          </div>
        </div>
      </section>

      {actionError ? (
        <div className="rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-4 py-3 text-xs font-medium text-brand-red">
          {actionError}
        </div>
      ) : null}

      {/* Sección 1: Pendientes de confirmar */}
      {pendingItems.length > 0 ? (
        <section aria-label="Pendientes de confirmar" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] sm:text-[15px] font-bold tracking-[-0.015em] text-foreground">
                Pendientes de confirmar
              </h2>
              <span className="font-mono text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-warning-soft text-warning tabular-nums">
                {pendingItems.length}
              </span>
            </div>
            <span className="text-[11px] sm:text-[12px] text-muted">
              No impactan tus saldos hasta confirmar
            </span>
          </div>

          <div className="space-y-2.5">
            {pendingItems.map((item) => {
              const inc = item.scheduledIncome;
              const wallet = inc.wallet_id
                ? walletsById.get(inc.wallet_id)
                : null;
              const reserve = inc.reserve_id
                ? reservesById.get(inc.reserve_id)
                : null;
              const overdueDays = Math.abs(item.daysUntilExpected);
              const badge =
                overdueDays === 0
                  ? "Estimado hoy"
                  : `Atrasado ${overdueDays} ${
                      overdueDays === 1 ? "día" : "días"
                    }`;
              const metaParts = [
                item.periodLabel,
                wallet ? wallet.name : `Estimado ${formatDate(item.expectedDate)}`,
                reserve ? reserve.name : wallet ? "Saldo disponible" : null,
              ].filter(Boolean);

              return (
                <PendingActionRow
                  key={`pending-${inc.id}-${item.occurrenceIndex}`}
                  tone="warning"
                  icon={<Clock className="h-4 w-4" strokeWidth={2.1} />}
                  title={inc.name}
                  badge={badge}
                  meta={metaParts.join(" · ")}
                  amount={`+${formatMoney(inc.amount, inc.currency)}`}
                  skipLabel="Omitir"
                  confirmLabel="Confirmar"
                  onSkip={() => setSkippingItem(item)}
                  onConfirm={() => openConfirm(item)}
                  loading={isPending}
                  className="border-warning/35"
                />
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Sección 2: Reglas configuradas + Filtros */}
      <section
        aria-label="Reglas de ingresos programados"
        className="space-y-3.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-0.5">
          <h2 className="text-[15px] font-bold tracking-[-0.015em] text-foreground hidden sm:block">
            Reglas configuradas
          </h2>
          <SegmentedControl
            ariaLabel="Filtrar ingresos programados"
            value={filter}
            onChange={setFilter}
            className="self-start sm:self-auto"
            options={[
              {
                value: "all",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <span>Todos</span>
                    <span className="font-mono text-[11px] opacity-70 tabular-nums">
                      {computedStates.length}
                    </span>
                  </span>
                ),
              },
              {
                value: "active",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <span>Activos</span>
                    <span className="font-mono text-[11px] opacity-70 tabular-nums">
                      {activeStates.length}
                    </span>
                  </span>
                ),
              },
              {
                value: "paused",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <span>Pausados</span>
                    <span className="font-mono text-[11px] opacity-70 tabular-nums">
                      {inactiveStates.length}
                    </span>
                  </span>
                ),
              },
            ]}
          />
        </div>

        {showActiveSection ? (
          activeStates.length === 0 ? (
            <div className="glass-panel rounded-[var(--radius-lg)] p-8 text-center space-y-3">
              <div className="mx-auto h-11 w-11 rounded-[14px] bg-pill flex items-center justify-center text-muted">
                <CalendarClock className="h-5 w-5" strokeWidth={2} />
              </div>
              <div className="space-y-1">
                <p className="text-[14px] font-bold text-foreground">
                  Todavía no tenés ingresos programados activos
                </p>
                <p className="text-[12px] text-muted max-w-sm mx-auto leading-relaxed">
                  Cargá tus becas, sueldos o cobros esperados con su fecha
                  estimada. Al llegar el día aparecerán en Inicio para que
                  confirmes cuando realmente entre el dinero.
                </p>
              </div>
              <GlassButton
                tone="primary"
                size="md"
                onClick={openCreate}
                icon={<Plus className="h-4 w-4" strokeWidth={2.4} />}
                label="Crear ingreso programado"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
              {activeStates.map((state) => {
                const { income, nextUpcoming, confirmedCount, pending } = state;
                const wallet = income.wallet_id
                  ? walletsById.get(income.wallet_id)
                  : null;
                const reserve = income.reserve_id
                  ? reservesById.get(income.reserve_id)
                  : null;
                const firstPending = pending[0] ?? null;

                return (
                  <article
                    key={income.id}
                    className="glass-panel rounded-[var(--radius-lg)] p-4 sm:p-[18px] flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-[7px] flex-wrap">
                            <h3 className="text-[15px] font-bold tracking-[-0.015em] text-foreground truncate">
                              {income.name}
                            </h3>
                            {income.category ? (
                              <span className="inline-flex items-center px-[9px] py-[3px] rounded-full bg-pill text-muted text-[11px] font-semibold leading-tight">
                                {income.category}
                              </span>
                            ) : null}
                            {pending.length > 0 ? (
                              <span className="inline-flex items-center px-[9px] py-[3px] rounded-full bg-warning-soft text-warning text-[11px] font-semibold leading-tight">
                                {pending.length} pend.
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-[9px] py-[3px] rounded-full bg-income-soft text-income text-[11px] font-semibold leading-tight">
                                Activo
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-muted mt-1">
                            {formatFrequencyLabel(
                              income.frequency_unit,
                              income.frequency_interval
                            )}
                            {income.total_occurrences &&
                            income.frequency_unit !== "once"
                              ? ` · ${confirmedCount}/${income.total_occurrences} cobrados`
                              : confirmedCount > 0
                                ? ` · ${confirmedCount} ${
                                    confirmedCount === 1 ? "cobrado" : "cobrados"
                                  }`
                                : ""}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono text-[16px] sm:text-[17px] font-bold text-income tabular-nums">
                            +{formatMoney(income.amount, income.currency)}
                          </div>
                          {income.reminder_enabled ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted">
                              <Bell className="h-[11px] w-[11px]" strokeWidth={2.1} />
                              <span>Aviso activo</span>
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-[12px] text-muted">
                        <span>Destino:</span>
                        {wallet ? (
                          <span className="inline-flex items-center gap-1.5 text-foreground font-semibold truncate">
                            <span
                              className="h-[7px] w-[7px] rounded-full shrink-0"
                              style={{
                                backgroundColor:
                                  wallet.color || "var(--brand-red)",
                              }}
                            />
                            <span className="truncate">
                              {wallet.name}
                              {reserve
                                ? ` · ${reserve.name}`
                                : " · Saldo disponible"}
                            </span>
                          </span>
                        ) : (
                          <span className="font-medium">
                            elegir al confirmar
                          </span>
                        )}
                      </div>

                      {firstPending ? (
                        <div className="glass-well rounded-[14px] border-warning/35 px-3 py-2.5 flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-warning">
                              {firstPending.daysUntilExpected === 0
                                ? "Cobro estimado hoy"
                                : pending.length === 1
                                  ? "1 cobro pendiente"
                                  : `${pending.length} cobros pendientes`}
                            </div>
                            <div className="text-[13px] font-semibold text-foreground truncate mt-0.5">
                              {formatDate(firstPending.expectedDate)} ·{" "}
                              {firstPending.periodLabel}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openConfirm(firstPending)}
                            disabled={isPending}
                            className="h-8 px-3 rounded-[var(--radius-sm)] bg-income text-on-accent text-[12px] font-semibold shadow-[0_4px_12px_rgba(30,107,69,0.22)] hover:opacity-92 transition-all cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            Confirmar ahora
                          </button>
                        </div>
                      ) : nextUpcoming ? (
                        <div className="glass-well rounded-[14px] px-3 py-2.5 flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] text-muted">
                              Próximo cobro estimado
                            </div>
                            <div className="text-[13px] font-semibold text-foreground truncate mt-0.5">
                              {formatDate(nextUpcoming.expectedDate)} ·{" "}
                              {nextUpcoming.periodLabel}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openConfirm(nextUpcoming)}
                            disabled={isPending}
                            className="h-8 px-3 rounded-[var(--radius-sm)] bg-pill text-foreground text-[12px] font-semibold hover:bg-border transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            Confirmar anticipado
                          </button>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-end gap-1 pt-2.5 border-t border-[var(--glass-divider)]">
                      <button
                        type="button"
                        onClick={() => openEdit(income)}
                        disabled={isPending}
                        className="h-8 px-2.5 rounded-[var(--radius-sm)] text-[12px] font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Pencil className="h-[13px] w-[13px]" strokeWidth={2} />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(income)}
                        disabled={isPending}
                        className="h-8 px-2.5 rounded-[var(--radius-sm)] text-[12px] font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Pause className="h-[13px] w-[13px]" strokeWidth={2} />
                        <span>Pausar</span>
                      </button>
                      <GlassButton
                        tone="danger"
                        size="sm"
                        onClick={() => setDeletingIncome(income)}
                        disabled={isPending}
                        icon={
                          <Trash2 className="h-[13px] w-[13px]" strokeWidth={2} />
                        }
                        label="Eliminar"
                        className="!h-8 !px-3 !rounded-[var(--radius-sm)]"
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : null}
      </section>

      {/* Sección 3: Pausados y finalizados */}
      {showInactiveSection ? (
        <section
          aria-label="Pausados y finalizados"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-[14px] font-bold tracking-[-0.015em] text-muted">
              Pausados y finalizados ({inactiveStates.length})
            </h2>
          </div>

          <div className="space-y-2.5">
            {inactiveStates.map((state) => {
              const { income, isCompleted, confirmedCount } = state;
              const wallet = income.wallet_id
                ? walletsById.get(income.wallet_id)
                : null;

              return (
                <article
                  key={income.id}
                  className="glass-well rounded-[var(--radius-lg)] p-4 sm:px-[18px] sm:py-4 opacity-85 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="h-[38px] w-[38px] rounded-[12px] bg-pill text-muted inline-flex items-center justify-center shrink-0">
                      {isCompleted ? (
                        <CheckCircle2 className="h-[17px] w-[17px]" strokeWidth={2} />
                      ) : (
                        <Pause className="h-[17px] w-[17px]" strokeWidth={2} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-[7px] flex-wrap">
                        <h3 className="text-[14px] font-bold text-foreground truncate">
                          {income.name}
                        </h3>
                        <span className="inline-flex items-center px-[9px] py-[2px] rounded-full bg-pill text-muted text-[11px] font-semibold">
                          {isCompleted ? "Finalizado" : "Pausado"}
                        </span>
                        {income.category ? (
                          <span className="inline-flex items-center px-[9px] py-[2px] rounded-full bg-glass-strong text-muted text-[11px] font-semibold">
                            {income.category}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[12px] text-muted mt-0.5 truncate">
                        {formatFrequencyLabel(
                          income.frequency_unit,
                          income.frequency_interval
                        )}
                        {" · "}
                        {income.total_occurrences &&
                        income.frequency_unit !== "once"
                          ? `${confirmedCount}/${income.total_occurrences} cobrados`
                          : `${confirmedCount} ${
                              confirmedCount === 1 ? "cobrado" : "cobrados"
                            }`}
                        {wallet ? ` · ${wallet.name}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--glass-divider)]">
                    <span className="font-mono text-[14px] sm:text-[15px] font-bold text-muted tabular-nums">
                      +{formatMoney(income.amount, income.currency)}
                    </span>
                    <div className="flex items-center gap-1">
                      {!isCompleted ? (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(income)}
                          disabled={isPending}
                          className="h-8 px-3 rounded-[var(--radius-sm)] bg-pill text-foreground text-[12px] font-semibold hover:bg-border inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Play className="h-3 w-3" strokeWidth={2.2} />
                          <span>Reactivar</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openEdit(income)}
                        disabled={isPending}
                        className="h-8 px-2.5 rounded-[var(--radius-sm)] text-[12px] font-medium text-muted hover:text-foreground hover:bg-pill transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Editar
                      </button>
                      <GlassButton
                        tone="danger"
                        size="sm"
                        onClick={() => setDeletingIncome(income)}
                        disabled={isPending}
                        label="Eliminar"
                        className="!h-8 !px-3 !rounded-[var(--radius-sm)]"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : filter === "paused" && inactiveStates.length === 0 ? (
        <div className="glass-well rounded-[var(--radius-lg)] p-6 text-center text-[13px] text-muted">
          No tenés ingresos programados pausados ni finalizados.
        </div>
      ) : null}

      <ScheduledIncomeFormModal
        key={`si-form-${formKey}`}
        open={formOpen}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        existingIncomeTags={existingIncomeTags}
        editingIncome={editingIncome}
        onClose={() => setFormOpen(false)}
      />

      <ConfirmScheduledIncomeModal
        key={`si-confirm-${confirmModalKey}`}
        item={confirmingItem}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        onClose={() => setConfirmingItem(null)}
      />

      <ConfirmDialog
        open={Boolean(skippingItem)}
        title="Omitir este cobro"
        subtitle="No impactará en tu saldo ni historial."
        description={
          skippingItem
            ? `Se descartará el cobro de "${skippingItem.scheduledIncome.name}" (${skippingItem.periodLabel}) sin crear ningún ingreso. Los cobros futuros no se verán afectados.`
            : ""
        }
        preview={
          skippingItem ? (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-foreground truncate">
                  {skippingItem.scheduledIncome.name}
                </p>
                <p className="text-[11px] text-muted mt-0.5">
                  {skippingItem.periodLabel} ·{" "}
                  {formatDate(skippingItem.expectedDate)}
                </p>
              </div>
              <span className="font-mono text-[13px] font-bold text-warning tabular-nums shrink-0">
                +{formatMoney(
                  skippingItem.scheduledIncome.amount,
                  skippingItem.scheduledIncome.currency
                )}
              </span>
            </div>
          ) : null
        }
        confirmLabel="Omitir cobro"
        variant="warning"
        loading={isPending}
        onConfirm={handleConfirmSkip}
        onCancel={() => setSkippingItem(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingIncome)}
        title="Eliminar ingreso programado"
        description={
          deletingIncome
            ? `Se eliminará "${deletingIncome.name}" y dejará de generar cobros pendientes.`
            : ""
        }
        notice="Los ingresos ya confirmados en tu historial se mantienen intactos."
        preview={
          deletingIncome ? (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-foreground truncate">
                  {deletingIncome.name}
                </p>
                <p className="text-[11px] text-muted mt-0.5">
                  {formatFrequencyLabel(
                    deletingIncome.frequency_unit,
                    deletingIncome.frequency_interval
                  )}
                </p>
              </div>
              <span className="font-mono text-[13px] font-bold text-income tabular-nums shrink-0">
                +{formatMoney(deletingIncome.amount, deletingIncome.currency)}
              </span>
            </div>
          ) : null
        }
        confirmLabel="Eliminar"
        variant="danger"
        loading={isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingIncome(null)}
      />
    </div>
  );
}
