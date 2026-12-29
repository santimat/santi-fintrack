"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Pause,
  Pencil,
  Play,
  Plus,
  SkipForward,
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
import type { Reserve, Wallet } from "@/lib/wallets";

interface ScheduledIncomesViewProps {
  scheduledIncomes: ScheduledIncome[];
  occurrences: ScheduledIncomeOccurrence[];
  wallets: Wallet[];
  reserves: Reserve[];
  existingIncomeTags: string[];
  todayIso: string;
}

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

  const pendingTotals = useMemo(() => {
    let ars = 0;
    let usd = 0;
    for (const item of pendingItems) {
      if (item.scheduledIncome.currency === "USD") {
        usd += item.scheduledIncome.amount;
      } else {
        ars += item.scheduledIncome.amount;
      }
    }
    return { ars, usd };
  }, [pendingItems]);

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
    <div className="space-y-6">
      {/* Encabezado y resumen */}
      <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
              Ingresos programados
            </h1>
            <p className="text-xs sm:text-sm text-muted mt-0.5">
              Becas, sueldos y cobros esperados. Solo impactan tus saldos cuando
              confirmás que ingresó el dinero.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="hidden sm:inline-flex h-9 px-3.5 rounded-xl bg-foreground text-background text-xs font-semibold items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nuevo ingreso</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="rounded-xl bg-background border border-border/80 px-3 py-2.5">
            <p className="text-[11px] font-medium text-muted">
              Cobros pendientes
            </p>
            <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
              {pendingItems.length}
            </p>
          </div>

          <div className="rounded-xl bg-background border border-border/80 px-3 py-2.5">
            <p className="text-[11px] font-medium text-muted">
              Pendiente de confirmar
            </p>
            <p className="text-base font-bold text-brand-green tabular-nums mt-0.5 truncate">
              {pendingTotals.ars > 0 || pendingTotals.usd === 0
                ? formatCurrency(pendingTotals.ars)
                : formatUsd(pendingTotals.usd)}
              {pendingTotals.ars > 0 && pendingTotals.usd > 0
                ? ` + ${formatUsd(pendingTotals.usd)}`
                : ""}
            </p>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl bg-background border border-border/80 px-3 py-2.5">
            <p className="text-[11px] font-medium text-muted">
              Programados activos
            </p>
            <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
              {activeStates.length}
            </p>
          </div>
        </div>
      </section>

      {actionError ? (
        <div className="rounded-xl bg-brand-red-soft border border-brand-red/20 px-4 py-3 text-xs text-brand-red">
          {actionError}
        </div>
      ) : null}

      {/* Sección 1: Cobros pendientes de confirmar */}
      {pendingItems.length > 0 ? (
        <section aria-label="Cobros pendientes" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-warning" />
              <span>Cobros pendientes de confirmar ({pendingItems.length})</span>
            </h2>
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

              return (
                <div
                  key={`pending-${inc.id}-${item.occurrenceIndex}`}
                  className="rounded-2xl bg-surface border border-warning/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {inc.name}
                      </p>
                      {inc.category ? (
                        <span className="px-2 py-0.5 rounded-md bg-pill text-[11px] font-medium text-muted">
                          {inc.category}
                        </span>
                      ) : null}
                      <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[11px] font-semibold">
                        {overdueDays === 0
                          ? "Estimado hoy"
                          : `Atrasado ${overdueDays} ${overdueDays === 1 ? "día" : "días"}`}
                      </span>
                    </div>

                    <p className="text-xs text-muted">
                      {item.periodLabel} · Fecha estimada:{" "}
                      <span className="font-medium text-foreground">
                        {formatDate(item.expectedDate)}
                      </span>
                      {wallet ? ` · ${wallet.name}` : ""}
                      {reserve ? ` (${reserve.name})` : ""}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <span className="text-sm font-bold text-brand-green tabular-nums mr-1">
                      +{formatMoney(inc.amount, inc.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSkippingItem(item)}
                      disabled={isPending}
                      className="h-9 px-2.5 rounded-xl border border-border bg-background text-xs font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                      title="Omitir este cobro"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      <span>Omitir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openConfirm(item)}
                      disabled={isPending}
                      className="h-9 px-3 rounded-xl bg-brand-green text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Confirmar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Sección 2: Ingresos programados activos */}
      <section aria-label="Ingresos programados activos" className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Ingresos programados activos
        </h2>

        {activeStates.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-dashed border-border p-8 text-center space-y-3">
            <div className="mx-auto h-11 w-11 rounded-2xl bg-pill flex items-center justify-center text-muted">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Todavía no tenés ingresos programados
              </p>
              <p className="text-xs text-muted max-w-sm mx-auto">
                Cargá tus becas, sueldos o cobros esperados con su fecha
                estimada. Al llegar el día aparecerán en Inicio para que
                confirmes cuando realmente entre el dinero.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-10 px-4 rounded-xl bg-foreground text-background text-xs font-semibold items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Crear ingreso programado</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeStates.map((state) => {
              const { income, nextUpcoming, confirmedCount, pending } = state;
              const wallet = income.wallet_id
                ? walletsById.get(income.wallet_id)
                : null;
              const reserve = income.reserve_id
                ? reservesById.get(income.reserve_id)
                : null;

              return (
                <div
                  key={income.id}
                  className="rounded-2xl bg-surface border border-border p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-semibold text-foreground truncate">
                            {income.name}
                          </h3>
                          {income.category ? (
                            <span className="px-2 py-0.5 rounded-md bg-pill text-[11px] font-medium text-muted">
                              {income.category}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {formatFrequencyLabel(
                            income.frequency_unit,
                            income.frequency_interval
                          )}
                          {income.total_occurrences &&
                          income.frequency_unit !== "once"
                            ? ` · ${confirmedCount}/${income.total_occurrences} cobrados`
                            : confirmedCount > 0
                              ? ` · ${confirmedCount} ${confirmedCount === 1 ? "cobrado" : "cobrados"}`
                              : ""}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-brand-green tabular-nums">
                          +{formatMoney(income.amount, income.currency)}
                        </p>
                        {income.reminder_enabled ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                            <Bell className="h-3 w-3" />
                            <span>Aviso activo</span>
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      {wallet ? (
                        <span>
                          Destino:{" "}
                          <span className="text-foreground font-medium">
                            {wallet.name}
                            {reserve ? ` · ${reserve.name}` : ""}
                          </span>
                        </span>
                      ) : (
                        <span>Destino: elegir al confirmar</span>
                      )}
                    </div>

                    {nextUpcoming ? (
                      <div className="rounded-xl bg-background border border-border/80 px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] text-muted">
                            Próximo cobro estimado
                          </p>
                          <p className="text-xs font-semibold text-foreground truncate">
                            {formatDate(nextUpcoming.expectedDate)} ·{" "}
                            {nextUpcoming.periodLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openConfirm(nextUpcoming)}
                          disabled={isPending}
                          className="h-8 px-2.5 rounded-lg bg-pill text-foreground text-[11px] font-semibold hover:bg-border transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          Confirmar anticipado
                        </button>
                      </div>
                    ) : pending.length > 0 ? (
                      <p className="text-xs text-warning font-medium">
                        Tiene {pending.length}{" "}
                        {pending.length === 1
                          ? "cobro pendiente"
                          : "cobros pendientes"}{" "}
                        arriba.
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-end gap-1 pt-2 border-t border-border/60">
                    <button
                      type="button"
                      onClick={() => openEdit(income)}
                      disabled={isPending}
                      className="h-8 px-2.5 rounded-lg text-xs font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(income)}
                      disabled={isPending}
                      className="h-8 px-2.5 rounded-lg text-xs font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pausar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingIncome(income)}
                      disabled={isPending}
                      className="h-8 px-2.5 rounded-lg text-xs font-medium text-muted hover:text-brand-red hover:bg-brand-red-soft inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sección 3: Pausados y finalizados */}
      {inactiveStates.length > 0 ? (
        <section aria-label="Pausados y finalizados" className="space-y-3">
          <h2 className="text-sm font-semibold text-muted">
            Pausados y finalizados ({inactiveStates.length})
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {inactiveStates.map((state) => {
              const { income, isCompleted, confirmedCount } = state;
              return (
                <div
                  key={income.id}
                  className="rounded-2xl bg-surface/60 border border-border/70 p-4 flex flex-col justify-between gap-3 opacity-80"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-foreground truncate">
                          {income.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded-md bg-pill text-[11px] font-medium text-muted">
                          {isCompleted ? "Finalizado" : "Pausado"}
                        </span>
                      </div>
                      <p className="text-xs text-muted mt-0.5">
                        {formatFrequencyLabel(
                          income.frequency_unit,
                          income.frequency_interval
                        )}
                        {" · "}
                        {confirmedCount}{" "}
                        {confirmedCount === 1 ? "cobrado" : "cobrados"}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-muted tabular-nums shrink-0">
                      {formatMoney(income.amount, income.currency)}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-1 pt-2 border-t border-border/50">
                    {!isCompleted ? (
                      <button
                        type="button"
                        onClick={() => handleToggleActive(income)}
                        disabled={isPending}
                        className="h-8 px-2.5 rounded-lg text-xs font-medium text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Reactivar</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => openEdit(income)}
                      disabled={isPending}
                      className="h-8 px-2.5 rounded-lg text-xs font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingIncome(income)}
                      disabled={isPending}
                      className="h-8 px-2.5 rounded-lg text-xs font-medium text-muted hover:text-brand-red hover:bg-brand-red-soft inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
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
        description={
          skippingItem
            ? `Se descartará el cobro de "${skippingItem.scheduledIncome.name}" (${skippingItem.periodLabel}) sin crear ningún ingreso. Los cobros futuros no se verán afectados.`
            : ""
        }
        confirmLabel="Omitir cobro"
        variant="default"
        loading={isPending}
        onConfirm={handleConfirmSkip}
        onCancel={() => setSkippingItem(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingIncome)}
        title="Eliminar ingreso programado"
        description={
          deletingIncome
            ? `Se eliminará "${deletingIncome.name}" y dejará de generar cobros pendientes. Los ingresos ya confirmados en tu historial se mantienen intactos.`
            : ""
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
