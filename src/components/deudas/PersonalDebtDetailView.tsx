"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
  Wallet as WalletIconLucide,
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
import { useHeaderBack } from "@/components/HeaderActionContext";
import { GlassButton, PaginationBar } from "@/components/ui";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";
import {
  computePersonalDebtState,
  getDaysDifferenceIso,
  getPersonInitials,
  type PersonalDebt,
  type PersonalDebtPayment,
} from "@/lib/personal-debts";
import type { DebtPaymentsPageResult } from "@/lib/queries/transactions-page";
import type { Currency, Reserve, Wallet } from "@/lib/wallets";

interface PersonalDebtDetailViewProps {
  debt: PersonalDebt;
  payments: PersonalDebtPayment[];
  initialPaymentsPage: DebtPaymentsPageResult;
  walletNameByTxId: Record<string, string>;
  wallets: Wallet[];
  reserves: Reserve[];
  existingPersonNames: string[];
  usdRate: number | null;
  usdRateLabel: string | null;
  todayIso: string;
}

function formatMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

const HISTORY_PAGE_SIZE = 20;

export function PersonalDebtDetailView({
  debt,
  payments,
  initialPaymentsPage,
  walletNameByTxId,
  wallets,
  reserves,
  existingPersonNames,
  usdRate,
  usdRateLabel,
  todayIso,
}: PersonalDebtDetailViewProps) {
  const router = useRouter();
  useHeaderBack({ href: "/deudas", label: "Deudas" });

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [payOpen, setPayOpen] = useState(false);
  const [payKey, setPayKey] = useState(0);

  const [forgiveOpen, setForgiveOpen] = useState(false);
  const [deleteDebtOpen, setDeleteDebtOpen] = useState(false);
  const [deletingPayment, setDeletingPayment] =
    useState<PersonalDebtPayment | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [paymentsPage, setPaymentsPage] =
    useState<DebtPaymentsPageResult>(initialPaymentsPage);
  const [prevInitialPaymentsPage, setPrevInitialPaymentsPage] =
    useState(initialPaymentsPage);
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [isPending, startTransition] = useTransition();

  if (prevInitialPaymentsPage !== initialPaymentsPage) {
    setPrevInitialPaymentsPage(initialPaymentsPage);
    setPaymentsPage(initialPaymentsPage);
    setIsLoadingPage(false);
    setPageError(null);
  }

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const computed = useMemo(
    () => computePersonalDebtState(debt, payments),
    [debt, payments]
  );

  const { paidAmount, remainingAmount, progressPct, effectiveStatus } =
    computed;

  async function handlePaymentsPageChange(nextPage: number) {
    if (nextPage === paymentsPage.page) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoadingPage(true);
    setPageError(null);

    try {
      const res = await fetch(
        `/api/debts/${encodeURIComponent(
          debt.id
        )}/payments?page=${nextPage}&pageSize=${HISTORY_PAGE_SIZE}`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        throw new Error("No se pudo cargar esa página de pagos.");
      }
      const data = (await res.json()) as DebtPaymentsPageResult;
      if (abortRef.current === controller) {
        setPaymentsPage(data);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      if (abortRef.current === controller) {
        setPageError(
          error instanceof Error
            ? error.message
            : "Error al cargar el historial de pagos."
        );
      }
    } finally {
      if (abortRef.current === controller) {
        setIsLoadingPage(false);
      }
    }
  }
  const isReceivable = debt.direction === "receivable";
  const isActive = effectiveStatus === "active";
  const isSettled = effectiveStatus === "settled";
  const isForgiven = effectiveStatus === "forgiven";
  const isOverdue =
    isActive && Boolean(debt.due_date && debt.due_date < todayIso);
  const remainingPct = Math.max(0, 100 - progressPct);
  const daysToDue = debt.due_date
    ? getDaysDifferenceIso(debt.due_date, todayIso)
    : null;

  const dueSubtitle =
    daysToDue === null
      ? "Sin fecha límite"
      : isSettled
        ? "Acuerdo saldado"
        : isForgiven
          ? "Acuerdo condonado"
          : daysToDue < 0
            ? `Venció hace ${Math.abs(daysToDue)} ${
                Math.abs(daysToDue) === 1 ? "día" : "días"
              }`
            : daysToDue === 0
              ? "Vence hoy"
              : `En ${daysToDue} ${daysToDue === 1 ? "día" : "días"}`;

  const initials = getPersonInitials(debt.person_name);

  function handleConfirmForgive() {
    setActionError(null);
    startTransition(async () => {
      const res = await forgivePersonalDebt(debt.id);
      if (res.error) setActionError(res.error);
      else setForgiveOpen(false);
    });
  }

  function handleReopen() {
    setActionError(null);
    startTransition(async () => {
      const res = await reopenPersonalDebt(debt.id);
      if (res.error) setActionError(res.error);
    });
  }

  function handleConfirmDeleteDebt() {
    setActionError(null);
    startTransition(async () => {
      const res = await deletePersonalDebt(debt.id);
      if (res.error) {
        setActionError(res.error);
        return;
      }
      setDeleteDebtOpen(false);
      router.push("/deudas");
    });
  }

  function handleConfirmDeletePayment() {
    if (!deletingPayment) return;
    setActionError(null);
    startTransition(async () => {
      const res = await deletePersonalDebtPayment(deletingPayment.id);
      if (res.error) setActionError(res.error);
      else setDeletingPayment(null);
    });
  }

  return (
    <div className="space-y-4 sm:space-y-[18px]">
      {/* Breadcrumb + Top Actions */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/deudas"
            className="inline-flex items-center gap-1 h-[34px] px-3 sm:h-auto sm:px-0 rounded-full sm:rounded-none border border-glass-border sm:border-none bg-glass-strong sm:bg-transparent text-[12px] font-semibold text-foreground sm:text-muted sm:hover:text-foreground transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.3} />
            <span>Deudas</span>
          </Link>

          {/* Mobile Top Actions */}
          <div className="flex sm:hidden items-center gap-1.5">
            <GlassButton
              tone="glass"
              size="sm"
              onClick={() => {
                setFormKey((k) => k + 1);
                setFormOpen(true);
              }}
              disabled={isPending}
              icon={<Pencil className="h-[13px] w-[13px]" strokeWidth={2} />}
              label="Editar"
            />
            <button
              type="button"
              onClick={() => setDeleteDebtOpen(true)}
              disabled={isPending}
              aria-label="Eliminar deuda"
              className="w-[34px] h-[34px] rounded-full border border-[rgba(138,27,27,0.28)] bg-brand-red text-on-accent shadow-[0_6px_14px_rgba(168,35,35,0.26),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-brand-red-hover transition-all duration-180 active:scale-95 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-[14px] w-[14px]" strokeWidth={2.1} />
            </button>
          </div>
        </div>

        {/* Title Header */}
        <div className="flex flex-wrap items-center justify-between gap-3.5">
          <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
            <span
              className={`w-[42px] h-[42px] sm:w-[46px] sm:h-[46px] rounded-[13px] sm:rounded-[15px] inline-flex items-center justify-center text-[14px] sm:text-[15px] font-extrabold shrink-0 border ${
                isOverdue
                  ? "bg-brand-red-soft border-brand-red/22 text-brand-red"
                  : isReceivable
                    ? "bg-income-soft border-income/22 text-income"
                    : "bg-brand-red-soft border-brand-red/22 text-brand-red"
              }`}
            >
              {initials}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[18px] sm:text-[22px] font-bold tracking-[-0.025em] leading-[1.15] text-foreground truncate">
                  {debt.title}
                </h1>
                <span
                  className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-[11px] font-bold ${
                    isReceivable
                      ? "bg-income-soft text-income"
                      : "bg-brand-red-soft text-brand-red"
                  }`}
                >
                  {isReceivable ? (
                    <ArrowDownLeft className="h-3 w-3" strokeWidth={2.4} />
                  ) : (
                    <ArrowUpRight className="h-3 w-3" strokeWidth={2.4} />
                  )}
                  <span>{isReceivable ? "A cobrar" : "A pagar"}</span>
                </span>
                <span
                  className={`hidden sm:inline-flex items-center px-2.5 py-[3px] rounded-full text-[11px] font-bold ${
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
              </div>

              {/* Mobile badges + Desktop subtitle */}
              <div className="mt-1 flex sm:hidden flex-wrap items-center gap-1.5">
                <span className="text-[12px] font-medium text-muted">
                  {debt.person_name}
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isReceivable
                      ? "bg-income-soft text-income"
                      : "bg-brand-red-soft text-brand-red"
                  }`}
                >
                  {isReceivable ? "↙ A cobrar" : "↗ A pagar"}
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
              </div>

              <p className="hidden sm:block mt-0.5 text-[13px] text-muted">
                {debt.person_name} · Origen: {formatDate(debt.origin_date)}
                {debt.due_date ? ` · Límite: ${formatDate(debt.due_date)}` : ""}
              </p>
            </div>
          </div>

          {/* Desktop Action Buttons */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            {isActive ? (
              <GlassButton
                tone="glass"
                size="sm"
                onClick={() => setForgiveOpen(true)}
                disabled={isPending}
                label="Condonar"
              />
            ) : isForgiven ? (
              <GlassButton
                tone="glass"
                size="sm"
                onClick={handleReopen}
                disabled={isPending}
                icon={
                  <RotateCcw className="h-[13px] w-[13px]" strokeWidth={2.2} />
                }
                label="Reabrir"
              />
            ) : null}

            <GlassButton
              tone="glass"
              size="sm"
              onClick={() => {
                setFormKey((k) => k + 1);
                setFormOpen(true);
              }}
              disabled={isPending}
              icon={<Pencil className="h-[13px] w-[13px]" strokeWidth={2} />}
              label="Editar"
            />

            <button
              type="button"
              onClick={() => setDeleteDebtOpen(true)}
              disabled={isPending}
              aria-label="Eliminar deuda"
              className="w-[34px] h-[34px] rounded-full border border-[rgba(138,27,27,0.28)] bg-brand-red text-on-accent shadow-[0_6px_14px_rgba(168,35,35,0.26),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-brand-red-hover transition-all duration-180 active:scale-95 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-[14px] w-[14px]" strokeWidth={2.1} />
            </button>

            {isActive ? (
              <GlassButton
                tone="primary"
                size="sm"
                onClick={() => {
                  setPayKey((k) => k + 1);
                  setPayOpen(true);
                }}
                disabled={isPending}
                icon={<Check className="h-[13px] w-[13px]" strokeWidth={2.4} />}
                label={isReceivable ? "Registrar cobro" : "Registrar pago"}
              />
            ) : null}
          </div>
        </div>
      </div>

      {actionError ? (
        <div className="flex items-start gap-2 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-4 py-3 text-xs font-medium text-brand-red">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {/* KPI Summary + Progress Strip */}
      <section className="glass-panel animate-glass-reveal rounded-[24px] sm:rounded-[var(--radius-xl)] p-4 sm:px-5 sm:py-[18px] flex flex-col gap-3.5">
        {/* Mobile Layout */}
        <div className="flex sm:hidden items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-muted">
              {isActive ? "Pendiente" : isForgiven ? "Condonado" : "Total"}
            </div>
            <div
              className={`mt-1 font-mono text-[28px] font-extrabold tracking-[-0.03em] tabular-nums ${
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
            </div>
            <div className="mt-0.5 text-[11px] text-muted tabular-nums">
              {isReceivable ? "Cobrado" : "Pagado"}{" "}
              {formatMoney(paidAmount, debt.currency)} de{" "}
              {formatMoney(debt.total_amount, debt.currency)}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-muted">
              Límite
            </div>
            <div className="mt-1 text-[14px] font-bold text-foreground">
              {debt.due_date ? formatDate(debt.due_date) : "—"}
            </div>
            <div
              className={`mt-0.5 text-[11px] font-semibold ${
                isOverdue ? "text-brand-red" : "text-income"
              }`}
            >
              {dueSubtitle}
            </div>
          </div>
        </div>

        {/* Desktop 3-Column KPI Grid */}
        <div className="hidden sm:grid grid-cols-[1.2fr_1fr_1fr] gap-3.5">
          <div className="glass-well rounded-[var(--radius-md)] px-4 py-3.5">
            <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-muted">
              {isActive
                ? "Saldo pendiente"
                : isForgiven
                  ? "Saldo condonado"
                  : "Saldo pendiente"}
            </div>
            <div
              className={`mt-1.5 font-mono text-[28px] font-extrabold tracking-[-0.03em] tabular-nums ${
                isActive
                  ? isReceivable
                    ? "text-income"
                    : "text-brand-red"
                  : "text-foreground"
              }`}
            >
              {isForgiven
                ? formatMoney(debt.forgiven_amount, debt.currency)
                : formatMoney(remainingAmount, debt.currency)}
            </div>
            <div className="mt-0.5 text-[12px] text-muted">
              {isActive
                ? `${remainingPct}% restante del acuerdo`
                : isSettled
                  ? "Acuerdo cancelado al 100%"
                  : "Cerrado sin pago ficticio"}
            </div>
          </div>

          <div className="glass-well rounded-[var(--radius-md)] px-4 py-3.5">
            <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-muted">
              {isReceivable ? "Cobrado hasta hoy" : "Pagado hasta hoy"}
            </div>
            <div className="mt-1.5 font-mono text-[22px] font-bold tracking-[-0.02em] text-foreground tabular-nums">
              {formatMoney(paidAmount, debt.currency)}
            </div>
            <div
              className={`mt-1 text-[12px] font-semibold tabular-nums ${
                isReceivable ? "text-income" : "text-brand-red"
              }`}
            >
              de {formatMoney(debt.total_amount, debt.currency)} totales ·{" "}
              {progressPct}%
            </div>
          </div>

          <div className="glass-well rounded-[var(--radius-md)] px-4 py-3.5">
            <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-muted">
              Fecha límite
            </div>
            <div className="mt-1.5 text-[20px] font-bold tracking-[-0.02em] text-foreground">
              {debt.due_date ? formatDate(debt.due_date) : "Sin vencimiento"}
            </div>
            <div
              className={`mt-1 text-[12px] ${
                isOverdue ? "text-brand-red font-semibold" : "text-muted"
              }`}
            >
              {dueSubtitle} · {computed.payments.length}{" "}
              {computed.payments.length === 1
                ? "pago registrado"
                : "pagos registrados"}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="hidden sm:flex items-center justify-between text-[12px]">
            <span className="font-semibold text-muted">
              {isReceivable ? "Progreso de cobro" : "Progreso de pago"}
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isSettled || isReceivable ? "text-income" : "text-brand-red"
              }`}
            >
              {progressPct}%
            </span>
          </div>
          <div className="h-[7px] sm:h-2 rounded-full bg-pill overflow-hidden">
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
          <div className="flex sm:hidden items-center justify-between text-[11px] text-muted">
            <span>
              {computed.payments.length}{" "}
              {computed.payments.length === 1
                ? "pago registrado"
                : "pagos registrados"}
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isSettled || isReceivable ? "text-income" : "text-brand-red"
              }`}
            >
              {progressPct}%
            </span>
          </div>
        </div>

        {/* Mobile CTA Actions */}
        {isActive ? (
          <div className="grid sm:hidden grid-cols-[1.35fr_1fr] gap-2">
            <GlassButton
              tone="primary"
              size="md"
              fullWidth
              onClick={() => {
                setPayKey((k) => k + 1);
                setPayOpen(true);
              }}
              disabled={isPending}
              icon={<Check className="h-3.5 w-3.5" strokeWidth={2.4} />}
              label={isReceivable ? "Registrar cobro" : "Registrar pago"}
            />
            <GlassButton
              tone="glass"
              size="md"
              fullWidth
              onClick={() => setForgiveOpen(true)}
              disabled={isPending}
              label="Condonar"
            />
          </div>
        ) : isForgiven ? (
          <div className="sm:hidden">
            <GlassButton
              tone="primary"
              size="md"
              fullWidth
              onClick={handleReopen}
              disabled={isPending}
              icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={2.2} />}
              label="Reabrir deuda"
            />
          </div>
        ) : null}
      </section>

      {/* 2-Column Body: Detalle del acuerdo + Historial de pagos */}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4 sm:gap-[18px] items-start">
        {/* Left: Detalle del acuerdo */}
        <section className="glass-panel rounded-[24px] sm:rounded-[var(--radius-xl)] p-3.5 sm:p-[18px] flex flex-col gap-2 sm:gap-2.5">
          <h2 className="text-[13px] sm:text-[14px] font-bold tracking-[-0.015em] text-foreground px-0.5 sm:px-0 mb-0.5">
            Detalle del acuerdo
          </h2>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[12px] sm:rounded-[13px] glass-subtle border border-border/75 text-[12px]">
            <span className="text-muted">Persona</span>
            <span className="font-bold text-foreground">
              {debt.person_name}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[12px] sm:rounded-[13px] glass-subtle border border-border/75 text-[12px]">
            <span className="text-muted">Dirección</span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                isReceivable
                  ? "bg-income-soft text-income"
                  : "bg-brand-red-soft text-brand-red"
              }`}
            >
              {isReceivable ? "Me deben (A cobrar)" : "Debo (A pagar)"}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[12px] sm:rounded-[13px] glass-subtle border border-border/75 text-[12px]">
            <span className="text-muted">Monto original</span>
            <span className="font-mono text-[13px] font-bold text-foreground tabular-nums">
              {formatMoney(debt.total_amount, debt.currency)} {debt.currency}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[12px] sm:rounded-[13px] glass-subtle border border-border/75 text-[12px]">
            <span className="text-muted">Fecha de origen</span>
            <span className="font-mono font-semibold text-foreground">
              {formatDate(debt.origin_date)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[12px] sm:rounded-[13px] glass-subtle border border-border/75 text-[12px]">
            <span className="text-muted">Vencimiento</span>
            <span
              className={`font-mono font-semibold ${
                isOverdue ? "text-brand-red" : "text-foreground"
              }`}
            >
              {debt.due_date ? formatDate(debt.due_date) : "Sin fecha límite"}
            </span>
          </div>

          {debt.note ? (
            <div className="glass-well rounded-[var(--radius-md)] px-3.5 py-3">
              <div className="text-[11px] font-bold text-muted mb-1">
                Nota del acuerdo
              </div>
              <p className="text-[12px] leading-[1.45] text-foreground">
                {debt.note}
              </p>
            </div>
          ) : null}
        </section>

        {/* Right: Historial de pagos */}
        <section className="glass-panel rounded-[24px] sm:rounded-[var(--radius-xl)] p-3.5 sm:px-5 sm:py-[18px] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 px-0.5 sm:px-0">
            <div>
              <h2 className="inline-flex items-center gap-2 text-[13px] sm:text-[14px] font-bold tracking-[-0.015em] text-foreground">
                <span>Historial de pagos ({paymentsPage.totalCount})</span>
                {isLoadingPage ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-muted"
                    aria-label="Cargando pagos"
                  />
                ) : null}
              </h2>
              <p className="hidden sm:block text-[12px] text-muted mt-0.5">
                Cada pago impacta automáticamente en la billetera seleccionada.
              </p>
            </div>
            <span
              className={`font-mono text-[11px] font-bold tabular-nums ${
                isReceivable ? "text-income" : "text-brand-red"
              }`}
            >
              {isReceivable ? "+" : "−"}
              {formatMoney(paidAmount, debt.currency)}
            </span>
          </div>

          {pageError ? (
            <div
              role="alert"
              className="rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3 py-2 text-xs font-medium text-brand-red"
            >
              {pageError}
            </div>
          ) : null}

          {paymentsPage.totalCount === 0 && !isLoadingPage ? (
            <div className="glass-subtle rounded-[16px] border border-dashed border-border p-6 text-center space-y-2">
              <p className="text-[13px] font-semibold text-foreground">
                Todavía no hay pagos registrados
              </p>
              <p className="text-[12px] text-muted">
                Registrá un {isReceivable ? "cobro" : "pago"} parcial o total
                en ARS o USD.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div
                className={`space-y-2.5 transition-opacity ${
                  isLoadingPage ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                {paymentsPage.items.map((payment) => {
                const isMulti = payment.paid_currency !== debt.currency;
                const withoutWallet = payment.transaction_id === null;
                const walletName = payment.transaction_id
                  ? walletNameByTxId[payment.transaction_id] ?? null
                  : null;

                return (
                  <div
                    key={payment.id}
                    className="flex items-center justify-between gap-3 p-3 sm:px-3.5 sm:py-3 rounded-[16px] glass-subtle border border-border/80"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`hidden sm:inline-flex w-9 h-9 rounded-[11px] items-center justify-center shrink-0 ${
                          isReceivable
                            ? "bg-income-soft text-income"
                            : "bg-brand-red-soft text-brand-red"
                        }`}
                      >
                        {isReceivable ? (
                          <ArrowDownLeft className="h-4 w-4" strokeWidth={2.2} />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
                        )}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span
                            className={`font-mono text-[13px] font-bold tabular-nums sm:hidden ${
                              isReceivable ? "text-income" : "text-brand-red"
                            }`}
                          >
                            {isReceivable ? "+" : "−"}
                            {formatMoney(
                              payment.paid_amount,
                              payment.paid_currency
                            )}
                          </span>
                          <span className="hidden sm:inline text-[13px] font-bold text-foreground">
                            {isReceivable ? "Cobro registrado" : "Pago registrado"}
                          </span>
                          {withoutWallet ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pill text-[10px] font-semibold text-muted">
                              <WalletIconLucide className="h-2.5 w-2.5" />
                              <span>Sin billetera</span>
                            </span>
                          ) : walletName ? (
                            <span className="px-2 py-0.5 rounded-full bg-pill text-[10px] font-semibold text-muted">
                              {walletName}
                            </span>
                          ) : null}
                        </div>

                        <p className="text-[11px] sm:text-[12px] text-muted truncate">
                          {formatDate(payment.payment_date)}
                          {payment.note ? ` · ${payment.note}` : ""}
                        </p>

                        {isMulti && payment.exchange_rate ? (
                          <p className="text-[11px] text-muted tabular-nums">
                            TC: {formatCurrency(payment.exchange_rate)} ·
                            Aplicado:{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {formatMoney(
                                payment.applied_amount,
                                debt.currency
                              )}
                            </span>
                          </p>
                        ) : null}

                        {payment.surplus_amount > 0 ? (
                          <p className="text-[11px] font-semibold text-warning tabular-nums">
                            Sobrante por redondeo:{" "}
                            {formatMoney(
                              payment.surplus_amount,
                              payment.paid_currency
                            )}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                      <div className="hidden sm:block text-right">
                        <div
                          className={`font-mono text-[14px] font-bold tabular-nums ${
                            isReceivable ? "text-income" : "text-brand-red"
                          }`}
                        >
                          {isReceivable ? "+" : "−"}
                          {formatMoney(
                            payment.paid_amount,
                            payment.paid_currency
                          )}
                        </div>
                        <div className="text-[11px] text-muted">
                          {payment.paid_currency}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setDeletingPayment(payment)}
                        disabled={isPending}
                        aria-label="Eliminar pago"
                        className="w-7 h-7 sm:w-[30px] sm:h-[30px] rounded-full border border-[rgba(138,27,27,0.28)] bg-brand-red text-on-accent shadow-[0_5px_12px_rgba(168,35,35,0.24),inset_0_1px_0_rgba(255,255,255,0.20)] hover:bg-brand-red-hover transition-all duration-180 active:scale-95 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        <Trash2
                          className="h-3 w-3 sm:h-[13px] sm:w-[13px]"
                          strokeWidth={2.1}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
              </div>
              <PaginationBar
                page={paymentsPage.page}
                totalItems={paymentsPage.totalCount}
                pageSize={paymentsPage.pageSize}
                onPageChange={handlePaymentsPageChange}
                itemLabel="pagos"
              />
            </div>
          )}

          {/* Footer info */}
          <div className="pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
            <span>
              También podés registrar {isReceivable ? "cobros" : "pagos"} en{" "}
              {debt.currency === "ARS" ? "USD" : "ARS"} con conversión
              {usdRate
                ? ` al ${usdRateLabel ?? "Dólar Blue"} (${formatCurrency(usdRate)})`
                : ""}
              .
            </span>
            <span className="font-mono font-bold text-foreground tabular-nums">
              Restan {formatMoney(remainingAmount, debt.currency)}
            </span>
          </div>
        </section>
      </div>

      <PersonalDebtFormModal
        key={`pd-detail-form-${formKey}`}
        open={formOpen}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        existingPersonNames={existingPersonNames}
        editingDebt={debt}
        alreadyPaidAmount={paidAmount}
        onClose={() => setFormOpen(false)}
      />

      <PersonalDebtPaymentModal
        key={`pd-detail-pay-${payKey}`}
        target={payOpen ? computed : null}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        usdRate={usdRate}
        usdRateLabel={usdRateLabel}
        onClose={() => setPayOpen(false)}
      />

      <ConfirmDialog
        open={forgiveOpen}
        title="Condonar saldo restante"
        description={`Se cerrará "${debt.title}" (${debt.person_name}) condonando ${formatMoney(remainingAmount, debt.currency)} sin registrar un pago ficticio en tus billeteras. Podrás reabrirla más adelante si hace falta.`}
        confirmLabel="Condonar saldo"
        variant="default"
        loading={isPending}
        onConfirm={handleConfirmForgive}
        onCancel={() => setForgiveOpen(false)}
      />

      <ConfirmDialog
        open={deleteDebtOpen}
        title="Eliminar deuda personal"
        description={`Se eliminará "${debt.title}" (${debt.person_name}) junto con su registro de pagos. Las transacciones ya registradas en tus billeteras quedan intactas.`}
        confirmLabel="Eliminar"
        variant="danger"
        loading={isPending}
        onConfirm={handleConfirmDeleteDebt}
        onCancel={() => setDeleteDebtOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deletingPayment)}
        title="Eliminar pago de deuda"
        description={
          deletingPayment
            ? `Se eliminará el pago de ${formatMoney(deletingPayment.paid_amount, deletingPayment.paid_currency)} del ${formatDate(deletingPayment.payment_date)}.${
                deletingPayment.transaction_id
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
