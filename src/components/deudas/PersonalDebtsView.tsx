"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Handshake,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  Wallet as WalletIconLucide,
  X,
} from "lucide-react";
import {
  deletePersonalDebt,
  deletePersonalDebtPayment,
  forgivePersonalDebt,
  reopenPersonalDebt,
} from "@/app/deudas/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PersonalDebtFormModal } from "@/components/deudas/PersonalDebtFormModal";
import { PersonalDebtPaymentModal } from "@/components/deudas/PersonalDebtPaymentModal";
import {
  useHeaderAction,
  useHeaderBack,
} from "@/components/HeaderActionContext";
import { PageHeader } from "@/components/PageHeader";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";
import {
  collectUniquePersonNames,
  computePersonalDebtState,
  groupPersonalDebtsByPerson,
  summarizePersonalDebts,
  type PersonalDebt,
  type PersonalDebtComputed,
  type PersonalDebtDirection,
  type PersonalDebtPayment,
} from "@/lib/personal-debts";
import type { Currency, Reserve, Wallet } from "@/lib/wallets";

interface PersonalDebtsViewProps {
  debts: PersonalDebt[];
  payments: PersonalDebtPayment[];
  wallets: Wallet[];
  reserves: Reserve[];
  usdRate: number | null;
  usdRateLabel: string | null;
  todayIso: string;
}

type DirectionFilter = "all" | PersonalDebtDirection;
type StatusFilter = "active" | "closed" | "all";
type ViewMode = "list" | "by_person";

function formatMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

function normalizePersonKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("es-AR");
}

