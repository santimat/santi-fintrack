"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronRight,
  Handshake,
  Info,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  deletePersonalDebt,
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
import { GlassButton } from "@/components/ui/GlassButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";
import {
  collectUniquePersonNames,
  computePersonalDebtState,
  getPersonInitials,
  groupPersonalDebtsByPerson,
  roundMoney,
  summarizePersonalDebts,
  type PersonalDebt,
  type PersonalDebtComputed,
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

type QuickFilter = "all" | "receivable" | "payable" | "settled";
type ViewMode = "list" | "by_person";

function formatMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

function normalizePersonKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("es-AR");
}

function formatSignedArs(value: number): string {
  const abs = Math.abs(value);
  if (abs === 0) return formatCurrency(0);
  return `${value > 0 ? "+" : "−"}${formatCurrency(abs)}`;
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
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [selectedPersonKey, setSelectedPersonKey] = useState<string>("all");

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

  const allComputed = useMemo(() => {
    const items = debts.map((debt) => computePersonalDebtState(debt, payments));
    return items.sort((a, b) => {
      const aActive = a.effectiveStatus === "active" ? 0 : 1;
      const bActive = b.effectiveStatus === "active" ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return b.debt.origin_date.localeCompare(a.debt.origin_date);
    });
  }, [debts, payments]);

  const activeStats = useMemo(() => {
    let receivableActive = 0;
    let receivableOverdue = 0;
    let payableActive = 0;
    let payableOverdue = 0;

    for (const item of allComputed) {
      if (item.effectiveStatus !== "active") continue;
      const isOverdue = Boolean(
        item.debt.due_date && item.debt.due_date < todayIso
      );
      if (item.debt.direction === "receivable") {
        receivableActive += 1;
        if (isOverdue) receivableOverdue += 1;
      } else {
        payableActive += 1;
        if (isOverdue) payableOverdue += 1;
      }
    }

    return {
      receivableActive,
      receivableOverdue,
      payableActive,
      payableOverdue,
    };
  }, [allComputed, todayIso]);

  const netArs = roundMoney(summary.receivableArs - summary.payableArs);
  const netUsd = roundMoney(summary.receivableUsd - summary.payableUsd);
  const totalArsGross = summary.receivableArs + summary.payableArs;
  const receivableBarPct =
    totalArsGross > 0
      ? Math.round((summary.receivableArs / totalArsGross) * 100)
      : summary.receivableUsd > 0 || summary.payableUsd > 0
        ? Math.round(
            (summary.receivableUsd /
              Math.max(1, summary.receivableUsd + summary.payableUsd)) *
              100
          )
        : 50;
  const payableBarPct = Math.max(0, 100 - receivableBarPct);

  const filteredComputed = useMemo(() => {
    return allComputed.filter((item) => {
      if (quickFilter === "receivable") {
        if (
          item.debt.direction !== "receivable" ||
          item.effectiveStatus !== "active"
        ) {
          return false;
        }
      } else if (quickFilter === "payable") {
        if (
          item.debt.direction !== "payable" ||
          item.effectiveStatus !== "active"
        ) {
          return false;
        }
      } else if (quickFilter === "settled") {
        if (item.effectiveStatus === "active") {
          return false;
        }
      }

      if (
        selectedPersonKey !== "all" &&
        normalizePersonKey(item.debt.person_name) !== selectedPersonKey
      ) {
        return false;
      }
      return true;
    });
  }, [allComputed, quickFilter, selectedPersonKey]);

  const groupedByPerson = useMemo(() => {
    const filteredDebts = filteredComputed.map((item) => item.debt);
    return groupPersonalDebtsByPerson(filteredDebts, payments);
  }, [filteredComputed, payments]);

  const allPersonGroups = useMemo(
    () => groupPersonalDebtsByPerson(debts, payments),
    [debts, payments]
  );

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

  function renderDebtCard(item: PersonalDebtComputed) {
    const { debt, paidAmount, remainingAmount, progressPct, effectiveStatus } =
      item;
    const isReceivable = debt.direction === "receivable";
    const isActive = effectiveStatus === "active";
    const isSettled = effectiveStatus === "settled";
    const isForgiven = effectiveStatus === "forgiven";
    const isOverdue =
      isActive && Boolean(debt.due_date && debt.due_date < todayIso);
    const initials = getPersonInitials(debt.person_name);

    return (
      <article
        key={debt.id}
        className={`glass-panel rounded-[var(--radius-lg)] p-4 sm:p-[18px] flex flex-col gap-3 transition-shadow ${
          isOverdue
            ? "!border-brand-red/35 shadow-[0_4px_12px_rgba(168,35,35,0.07),0_1px_3px_rgba(74,62,54,0.04),0_0_0_1px_rgba(168,35,35,0.14),inset_0_1.5px_0_var(--glass-inset)]"
            : !isActive
              ? "opacity-90"
              : ""
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
            <div
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-xs sm:text-[13px] font-bold shrink-0 border ${
                !isActive
                  ? "bg-pill text-foreground border-border"
                  : isOverdue
                    ? "bg-brand-red-soft text-brand-red border-brand-red/20"
                    : isReceivable
                      ? "bg-income-soft text-income border-income/20"
                      : "bg-brand-red-soft text-brand-red border-brand-red/20"
              }`}
            >
              {initials}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isReceivable
                      ? "bg-income-soft text-income"
                      : "bg-brand-red-soft text-brand-red"
                  }`}
                >
                  {isReceivable ? (
                    <ArrowDownLeft className="h-2.5 w-2.5" strokeWidth={2.5} />
                  ) : (
                    <ArrowUpRight className="h-2.5 w-2.5" strokeWidth={2.5} />
                  )}
                  <span>{isReceivable ? "A cobrar" : "A pagar"}</span>
                </span>

                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isOverdue
                      ? "bg-brand-red-soft text-brand-red"
                      : isSettled
                        ? "bg-income-soft text-income"
                        : isForgiven
                          ? "bg-pill text-muted"
                          : "bg-pill text-foreground"
                  }`}
                >
                  {isOverdue
                    ? "Vencida"
                    : isSettled
                      ? "Saldada"
                      : isForgiven
                        ? "Condonada"
                        : "Activa"}
                </span>

                <span className="text-[11px] font-semibold text-muted truncate">
                  {debt.person_name}
                </span>
              </div>

              <Link
                href={`/deudas/${debt.id}`}
                className="mt-1 block text-[14px] sm:text-[15px] font-bold tracking-[-0.015em] text-foreground hover:underline decoration-border underline-offset-2 truncate"
              >
                {debt.title}
              </Link>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted">
                <span>Origen: {formatDate(debt.origin_date)}</span>
                {debt.due_date ? (
                  <span
                    className={`inline-flex items-center gap-1 ${
                      isOverdue ? "text-brand-red font-semibold" : ""
                    }`}
                  >
                    <Calendar className="h-[11px] w-[11px]" strokeWidth={2} />
                    <span>
                      {isOverdue ? "Vencida el" : "Límite:"}{" "}
                      {formatDate(debt.due_date)}
                    </span>
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-muted">
              {isActive ? "Pendiente" : isForgiven ? "Condonado" : "Total"}
            </p>
            <p
              className={`font-mono text-[17px] sm:text-[20px] font-bold tracking-[-0.03em] tabular-nums ${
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

        {/* Progress */}
        <div className="space-y-1.5">
          <div className="h-[6px] rounded-full bg-pill overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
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
              {isReceivable ? "Cobrado" : "Pagado"}{" "}
              <strong className="font-mono text-foreground">
                {formatMoney(paidAmount, debt.currency)}
              </strong>{" "}
              de{" "}
              <strong className="font-mono text-foreground">
                {formatMoney(debt.total_amount, debt.currency)}
              </strong>
            </span>
            <span
              className={`font-mono font-bold ${
                isSettled || (isActive && isReceivable)
                  ? "text-income"
                  : isActive
                    ? "text-brand-red"
                    : "text-muted"
              }`}
            >
              {progressPct}%
            </span>
          </div>
        </div>

        {/* Note */}
        {debt.note ? (
          <p className="text-[12px] text-muted glass-subtle rounded-[var(--radius-sm)] border border-border/75 px-3 py-2 line-clamp-2">
            {debt.note}
          </p>
        ) : null}

        {/* Footer Actions */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/65">
          <div className="flex flex-wrap items-center gap-1.5">
            {isActive ? (
              <GlassButton
                size="sm"
                tone={isReceivable ? "soft-income" : "soft-red"}
                onClick={() => openPayment(item)}
                disabled={isPending}
                icon={
                  <Check className="h-[13px] w-[13px]" strokeWidth={2.4} />
                }
                label={isReceivable ? "Registrar cobro" : "Registrar pago"}
              />
            ) : isForgiven ? (
              <GlassButton
                size="sm"
                tone="primary"
                onClick={() => handleReopen(debt.id)}
                disabled={isPending}
                icon={
                  <RotateCcw className="h-[13px] w-[13px]" strokeWidth={2.2} />
                }
                label="Reabrir"
              />
            ) : null}

            <Link
              href={`/deudas/${debt.id}`}
              className="h-8 px-2.5 rounded-full text-[12px] font-semibold text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors"
            >
              <span>Ver detalle</span>
              <ChevronRight className="h-3 w-3" strokeWidth={2.2} />
            </Link>
          </div>

          <div className="flex items-center gap-1.5">
            {isActive ? (
              <button
                type="button"
                onClick={() => setForgivingTarget(item)}
                disabled={isPending}
                title="Condonar saldo restante"
                className="hidden sm:inline-flex h-8 px-2.5 rounded-full text-[11px] font-semibold text-muted hover:text-foreground hover:bg-pill transition-colors cursor-pointer items-center"
              >
                Condonar
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => openEdit(item)}
              disabled={isPending}
              aria-label="Editar deuda"
              className="w-8 h-8 rounded-full border border-border/80 bg-glass-subtle text-muted hover:bg-glass-strong hover:text-foreground inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              <Pencil className="h-[13px] w-[13px]" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => setDeletingDebt(debt)}
              disabled={isPending}
              aria-label="Eliminar deuda"
              className="w-8 h-8 rounded-full border border-[rgba(138,27,27,0.28)] bg-brand-red text-on-accent shadow-[0_5px_12px_rgba(168,35,35,0.24),inset_0_1px_0_rgba(255,255,255,0.20)] hover:bg-brand-red-hover inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-[13px] w-[13px]" strokeWidth={2} />
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Deudas personales"
        description="Acuerdos A cobrar y A pagar fuera del Saldo Total de tus billeteras."
        action={
          <div className="hidden sm:block">
            <GlassButton
              tone="primary"
              size="md"
              onClick={openCreate}
              icon={<Plus className="h-4 w-4" strokeWidth={2.4} />}
              label="Nueva deuda"
            />
          </div>
        }
      />

      {/* Hero Summary Glass Panel */}
      <section
        aria-label="Resumen de deudas"
        className="glass-panel animate-glass-reveal rounded-[var(--radius-xl)] p-3 sm:p-3.5 grid grid-cols-1 lg:grid-cols-[1.35fr_1fr_1fr] gap-3 items-stretch"
      >
        {/* Balance Neto */}
        <div className="flex flex-col justify-between p-2 sm:p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              Balance neto
            </span>
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${
                netArs > 0 || (netArs === 0 && netUsd > 0)
                  ? "bg-income-soft text-income"
                  : netArs < 0 || (netArs === 0 && netUsd < 0)
                    ? "bg-brand-red-soft text-brand-red"
                    : "bg-pill text-muted"
              }`}
            >
              {netArs > 0 || (netArs === 0 && netUsd > 0)
                ? "A tu favor"
                : netArs < 0 || (netArs === 0 && netUsd < 0)
                  ? "En contra"
                  : "Al día"}
            </span>
          </div>

          <div className="my-2.5 sm:my-3">
            <div
              className={`font-mono text-[32px] sm:text-[38px] font-bold tracking-[-0.04em] leading-[1.05] tabular-nums ${
                netArs > 0
                  ? "text-income"
                  : netArs < 0
                    ? "text-brand-red"
                    : "text-foreground"
              }`}
            >
              {formatSignedArs(netArs)}
            </div>
            {netUsd !== 0 ? (
              <p
                className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                  netUsd > 0 ? "text-income" : "text-brand-red"
                }`}
              >
                {netUsd > 0 ? "+" : "−"}
                {formatUsd(Math.abs(netUsd))}
              </p>
            ) : null}
          </div>

          <div>
            <div className="h-[6px] rounded-full bg-pill overflow-hidden flex gap-0.5">
              <div
                className="h-full bg-income rounded-full transition-all duration-300"
                style={{ width: `${receivableBarPct}%` }}
              />
              <div
                className="h-full bg-brand-red rounded-full transition-all duration-300"
                style={{ width: `${payableBarPct}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] sm:text-[12px] text-muted">
              <span>
                {summary.activeCount}{" "}
                {summary.activeCount === 1 ? "activa" : "activas"} ·{" "}
                {summary.settledCount}{" "}
                {summary.settledCount === 1 ? "saldada" : "saldadas"} ·{" "}
                {summary.forgivenCount}{" "}
                {summary.forgivenCount === 1 ? "condonada" : "condonadas"}
              </span>
              <span className="font-mono font-semibold text-foreground shrink-0">
                ARS
              </span>
            </div>
          </div>
        </div>

        {/* Sub-grid for mobile 1-col rows */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:contents gap-2.5">
          {/* A cobrar */}
          <div className="glass-well rounded-[var(--radius-md)] px-3.5 py-3 sm:p-4 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 min-w-0">
            <div className="flex items-center sm:justify-between gap-2.5 min-w-0">
              <span className="w-8 h-8 sm:order-2 rounded-full bg-income-soft text-income inline-flex items-center justify-center shrink-0">
                <ArrowDownLeft className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 sm:order-1">
                <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.05em] text-muted truncate">
                  <span className="hidden sm:inline">Me deben (A cobrar)</span>
                  <span className="sm:hidden">A cobrar</span>
                </span>
                <p className="sm:hidden text-[11px] text-muted leading-tight mt-0.5 truncate">
                  {activeStats.receivableActive}{" "}
                  {activeStats.receivableActive === 1 ? "activa" : "activas"}
                  {activeStats.receivableOverdue > 0 ? (
                    <span className="text-brand-red font-semibold">
                      {" "}
                      · {activeStats.receivableOverdue}{" "}
                      {activeStats.receivableOverdue === 1
                        ? "vencida"
                        : "vencidas"}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
            <div className="sm:my-3 min-w-0 text-right sm:text-left shrink-0 sm:shrink">
              <div className="font-mono text-[18px] sm:text-[26px] font-bold tracking-[-0.03em] text-income tabular-nums whitespace-nowrap sm:truncate">
                {formatCurrency(summary.receivableArs)}
              </div>
              {summary.receivableUsd > 0 ? (
                <p className="font-mono text-[11px] sm:text-xs font-semibold text-income tabular-nums mt-0.5">
                  + {formatUsd(summary.receivableUsd)}
                </p>
              ) : null}
              <p className="hidden sm:block mt-1 text-[12px] text-muted">
                {activeStats.receivableActive}{" "}
                {activeStats.receivableActive === 1 ? "activa" : "activas"}
                {activeStats.receivableOverdue > 0 ? (
                  <span className="text-brand-red font-semibold">
                    {" "}
                    · {activeStats.receivableOverdue}{" "}
                    {activeStats.receivableOverdue === 1
                      ? "vencida"
                      : "vencidas"}
                  </span>
                ) : null}
              </p>
            </div>
            <p className="hidden sm:block text-[11px] text-muted">
              Fuera del saldo de billeteras
            </p>
          </div>

          {/* A pagar */}
          <div className="glass-well rounded-[var(--radius-md)] px-3.5 py-3 sm:p-4 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 min-w-0">
            <div className="flex items-center sm:justify-between gap-2.5 min-w-0">
              <span className="w-8 h-8 sm:order-2 rounded-full bg-brand-red-soft text-brand-red inline-flex items-center justify-center shrink-0">
                <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 sm:order-1">
                <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.05em] text-muted truncate">
                  <span className="hidden sm:inline">Debo (A pagar)</span>
                  <span className="sm:hidden">A pagar</span>
                </span>
                <p className="sm:hidden text-[11px] text-muted leading-tight mt-0.5 truncate">
                  {activeStats.payableActive}{" "}
                  {activeStats.payableActive === 1 ? "activa" : "activas"}
                  {activeStats.payableOverdue > 0 ? (
                    <span className="text-brand-red font-semibold">
                      {" "}
                      · {activeStats.payableOverdue}{" "}
                      {activeStats.payableOverdue === 1
                        ? "vencida"
                        : "vencidas"}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
            <div className="sm:my-3 min-w-0 text-right sm:text-left shrink-0 sm:shrink">
              <div className="font-mono text-[18px] sm:text-[26px] font-bold tracking-[-0.03em] text-brand-red tabular-nums whitespace-nowrap sm:truncate">
                {formatCurrency(summary.payableArs)}
              </div>
              {summary.payableUsd > 0 ? (
                <p className="font-mono text-[11px] sm:text-xs font-semibold text-brand-red tabular-nums mt-0.5">
                  + {formatUsd(summary.payableUsd)}
                </p>
              ) : null}
              <p className="hidden sm:block mt-1 text-[12px] text-muted">
                {activeStats.payableActive}{" "}
                {activeStats.payableActive === 1 ? "activa" : "activas"}
                {activeStats.payableOverdue > 0 ? (
                  <span className="text-brand-red font-semibold">
                    {" "}
                    · {activeStats.payableOverdue}{" "}
                    {activeStats.payableOverdue === 1 ? "vencida" : "vencidas"}
                  </span>
                ) : null}
              </p>
            </div>
            <p className="hidden sm:block text-[11px] text-muted">
              Fuera del saldo de billeteras
            </p>
          </div>
        </div>
      </section>

      {actionError ? (
        <div className="flex items-start gap-2 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-4 py-3 text-xs font-medium text-brand-red">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {/* Filters, View Mode & Quick Person Chips */}
      <section aria-label="Filtros" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="max-w-full py-0.5">
            <SegmentedControl
              ariaLabel="Filtrar deudas personales"
              value={quickFilter}
              onChange={setQuickFilter}
              className="whitespace-nowrap"
              options={(
                [
                  { id: "all", label: "Todas", count: allComputed.length },
                  {
                    id: "receivable",
                    label: "A cobrar",
                    count: activeStats.receivableActive,
                  },
                  {
                    id: "payable",
                    label: "A pagar",
                    count: activeStats.payableActive,
                  },
                  {
                    id: "settled",
                    label: "Saldadas",
                    count: summary.settledCount + summary.forgivenCount,
                  },
                ] as const
              ).map((opt) => ({
                value: opt.id,
                label:
                  opt.count > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span>{opt.label}</span>
                      <span className="font-mono text-[11px] opacity-70 tabular-nums">
                        {opt.count}
                      </span>
                    </span>
                  ) : (
                    opt.label
                  ),
              }))}
            />
          </div>

          <SegmentedControl
            ariaLabel="Modo de visualización de deudas"
            value={viewMode}
            onChange={setViewMode}
            options={[
              {
                value: "list",
                label: "Lista",
                icon: <List className="h-[13px] w-[13px]" strokeWidth={2.1} />,
              },
              {
                value: "by_person",
                label: "Por persona",
                icon: <Users className="h-[13px] w-[13px]" strokeWidth={2} />,
              },
            ]}
          />
        </div>

        {/* Person Chips */}
        {existingPersonNames.length > 0 ? (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-muted mr-0.5">
              Persona:
            </span>
            <button
              type="button"
              onClick={() => setSelectedPersonKey("all")}
              className={`h-7 px-3 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                selectedPersonKey === "all"
                  ? "bg-foreground text-background border-foreground"
                  : "glass-subtle text-muted border-border/85 hover:text-foreground"
              }`}
            >
              Todas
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
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    isSelected
                      ? "bg-foreground text-background border-foreground"
                      : "glass-subtle text-muted border-border/85 hover:text-foreground"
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

      {/* Main List / Grouped View */}
      {debts.length === 0 ? (
        <div className="glass-panel rounded-[var(--radius-xl)] p-8 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-pill flex items-center justify-center text-muted">
            <Handshake className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground">
              Todavía no tenés deudas personales
            </h2>
            <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
              Registrá plata que prestaste o te prestaron en ARS o USD. No
              altera el Saldo Total de tus Billeteras hasta que cargues cada
              pago.
            </p>
          </div>
          <div className="pt-1">
            <GlassButton
              tone="primary"
              size="md"
              onClick={openCreate}
              icon={<Plus className="h-4 w-4" strokeWidth={2.4} />}
              label="Nueva deuda"
            />
          </div>
        </div>
      ) : filteredComputed.length === 0 ? (
        <div className="glass-panel rounded-[var(--radius-xl)] p-8 text-center space-y-2.5">
          <p className="text-sm font-bold text-foreground">
            No hay deudas con estos filtros
          </p>
          <p className="text-xs text-muted">
            Probá cambiar el filtro rápido o la persona seleccionada.
          </p>
          <div className="pt-1">
            <GlassButton
              tone="glass"
              size="sm"
              onClick={() => {
                setQuickFilter("all");
                setSelectedPersonKey("all");
              }}
              label="Limpiar filtros"
            />
          </div>
        </div>
      ) : viewMode === "by_person" ? (
        <div className="space-y-4">
          {groupedByPerson.map((group) => (
            <section
              key={group.normalizedKey}
              className="glass-panel rounded-[var(--radius-xl)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border/65">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-pill text-foreground inline-flex items-center justify-center text-xs font-bold shrink-0">
                    {getPersonInitials(group.personName)}
                  </span>
                  <div>
                    <h2 className="text-[15px] font-bold text-foreground">
                      {group.personName}
                    </h2>
                    <p className="text-[11px] text-muted">
                      {group.debts.length}{" "}
                      {group.debts.length === 1 ? "deuda" : "deudas"} ·{" "}
                      {group.activeCount}{" "}
                      {group.activeCount === 1 ? "activa" : "activas"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  {group.receivableArs > 0 || group.receivableUsd > 0 ? (
                    <span className="px-2.5 py-1 rounded-full bg-income-soft text-income font-bold font-mono">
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
                    <span className="px-2.5 py-1 rounded-full bg-brand-red-soft text-brand-red font-bold font-mono">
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
                {group.debts.map(renderDebtCard)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
          {filteredComputed.map(renderDebtCard)}
        </div>
      )}

      {/* Resumen por persona */}
      {viewMode === "list" && allPersonGroups.length > 0 ? (
        <section aria-label="Resumen por persona" className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-[15px] font-bold tracking-[-0.015em] text-foreground">
              Resumen por persona
            </h2>
            <span className="text-[12px] text-muted">
              {allPersonGroups.length}{" "}
              {allPersonGroups.length === 1 ? "contacto" : "contactos"} · saldo
              agrupado
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {allPersonGroups.map((group) => {
              const personNetArs = roundMoney(
                group.receivableArs - group.payableArs
              );
              const personNetUsd = roundMoney(
                group.receivableUsd - group.payableUsd
              );
              const hasOverdue = group.debts.some(
                (item) =>
                  item.effectiveStatus === "active" &&
                  Boolean(item.debt.due_date && item.debt.due_date < todayIso)
              );
              const isSelected = selectedPersonKey === group.normalizedKey;

              return (
                <button
                  key={group.normalizedKey}
                  type="button"
                  onClick={() =>
                    setSelectedPersonKey(
                      isSelected ? "all" : group.normalizedKey
                    )
                  }
                  className={`glass-well text-left rounded-[var(--radius-md)] p-3 sm:p-3.5 flex flex-col gap-1.5 cursor-pointer ${
                    isSelected ? "!border-foreground" : ""
                  } ${group.activeCount === 0 ? "opacity-85" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-[11px] font-bold shrink-0 ${
                        group.activeCount === 0
                          ? "bg-pill text-foreground"
                          : hasOverdue || personNetArs < 0
                            ? "bg-brand-red-soft text-brand-red"
                            : "bg-income-soft text-income"
                      }`}
                    >
                      {getPersonInitials(group.personName)}
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        hasOverdue
                          ? "text-brand-red"
                          : group.activeCount === 0
                            ? "text-income"
                            : "text-muted"
                      }`}
                    >
                      {hasOverdue
                        ? "Vencida"
                        : group.activeCount === 0
                          ? "Saldada"
                          : `${group.activeCount} ${
                              group.activeCount === 1 ? "activa" : "activas"
                            }`}
                    </span>
                  </div>

                  <div className="text-[13px] font-bold text-foreground truncate">
                    {group.personName}
                  </div>

                  <div
                    className={`font-mono text-[14px] font-bold tabular-nums ${
                      personNetArs > 0
                        ? "text-income"
                        : personNetArs < 0
                          ? "text-brand-red"
                          : "text-foreground"
                    }`}
                  >
                    {formatSignedArs(personNetArs)}
                  </div>
                  {personNetUsd !== 0 ? (
                    <div
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        personNetUsd > 0 ? "text-income" : "text-brand-red"
                      }`}
                    >
                      {personNetUsd > 0 ? "+" : "−"}
                      {formatUsd(Math.abs(personNetUsd))}
                    </div>
                  ) : null}

                  <div className="text-[11px] text-muted">
                    {personNetArs > 0 || (personNetArs === 0 && personNetUsd > 0)
                      ? "Te debe"
                      : personNetArs < 0 ||
                          (personNetArs === 0 && personNetUsd < 0)
                        ? "Le debés"
                        : "Al día"}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Bottom Tip Bar */}
      <div className="glass-well rounded-[var(--radius-md)] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-[12px] text-muted">
        <div className="flex items-center gap-2 min-w-0">
          <Info
            className="h-[15px] w-[15px] text-foreground shrink-0"
            strokeWidth={2}
          />
          <span>
            También podés registrar pagos parciales en{" "}
            <strong className="text-foreground">
              otra moneda (ARS ↔ USD)
            </strong>{" "}
            con cotización del día y ajuste automático de sobrante.
          </span>
        </div>
        {usdRate ? (
          <span className="font-mono text-[11px] font-semibold text-foreground whitespace-nowrap shrink-0">
            {usdRateLabel ?? "Dólar Blue"} {formatCurrency(usdRate)}
          </span>
        ) : null}
      </div>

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
    </div>
  );
}
