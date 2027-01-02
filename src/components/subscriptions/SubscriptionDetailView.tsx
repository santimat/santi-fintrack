"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CreditCard,
  Loader2,
  Pause,
  Pencil,
  Play,
  Trash2,
} from "lucide-react";
import {
  deleteSubscription,
  toggleSubscriptionActive,
} from "@/app/suscripciones/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHeaderBack } from "@/components/HeaderActionContext";
import { WalletIcon } from "@/components/WalletIcon";
import { PaySubscriptionModal } from "@/components/subscriptions/PaySubscriptionModal";
import { SubscriptionAvatar } from "@/components/subscriptions/ServiceIcon";
import { SubscriptionFormModal } from "@/components/subscriptions/SubscriptionFormModal";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import { GlassButton, PaginationBar } from "@/components/ui";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";
import type { TransactionsPageResult } from "@/lib/queries/transactions-page";
import {
  computeSubscriptionBillingStatus,
  computeSubscriptionTrialStatus,
  resolveSubscriptionVisual,
  type Subscription,
} from "@/lib/subscriptions";
import {
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet,
} from "@/lib/wallets";

interface SubscriptionDetailViewProps {
  subscription: Subscription;
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  initialPaymentsPage: TransactionsPageResult;
  currentMonthKey: string;
  todayIso: string;
  usdRate: number | null;
  usdRateLabel: string | null;
}

const HISTORY_PAGE_SIZE = 20;