export function PersonalDebtsView({
  debts,
  payments,
  wallets,
  reserves,
  usdRate,
  usdRateLabel,
  todayIso,
}: PersonalDebtsViewProps) {
  const [directionFilter, setDirectionFilter] =
    useState<DirectionFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [selectedPersonKey, setSelectedPersonKey] = useState<string>("all");
  const [expandedDebtIds, setExpandedDebtIds] = useState<Record<string, boolean>>(
    {}
  );

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editingTarget, setEditingTarget] =
    useState<PersonalDebtComputed | null>(null);

  const [payingTarget, setPayingTarget] =
    useState<PersonalDebtComputed | null>(null);
  const [payModalKey, setPayModalKey] = useState(0);

  const [forgivingTarget, setForgivingTarget] =
    useState<PersonalDebtComputed | null>(null);
  const [deletingDebt, setDeletingDebt] = useState<PersonalDebt | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<{
    payment: PersonalDebtPayment;
    debt: PersonalDebt;
  } | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function openCreate() {
    setEditingTarget(null);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openEdit(target: PersonalDebtComputed) {
    setEditingTarget(target);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openPayment(target: PersonalDebtComputed) {
    setPayingTarget(target);
    setPayModalKey((k) => k + 1);
  }

  useHeaderBack({ href: "/", label: "Inicio" });
  useHeaderAction({ label: "Nueva deuda", onClick: openCreate });

  const summary = useMemo(
    () => summarizePersonalDebts(debts, payments),
    [debts, payments]
  );

  const existingPersonNames = useMemo(
    () => collectUniquePersonNames(debts),
    [debts]
  );

  const allComputed = useMemo(
    () => debts.map((debt) => computePersonalDebtState(debt, payments)),
    [debts, payments]
  );

  const filteredComputed = useMemo(() => {
    return allComputed.filter((item) => {
      if (
        directionFilter !== "all" &&
        item.debt.direction !== directionFilter
      ) {
        return false;
      }
      if (statusFilter === "active" && item.effectiveStatus !== "active") {
        return false;
      }
      if (statusFilter === "closed" && item.effectiveStatus === "active") {
        return false;
      }
      if (
        selectedPersonKey !== "all" &&
        normalizePersonKey(item.debt.person_name) !== selectedPersonKey
      ) {
        return false;
      }
      return true;
    });
  }, [allComputed, directionFilter, statusFilter, selectedPersonKey]);

  const groupedByPerson = useMemo(() => {
    const filteredDebts = filteredComputed.map((item) => item.debt);
    return groupPersonalDebtsByPerson(filteredDebts, payments);
  }, [filteredComputed, payments]);

  function toggleExpanded(debtId: string) {
    setExpandedDebtIds((prev) => ({
      ...prev,
      [debtId]: !prev[debtId],
    }));
  }

  function handleConfirmForgive() {
    if (!forgivingTarget) return;
    setActionError(null);
    startTransition(async () => {
      const res = await forgivePersonalDebt(forgivingTarget.debt.id);
      if (res.error) setActionError(res.error);
      else setForgivingTarget(null);
    });
  }

  function handleReopen(debtId: string) {
    setActionError(null);
    startTransition(async () => {
      const res = await reopenPersonalDebt(debtId);
      if (res.error) setActionError(res.error);
    });
  }

  function handleConfirmDeleteDebt() {
    if (!deletingDebt) return;
    setActionError(null);
    startTransition(async () => {
      const res = await deletePersonalDebt(deletingDebt.id);
      if (res.error) setActionError(res.error);
      else setDeletingDebt(null);
    });
  }

  function handleConfirmDeletePayment() {
    if (!deletingPayment) return;
    setActionError(null);
    startTransition(async () => {
      const res = await deletePersonalDebtPayment(deletingPayment.payment.id);
      if (res.error) setActionError(res.error);
      else setDeletingPayment(null);
    });
  }

  function renderDebtCard(item: PersonalDebtComputed) {
    const { debt, paidAmount, remainingAmount, progressPct, effectiveStatus } =
      item;
    const isReceivable = debt.direction === "receivable";
    const isActive = effectiveStatus === "active";
    const isSettled = effectiveStatus === "settled";
    const isForgiven = effectiveStatus === "forgiven";
    const isOverdue =
      isActive && Boolean(debt.due_date && debt.due_date < todayIso);
    const isExpanded = Boolean(expandedDebtIds[debt.id]);

    return (
      <article
        key={debt.id}
        className={`rounded-2xl bg-surface border p-4 space-y-3.5 ${
          isOverdue
            ? "border-brand-red/40"
            : isActive
              ? "border-border"
              : "border-border/70 opacity-85"
        }`}
      >
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                  isReceivable
                    ? "bg-income-soft text-income"
                    : "bg-brand-red-soft text-brand-red"
                }`}
              >
                {isReceivable ? (
                  <ArrowDownLeft className="h-3 w-3" />
                ) : (
                  <ArrowUpRight className="h-3 w-3" />
                )}
                <span>{isReceivable ? "A cobrar" : "A pagar"}</span>
              </span>

              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                  isSettled
                    ? "bg-income-soft text-income"
                    : isForgiven
                      ? "bg-pill text-muted"
                      : "bg-pill text-foreground"
                }`}
              >
                {isSettled
                  ? "Saldada"
                  : isForgiven
                    ? "Condonada"
                    : "Activa"}
              </span>

              <span className="px-2 py-0.5 rounded-md bg-background border border-border/70 text-[10px] font-medium text-foreground">
                {debt.person_name}
              </span>
            </div>

            <h3 className="text-sm font-semibold text-foreground truncate">
              {debt.title}
            </h3>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted">
              <span>Origen: {formatDate(debt.origin_date)}</span>
              {debt.due_date ? (
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    isOverdue ? "text-brand-red" : ""
                  }`}
                >
                  <Calendar className="h-3 w-3" />
                  <span>
                    {isOverdue ? "Vencida el" : "Límite:"}{" "}
                    {formatDate(debt.due_date)}
                  </span>
                </span>
              ) : null}
            </div>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <p className="text-[10px] uppercase tracking-wide text-muted">
              {isActive ? "Pendiente" : isForgiven ? "Condonado" : "Total"}
            </p>
            <p
              className={`text-base font-bold ${
                isActive
                  ? isReceivable
                    ? "text-income"
                    : "text-brand-red"
                  : "text-foreground"
              }`}
            >
              {isActive
                ? formatMoney(remainingAmount, debt.currency)
                : isForgiven
                  ? formatMoney(debt.forgiven_amount, debt.currency)
                  : formatMoney(debt.total_amount, debt.currency)}
            </p>
          </div>
        </div>

        {/* Barra de progreso */}
        <div className="space-y-1.5">
          <div className="h-1.5 rounded-full bg-pill overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                isSettled
                  ? "bg-income"
                  : isForgiven
                    ? "bg-muted"
                    : isReceivable
                      ? "bg-income"
                      : "bg-brand-red"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted tabular-nums">
            <span>
              Pagado {formatMoney(paidAmount, debt.currency)} de{" "}
              {formatMoney(debt.total_amount, debt.currency)} ({progressPct}%)
            </span>
            {isForgiven && debt.forgiven_amount > 0 ? (
              <span>
                Condonado: {formatMoney(debt.forgiven_amount, debt.currency)}
              </span>
            ) : null}
          </div>
        </div>

        {debt.note ? (
          <p className="text-xs text-muted bg-background/70 border border-border/60 rounded-xl px-3 py-2">
            {debt.note}
          </p>
        ) : null}

        {/* Acciones */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
          <div className="flex flex-wrap items-center gap-1.5">
            {isActive ? (
              <button
                type="button"
                onClick={() => openPayment(item)}
                disabled={isPending}
                className={`h-8 px-3 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 ${
                  isReceivable ? "bg-income" : "bg-brand-red"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Registrar pago</span>
              </button>
            ) : isForgiven ? (
              <button
                type="button"
                onClick={() => handleReopen(debt.id)}
                disabled={isPending}
                className="h-8 px-3 rounded-lg bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reabrir</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => toggleExpanded(debt.id)}
              className="h-8 px-2.5 rounded-lg bg-pill text-foreground text-xs font-medium inline-flex items-center gap-1 hover:bg-border transition-colors cursor-pointer"
            >
              <span>
                {isExpanded ? "Ocultar pagos" : "Ver pagos"} (
                {item.payments.length})
              </span>
              {isExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1">
            {isActive ? (
              <button
                type="button"
                onClick={() => setForgivingTarget(item)}
                disabled={isPending}
                title="Condonar saldo restante"
                className="h-8 px-2 rounded-lg text-[11px] font-medium text-muted hover:text-foreground hover:bg-pill transition-colors cursor-pointer"
              >
                Condonar
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => openEdit(item)}
              disabled={isPending}
              aria-label="Editar deuda"
              className="h-8 w-8 rounded-lg bg-pill text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDeletingDebt(debt)}
              disabled={isPending}
              aria-label="Eliminar deuda"
              className="h-8 w-8 rounded-lg bg-pill text-muted hover:bg-brand-red-soft hover:text-brand-red inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Historial de pagos expandible */}
        {isExpanded ? (
          <div className="pt-2 border-t border-border/60 space-y-2">
            <p className="text-[11px] font-semibold text-muted uppercase tracking-wide">
              Historial de pagos
            </p>
            {item.payments.length === 0 ? (
              <p className="text-xs text-muted py-2">
                Todavía no hay pagos registrados para esta deuda.
              </p>
            ) : (
              <div className="space-y-2">
                {item.payments.map((payment) => {
                  const isMulti = payment.paid_currency !== debt.currency;
                  const withoutWallet = payment.transaction_id === null;

                  return (
                    <div
                      key={payment.id}
                      className="rounded-xl bg-background border border-border/80 px-3 py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground tabular-nums">
                            {formatMoney(
                              payment.paid_amount,
                              payment.paid_currency
                            )}
                          </span>
                          <span className="text-muted">
                            · {formatDate(payment.payment_date)}
                          </span>
                          {withoutWallet ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-pill text-[10px] font-medium text-muted">
                              <WalletIconLucide className="h-2.5 w-2.5" />
                              <span>Sin billetera</span>
                            </span>
                          ) : null}
                        </div>

                        {isMulti && payment.exchange_rate ? (
                          <p className="text-[11px] text-muted tabular-nums">
                            TC: {formatCurrency(payment.exchange_rate)} ·
                            Aplicado:{" "}
                            <span className="text-foreground font-medium">
                              {formatMoney(
                                payment.applied_amount,
                                debt.currency
                              )}
                            </span>
                          </p>
                        ) : null}

                        {payment.surplus_amount > 0 ? (
                          <p className="text-[11px] text-warning font-medium tabular-nums">
                            Sobrante por redondeo:{" "}
                            {formatMoney(
                              payment.surplus_amount,
                              payment.paid_currency
                            )}
                          </p>
                        ) : null}

                        {payment.note ? (
                          <p className="text-[11px] text-muted">
                            {payment.note}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setDeletingPayment({ payment, debt })
                        }
                        disabled={isPending}
                        aria-label="Eliminar pago"
                        className="h-7 w-7 rounded-lg text-muted hover:bg-brand-red-soft hover:text-brand-red inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deudas personales"
        description="Seguimiento de acuerdos informales A cobrar y A pagar fuera del Saldo Total de tus Billeteras."
        action={
          <button
            type="button"
            onClick={openCreate}
            className="hidden sm:inline-flex h-10 px-4 rounded-xl bg-foreground text-background text-xs font-semibold items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nueva deuda</span>
          </button>
        }
      />

      {/* Resumen superior */}
      <section className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-surface border border-border p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                A cobrar (me deben)
              </span>
              <span className="h-7 w-7 rounded-lg bg-income-soft text-income inline-flex items-center justify-center">
                <ArrowDownLeft className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-income tabular-nums">
              {formatCurrency(summary.receivableArs)}
            </p>
            {summary.receivableUsd > 0 ? (
              <p className="text-sm font-semibold text-income tabular-nums mt-0.5">
                + {formatUsd(summary.receivableUsd)}
              </p>
            ) : null}
            <p className="mt-1.5 text-[11px] text-muted">
              Monto pendiente fuera del Saldo Total de Billeteras
            </p>
          </div>

          <div className="rounded-2xl bg-surface border border-border p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                A pagar (debo)
              </span>
              <span className="h-7 w-7 rounded-lg bg-brand-red-soft text-brand-red inline-flex items-center justify-center">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-brand-red tabular-nums">
              {formatCurrency(summary.payableArs)}
            </p>
            {summary.payableUsd > 0 ? (
              <p className="text-sm font-semibold text-brand-red tabular-nums mt-0.5">
                + {formatUsd(summary.payableUsd)}
              </p>
            ) : null}
            <p className="mt-1.5 text-[11px] text-muted">
              Monto pendiente fuera del Saldo Total de Billeteras
            </p>
          </div>
        </div>

        <p className="text-[11px] text-muted px-1">
          {summary.activeCount}{" "}
          {summary.activeCount === 1 ? "activa" : "activas"} ·{" "}
          {summary.settledCount}{" "}
          {summary.settledCount === 1 ? "saldada" : "saldadas"} ·{" "}
          {summary.forgivenCount}{" "}
          {summary.forgivenCount === 1 ? "condonada" : "condonadas"}
        </p>
      </section>

      {actionError ? (
        <div className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-4 py-3 text-xs text-brand-red">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {/* Controles de filtros y vista */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Dirección */}
          <div className="inline-flex rounded-xl bg-pill p-1 text-xs font-semibold">
            {(
              [
                { id: "all", label: "Todas" },
                { id: "receivable", label: "A cobrar" },
                { id: "payable", label: "A pagar" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDirectionFilter(opt.id)}
                className={`h-8 px-3 rounded-lg transition-colors cursor-pointer ${
                  directionFilter === opt.id
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Estado */}
          <div className="inline-flex rounded-xl bg-pill p-1 text-xs font-semibold">
            {(
              [
                { id: "active", label: "Activas" },
                { id: "closed", label: "Saldadas / Cerradas" },
                { id: "all", label: "Todas" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`h-8 px-3 rounded-lg transition-colors cursor-pointer ${
                  statusFilter === opt.id
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Toggle de vista */}
          <div className="inline-flex rounded-xl bg-pill p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === "list"
                  ? "bg-foreground text-background"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("by_person")}
              className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === "by_person"
                  ? "bg-foreground text-background"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Por persona</span>
            </button>
          </div>
        </div>

        {/* Filtro rápido por persona */}
        {existingPersonNames.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedPersonKey("all")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                selectedPersonKey === "all"
                  ? "bg-foreground text-background border-foreground"
                  : "bg-surface text-muted border-border hover:text-foreground"
              }`}
            >
              Todas las personas
            </button>
            {existingPersonNames.map((name) => {
              const key = normalizePersonKey(name);
              const isSelected = selectedPersonKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setSelectedPersonKey(isSelected ? "all" : key)
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    isSelected
                      ? "bg-foreground text-background border-foreground"
                      : "bg-surface text-muted border-border hover:text-foreground"
                  }`}
                >
                  <span>{name}</span>
                  {isSelected ? <X className="h-3 w-3" /> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Listado / Agrupado por persona */}
      {debts.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-dashed border-border p-8 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-pill flex items-center justify-center text-muted">
            <Handshake className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Todavía no tenés deudas personales
            </h2>
            <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
              Registrá plata que prestaste o te prestaron en ARS o USD. No
              altera el Saldo Total de tus Billeteras hasta que cargues cada
              pago.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 px-4 rounded-xl bg-foreground text-background text-xs font-semibold items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nueva deuda</span>
          </button>
        </div>
      ) : filteredComputed.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-foreground">
            No hay deudas con estos filtros
          </p>
          <p className="text-xs text-muted">
            Probá cambiar el estado, la dirección o la persona seleccionada.
          </p>
          <button
            type="button"
            onClick={() => {
              setDirectionFilter("all");
              setStatusFilter("all");
              setSelectedPersonKey("all");
            }}
            className="mt-2 h-9 px-3.5 rounded-xl bg-pill text-foreground text-xs font-semibold hover:bg-border transition-colors cursor-pointer"
          >
            Limpiar filtros
          </button>
        </div>
      ) : viewMode === "by_person" ? (
        <div className="space-y-4">
          {groupedByPerson.map((group) => (
            <section
              key={group.normalizedKey}
              className="rounded-2xl bg-surface/60 border border-border p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/70">
                <div>
                  <h2 className="text-base font-bold text-foreground">
                    {group.personName}
                  </h2>
                  <p className="text-[11px] text-muted">
                    {group.debts.length}{" "}
                    {group.debts.length === 1 ? "deuda" : "deudas"} ·{" "}
                    {group.activeCount}{" "}
                    {group.activeCount === 1 ? "activa" : "activas"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  {group.receivableArs > 0 || group.receivableUsd > 0 ? (
                    <span className="px-2.5 py-1 rounded-lg bg-income-soft text-income font-semibold">
                      Te debe:{" "}
                      {[
                        group.receivableArs > 0
                          ? formatCurrency(group.receivableArs)
                          : null,
                        group.receivableUsd > 0
                          ? formatUsd(group.receivableUsd)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" + ")}
                    </span>
                  ) : null}
                  {group.payableArs > 0 || group.payableUsd > 0 ? (
                    <span className="px-2.5 py-1 rounded-lg bg-brand-red-soft text-brand-red font-semibold">
                      Le debés:{" "}
                      {[
                        group.payableArs > 0
                          ? formatCurrency(group.payableArs)
                          : null,
                        group.payableUsd > 0
                          ? formatUsd(group.payableUsd)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" + ")}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.debts.map(renderDebtCard)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredComputed.map(renderDebtCard)}
        </div>
      )}

      <PersonalDebtFormModal
        key={`pd-form-${formKey}`}
        open={formOpen}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        existingPersonNames={existingPersonNames}
        editingDebt={editingTarget?.debt ?? null}
        alreadyPaidAmount={editingTarget?.paidAmount ?? 0}
        onClose={() => setFormOpen(false)}
      />

      <PersonalDebtPaymentModal
        key={`pd-pay-${payModalKey}`}
        target={payingTarget}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        usdRate={usdRate}
        usdRateLabel={usdRateLabel}
        onClose={() => setPayingTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(forgivingTarget)}
        title="Condonar saldo restante"
        description={
          forgivingTarget
            ? `Se cerrará "${forgivingTarget.debt.title}" (${forgivingTarget.debt.person_name}) condonando ${formatMoney(forgivingTarget.remainingAmount, forgivingTarget.debt.currency)} sin registrar un pago ficticio en tus billeteras. Podrás reabrirla más adelante si hace falta.`
            : ""
        }
        confirmLabel="Condonar saldo"
        variant="default"
        loading={isPending}
        onConfirm={handleConfirmForgive}
        onCancel={() => setForgivingTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingDebt)}
        title="Eliminar deuda personal"
        description={
          deletingDebt
            ? `Se eliminará "${deletingDebt.title}" (${deletingDebt.person_name}) junto con su registro de pagos. Las transacciones ya registradas en tus billeteras quedan intactas.`
            : ""
        }
        confirmLabel="Eliminar"
        variant="danger"
        loading={isPending}
        onConfirm={handleConfirmDeleteDebt}
        onCancel={() => setDeletingDebt(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingPayment)}
        title="Eliminar pago de deuda"
        description={
          deletingPayment
            ? `Se eliminará el pago de ${formatMoney(deletingPayment.payment.paid_amount, deletingPayment.payment.paid_currency)} del ${formatDate(deletingPayment.payment.payment_date)}.${
                deletingPayment.payment.transaction_id
                  ? " También se revertirá la transacción vinculada en tu billetera."
                  : ""
              }`
            : ""
        }
        confirmLabel="Eliminar pago"
        variant="danger"
        loading={isPending}
        onConfirm={handleConfirmDeletePayment}
        onCancel={() => setDeletingPayment(null)}
      />
    </div>
  );
}
