"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Layers,
  Loader2,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  deleteInstallment,
  payInstallmentCuotaWithTransaction,
  toggleInstallmentCuota,
} from "@/app/cuotas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DatePicker } from "@/components/DatePicker";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { WalletIcon } from "@/components/WalletIcon";
import { InstallmentFormModal } from "@/components/cuotas/InstallmentFormModal";
import { InstallmentLimitModal } from "@/components/cuotas/InstallmentLimitModal";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
} from "@/lib/format";
import {
  formatDueStatusLabel,
  summarizeInstallments,
  type Installment,
  type InstallmentComputed,
  type InstallmentPayment,
  type InstallmentSettings,
} from "@/lib/installments";
import {
  computeLedgerState,
  computeReserveLimitMetrics,
  type Reserve,
  type Transaction,
  type Wallet,
} from "@/lib/wallets";

interface CuotasViewProps {
  installments: Installment[];
  installmentPayments: InstallmentPayment[];
  settings: InstallmentSettings;
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  currentMonthKey: string;
  todayIso: string;
  usdRate: number | null;
  usdRateLabel: string | null;
}

export function CuotasView({
  installments,
  installmentPayments,
  settings,
  wallets,
  reserves,
  transactions,
  currentMonthKey,
  todayIso,
  usdRate,
  usdRateLabel,
}: CuotasViewProps) {
  const [isPending, startTransition] = useTransition();

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editingPlan, setEditingPlan] = useState<Installment | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitKey, setLimitKey] = useState(0);
  const [planToDelete, setPlanToDelete] = useState<Installment | null>(null);

  // Sheet para pagar una cuota específica eligiendo Billetera (+ Reserva opcional) o marcar histórica
  const [payingTarget, setPayingTarget] = useState<{
    computed: InstallmentComputed;
    cuotaNumber: number;
  } | null>(null);
  const [payMode, setPayMode] = useState<"wallet" | "historical">("wallet");
  const [payWalletId, setPayWalletId] = useState("");
  const [payReserveId, setPayReserveId] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payError, setPayError] = useState<string | null>(null);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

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

  const { limitProgress, limitStatus } = useMemo(
    () =>
      computeReserveLimitMetrics(
        settings.monthly_limit,
        settings.alert_pct,
        summary.totalMonthlyEstimatedArs
      ),
    [settings, summary.totalMonthlyEstimatedArs]
  );

  function openNewPlan() {
    setEditingPlan(null);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openPayCuotaSheet(computed: InstallmentComputed, cuotaNumber: number) {
    setPayingTarget({ computed, cuotaNumber });
    setPayMode(ledger.activeWallets.length > 0 ? "wallet" : "historical");
    setPayWalletId(computed.plan.wallet_id ?? ledger.activeWallets[0]?.id ?? "");
    setPayReserveId(computed.plan.reserve_id ?? "");
    setPayDate(getTodayIsoDate());
    setPayError(null);
  }

  function handleUnmarkCuota(installmentId: string, cuotaNumber: number) {
    startTransition(async () => {
      await toggleInstallmentCuota({
        installmentId,
        installmentNumber: cuotaNumber,
        paid: false,
      });
    });
  }

  function handleConfirmPayCuota(e: React.FormEvent) {
    e.preventDefault();
    if (!payingTarget) return;
    const { computed, cuotaNumber } = payingTarget;
    setPayError(null);

    startTransition(async () => {
      if (payMode === "historical") {
        const res = await toggleInstallmentCuota({
          installmentId: computed.plan.id,
          installmentNumber: cuotaNumber,
          paid: true,
          paidAt: payDate,
        });
        if (res.error) setPayError(res.error);
        else setPayingTarget(null);
      } else {
        if (!payWalletId) {
          setPayError("Elegí la billetera desde donde salió la plata.");
          return;
        }
        const res = await payInstallmentCuotaWithTransaction({
          installmentId: computed.plan.id,
          installmentNumber: cuotaNumber,
          installmentsCount: computed.plan.installments_count,
          purchaseName: computed.plan.name,
          amount: computed.plan.installment_amount,
          currency: computed.plan.currency,
          walletId: payWalletId,
          reserveId: payReserveId || null,
          note: computed.plan.note,
          paidAt: payDate,
        });
        if (res.error) setPayError(res.error);
        else setPayingTarget(null);
      }
    });
  }

  useHeaderAction({
    label: "Nueva compra en cuotas",
    onClick: openNewPlan,
  });

  const activePlans = computedPlans.filter((c) => !c.isCompleted);
  const completedPlans = computedPlans.filter((c) => c.isCompleted);

  function renderPlanCard(item: InstallmentComputed) {
    const { plan } = item;
    const fmt = (n: number) =>
      plan.currency === "USD" ? formatUsd(n) : formatCurrency(n);
    const wallet = plan.wallet_id ? ledger.walletsById.get(plan.wallet_id) : null;

    return (
      <div
        key={plan.id}
        className={`rounded-2xl bg-surface border p-4 space-y-3.5 ${
          item.isOverdue
            ? "border-brand-red/40"
            : item.isDueSoon
              ? "border-warning/40"
              : "border-border"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-semibold text-foreground truncate">
                {plan.name}
              </h3>
              {plan.provider ? (
                <span className="px-2 py-0.5 rounded-full bg-pill text-[10px] font-semibold text-muted">
                  {plan.provider}
                </span>
              ) : null}
              {item.isCompleted ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-income-soft text-income text-[10px] font-semibold">
                  <CheckCircle2 className="h-3 w-3" />
                  Finalizada
                </span>
              ) : null}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted">
              <span className="tabular-nums">
                {item.paidCount}/{plan.installments_count} pagas · {fmt(plan.installment_amount)}/mes
              </span>
              {item.nextDueDate && item.daysUntilDue !== null ? (
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    item.isOverdue
                      ? "text-brand-red"
                      : item.isDueSoon
                        ? "text-warning"
                        : ""
                  }`}
                >
                  <Calendar className="h-3 w-3" />
                  {formatDueStatusLabel(item.daysUntilDue)} ({formatDate(item.nextDueDate)})
                </span>
              ) : null}
              {wallet ? (
                <span className="inline-flex items-center gap-1">
                  <WalletIcon kind={wallet.kind} className="h-3 w-3" />
                  {wallet.name}
                </span>
              ) : null}
              {plan.reminder_enabled ? (
                <span className="inline-flex items-center gap-1">
                  <Bell className="h-3 w-3" />
                </span>
              ) : null}
            </div>
          </div>

          <div className="text-right tabular-nums shrink-0">
            <p className="text-[10px] uppercase tracking-wide text-muted">
              Deuda rest.
            </p>
            <p className="text-base font-bold text-foreground">
              {fmt(item.remainingAmount)}
            </p>
          </div>
        </div>

        {/* Barra de progreso */}
        <div className="h-1.5 rounded-full bg-pill overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              item.isCompleted ? "bg-income" : "bg-foreground"
            }`}
            style={{ width: `${Math.min(100, item.progressPct)}%` }}
          />
        </div>

        {/* Chips de cuotas */}
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: plan.installments_count }, (_, idx) => {
            const num = idx + 1;
            const payment = item.paymentsByNumber[num];
            const isPaid = Boolean(payment);
            return (
              <button
                key={num}
                type="button"
                disabled={isPending}
                onClick={() => {
                  if (isPaid) {
                    handleUnmarkCuota(plan.id, num);
                  } else {
                    openPayCuotaSheet(item, num);
                  }
                }}
                title={
                  isPaid
                    ? `Cuota ${num} paga el ${formatDate(payment.paid_at)} (tocar para desmarcar)`
                    : `Pagar cuota ${num}`
                }
                className={`h-7 min-w-8 px-2 rounded-lg text-[11px] font-semibold tabular-nums inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isPaid
                    ? "bg-income-soft text-income border border-income/30"
                    : num === item.nextInstallmentNumber
                      ? "bg-foreground text-background"
                      : "bg-pill text-muted hover:text-foreground"
                }`}
              >
                {isPaid ? <Check className="h-3 w-3" /> : null}
                <span>{num}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/70">
          {!item.isCompleted && item.nextInstallmentNumber !== null ? (
            <button
              type="button"
              onClick={() =>
                openPayCuotaSheet(item, item.nextInstallmentNumber!)
              }
              className="h-8 px-3 rounded-lg bg-foreground text-background text-xs font-semibold hover:bg-ink-soft transition-colors cursor-pointer"
            >
              Pagar cuota {item.nextInstallmentNumber}/{plan.installments_count}
            </button>
          ) : (
            <span className="text-xs text-income font-medium">
              Todas las cuotas pagas
            </span>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setEditingPlan(plan);
                setFormKey((k) => k + 1);
                setFormOpen(true);
              }}
              aria-label="Editar compra"
              className="h-8 w-8 rounded-lg bg-pill text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPlanToDelete(plan)}
              aria-label="Eliminar compra"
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
      {/* Resumen superior: Deuda Total + Cuota Mensual + Progreso */}
      <section className="rounded-2xl bg-surface border border-border overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 border-b sm:border-b-0 sm:border-r border-border/80 min-w-0">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Deuda pendiente
            </span>
            <p className="mt-1.5 text-2xl md:text-3xl font-bold tabular-nums leading-tight text-brand-red">
              {formatCurrency(summary.remainingArsSum)}
            </p>
            {summary.remainingUsdSum > 0 ? (
              <p className="text-sm font-semibold text-brand-red tabular-nums mt-0.5">
                + {formatUsd(summary.remainingUsdSum)}
              </p>
            ) : null}
            <p className="mt-1 text-[11px] text-muted">
              {summary.totalRemainingInstallments} cuotas por pagar
            </p>
          </div>

          <div className="p-3.5 sm:p-5 border-r border-border/80 min-w-0">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Por mes
            </span>
            <p className="mt-1.5 text-lg sm:text-2xl md:text-3xl font-bold tabular-nums leading-tight text-foreground">
              {formatCurrency(summary.totalMonthlyEstimatedArs)}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {summary.activePlansCount}{" "}
              {summary.activePlansCount === 1 ? "compra activa" : "compras activas"}
            </p>
          </div>

          <div className="p-3.5 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Límite mensual
              </span>
              <button
                type="button"
                onClick={() => {
                  setLimitKey((k) => k + 1);
                  setLimitOpen(true);
                }}
                className="text-[11px] font-semibold text-foreground inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>{settings.monthly_limit ? "Editar" : "Definir"}</span>
              </button>
            </div>
            <p className="mt-1.5 text-lg sm:text-2xl md:text-3xl font-bold tabular-nums leading-tight text-foreground">
              {settings.monthly_limit
                ? `${Math.round(limitProgress ?? 0)}%`
                : "Sin límite"}
            </p>
            <p className="mt-1 text-[11px] text-muted tabular-nums">
              {settings.monthly_limit
                ? `Tope: ${formatCurrency(settings.monthly_limit)}`
                : "Opcional para evitar pasarte"}
            </p>
          </div>
        </div>
      </section>

      {limitStatus === "exceeded" || limitStatus === "warning" ? (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
            limitStatus === "exceeded"
              ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
              : "bg-warning-soft border-warning/25 text-warning"
          }`}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Tus cuotas mensuales ({formatCurrency(summary.totalMonthlyEstimatedArs)}) están al{" "}
            {Math.round(limitProgress ?? 0)}% de tu límite (
            {formatCurrency(settings.monthly_limit ?? 0)}).
          </span>
        </div>
      ) : null}

      {computedPlans.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pill text-foreground">
            <Layers className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-foreground">
            No tenés compras en cuotas activas
          </h2>
          <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
            Cargá compras con Mercado Crédito u otras financiaciones para ver tu
            deuda pendiente y descontar cada cuota de tu billetera al pagarla.
          </p>
          <button
            type="button"
            onClick={openNewPlan}
            className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft cursor-pointer"
          >
            <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
            <span>Nueva compra en cuotas</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {activePlans.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Activas ({activePlans.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activePlans.map(renderPlanCard)}
              </div>
            </section>
          ) : null}

          {completedPlans.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-muted">
                Finalizadas ({completedPlans.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {completedPlans.map(renderPlanCard)}
              </div>
            </section>
          ) : null}
        </div>
      )}

      <InstallmentFormModal
        key={`form-${formKey}`}
        open={formOpen}
        wallets={wallets}
        reserves={reserves}
        usdRate={usdRate}
        usdRateLabel={usdRateLabel}
        settings={settings}
        currentMonthlyArs={summary.totalMonthlyEstimatedArs}
        editingInstallment={editingPlan}
        onClose={() => setFormOpen(false)}
      />

      <InstallmentLimitModal
        key={`limit-${limitKey}`}
        open={limitOpen}
        settings={settings}
        currentMonthlyArs={summary.totalMonthlyEstimatedArs}
        onClose={() => setLimitOpen(false)}
      />

      {/* Sheet de pago de cuota */}
      <BottomSheet
        open={Boolean(payingTarget)}
        onClose={() => setPayingTarget(null)}
        disabled={isPending}
        title={
          payingTarget
            ? `Pagar cuota ${payingTarget.cuotaNumber}/${payingTarget.computed.plan.installments_count}`
            : "Pagar cuota"
        }
        description={
          payingTarget
            ? `${payingTarget.computed.plan.name} · ${
                payingTarget.computed.plan.currency === "USD"
                  ? formatUsd(payingTarget.computed.plan.installment_amount)
                  : formatCurrency(payingTarget.computed.plan.installment_amount)
              }`
            : ""
        }
      >
        <form onSubmit={handleConfirmPayCuota} className="space-y-4">
          {payError ? (
            <div className="rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red">
              {payError}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-pill p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPayMode("wallet")}
              className={`h-9 rounded-lg cursor-pointer ${
                payMode === "wallet"
                  ? "bg-foreground text-background"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Descontar de billetera
            </button>
            <button
              type="button"
              onClick={() => setPayMode("historical")}
              className={`h-9 rounded-lg cursor-pointer ${
                payMode === "historical"
                  ? "bg-foreground text-background"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Solo marcar paga
            </button>
          </div>

          {payMode === "wallet" ? (
            <>
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-foreground">
                  ¿De qué billetera sale la plata?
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
                    ¿Sale de alguna reserva?{" "}
                    <span className="text-muted font-normal">(opcional)</span>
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
            </>
          ) : (
            <p className="text-xs text-muted rounded-xl bg-background border border-border p-3">
              Útil si esta cuota ya la habías pagado antes de cargar tu saldo inicial y no querés descontarla de tu billetera actual.
            </p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="cuota-pay-date" className="block text-xs font-medium text-foreground">
              Fecha de pago
            </label>
            <DatePicker
              id="cuota-pay-date"
              name="paid_at"
              required
              value={payDate}
              onChange={setPayDate}
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayingTarget(null)}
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
        open={Boolean(planToDelete)}
        title={`Eliminar "${planToDelete?.name ?? ""}"`}
        description="Se eliminará el plan de cuotas. Los gastos ya registrados al pagar cuotas se conservarán en tu historial."
        confirmLabel="Eliminar"
        loading={isPending}
        onCancel={() => setPlanToDelete(null)}
        onConfirm={() => {
          if (!planToDelete) return;
          const id = planToDelete.id;
          startTransition(async () => {
            await deleteInstallment(id);
            setPlanToDelete(null);
          });
        }}
      />
    </div>
  );
}
