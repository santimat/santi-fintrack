"use client";

import { useId, useState, useTransition } from "react";
import { AlertCircle, Check } from "lucide-react";
import { paySubscription } from "@/app/suscripciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { DatePicker } from "@/components/DatePicker";
import { SubscriptionAvatar } from "@/components/subscriptions/ServiceIcon";
import { WalletReserveSelectRows } from "@/components/subscriptions/WalletReserveSelectRows";
import { GlassButton } from "@/components/ui";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  getTodayIsoDate,
  parseArsInput,
} from "@/lib/format";
import type { Subscription } from "@/lib/subscriptions";
import type { Currency, LedgerOverview, Reserve } from "@/lib/wallets";

interface PaySubscriptionModalProps {
  subscription: Subscription | null;
  ledger: LedgerOverview;
  reserves: Reserve[];
  usdRate: number | null;
  usdRateLabel: string | null;
  onClose: () => void;
}

export function PaySubscriptionModal({
  subscription,
  ledger,
  reserves,
  usdRate,
  usdRateLabel,
  onClose,
}: PaySubscriptionModalProps) {
  const formId = useId();
  const [isPending, startTransition] = useTransition();

  const [payAmount, setPayAmount] = useState(() =>
    subscription ? formatArsFromNumber(subscription.amount) : ""
  );
  const [payCurrency, setPayCurrency] = useState<Currency>(
    () => subscription?.currency ?? "ARS"
  );
  const [payWalletId, setPayWalletId] = useState(
    () => subscription?.wallet_id ?? ledger.activeWallets[0]?.id ?? ""
  );
  const [payReserveId, setPayReserveId] = useState(
    () => subscription?.reserve_id ?? ""
  );
  const [payDate, setPayDate] = useState(() => getTodayIsoDate());
  const [payNote, setPayNote] = useState(() => subscription?.note ?? "");
  const [payError, setPayError] = useState<string | null>(null);

  const parsedAmount = Number(parseArsInput(payAmount));
  const arsEquivalent =
    payCurrency === "USD" &&
    usdRate &&
    usdRate > 0 &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0
      ? Math.round(parsedAmount * usdRate)
      : null;

  function handleConfirmPay(e: React.FormEvent) {
    e.preventDefault();
    if (!subscription) return;

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setPayError("Ingresá un monto válido mayor a 0.");
      return;
    }
    if (!payWalletId) {
      setPayError("Elegí la billetera desde donde se debitó el pago.");
      return;
    }

    setPayError(null);
    startTransition(async () => {
      const res = await paySubscription({
        subscriptionId: subscription.id,
        name: subscription.name,
        amount: parsedAmount,
        currency: payCurrency,
        walletId: payWalletId,
        reserveId: payReserveId || null,
        paidAt: payDate,
        note: payNote.trim() || null,
      });
      if (res.error) {
        setPayError(res.error);
      } else {
        onClose();
      }
    });
  }

  return (
    <BottomSheet
      open={Boolean(subscription)}
      onClose={onClose}
      disabled={isPending}
      title="Registrar pago"
      description={
        subscription
          ? `${subscription.name} · Se asentará como gasto real.`
          : undefined
      }
      footer={
        subscription ? (
          <>
            {/* Footer Desktop */}
            <div className="hidden sm:flex items-center justify-end gap-2.5">
              <GlassButton
                tone="glass"
                size="md"
                onClick={onClose}
                disabled={isPending}
                label="Cancelar"
              />
              <GlassButton
                type="submit"
                form={formId}
                tone="primary"
                size="md"
                loading={isPending}
                icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
                label={isPending ? "Registrando..." : "Confirmar pago"}
              />
            </div>

            {/* Footer Mobile */}
            <div className="flex sm:hidden flex-col gap-1.5">
              <GlassButton
                type="submit"
                form={formId}
                tone="primary"
                size="md"
                fullWidth
                loading={isPending}
                icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
                label={isPending ? "Registrando..." : "Confirmar pago"}
                className="h-12 text-[14px]"
              />
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className="w-full h-8 text-[12px] font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </>
        ) : undefined
      }
    >
      {subscription ? (
        <form id={formId} onSubmit={handleConfirmPay} className="space-y-3.5">
          {/* Identity chip */}
          <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 px-3 py-2">
            <SubscriptionAvatar subscription={subscription} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-foreground truncate">
                {subscription.name}
              </p>
              <p className="text-[11px] text-muted truncate">
                {subscription.billing_day
                  ? `Facturación día ${subscription.billing_day}`
                  : "Suscripción mensual"}
                {" · Gasto real en el ledger"}
              </p>
            </div>
          </div>

          {payError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs font-medium text-brand-red"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{payError}</span>
            </div>
          ) : null}

          {/* Monto editable destacado (Doop 879mImUsTF / mHI3lEcuE6) */}
          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-[rgba(168,35,35,0.28)] shadow-[0_0_0_3px_rgba(168,35,35,0.07),inset_0_1px_0_var(--glass-inset)] px-3.5 sm:px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="pay-sub-amt"
                className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted"
              >
                Monto cobrado
              </label>
              <div className="inline-flex items-center gap-0.5 rounded-full bg-pill p-0.5">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setPayCurrency(c)}
                    className={`h-[22px] sm:h-6 px-2.5 rounded-full font-mono text-[10px] font-bold transition-colors cursor-pointer ${
                      payCurrency === c
                        ? "bg-foreground text-background shadow-xs"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                <span className="font-mono text-[18px] sm:text-[20px] font-bold text-brand-red shrink-0">
                  {payCurrency === "USD" ? "US$" : "$"}
                </span>
                <input
                  id="pay-sub-amt"
                  name="pay_amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(formatArsInput(e.target.value))}
                  placeholder="0"
                  className="w-full min-w-0 bg-transparent font-mono text-[30px] sm:text-[34px] font-bold tracking-[-0.04em] leading-none tabular-nums text-foreground placeholder:text-muted/50 focus:outline-none caret-brand-red"
                />
              </div>

              {arsEquivalent !== null ? (
                <span className="font-mono text-[11px] font-medium text-muted tabular-nums shrink-0 text-right">
                  ≈ {formatCurrency(arsEquivalent)}
                  {usdRateLabel ? ` ${usdRateLabel.replace("Dólar ", "")}` : ""}
                </span>
              ) : null}
            </div>
          </div>

          {/* Billetera & Reserva */}
          <WalletReserveSelectRows
            ledger={ledger}
            wallets={ledger.activeWallets}
            reserves={reserves}
            currency={payCurrency}
            walletId={payWalletId}
            onWalletChange={setPayWalletId}
            reserveId={payReserveId}
            onReserveChange={setPayReserveId}
            walletLabel="¿De qué billetera se debitó?"
            reserveLabel="Bolsillo / Reserva"
            walletIdAttr="pay-sub-wallet"
            reserveIdAttr="pay-sub-reserve"
          />

          {/* Fecha + Nota */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.2fr] gap-2.5">
            <div className="space-y-1.5">
              <label
                htmlFor="pay-sub-date"
                className="block pl-0.5 text-[11px] font-semibold text-foreground"
              >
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

            <div className="space-y-1.5">
              <label
                htmlFor="pay-sub-note"
                className="block pl-0.5 text-[11px] font-semibold text-foreground"
              >
                Nota <span className="font-normal text-muted">(opc.)</span>
              </label>
              <input
                id="pay-sub-note"
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Renovación mensual"
                className="w-full h-11 px-3 rounded-[14px] bg-glass-subtle backdrop-blur-[16px] border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-[13px] font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
              />
            </div>
          </div>
        </form>
      ) : null}
    </BottomSheet>
  );
}
