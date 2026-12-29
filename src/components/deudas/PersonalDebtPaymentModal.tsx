"use client";

import { useState, useTransition } from "react";
import { AlertCircle, ArrowLeftRight, CheckCircle2, Info, Loader2 } from "lucide-react";
import { recordPersonalDebtPayment } from "@/app/deudas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { SelectField } from "@/components/SelectField";
import {
  formatArsFromNumber,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import {
  convertPaymentToDebtCurrency,
  roundMoney,
  splitPaymentAndSurplus,
  type PersonalDebtComputed,
} from "@/lib/personal-debts";
import type { Currency, Reserve, Wallet } from "@/lib/wallets";

interface PersonalDebtPaymentModalProps {
  target: PersonalDebtComputed | null;
  todayIso: string;
  wallets: Wallet[];
  reserves: Reserve[];
  usdRate: number | null;
  usdRateLabel: string | null;
  onClose: () => void;
}

function formatMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

export function PersonalDebtPaymentModal({
  target,
  todayIso,
  wallets,
  reserves,
  usdRate,
  usdRateLabel,
  onClose,
}: PersonalDebtPaymentModalProps) {
  const activeWallets = wallets.filter((w) => !w.archived);
  const defaultWalletId = activeWallets[0]?.id ?? "";

  const [paidAmount, setPaidAmount] = useState("");
  const [paidCurrency, setPaidCurrency] = useState<Currency>(
    target?.debt.currency ?? "ARS"
  );
  const [exchangeRateInput, setExchangeRateInput] = useState(
    usdRate ? formatArsFromNumber(usdRate) : ""
  );
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [impactWallet, setImpactWallet] = useState(activeWallets.length > 0);
  const [walletId, setWalletId] = useState(defaultWalletId);
  const [reserveId, setReserveId] = useState("");
  const [surplusWalletId, setSurplusWalletId] = useState(defaultWalletId);
  const [surplusReserveId, setSurplusReserveId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const debt = target?.debt ?? null;
  const remaining = target?.remainingAmount ?? 0;
  const isReceivable = debt?.direction === "receivable";
  const isCrossCurrency = Boolean(debt && paidCurrency !== debt.currency);

  const numericPaid = Number(parseArsInput(paidAmount));
  const validPaid = Number.isFinite(numericPaid) && numericPaid > 0 ? roundMoney(numericPaid) : 0;

  const numericRate = Number(parseArsInput(exchangeRateInput));
  const validRate =
    isCrossCurrency && Number.isFinite(numericRate) && numericRate > 0
      ? numericRate
      : null;

  const equivalentInDebtCurrency =
    debt && validPaid > 0
      ? convertPaymentToDebtCurrency(
          validPaid,
          paidCurrency,
          debt.currency,
          validRate
        )
      : 0;

  const split =
    debt && validPaid > 0 && (!isCrossCurrency || validRate)
      ? splitPaymentAndSurplus(
          validPaid,
          paidCurrency,
          debt.currency,
          validRate,
          remaining
        )
      : null;

  function handlePayFullRemaining() {
    if (!debt || remaining <= 0) return;
    if (!isCrossCurrency) {
      setPaidAmount(formatArsFromNumber(remaining));
      setError(null);
      return;
    }

    if (!validRate) {
      setError("Indicá una cotización válida para calcular el saldo restante.");
      return;
    }

    const needed =
      debt.currency === "USD" && paidCurrency === "ARS"
        ? roundMoney(remaining * validRate)
        : roundMoney(remaining / validRate);

    setPaidAmount(formatArsFromNumber(needed));
    setError(null);
  }

  function handleWalletChange(nextWalletId: string) {
    setWalletId((prev) => {
      if (surplusWalletId === prev) {
        setSurplusWalletId(nextWalletId);
      }
      return nextWalletId;
    });
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!debt || !target) return;

    if (validPaid <= 0) {
      setError("Ingresá un monto de pago válido mayor a 0.");
      return;
    }

    if (isCrossCurrency && !validRate) {
      setError("Indicá una cotización válida mayor a 0 para convertir entre ARS y USD.");
      return;
    }

    if (impactWallet && !walletId) {
      setError("Elegí la billetera donde impactará el pago.");
      return;
    }

    const finalSurplusWalletId =
      impactWallet && split?.hasSurplus ? surplusWalletId || walletId : null;

    if (impactWallet && split?.hasSurplus && !finalSurplusWalletId) {
      setError("Elegí en qué billetera imputar el sobrante.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await recordPersonalDebtPayment({
        debtId: debt.id,
        paymentDate,
        paidAmount: validPaid,
        paidCurrency,
        exchangeRate: isCrossCurrency ? validRate : null,
        impactWallet,
        walletId: impactWallet ? walletId : null,
        reserveId: impactWallet ? reserveId || null : null,
        surplusWalletId: finalSurplusWalletId,
        surplusReserveId:
          impactWallet && split?.hasSurplus ? surplusReserveId || null : null,
        note: note.trim() || null,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      onClose();
    });
  }

  return (
    <BottomSheet
      open={Boolean(target)}
      onClose={onClose}
      disabled={isPending}
      title="Registrar pago de deuda"
      description={
        debt
          ? `${debt.person_name} · ${debt.title}`
          : undefined
      }
    >
      {debt && target ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Resumen de saldo pendiente */}
          <div className="rounded-xl bg-background border border-border px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted">
                Saldo pendiente ({isReceivable ? "A cobrar" : "A pagar"})
              </p>
              <p className="text-sm font-semibold text-foreground truncate">
                {debt.title}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p
                className={`text-base font-bold tabular-nums ${
                  isReceivable ? "text-income" : "text-brand-red"
                }`}
              >
                {formatMoney(remaining, debt.currency)}
              </p>
              <p className="text-[11px] text-muted tabular-nums">
                Total: {formatMoney(debt.total_amount, debt.currency)}
              </p>
            </div>
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Monto + moneda + botón rápido */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="pdp-amount"
                className="text-xs font-medium text-foreground"
              >
                Monto pagado
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePayFullRemaining}
                  className="text-[11px] font-semibold text-foreground underline decoration-border hover:decoration-foreground cursor-pointer"
                >
                  Pagar saldo restante
                </button>
                <div className="inline-flex rounded-md bg-pill p-0.5 text-[10px] font-semibold">
                  {(["ARS", "USD"] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => {
                        setPaidCurrency(cur);
                        setError(null);
                      }}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        paidCurrency === cur
                          ? "bg-foreground text-background"
                          : "text-muted"
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <CurrencyInput
              id="pdp-amount"
              name="paid_amount"
              prefix={paidCurrency === "USD" ? "US$" : "$"}
              required
              value={paidAmount}
              onChange={(val) => {
                setPaidAmount(val);
                setError(null);
              }}
            />
          </div>

          {/* Multimoneda */}
          {isCrossCurrency ? (
            <div className="rounded-xl bg-background border border-border p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-muted" />
                  <span>Cotización aplicada (1 USD en ARS)</span>
                </span>
                {usdRate ? (
                  <button
                    type="button"
                    onClick={() =>
                      setExchangeRateInput(formatArsFromNumber(usdRate))
                    }
                    className="text-[11px] font-medium text-muted hover:text-foreground cursor-pointer"
                  >
                    Usar {usdRateLabel ?? "Blue"} ({formatCurrency(usdRate)})
                  </button>
                ) : null}
              </div>

              <CurrencyInput
                id="pdp-exchange-rate"
                name="exchange_rate"
                prefix="$"
                required
                value={exchangeRateInput}
                onChange={(val) => {
                  setExchangeRateInput(val);
                  setError(null);
                }}
              />

              {validPaid > 0 && validRate ? (
                <p className="text-xs text-muted">
                  Equivalente que se descuenta de la deuda:{" "}
                  <strong className="text-foreground tabular-nums">
                    {formatMoney(equivalentInDebtCurrency, debt.currency)}
                  </strong>
                </p>
              ) : (
                <p className="text-[11px] text-warning">
                  Ingresá la cotización para calcular cuánto se descuenta en{" "}
                  {debt.currency}.
                </p>
              )}
            </div>
          ) : null}

          {/* Bloque de sobrepago / redondeo */}
          {split?.hasSurplus ? (
            <div className="rounded-xl bg-warning-soft border border-warning/35 p-3.5 space-y-3">
              <div className="flex items-start gap-2">
                <Info className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-foreground">
                    Sobrepago por redondeo detectado
                  </p>
                  <p className="text-muted">
                    La deuda quedará{" "}
                    <strong className="text-foreground">Saldada</strong> por{" "}
                    <strong className="text-foreground tabular-nums">
                      {formatMoney(split.appliedInDebtCurrency, debt.currency)}
                    </strong>{" "}
                    y habrá un sobrante de{" "}
                    <strong className="text-foreground tabular-nums">
                      {formatMoney(split.surplusInPaidCurrency, paidCurrency)}
                    </strong>
                    .
                  </p>
                </div>
              </div>

              {impactWallet && activeWallets.length > 0 ? (
                <div className="space-y-2.5 pt-2 border-t border-warning/25">
                  <p className="text-[11px] font-medium text-foreground">
                    ¿Dónde querés imputar ese sobrante como{" "}
                    <strong>
                      {isReceivable ? "Ingreso extra" : "Gasto extra"}
                    </strong>
                    ?
                  </p>
                  <SelectField
                    id="pdp-surplus-wallet"
                    value={surplusWalletId}
                    onChange={setSurplusWalletId}
                    ariaLabel="Billetera para el sobrante"
                    options={activeWallets.map((w) => ({
                      value: w.id,
                      label: w.name,
                      color: w.color,
                      walletKind: w.kind,
                    }))}
                  />
                  {reserves.length > 0 ? (
                    <SelectField
                      id="pdp-surplus-reserve"
                      value={surplusReserveId}
                      onChange={setSurplusReserveId}
                      ariaLabel="Reserva para el sobrante"
                      options={[
                        { value: "", label: "Saldo disponible" },
                        ...reserves.map((r) => ({
                          value: r.id,
                          label: r.name,
                          color: r.color,
                        })),
                      ]}
                    />
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Fecha */}
          <div className="space-y-1.5">
            <label
              htmlFor="pdp-date"
              className="block text-xs font-medium text-foreground"
            >
              Fecha del pago
            </label>
            <DatePicker
              id="pdp-date"
              name="payment_date"
              required
              value={paymentDate}
              onChange={setPaymentDate}
            />
          </div>

          {/* Impacto en billetera */}
          <div className="rounded-xl border border-border bg-background/60 p-3 space-y-3">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="space-y-0.5">
                <span className="block text-xs font-semibold text-foreground">
                  Registrar en billetera
                </span>
                <span className="block text-[11px] text-muted">
                  {impactWallet
                    ? isReceivable
                      ? "Creará un Ingreso real en la billetera seleccionada."
                      : "Creará un Gasto real en la billetera seleccionada."
                    : "Registro sin movimiento de billetera (ej. compensación)."}
                </span>
              </div>
              <input
                type="checkbox"
                checked={impactWallet}
                onChange={(e) => {
                  setImpactWallet(e.target.checked);
                  setError(null);
                }}
                className="h-4 w-4 mt-0.5 accent-foreground cursor-pointer shrink-0"
              />
            </label>

            {impactWallet ? (
              <div className="space-y-3 pt-2 border-t border-border/70">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pdp-wallet"
                    className="block text-xs font-medium text-foreground"
                  >
                    {isReceivable
                      ? "¿En qué billetera ingresó?"
                      : "¿De qué billetera salió?"}
                  </label>
                  {activeWallets.length === 0 ? (
                    <p className="text-xs text-brand-red">
                      No tenés billeteras activas. Desactivá el registro en
                      billetera o creá una desde Inicio.
                    </p>
                  ) : (
                    <SelectField
                      id="pdp-wallet"
                      value={walletId}
                      onChange={handleWalletChange}
                      ariaLabel="Billetera del pago"
                      options={activeWallets.map((w) => ({
                        value: w.id,
                        label: w.name,
                        color: w.color,
                        walletKind: w.kind,
                      }))}
                    />
                  )}
                </div>

                {reserves.length > 0 ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pdp-reserve"
                      className="block text-xs font-medium text-foreground"
                    >
                      Reserva{" "}
                      <span className="text-muted font-normal">(opcional)</span>
                    </label>
                    <SelectField
                      id="pdp-reserve"
                      value={reserveId}
                      onChange={setReserveId}
                      ariaLabel="Reserva del pago"
                      options={[
                        { value: "", label: "Saldo disponible" },
                        ...reserves.map((r) => ({
                          value: r.id,
                          label: r.name,
                          color: r.color,
                        })),
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Nota */}
          <div className="space-y-1.5">
            <label
              htmlFor="pdp-note"
              className="block text-xs font-medium text-foreground"
            >
              Nota <span className="text-muted font-normal">(opcional)</span>
            </label>
            <input
              id="pdp-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Transferencia Mercado Pago"
              className="w-full h-10 px-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:border-foreground"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="flex-1 h-11 rounded-xl border border-border bg-background text-sm font-semibold text-foreground hover:bg-pill transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending || (impactWallet && activeWallets.length === 0)}
              className={`flex-1 h-11 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 ${
                isReceivable ? "bg-income" : "bg-brand-red"
              }`}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>{isPending ? "Registrando..." : "Confirmar pago"}</span>
            </button>
          </div>
        </form>
      ) : null}
    </BottomSheet>
  );
}
