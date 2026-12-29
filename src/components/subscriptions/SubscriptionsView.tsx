"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  CreditCard,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import {
  deleteSubscription,
  paySubscription,
  toggleSubscriptionActive,
} from "@/app/suscripciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { WalletIcon } from "@/components/WalletIcon";
import { SubscriptionFormModal } from "@/components/subscriptions/SubscriptionFormModal";
import {
  formatArsFromNumber,
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
  parseArsInput,
} from "@/lib/format";
import {
  computeSubscriptionBillingStatus,
  computeSubscriptionTrialStatus,
  summarizeSubscriptions,
  type Subscription,
} from "@/lib/subscriptions";
import {
  computeLedgerState,
  type Currency,
  type Reserve,
  type Transaction,
  type Wallet,
} from "@/lib/wallets";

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

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);
  const [subToDelete, setSubToDelete] = useState<Subscription | null>(null);

  // Pay subscription sheet state
  const [payingSub, setPayingSub] = useState<Subscription | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payCurrency, setPayCurrency] = useState<Currency>("ARS");
  const [payWalletId, setPayWalletId] = useState("");
  const [payReserveId, setPayReserveId] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payError, setPayError] = useState<string | null>(null);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const summary = useMemo(
    () => summarizeSubscriptions(subscriptions, usdRate, todayIso),
    [subscriptions, usdRate, todayIso]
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
  const pausedSubs = useMemo(
    () => subscriptions.filter((s) => !s.active),
    [subscriptions]
  );

  function openNewSub() {
    setEditingSub(null);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openEditSub(sub: Subscription) {
    setEditingSub(sub);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openPaySheet(sub: Subscription) {
    setPayingSub(sub);
    setPayCurrency(sub.currency);
    setPayAmount(formatArsFromNumber(sub.amount));
    setPayWalletId(sub.wallet_id ?? ledger.activeWallets[0]?.id ?? "");
    setPayReserveId(sub.reserve_id ?? "");
    setPayDate(getTodayIsoDate());
    setPayError(null);
  }

  function handleConfirmPay(e: React.FormEvent) {
    e.preventDefault();
    if (!payingSub) return;
    const parsed = Number(parseArsInput(payAmount));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setPayError("Ingresá un monto válido mayor a 0.");
      return;
    }
    if (!payWalletId) {
      setPayError("Elegí la billetera desde donde se pagó.");
      return;
    }
    setPayError(null);
    startTransition(async () => {
      const res = await paySubscription({
        subscriptionId: payingSub.id,
        name: payingSub.name,
        amount: parsed,
        currency: payCurrency,
        walletId: payWalletId,
        reserveId: payReserveId || null,
        paidAt: payDate,
        note: payingSub.note,
      });
      if (res.error) {
        setPayError(res.error);
      } else {
        setPayingSub(null);
      }
    });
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

    return (
      <div
        key={sub.id}
        className={`rounded-2xl bg-surface border p-4 space-y-3 ${
          trialStatus.isWithinAlertWindow
            ? "border-warning/50"
            : "border-border"
        } ${!sub.active ? "opacity-65" : ""}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-semibold text-foreground truncate">
                {sub.name}
              </h3>
              {sub.is_trial ? (
                <span className="px-2 py-0.5 rounded-full bg-warning-soft text-warning text-[10px] font-semibold">
                  Prueba gratis
                </span>
              ) : null}
              {paidThisMonth ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-income-soft text-income text-[10px] font-semibold">
                  <CheckCircle2 className="h-3 w-3" />
                  Pagado este mes
                </span>
              ) : null}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
              {sub.is_trial && sub.trial_ends_at ? (
                <span className="inline-flex items-center gap-1 text-warning font-medium">
                  <AlertTriangle className="h-3 w-3" />
                  Termina el {formatDate(sub.trial_ends_at)}
                  {trialStatus.daysUntilEnd !== null
                    ? trialStatus.daysUntilEnd < 0
                      ? " (vencida)"
                      : trialStatus.daysUntilEnd === 0
                        ? " (hoy)"
                        : ` (${trialStatus.daysUntilEnd}d)`
                    : ""}
                </span>
              ) : sub.billing_day ? (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  Día {sub.billing_day}
                  {billingStatus.nextBillingDate
                    ? ` · próx. ${formatDate(billingStatus.nextBillingDate)}`
                    : ""}
                </span>
              ) : null}

              {wallet ? (
                <span className="inline-flex items-center gap-1">
                  <WalletIcon kind={wallet.kind} className="h-3 w-3" />
                  {wallet.name}
                </span>
              ) : null}

              {reserve ? (
                <span className="inline-flex items-center gap-1">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: reserve.color }}
                  />
                  {reserve.name}
                </span>
              ) : null}

              {(sub.billing_reminder_enabled || sub.trial_reminder_enabled) ? (
                <span className="inline-flex items-center gap-1">
                  <Bell className="h-3 w-3" />
                  Aviso activo
                </span>
              ) : null}
            </div>
          </div>

          <div className="text-right tabular-nums shrink-0">
            <p className="text-base font-bold text-foreground">
              {sub.currency === "USD"
                ? formatUsd(sub.amount)
                : formatCurrency(sub.amount)}
            </p>
            {sub.currency === "USD" && usdRate ? (
              <p className="text-[11px] text-muted">
                ≈ {formatCurrency(Math.round(sub.amount * usdRate))}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
          {sub.active && !sub.is_trial ? (
            <button
              type="button"
              onClick={() => openPaySheet(sub)}
              className="h-8 px-3 rounded-lg bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>{paidThisMonth ? "Registrar otro pago" : "Registrar pago"}</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                startTransition(async () => {
                  await toggleSubscriptionActive(sub.id, !sub.active);
                })
              }
              title={sub.active ? "Pausar" : "Reactivar"}
              className="h-8 w-8 rounded-lg bg-pill text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer"
            >
              {sub.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => openEditSub(sub)}
              aria-label="Editar suscripción"
              className="h-8 w-8 rounded-lg bg-pill text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSubToDelete(sub)}
              aria-label="Eliminar suscripción"
              className="h-8 w-8 rounded-lg bg-pill text-muted hover:bg-brand-red-soft hover:text-brand-red inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Resumen superior */}
      <section className="rounded-2xl bg-surface border border-border overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 border-b sm:border-b-0 sm:border-r border-border/80 min-w-0">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Total mensual est.
            </span>
            <p className="mt-1.5 text-2xl md:text-3xl font-bold tabular-nums leading-tight text-foreground">
              {formatCurrency(summary.totalEstimatedArs)}
            </p>
            <p className="mt-1 text-[11px] text-muted tabular-nums">
              {summary.usdSum > 0 && usdRateLabel
                ? `Incluye ${formatUsd(summary.usdSum)} (${usdRateLabel})`
                : "En servicios activos"}
            </p>
          </div>

          <div className="p-3.5 sm:p-5 border-r border-border/80 min-w-0">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Servicios activos
            </span>
            <p className="mt-1.5 text-lg sm:text-2xl md:text-3xl font-bold tabular-nums leading-tight text-foreground">
              {summary.activeCount}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {summary.trialCount > 0
                ? `${summary.trialCount} en prueba gratis`
                : `${pausedSubs.length} pausadas`}
            </p>
          </div>

          <div className="p-3.5 sm:p-5 min-w-0">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Pagadas este mes
            </span>
            <p className="mt-1.5 text-lg sm:text-2xl md:text-3xl font-bold tabular-nums leading-tight text-income">
              {paidThisMonthIds.size}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              De {activeSubs.filter((s) => !s.is_trial).length} pagas activas
            </p>
          </div>
        </div>
      </section>

      {subscriptions.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pill text-foreground">
            <Repeat className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-foreground">
            Todavía no cargaste suscripciones
          </h2>
          <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
            Registrá tus servicios mensuales y pruebas gratis para recibir
            recordatorios y descontarlos desde tu billetera o reserva al pagar.
          </p>
          <button
            type="button"
            onClick={openNewSub}
            className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft cursor-pointer"
          >
            <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
            <span>Nueva suscripción</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {activeSubs.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Activas ({activeSubs.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeSubs.map(renderSubCard)}
              </div>
            </section>
          ) : null}

          {pausedSubs.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-muted">
                Pausadas ({pausedSubs.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pausedSubs.map(renderSubCard)}
              </div>
            </section>
          ) : null}
        </div>
      )}

      <SubscriptionFormModal
        key={formKey}
        open={formOpen}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        editingSubscription={editingSub}
        onClose={() => setFormOpen(false)}
      />

      {/* Modal para registrar pago real */}
      <BottomSheet
        open={Boolean(payingSub)}
        onClose={() => setPayingSub(null)}
        disabled={isPending}
        title={payingSub ? `Registrar pago · ${payingSub.name}` : "Registrar pago"}
        description="Creará un Gasto real descontando de la billetera (y reserva opcional) que elijas."
      >
        <form onSubmit={handleConfirmPay} className="space-y-4">
          {payError ? (
            <div className="rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red">
              {payError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="pay-sub-amt" className="text-xs font-medium text-foreground">
                Monto cobrado
              </label>
              <div className="inline-flex rounded-md bg-pill p-0.5 text-[10px] font-semibold">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setPayCurrency(c)}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      payCurrency === c ? "bg-foreground text-background" : "text-muted"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <CurrencyInput
              id="pay-sub-amt"
              name="pay_amount"
              prefix={payCurrency === "USD" ? "US$" : "$"}
              required
              value={payAmount}
              onChange={setPayAmount}
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              ¿De qué billetera salió?
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {ledger.activeWallets.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setPayWalletId(w.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                    payWalletId === w.id
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <WalletIcon kind={w.kind} className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{w.name}</span>
                </button>
              ))}
            </div>
          </div>

          {reserves.length > 0 ? (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-foreground">
                ¿Salió de una reserva? <span className="text-muted font-normal">(opcional)</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setPayReserveId("")}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    payReserveId === ""
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  Disponible
                </button>
                {reserves.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setPayReserveId(r.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      payReserveId === r.id
                        ? "bg-foreground text-background border-foreground"
                        : "bg-background text-foreground border-border hover:bg-pill"
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: r.color }}
                    />
                    <span>{r.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="pay-sub-date" className="block text-xs font-medium text-foreground">
              Fecha de pago
            </label>
            <DatePicker
              id="pay-sub-date"
              name="pay_date"
              required
              value={payDate}
              onChange={setPayDate}
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayingSub(null)}
              disabled={isPending}
              className="h-11 px-4 rounded-xl text-sm font-medium text-muted hover:bg-pill cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft disabled:opacity-60 cursor-pointer"
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Confirmar pago</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(subToDelete)}
        title={`Eliminar "${subToDelete?.name ?? ""}"`}
        description="Se eliminará esta suscripción. Los pagos ya registrados en tu historial de transacciones se conservarán."
        confirmLabel="Eliminar"
        loading={isPending}
        onCancel={() => setSubToDelete(null)}
        onConfirm={() => {
          if (!subToDelete) return;
          const id = subToDelete.id;
          startTransition(async () => {
            await deleteSubscription(id);
            setSubToDelete(null);
          });
        }}
      />
    </div>
  );
}
