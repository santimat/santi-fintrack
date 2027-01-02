"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronRight,
  Play,
  Plus,
  Repeat,
} from "lucide-react";
import { toggleSubscriptionActive } from "@/app/suscripciones/actions";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { PaySubscriptionModal } from "@/components/subscriptions/PaySubscriptionModal";
import { SubscriptionAvatar } from "@/components/subscriptions/ServiceIcon";
import { SubscriptionFormModal } from "@/components/subscriptions/SubscriptionFormModal";
import { GlassButton, SegmentedControl } from "@/components/ui";
import { formatCurrency, formatUsd } from "@/lib/format";
import {
  computeSubscriptionBillingStatus,
  computeSubscriptionTrialStatus,
  formatShortDayMonth,
  getMonthShortEs,
  summarizeSubscriptions,
  type Subscription,
} from "@/lib/subscriptions";
import {
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet,
} from "@/lib/wallets";

type SubscriptionFilter = "all" | "active" | "trial" | "paused";

interface SubscriptionsViewProps {
  subscriptions: Subscription[];
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  currentMonthKey: string;
  todayIso: string;
  usdRate: number | null;
  usdRateLabel: string | null;
}

export function SubscriptionsView({
  subscriptions,
  wallets,
  reserves,
  transactions,
  currentMonthKey,
  todayIso,
  usdRate,
  usdRateLabel,
}: SubscriptionsViewProps) {
  const [isPending, startTransition] = useTransition();
  const [filter, setFilter] = useState<SubscriptionFilter>("all");

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);

  const [payingSub, setPayingSub] = useState<Subscription | null>(null);
  const [payKey, setPayKey] = useState(0);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const summary = useMemo(
    () => summarizeSubscriptions(subscriptions, usdRate, todayIso),
    [subscriptions, usdRate, todayIso]
  );

  const monthShort = useMemo(
    () => getMonthShortEs(currentMonthKey),
    [currentMonthKey]
  );

  const paidThisMonthIds = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      if (
        tx.type === "expense" &&
        tx.subscription_id &&
        tx.transaction_date.startsWith(currentMonthKey)
      ) {
        set.add(tx.subscription_id);
      }
    }
    return set;
  }, [transactions, currentMonthKey]);

  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.active),
    [subscriptions]
  );
  const trialSubs = useMemo(
    () => subscriptions.filter((s) => s.active && s.is_trial),
    [subscriptions]
  );
  const pausedSubs = useMemo(
    () => subscriptions.filter((s) => !s.active),
    [subscriptions]
  );
  const activePaidSubs = useMemo(
    () => activeSubs.filter((s) => !s.is_trial),
    [activeSubs]
  );

  const paidActiveCount = useMemo(
    () => activePaidSubs.filter((s) => paidThisMonthIds.has(s.id)).length,
    [activePaidSubs, paidThisMonthIds]
  );

  const firstPendingSub = useMemo(
    () => activePaidSubs.find((s) => !paidThisMonthIds.has(s.id)) ?? null,
    [activePaidSubs, paidThisMonthIds]
  );

  const urgentTrial = useMemo(() => {
    let best: { sub: Subscription; daysUntilEnd: number } | null = null;
    for (const sub of trialSubs) {
      const st = computeSubscriptionTrialStatus(sub, todayIso);
      if (st.isWithinAlertWindow && st.daysUntilEnd !== null) {
        if (!best || st.daysUntilEnd < best.daysUntilEnd) {
          best = { sub, daysUntilEnd: st.daysUntilEnd };
        }
      }
    }
    return best;
  }, [trialSubs, todayIso]);

  const nextUpcoming = useMemo(() => {
    if (urgentTrial) {
      const d = urgentTrial.daysUntilEnd;
      const dateStr = urgentTrial.sub.trial_ends_at
        ? formatShortDayMonth(urgentTrial.sub.trial_ends_at)
        : null;
      return {
        name: urgentTrial.sub.name,
        short:
          d < 0
            ? `${urgentTrial.sub.name} (vencida)`
            : d === 0
              ? `${urgentTrial.sub.name} (hoy)`
              : `${urgentTrial.sub.name} (${d}d)`,
        detail:
          d < 0
            ? `Prueba venció hace ${Math.abs(d)}d${dateStr ? ` (${dateStr})` : ""}`
            : d === 0
              ? "Prueba termina hoy"
              : `Prueba termina en ${d} ${d === 1 ? "día" : "días"}${dateStr ? ` (${dateStr})` : ""}`,
        tone: "warning" as const,
      };
    }

    let soonest: {
      sub: Subscription;
      days: number;
      date: string;
    } | null = null;

    for (const sub of activePaidSubs) {
      const st = computeSubscriptionBillingStatus(
        sub,
        todayIso,
        paidThisMonthIds.has(sub.id)
      );
      if (st.daysUntilBilling !== null && st.nextBillingDate) {
        if (!soonest || st.daysUntilBilling < soonest.days) {
          soonest = {
            sub,
            days: st.daysUntilBilling,
            date: st.nextBillingDate,
          };
        }
      }
    }

    if (soonest) {
      const dateStr = formatShortDayMonth(soonest.date);
      return {
        name: soonest.sub.name,
        short:
          soonest.days === 0
            ? `${soonest.sub.name} (hoy)`
            : `${soonest.sub.name} (${soonest.days}d)`,
        detail:
          soonest.days === 0
            ? `Se cobra hoy (${dateStr})`
            : `En ${soonest.days} ${soonest.days === 1 ? "día" : "días"} (${dateStr})`,
        tone: "neutral" as const,
      };
    }

    return null;
  }, [urgentTrial, activePaidSubs, todayIso, paidThisMonthIds]);

  const filteredActive = useMemo(() => {
    if (filter === "paused") return [];
    if (filter === "trial") return trialSubs;
    return activeSubs;
  }, [filter, activeSubs, trialSubs]);

  const filteredPaused = useMemo(() => {
    if (filter === "active" || filter === "trial") return [];
    return pausedSubs;
  }, [filter, pausedSubs]);

  function openNewSub() {
    setEditingSub(null);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openPayModal(sub: Subscription) {
    setPayingSub(sub);
    setPayKey((k) => k + 1);
  }

  useHeaderAction({
    label: "Nueva suscripción",
    onClick: openNewSub,
  });

  function renderSubCard(sub: Subscription) {
    const paidThisMonth = paidThisMonthIds.has(sub.id);
    const trialStatus = computeSubscriptionTrialStatus(sub, todayIso);
    const billingStatus = computeSubscriptionBillingStatus(
      sub,
      todayIso,
      paidThisMonth
    );
    const wallet = sub.wallet_id ? ledger.walletsById.get(sub.wallet_id) : null;
    const reserve = sub.reserve_id ? ledger.reservesById.get(sub.reserve_id) : null;
    const isTrialAlert = sub.active && sub.is_trial && trialStatus.isWithinAlertWindow;
    const isPendingThisMonth = sub.active && !sub.is_trial && !paidThisMonth;

    const amountLabel =
      sub.currency === "USD"
        ? formatUsd(sub.amount)
        : formatCurrency(sub.amount);
    const usdArsEquiv =
      sub.currency === "USD" && usdRate
        ? Math.round(sub.amount * usdRate)
        : null;

    const dayChipLabel = (() => {
      if (sub.is_trial && sub.trial_ends_at) {
        return `Termina el ${formatShortDayMonth(sub.trial_ends_at)}`;
      }
      if (!sub.billing_day) return null;
      if (billingStatus.isOverdueThisMonth) {
        return `Día ${sub.billing_day} · venció hace ${billingStatus.daysOverdueThisMonth}d`;
      }
      if (billingStatus.nextBillingDate) {
        return `Día ${sub.billing_day} · próx. ${formatShortDayMonth(billingStatus.nextBillingDate)}`;
      }
      return `Día ${sub.billing_day}`;
    })();

    const trialBadgeLabel = (() => {
      if (!sub.is_trial) return null;
      const d = trialStatus.daysUntilEnd;
      if (d === null) return "Prueba gratis";
      if (d < 0) return `Prueba vencida`;
      if (d === 0) return "Prueba · hoy";
      return `Prueba gratis · ${d}d`;
    })();

    const rateSuffix = usdRateLabel
      ? ` al ${usdRateLabel.replace("Dólar ", "")}`
      : "";

    return (
      <article
        key={sub.id}
        className={`rounded-[var(--radius-lg)] bg-glass backdrop-blur-[22px] backdrop-saturate-[165%] border shadow-[var(--glass-shadow-md),inset_0_1.5px_0_var(--glass-inset)] transition-[transform,translate,scale,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-glass-strong ${
          isTrialAlert
            ? "border-[rgba(184,110,20,0.34)]"
            : "border-glass-border"
        } ${!sub.active ? "opacity-75" : ""}`}
      >
        {/* Desktop Card Layout (Doop oR8OA7krA_) */}
        <div className="hidden sm:flex items-center justify-between gap-4 px-[18px] py-4">
          <Link
            href={`/suscripciones/${sub.id}`}
            className="flex items-center gap-3.5 min-w-0 flex-1 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red rounded-xl"
          >
            <SubscriptionAvatar subscription={sub} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[15px] font-bold text-foreground truncate group-hover:underline decoration-foreground/30 underline-offset-2">
                  {sub.name}
                </span>

                {!sub.active ? (
                  <span className="px-2 py-0.5 rounded-full bg-pill text-muted text-[10px] font-bold">
                    Pausada
                  </span>
                ) : sub.is_trial ? (
                  <span className="px-2 py-0.5 rounded-full bg-warning-soft text-warning text-[10px] font-bold">
                    {trialBadgeLabel}
                  </span>
                ) : paidThisMonth ? (
                  <span className="px-2 py-0.5 rounded-full bg-income-soft text-income text-[10px] font-bold">
                    Pagada en {monthShort}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-brand-red-soft text-brand-red text-[10px] font-bold">
                    Pendiente {monthShort}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                {dayChipLabel ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      isTrialAlert
                        ? "bg-warning-soft text-warning"
                        : "bg-pill text-muted"
                    }`}
                  >
                    {dayChipLabel}
                  </span>
                ) : null}

                {sub.is_trial && sub.amount > 0 ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-pill text-muted text-[11px] font-semibold">
                    Luego {amountLabel}/mes
                  </span>
                ) : null}

                {wallet ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-pill text-muted text-[11px] font-semibold">
                    {wallet.name}
                  </span>
                ) : null}

                {reserve ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-pill text-muted text-[11px] font-semibold">
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: reserve.color }}
                    />
                    {reserve.name}
                  </span>
                ) : null}

                {sub.active &&
                ((sub.is_trial && sub.trial_reminder_enabled) ||
                  (!sub.is_trial && sub.billing_reminder_enabled)) ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-pill text-muted text-[11px] font-semibold">
                    {sub.is_trial
                      ? "Alerta activa"
                      : `Recordatorio ${sub.billing_reminder_days_before}d`}
                  </span>
                ) : null}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-3.5 shrink-0">
            <div className="text-right tabular-nums">
              {sub.is_trial ? (
                <>
                  <p className="font-mono text-[16px] font-bold text-warning">
                    $0
                  </p>
                  <p className="text-[11px] text-muted">En prueba</p>
                </>
              ) : (
                <>
                  <p className="font-mono text-[16px] font-bold text-foreground">
                    {amountLabel}
                  </p>
                  <p className="font-mono text-[11px] text-muted">
                    {usdArsEquiv !== null
                      ? `≈ ${formatCurrency(usdArsEquiv)} / mes`
                      : `${sub.currency} / mes`}
                  </p>
                </>
              )}
            </div>

            {sub.active && !sub.is_trial ? (
              <button
                type="button"
                onClick={() => openPayModal(sub)}
                className={`h-[34px] px-[13px] rounded-full text-[12px] font-semibold whitespace-nowrap transition-all cursor-pointer active:scale-[0.97] hover:-translate-y-px ${
                  isPendingThisMonth
                    ? "bg-brand-red text-on-accent shadow-[0_6px_14px_rgba(168,35,35,0.26)] hover:bg-brand-red-hover"
                    : "bg-foreground text-background shadow-[0_2px_8px_rgba(74,62,54,0.10)] hover:bg-ink-soft"
                }`}
              >
                Registrar pago
              </button>
            ) : sub.active && sub.is_trial ? (
              <Link
                href={`/suscripciones/${sub.id}`}
                className="inline-flex items-center justify-center h-[34px] px-[13px] rounded-full bg-glass-strong border border-glass-border text-[12px] font-semibold text-foreground shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] hover:bg-surface transition-all"
              >
                Ver detalle
              </Link>
            ) : (
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    await toggleSubscriptionActive(sub.id, true);
                  })
                }
                className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-full bg-glass-strong border border-border text-[12px] font-semibold text-foreground hover:bg-surface transition-all cursor-pointer disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Reactivar</span>
              </button>
            )}

            {!sub.is_trial ? (
              <Link
                href={`/suscripciones/${sub.id}`}
                aria-label={`Ver detalle de ${sub.name}`}
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border border-border bg-glass-strong text-muted hover:text-foreground hover:bg-surface transition-colors"
              >
                <ChevronRight className="h-[15px] w-[15px]" strokeWidth={2.2} />
              </Link>
            ) : null}
          </div>
        </div>

        {/* Mobile Card Layout (Doop _Fmtf4I0rq) */}
        <div className="sm:hidden p-3.5 space-y-2.5">
          <Link
            href={`/suscripciones/${sub.id}`}
            className="flex items-center justify-between gap-2.5 min-w-0"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <SubscriptionAvatar subscription={sub} size="md" />
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-foreground truncate">
                  {sub.name}
                </p>
                <p
                  className={`text-[11px] truncate ${
                    sub.is_trial && sub.active
                      ? "text-warning font-semibold"
                      : "text-muted"
                  }`}
                >
                  {sub.is_trial && sub.trial_ends_at
                    ? `Prueba gratis · termina ${formatShortDayMonth(sub.trial_ends_at)}`
                    : [
                        sub.billing_day ? `Día ${sub.billing_day}` : null,
                        wallet?.name ?? null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Sin fecha de cobro"}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0 tabular-nums">
              {sub.is_trial ? (
                <>
                  <p className="font-mono text-[14px] font-bold text-warning">
                    $0
                  </p>
                  <p className="text-[10px] text-muted">
                    Luego {amountLabel}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-mono text-[14px] font-bold text-foreground">
                    {amountLabel}
                  </p>
                  {!sub.active ? (
                    <p className="text-[10px] font-semibold text-muted">
                      Pausada
                    </p>
                  ) : paidThisMonth ? (
                    <p className="font-mono text-[10px] text-income font-semibold">
                      {usdArsEquiv !== null
                        ? `≈ ${formatCurrency(usdArsEquiv)}`
                        : `Pagada en ${monthShort}`}
                    </p>
                  ) : (
                    <p className="text-[10px] font-semibold text-brand-red">
                      Pendiente {monthShort}
                    </p>
                  )}
                </>
              )}
            </div>
          </Link>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/75">
            {!sub.active ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    await toggleSubscriptionActive(sub.id, true);
                  })
                }
                className="h-[30px] px-3 rounded-full bg-pill text-foreground text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                <span>Reactivar</span>
              </button>
            ) : sub.is_trial ? (
              <span className="px-2 py-0.5 rounded-full bg-warning-soft text-warning text-[10px] font-bold">
                {trialBadgeLabel}
              </span>
            ) : isPendingThisMonth ? (
              <button
                type="button"
                onClick={() => openPayModal(sub)}
                className="h-[30px] px-3 rounded-full bg-brand-red text-on-accent text-[11px] font-semibold shadow-[0_4px_10px_rgba(168,35,35,0.22)] cursor-pointer active:scale-[0.97]"
              >
                Registrar pago
              </button>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-income-soft text-income text-[10px] font-bold">
                Pagada en {monthShort}
              </span>
            )}

            <Link
              href={`/suscripciones/${sub.id}`}
              className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                isPendingThisMonth ? "text-muted" : "text-foreground"
              }`}
            >
              <span>Ver detalle</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {usdArsEquiv !== null && !sub.is_trial && isPendingThisMonth ? (
            <p className="sr-only">Equivale a {formatCurrency(usdArsEquiv)}{rateSuffix}</p>
          ) : null}
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-3.5 sm:space-y-[18px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[20px] min-[960px]:text-[26px] font-bold tracking-[-0.025em] min-[960px]:tracking-[-0.03em] leading-[1.15] text-foreground truncate">
            Suscripciones
          </h1>
          <p className="mt-0.5 min-[960px]:hidden text-[11px] text-muted truncate">
            {summary.activeCount} {summary.activeCount === 1 ? "activa" : "activas"}
            {summary.trialCount > 0
              ? ` · ${summary.trialCount} ${summary.trialCount === 1 ? "prueba gratis" : "pruebas gratis"}`
              : pausedSubs.length > 0
                ? ` · ${pausedSubs.length} pausadas`
                : ""}
          </p>
          <p className="mt-1 hidden min-[960px]:block text-[13px] text-muted">
            Controlá tus servicios recurrentes, pruebas gratis y alertas de renovación.
          </p>
        </div>

        {/* Mobile New Button (desktop uses AppShell sticky action bar) */}
        <GlassButton
          tone="primary"
          size="sm"
          onClick={openNewSub}
          icon={<Plus className="h-[13px] w-[13px]" strokeWidth={2.5} />}
          label="Nueva"
          className="min-[960px]:hidden shrink-0"
        />
      </div>

      {/* Hero KPI Strip */}
      <section className="rounded-[var(--radius-lg)] bg-glass backdrop-blur-[26px] backdrop-saturate-[175%] border border-glass-border shadow-[var(--glass-shadow-md),inset_0_1.5px_0_var(--glass-inset)] overflow-hidden">
        {/* Desktop 4-col wells (Doop oR8OA7krA_) */}
        <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] gap-3 p-[18px]">
          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 px-4 py-3.5 shadow-[inset_0_1px_0_var(--glass-inset)] min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Total mensual estimado
            </span>
            <p className="mt-1.5 font-mono text-[28px] lg:text-[30px] font-bold tracking-[-0.04em] leading-none tabular-nums text-foreground truncate">
              {formatCurrency(summary.totalEstimatedArs)}
            </p>
            <p className="mt-1.5 text-[11px] text-muted truncate">
              {summary.usdSum > 0 ? (
                <>
                  {formatCurrency(summary.arsSum)} ARS +{" "}
                  <strong className="font-mono text-income">
                    {formatUsd(summary.usdSum)}
                  </strong>
                  {usdRateLabel && usdRate
                    ? ` al ${usdRateLabel.replace("Dólar ", "")} (${formatCurrency(usdRate)})`
                    : ""}
                </>
              ) : (
                "En servicios activos"
              )}
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 px-4 py-3.5 shadow-[inset_0_1px_0_var(--glass-inset)] min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Activas
            </span>
            <p className="mt-1.5 font-mono text-[26px] font-bold leading-none tabular-nums text-foreground">
              {summary.activeCount}
            </p>
            <p className="mt-1.5 text-[11px] text-muted truncate">
              {activePaidSubs.length}{" "}
              {activePaidSubs.length === 1 ? "paga" : "pagas"}
              {summary.trialCount > 0 ? (
                <>
                  {" · "}
                  <strong className="text-warning">
                    {summary.trialCount}{" "}
                    {summary.trialCount === 1 ? "prueba gratis" : "pruebas"}
                  </strong>
                </>
              ) : pausedSubs.length > 0 ? (
                ` · ${pausedSubs.length} pausadas`
              ) : null}
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 px-4 py-3.5 shadow-[inset_0_1px_0_var(--glass-inset)] min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Pagadas en {monthShort}
            </span>
            <p className="mt-1.5 font-mono text-[26px] font-bold leading-none tabular-nums text-income">
              {paidActiveCount} / {activePaidSubs.length}
            </p>
            <p className="mt-1.5 text-[11px] text-muted truncate">
              {firstPendingSub
                ? `Resta ${firstPendingSub.name} (${
                    firstPendingSub.currency === "USD"
                      ? formatUsd(firstPendingSub.amount)
                      : formatCurrency(firstPendingSub.amount)
                  })`
                : activePaidSubs.length > 0
                  ? "Todo al día este mes"
                  : "Sin pagos mensuales"}
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 px-4 py-3.5 shadow-[inset_0_1px_0_var(--glass-inset)] min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Próximo vencimiento
            </span>
            {nextUpcoming ? (
              <>
                <p
                  className={`mt-1.5 text-[18px] font-bold leading-tight truncate ${
                    nextUpcoming.tone === "warning"
                      ? "text-warning"
                      : "text-foreground"
                  }`}
                >
                  {nextUpcoming.name}
                </p>
                <p className="mt-1.5 text-[11px] text-muted truncate">
                  {nextUpcoming.detail}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-[18px] font-bold leading-tight text-muted">
                  Sin fechas
                </p>
                <p className="mt-1.5 text-[11px] text-muted">
                  Cargá un día de cobro
                </p>
              </>
            )}
          </div>
        </div>

        {/* Mobile Hero (Doop _Fmtf4I0rq) */}
        <div className="sm:hidden p-4 space-y-3">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Total mensual estimado
            </span>
            <p className="mt-1 font-mono text-[30px] font-bold tracking-[-0.04em] leading-none tabular-nums text-foreground">
              {formatCurrency(summary.totalEstimatedArs)}
            </p>
            <p className="mt-1 text-[11px] text-muted truncate">
              {summary.usdSum > 0 ? (
                <>
                  {formatCurrency(summary.arsSum)} ARS +{" "}
                  <strong className="font-mono text-income">
                    {formatUsd(summary.usdSum)}
                  </strong>
                  {usdRateLabel
                    ? ` al ${usdRateLabel.replace("Dólar ", "")}`
                    : ""}
                </>
              ) : (
                "En servicios activos"
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 pt-2.5 border-t border-border/80">
            <div className="flex items-center justify-between gap-3 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted">
                Pagadas en {monthShort}
              </span>
              <p className="font-mono text-[17px] font-bold tabular-nums text-income text-right whitespace-nowrap shrink-0">
                {paidActiveCount} / {activePaidSubs.length}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 min-w-0 pt-2 border-t border-border/80">
              <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted shrink-0">
                Próximo cobro
              </span>
              <p
                className={`text-[13px] font-bold text-right truncate ${
                  nextUpcoming?.tone === "warning"
                    ? "text-warning"
                    : "text-foreground"
                }`}
              >
                {nextUpcoming ? nextUpcoming.short : "Sin fechas"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Trial Alert Banner */}
      {urgentTrial ? (
        <Link
          href={`/suscripciones/${urgentTrial.sub.id}`}
          className="flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5 sm:py-3 rounded-[var(--radius-md)] bg-warning-soft border border-[rgba(184,110,20,0.22)] hover:border-[rgba(184,110,20,0.38)] transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle
              className="h-4 w-4 text-warning shrink-0 hidden sm:block"
              strokeWidth={2.2}
            />
            <p className="text-[11px] sm:text-[12px] text-ink-soft leading-snug">
              <strong className="text-warning hidden sm:inline">
                Prueba gratis por vencer:{" "}
              </strong>
              <strong>{urgentTrial.sub.name}</strong>{" "}
              {urgentTrial.daysUntilEnd < 0
                ? `venció hace ${Math.abs(urgentTrial.daysUntilEnd)} días`
                : urgentTrial.daysUntilEnd === 0
                  ? "termina hoy"
                  : `termina en ${urgentTrial.daysUntilEnd} ${
                      urgentTrial.daysUntilEnd === 1 ? "día" : "días"
                    }`}
              {urgentTrial.sub.trial_ends_at
                ? ` (${formatShortDayMonth(urgentTrial.sub.trial_ends_at)})`
                : ""}
              {urgentTrial.sub.amount > 0 ? (
                <span className="hidden sm:inline">
                  . Luego cobrará{" "}
                  {urgentTrial.sub.currency === "USD"
                    ? formatUsd(urgentTrial.sub.amount)
                    : formatCurrency(urgentTrial.sub.amount)}
                  /mes.
                </span>
              ) : null}
            </p>
          </div>
          <span className="text-[12px] font-bold text-warning shrink-0 inline-flex items-center gap-0.5">
            <span className="hidden sm:inline">Ver detalle</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.4} />
          </span>
        </Link>
      ) : null}

      {subscriptions.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] bg-glass backdrop-blur-[22px] border border-glass-border shadow-[var(--glass-shadow-md),inset_0_1.5px_0_var(--glass-inset)] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pill text-foreground">
            <Repeat className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-foreground">
            Todavía no cargaste suscripciones
          </h2>
          <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
            Registrá tus servicios mensuales y pruebas gratis para recibir
            recordatorios y descontarlos desde tu billetera o reserva al pagar.
          </p>
          <GlassButton
            tone="primary"
            size="md"
            onClick={openNewSub}
            icon={<Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />}
            label="Nueva suscripción"
            className="mt-5"
          />
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="max-w-full py-0.5">
              <SegmentedControl
                ariaLabel="Filtrar suscripciones"
                value={filter}
                onChange={setFilter}
                className="whitespace-nowrap"
                options={[
                  {
                    value: "all",
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <span>Todas</span>
                        <span className="font-mono text-[11px] opacity-70 tabular-nums">
                          {subscriptions.length}
                        </span>
                      </span>
                    ),
                  },
                  {
                    value: "active",
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <span>Activas</span>
                        <span className="font-mono text-[11px] opacity-70 tabular-nums">
                          {activeSubs.length}
                        </span>
                      </span>
                    ),
                  },
                  {
                    value: "trial",
                    label:
                      trialSubs.length > 0 ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span>En prueba</span>
                          <span className="font-mono text-[11px] opacity-70 tabular-nums">
                            {trialSubs.length}
                          </span>
                        </span>
                      ) : (
                        "En prueba"
                      ),
                  },
                  {
                    value: "paused",
                    label:
                      pausedSubs.length > 0 ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span>Pausadas</span>
                          <span className="font-mono text-[11px] opacity-70 tabular-nums">
                            {pausedSubs.length}
                          </span>
                        </span>
                      ) : (
                        "Pausadas"
                      ),
                  },
                ]}
              />
            </div>

            <span className="hidden md:inline text-[12px] text-muted">
              Tocá una suscripción para ver su historial y configuración
            </span>
          </div>

          {/* Lists */}
          {filteredActive.length === 0 && filteredPaused.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] bg-glass border border-glass-border p-7 text-center">
              <p className="text-sm font-semibold text-foreground">
                No hay suscripciones en esta vista
              </p>
              <p className="mt-1 text-xs text-muted">
                Probá otro filtro o creá una nueva suscripción.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredActive.length > 0 ? (
                <section className="space-y-2.5">
                  <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted px-0.5">
                    {filter === "trial"
                      ? `En prueba gratis (${filteredActive.length})`
                      : `Activas (${filteredActive.length})`}
                  </h2>
                  <div className="space-y-2.5">
                    {filteredActive.map(renderSubCard)}
                  </div>
                </section>
              ) : null}

              {filteredPaused.length > 0 ? (
                <section className="space-y-2.5">
                  <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted px-0.5">
                    Pausadas ({filteredPaused.length})
                  </h2>
                  <div className="space-y-2.5">
                    {filteredPaused.map(renderSubCard)}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </>
      )}

      <SubscriptionFormModal
        key={formKey}
        open={formOpen}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        transactions={transactions}
        currentMonthKey={currentMonthKey}
        editingSubscription={editingSub}
        onClose={() => setFormOpen(false)}
      />

      <PaySubscriptionModal
        key={`pay-${payKey}-${payingSub?.id ?? "none"}`}
        subscription={payingSub}
        ledger={ledger}
        reserves={reserves}
        usdRate={usdRate}
        usdRateLabel={usdRateLabel}
        onClose={() => setPayingSub(null)}
      />
    </div>
  );
}