export function SubscriptionDetailView({
  subscription,
  wallets,
  reserves,
  transactions,
  initialPaymentsPage,
  currentMonthKey,
  todayIso,
  usdRate,
  usdRateLabel,
}: SubscriptionDetailViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [editOpen, setEditOpen] = useState(false);
  const [editKey, setEditKey] = useState(0);
  const [payOpen, setPayOpen] = useState(false);
  const [payKey, setPayKey] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [paymentsPage, setPaymentsPage] =
    useState<TransactionsPageResult>(initialPaymentsPage);
  const [prevInitialPaymentsPage, setPrevInitialPaymentsPage] =
    useState(initialPaymentsPage);
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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

  useHeaderBack({ href: "/suscripciones", label: "Suscripciones" });

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const subTransactions = useMemo(
    () => transactions.filter((tx) => tx.subscription_id === subscription.id),
    [transactions, subscription.id]
  );

  async function handlePaymentsPageChange(nextPage: number) {
    if (nextPage === paymentsPage.page) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoadingPage(true);
    setPageError(null);

    try {
      const res = await fetch(
        `/api/transactions?subscriptionId=${encodeURIComponent(
          subscription.id
        )}&page=${nextPage}&pageSize=${HISTORY_PAGE_SIZE}`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        throw new Error("No se pudo cargar esa página de pagos.");
      }
      const data = (await res.json()) as TransactionsPageResult;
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

  const paidThisMonth = useMemo(
    () =>
      subTransactions.some(
        (tx) =>
          tx.type === "expense" && tx.transaction_date.startsWith(currentMonthKey)
      ),
    [subTransactions, currentMonthKey]
  );

  const currentYear = todayIso.slice(0, 4);
  const yearSummary = useMemo(() => {
    let count = 0;
    let totalInSubCurrency = 0;
    let mixedCurrencies = false;

    for (const tx of subTransactions) {
      if (tx.type !== "expense") continue;
      if (!tx.transaction_date.startsWith(currentYear)) continue;
      count += 1;
      if (tx.currency === subscription.currency) {
        totalInSubCurrency += tx.amount;
      } else {
        mixedCurrencies = true;
        if (usdRate && usdRate > 0) {
          totalInSubCurrency +=
            subscription.currency === "USD"
              ? tx.amount / usdRate
              : tx.amount * usdRate;
        }
      }
    }

    return {
      count,
      total: Math.round(totalInSubCurrency * 100) / 100,
      mixedCurrencies,
    };
  }, [subTransactions, currentYear, subscription.currency, usdRate]);

  const visual = useMemo(
    () => resolveSubscriptionVisual(subscription),
    [subscription]
  );
  const trialStatus = useMemo(
    () => computeSubscriptionTrialStatus(subscription, todayIso),
    [subscription, todayIso]
  );
  const billingStatus = useMemo(
    () =>
      computeSubscriptionBillingStatus(subscription, todayIso, paidThisMonth),
    [subscription, todayIso, paidThisMonth]
  );

  const wallet = subscription.wallet_id
    ? ledger.walletsById.get(subscription.wallet_id) ?? null
    : null;
  const reserve = subscription.reserve_id
    ? ledger.reservesById.get(subscription.reserve_id) ?? null
    : null;

  const formattedAmount =
    subscription.currency === "USD"
      ? formatUsd(subscription.amount)
      : formatCurrency(subscription.amount);

  const usdArsEquiv =
    subscription.currency === "USD" && usdRate
      ? Math.round(subscription.amount * usdRate)
      : null;

  const categoryLabel =
    visual.kind === "brand" ? visual.service.category : "Personalizado";

  const statusBadge = !subscription.active
    ? { label: "Pausada", short: "Pausada", cls: "bg-pill text-muted" }
    : subscription.is_trial
      ? {
          label: "Prueba gratis",
          short: "Prueba",
          cls: "bg-warning-soft text-warning",
        }
      : {
          label: "Activa · Mensual",
          short: "Activa",
          cls: "bg-income-soft text-income",
        };

  const nextChargeTitle = subscription.is_trial
    ? subscription.trial_ends_at
      ? formatDate(subscription.trial_ends_at)
      : "Sin fecha"
    : billingStatus.nextBillingDate
      ? formatDate(billingStatus.nextBillingDate)
      : "Sin definir";

  const nextChargeSub = (() => {
    if (!subscription.active) return "Suscripción pausada";
    if (subscription.is_trial) {
      const d = trialStatus.daysUntilEnd;
      if (d === null) return "Definí una fecha de fin";
      if (d < 0) return `Venció hace ${Math.abs(d)} días`;
      if (d === 0) return "Termina hoy";
      return `En ${d} ${d === 1 ? "día" : "días"}${
        subscription.trial_reminder_enabled
          ? ` · Alerta ${subscription.trial_reminder_days_before}d antes`
          : ""
      }`;
    }
    const d = billingStatus.daysUntilBilling;
    if (d === null) return "Cargá un día de cobro";
    const prefix =
      d === 0 ? "Se cobra hoy" : `En ${d} ${d === 1 ? "día" : "días"}`;
    return subscription.billing_reminder_enabled
      ? `${prefix} · Alerta ${subscription.billing_reminder_days_before}d antes`
      : prefix;
  })();

  const formattedYearTotal =
    subscription.currency === "USD"
      ? formatUsd(yearSummary.total)
      : formatCurrency(yearSummary.total);

  function handleToggleActive() {
    setActionError(null);
    startTransition(async () => {
      const res = await toggleSubscriptionActive(
        subscription.id,
        !subscription.active
      );
      if (res.error) setActionError(res.error);
    });
  }

  function handleDelete() {
    setActionError(null);
    startTransition(async () => {
      const res = await deleteSubscription(subscription.id);
      if (res.error) {
        setActionError(res.error);
        setDeleteOpen(false);
      } else {
        router.push("/suscripciones");
      }
    });
  }

  function openEdit() {
    setEditKey((k) => k + 1);
    setEditOpen(true);
  }

  function openPay() {
    setPayKey((k) => k + 1);
    setPayOpen(true);
  }

  return (
    <div className="space-y-3.5 sm:space-y-[18px]">
      {actionError ? (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs font-medium text-brand-red"
        >
          {actionError}
        </div>
      ) : null}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
            <SubscriptionAvatar subscription={subscription} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[20px] sm:text-[24px] font-bold tracking-[-0.025em] sm:tracking-[-0.03em] leading-[1.15] text-foreground truncate">
                  {subscription.name}
                </h1>
                <span
                  className={`px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold shrink-0 ${statusBadge.cls}`}
                >
                  <span className="sm:hidden">{statusBadge.short}</span>
                  <span className="hidden sm:inline">{statusBadge.label}</span>
                </span>
              </div>
              <p className="mt-0.5 text-[12px] sm:text-[13px] text-muted truncate">
                {categoryLabel}
                {subscription.billing_day
                  ? ` · Facturación en ${subscription.currency} cada día ${subscription.billing_day}`
                  : subscription.is_trial
                    ? ` · Prueba gratis`
                    : ` · ${subscription.currency}`}
              </p>
            </div>
          </div>

          {/* Mobile Edit/Delete */}
          <div className="flex sm:hidden items-center gap-1.5 shrink-0">
            <GlassButton
              tone="glass"
              size="sm"
              onClick={openEdit}
              icon={<Pencil className="h-[13px] w-[13px]" />}
              label="Editar"
            />
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="Eliminar suscripción"
              className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-[rgba(138,27,27,0.28)] bg-brand-red text-on-accent shadow-[0_6px_14px_rgba(168,35,35,0.26),inset_0_1px_0_rgba(255,255,255,0.22)] cursor-pointer active:scale-95 transition-transform"
            >
              <Trash2 className="h-[14px] w-[14px]" strokeWidth={2.1} />
            </button>
          </div>
        </div>

        {/* Desktop Actions */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <GlassButton
            tone="glass"
            size="sm"
            loading={isPending}
            onClick={handleToggleActive}
            icon={
              subscription.active ? (
                <Pause className="h-[13px] w-[13px]" />
              ) : (
                <Play className="h-[13px] w-[13px]" />
              )
            }
            label={subscription.active ? "Pausar" : "Reactivar"}
          />
          <GlassButton
            tone="glass"
            size="sm"
            onClick={openEdit}
            icon={<Pencil className="h-[13px] w-[13px]" />}
            label="Editar"
          />
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            aria-label="Eliminar suscripción"
            title="Eliminar suscripción"
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-[rgba(138,27,27,0.28)] bg-brand-red text-on-accent shadow-[0_6px_14px_rgba(168,35,35,0.26),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-brand-red-hover hover:-translate-y-px active:scale-95 transition-all cursor-pointer"
          >
            <Trash2 className="h-[14px] w-[14px]" strokeWidth={2.1} />
          </button>
          {subscription.active && !subscription.is_trial ? (
            <GlassButton
              tone="primary"
              size="sm"
              onClick={openPay}
              icon={<Check className="h-[13px] w-[13px]" strokeWidth={2.4} />}
              label="Registrar pago"
            />
          ) : null}
        </div>
      </div>

      {/* Hero KPI Card */}
      <section className="rounded-[var(--radius-lg)] bg-glass backdrop-blur-[26px] backdrop-saturate-[175%] border border-glass-border shadow-[var(--glass-shadow-md),inset_0_1.5px_0_var(--glass-inset)] overflow-hidden">
        {/* Desktop 3-col wells (Doop bjQE1zBbAj) */}
        <div className="hidden sm:grid sm:grid-cols-3 gap-3 p-[18px]">
          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 p-4 shadow-[inset_0_1px_0_var(--glass-inset)] min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Importe mensual
            </span>
            <p className="mt-1.5 font-mono text-[30px] lg:text-[32px] font-bold tracking-[-0.04em] leading-none tabular-nums text-foreground truncate">
              {formattedAmount}
            </p>
            <p className="mt-1.5 text-[12px] text-muted truncate">
              {usdArsEquiv !== null ? (
                <>
                  ≈{" "}
                  <strong className="font-mono text-foreground">
                    {formatCurrency(usdArsEquiv)}
                  </strong>
                  {usdRateLabel && usdRate
                    ? ` al ${usdRateLabel} (${formatCurrency(usdRate)})`
                    : ""}
                </>
              ) : subscription.is_trial ? (
                "Se cobrará al finalizar la prueba"
              ) : (
                `Facturación en ${subscription.currency}`
              )}
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 p-4 shadow-[inset_0_1px_0_var(--glass-inset)] min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              {subscription.is_trial ? "Fin de prueba" : "Próximo cobro"}
            </span>
            <p className="mt-1.5 text-[22px] font-bold tracking-[-0.02em] leading-tight text-foreground truncate">
              {nextChargeTitle}
            </p>
            <p
              className={`mt-1.5 text-[12px] font-semibold truncate ${
                subscription.is_trial ? "text-warning" : "text-income"
              }`}
            >
              {nextChargeSub}
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 p-4 shadow-[inset_0_1px_0_var(--glass-inset)] min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Acumulado {currentYear}
            </span>
            <p className="mt-1.5 font-mono text-[26px] font-bold leading-none tabular-nums text-foreground truncate">
              {formattedYearTotal}
            </p>
            <p className="mt-1.5 text-[12px] text-muted">
              {yearSummary.count}{" "}
              {yearSummary.count === 1 ? "pago registrado" : "pagos registrados"}
              {yearSummary.mixedCurrencies ? " (conv. aprox.)" : ""}
            </p>
          </div>
        </div>

        {/* Mobile Hero (Doop vGsbBdr6t0) */}
        <div className="sm:hidden p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
                Importe mensual
              </span>
              <p className="mt-1 font-mono text-[28px] font-bold tracking-[-0.04em] leading-none tabular-nums text-foreground truncate">
                {formattedAmount}
              </p>
              {usdArsEquiv !== null ? (
                <p className="mt-1 text-[11px] text-muted font-mono">
                  ≈ {formatCurrency(usdArsEquiv)}
                  {usdRateLabel
                    ? ` ${usdRateLabel.replace("Dólar ", "")}`
                    : ""}
                </p>
              ) : null}
            </div>

            <div className="text-right shrink-0">
              <span className="block text-[10px] font-bold uppercase tracking-[0.05em] text-muted">
                {subscription.is_trial ? "Fin prueba" : "Próx. cobro"}
              </span>
              <p className="mt-1 text-[13px] font-bold text-foreground">
                {nextChargeTitle}
              </p>
              <p
                className={`text-[11px] font-semibold ${
                  subscription.is_trial ? "text-warning" : "text-income"
                }`}
              >
                {subscription.is_trial && trialStatus.daysUntilEnd !== null
                  ? trialStatus.daysUntilEnd < 0
                    ? "Vencida"
                    : trialStatus.daysUntilEnd === 0
                      ? "Hoy"
                      : `En ${trialStatus.daysUntilEnd}d`
                  : billingStatus.daysUntilBilling !== null
                    ? billingStatus.daysUntilBilling === 0
                      ? "Hoy"
                      : `En ${billingStatus.daysUntilBilling}d`
                    : "—"}
              </p>
            </div>
          </div>

          <div
            className={`grid gap-2 ${
              subscription.active && !subscription.is_trial
                ? "grid-cols-[1.35fr_1fr]"
                : "grid-cols-1"
            }`}
          >
            {subscription.active && !subscription.is_trial ? (
              <GlassButton
                tone="primary"
                size="md"
                onClick={openPay}
                icon={<Check className="h-3.5 w-3.5" strokeWidth={2.4} />}
                label="Registrar pago"
                className="h-[42px] text-[13px]"
              />
            ) : null}
            <GlassButton
              tone="glass"
              size="md"
              loading={isPending}
              onClick={handleToggleActive}
              label={subscription.active ? "Pausar" : "Reactivar"}
              className="h-[42px] text-[13px]"
            />
          </div>
        </div>
      </section>

      {/* 2-Column Configuration + Payment History */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.6fr] gap-3.5 sm:gap-4 items-stretch">
        {/* Configuración de cobro */}
        <section className="lg:self-start rounded-[var(--radius-lg)] bg-glass backdrop-blur-[22px] backdrop-saturate-[165%] border border-glass-border shadow-[var(--glass-shadow-md),inset_0_1.5px_0_var(--glass-inset)] p-3.5 sm:p-4 space-y-2 sm:space-y-2.5">
          <h2 className="text-[14px] sm:text-[15px] font-bold text-foreground px-0.5">
            Configuración de cobro
          </h2>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-glass-strong border border-border/75">
            <span className="text-[12px] text-muted">Billetera habitual</span>
            <span className="inline-flex items-center gap-2 text-[12px] sm:text-[13px] font-semibold text-foreground min-w-0">
              {wallet ? (
                <>
                  <span
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] overflow-hidden text-[#FFFBF7]"
                    style={{ backgroundColor: wallet.color }}
                  >
                    <WalletIcon kind={wallet.kind} name={wallet.name} className="h-3 w-3" />
                  </span>
                  <span className="truncate">{wallet.name}</span>
                </>
              ) : (
                <span className="text-muted font-medium">Sin asignar</span>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-glass-strong border border-border/75">
            <span className="text-[12px] text-muted">Bolsillo / Reserva</span>
            <span className="inline-flex items-center gap-1.5 text-[12px] sm:text-[13px] font-semibold text-foreground min-w-0">
              {reserve ? (
                <>
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: reserve.color }}
                  />
                  <span className="truncate">{reserve.name}</span>
                </>
              ) : (
                <span>Saldo libre</span>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-glass-strong border border-border/75">
            <span className="text-[12px] text-muted">
              {subscription.is_trial ? "Período de prueba" : "Día de facturación"}
            </span>
            <span className="font-mono text-[12px] sm:text-[13px] font-bold text-foreground">
              {subscription.is_trial && subscription.trial_ends_at
                ? `Hasta ${formatDate(subscription.trial_ends_at)}`
                : subscription.billing_day
                  ? `Día ${subscription.billing_day} de cada mes`
                  : "Sin definir"}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-glass-strong border border-border/75">
            <span className="text-[12px] text-muted">Recordatorio push</span>
            {subscription.is_trial ? (
              subscription.trial_reminder_enabled ? (
                <span className="px-2 py-0.5 rounded-full bg-warning-soft text-warning text-[10px] sm:text-[11px] font-bold">
                  {subscription.trial_reminder_days_before === 0
                    ? "El mismo día"
                    : `${subscription.trial_reminder_days_before} ${
                        subscription.trial_reminder_days_before === 1
                          ? "día"
                          : "días"
                      } antes`}
                </span>
              ) : (
                <span className="text-[12px] font-medium text-muted">
                  Desactivado
                </span>
              )
            ) : subscription.billing_reminder_enabled ? (
              <span className="px-2 py-0.5 rounded-full bg-income-soft text-income text-[10px] sm:text-[11px] font-bold">
                {subscription.billing_reminder_days_before === 0
                  ? "El mismo día"
                  : `${subscription.billing_reminder_days_before} ${
                      subscription.billing_reminder_days_before === 1
                        ? "día"
                        : "días"
                    } antes`}
              </span>
            ) : (
              <span className="text-[12px] font-medium text-muted">
                Desactivado
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-glass-strong border border-border/75">
            <span className="text-[12px] text-muted">Categoría</span>
            <span className="text-[12px] sm:text-[13px] font-semibold text-foreground">
              {categoryLabel}
            </span>
          </div>

          <div className="flex sm:hidden items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-glass-strong border border-border/75">
            <span className="text-[12px] text-muted">
              Acumulado {currentYear}
            </span>
            <span className="font-mono text-[12px] font-bold text-foreground tabular-nums">
              {formattedYearTotal} ({yearSummary.count}{" "}
              {yearSummary.count === 1 ? "pago" : "pagos"})
            </span>
          </div>

          {subscription.note ? (
            <div className="px-3 py-2.5 rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 text-[12px] text-muted leading-relaxed">
              <strong className="text-foreground">Nota:</strong>{" "}
              {subscription.note}
            </div>
          ) : null}
        </section>

        {/* Historial de pagos */}
        <section className="flex flex-col rounded-[var(--radius-lg)] bg-glass backdrop-blur-[22px] backdrop-saturate-[165%] border border-glass-border shadow-[var(--glass-shadow-md),inset_0_1.5px_0_var(--glass-inset)] overflow-hidden">
          <div className="shrink-0 flex items-center justify-between gap-2 px-4 pt-4 pb-2.5">
            <h2 className="inline-flex items-center gap-2 text-[14px] sm:text-[15px] font-bold text-foreground">
              <span>Historial de pagos ({paymentsPage.totalCount})</span>
              {isLoadingPage ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-muted"
                  aria-label="Cargando pagos"
                />
              ) : null}
            </h2>
            <span className="text-[11px] sm:text-[12px] text-muted">
              Registros en el ledger
            </span>
          </div>

          {pageError ? (
            <div
              role="alert"
              className="mx-4 mb-2.5 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3 py-2 text-xs font-medium text-brand-red"
            >
              {pageError}
            </div>
          ) : null}

          {paymentsPage.totalCount === 0 && !isLoadingPage ? (
            <div className="flex-1 flex flex-col items-center justify-center px-5 py-10 text-center border-t border-border/60">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-pill text-muted">
                <CreditCard className="h-5 w-5" />
              </div>
              <p className="mt-3 text-[13px] font-semibold text-foreground">
                Todavía no registraste pagos
              </p>
              <p className="mt-1 text-[12px] text-muted max-w-xs mx-auto">
                Cuando se debite {subscription.name}, registralo para descontarlo
                de tu saldo y ver el historial acá.
              </p>
              {subscription.active && !subscription.is_trial ? (
                <GlassButton
                  tone="primary"
                  size="sm"
                  onClick={openPay}
                  icon={<Check className="h-3.5 w-3.5" strokeWidth={2.4} />}
                  label="Registrar primer pago"
                  className="mt-4"
                />
              ) : null}
            </div>
          ) : (
            <>
              <div
                className={`divide-y divide-border/60 border-t border-border/60 transition-opacity ${
                  isLoadingPage ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                {paymentsPage.items.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    walletsById={ledger.walletsById}
                    reservesById={ledger.reservesById}
                  />
                ))}
              </div>
              {paymentsPage.totalCount > HISTORY_PAGE_SIZE ? (
                <div className="border-t border-border/60 p-3">
                  <PaginationBar
                    page={paymentsPage.page}
                    totalItems={paymentsPage.totalCount}
                    pageSize={paymentsPage.pageSize}
                    onPageChange={handlePaymentsPageChange}
                    itemLabel="pagos"
                  />
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      <SubscriptionFormModal
        key={editKey}
        open={editOpen}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        transactions={transactions}
        currentMonthKey={currentMonthKey}
        editingSubscription={subscription}
        onClose={() => setEditOpen(false)}
      />

      <PaySubscriptionModal
        key={`detail-pay-${payKey}`}
        subscription={payOpen ? subscription : null}
        ledger={ledger}
        reserves={reserves}
        usdRate={usdRate}
        usdRateLabel={usdRateLabel}
        onClose={() => setPayOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={`Eliminar "${subscription.name}"`}
        description="Se eliminará esta suscripción. Los pagos ya registrados en tu historial de transacciones se conservarán."
        confirmLabel="Eliminar"
        loading={isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
