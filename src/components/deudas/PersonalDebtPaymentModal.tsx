"use client";

import { useId, useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  FileText,
  Info,
  Wallet as WalletIconLucide,
} from "lucide-react";
import { recordPersonalDebtPayment } from "@/app/deudas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { GlassOptionPicker } from "@/components/deudas/GlassOptionPicker";
import { GlassButton } from "@/components/ui/GlassButton";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import {
  convertPaymentToDebtCurrency,
  getPersonInitials,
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
  const formId = useId();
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
  const validPaid =
    Number.isFinite(numericPaid) && numericPaid > 0
      ? roundMoney(numericPaid)
      : 0;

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

  const projectedRemaining =
    debt && split
      ? Math.max(0, roundMoney(remaining - split.appliedInDebtCurrency))
      : remaining;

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
      setError(
        "Indicá una cotización válida mayor a 0 para convertir entre ARS y USD."
      );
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
      title={isReceivable ? "Registrar cobro" : "Registrar pago"}
      description={debt ? `${debt.person_name} · ${debt.title}` : undefined}
      footer={
        debt && target ? (
          <div className="flex items-center justify-end gap-2.5">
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
              tone={isReceivable ? "soft-income" : "soft-red"}
              size="md"
              loading={isPending}
              icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
              label={
                isPending
                  ? "Registrando..."
                  : isReceivable
                    ? "Confirmar cobro"
                    : "Confirmar pago"
              }
              disabled={
                isPending || (impactWallet && activeWallets.length === 0)
              }
            />
          </div>
        ) : undefined
      }
    >
      {debt && target ? (
        <form id={formId} onSubmit={handleSubmit} className="space-y-3">
          {/* Pending Balance Summary Well */}
          <div className="rounded-[14px] glass-subtle border border-border/85 px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`h-9 w-9 rounded-full inline-flex items-center justify-center text-xs font-bold shrink-0 ${
                  isReceivable
                    ? "bg-income-soft text-income"
                    : "bg-brand-red-soft text-brand-red"
                }`}
              >
                {getPersonInitials(debt.person_name)}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-muted">
                  Saldo pendiente ({isReceivable ? "A cobrar" : "A pagar"})
                </p>
                <p className="text-[13px] font-bold text-foreground truncate">
                  {debt.title}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p
                className={`font-mono text-[19px] font-bold tabular-nums leading-tight ${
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
            <div className="flex items-start gap-2 rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs font-medium text-brand-red">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Focal Amount Paid Well */}
          <div className="rounded-[14px] glass-subtle border border-border/85 px-3.5 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="pdp-amount"
                className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted"
              >
                {isReceivable ? "Monto recibido" : "Monto pagado"}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePayFullRemaining}
                  className="text-[11px] font-bold text-foreground underline decoration-border hover:decoration-foreground cursor-pointer"
                >
                  Saldar todo ({formatMoney(remaining, debt.currency)})
                </button>
                <div className="inline-flex rounded-full bg-pill p-[3px] gap-0.5">
                  {(["ARS", "USD"] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => {
                        setPaidCurrency(cur);
                        setError(null);
                      }}
                      className={`h-6 px-2.5 rounded-full font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                        paidCurrency === cur
                          ? "bg-foreground text-background"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                <span
                  className={`font-mono text-[22px] font-bold shrink-0 ${
                    isReceivable ? "text-income" : "text-brand-red"
                  }`}
                >
                  {paidCurrency === "USD" ? "US$" : "$"}
                </span>
                <input
                  id="pdp-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  value={paidAmount}
                  onChange={(e) => {
                    setPaidAmount(formatArsInput(e.target.value));
                    setError(null);
                  }}
                  placeholder="0"
                  className={`w-full bg-transparent font-mono text-[30px] sm:text-[32px] font-bold tracking-[-0.04em] leading-none tabular-nums text-foreground placeholder:text-muted/35 focus:outline-none ${
                    isReceivable ? "caret-income" : "caret-brand-red"
                  }`}
                />
              </div>
              {validPaid > 0 && (!isCrossCurrency || validRate) ? (
                <span
                  className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full tabular-nums ${
                    projectedRemaining === 0
                      ? "bg-income-soft text-income"
                      : "bg-pill text-muted"
                  }`}
                >
                  {projectedRemaining === 0
                    ? "Saldada"
                    : `Restaría ${formatMoney(projectedRemaining, debt.currency)}`}
                </span>
              ) : null}
            </div>

            <p className="text-[11px] text-muted leading-snug">
              {isCrossCurrency
                ? `Conversión multimoneda (${paidCurrency} → ${debt.currency}).`
                : `Pago parcial o total · Podés cambiar a ${
                    paidCurrency === "ARS" ? "USD" : "ARS"
                  }${
                    usdRate
                      ? ` para convertir con ${usdRateLabel ?? "Dólar Blue"} (${formatCurrency(usdRate)}).`
                      : "."
                  }`}
            </p>
          </div>

          {/* Multimoneda */}
          {isCrossCurrency ? (
            <div className="rounded-[14px] glass-subtle border border-border/85 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-muted" />
                  <span>Cotización aplicada (1 USD en ARS)</span>
                </span>
                {usdRate ? (
                  <button
                    type="button"
                    onClick={() =>
                      setExchangeRateInput(formatArsFromNumber(usdRate))
                    }
                    className="text-[11px] font-semibold text-muted hover:text-foreground cursor-pointer"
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
                  <strong className="font-mono text-foreground tabular-nums">
                    {formatMoney(equivalentInDebtCurrency, debt.currency)}
                  </strong>
                </p>
              ) : (
                <p className="text-[11px] text-warning font-medium">
                  Ingresá la cotización para calcular cuánto se descuenta en{" "}
                  {debt.currency}.
                </p>
              )}
            </div>
          ) : null}

          {/* Bloque de sobrepago / redondeo */}
          {split?.hasSurplus ? (
            <div className="rounded-[14px] bg-warning-soft border border-warning/35 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2">
                <Info className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-foreground">
                    Sobrepago por redondeo detectado
                  </p>
                  <p className="text-muted">
                    La deuda quedará{" "}
                    <strong className="text-foreground">Saldada</strong> por{" "}
                    <strong className="font-mono text-foreground tabular-nums">
                      {formatMoney(split.appliedInDebtCurrency, debt.currency)}
                    </strong>{" "}
                    y habrá un sobrante de{" "}
                    <strong className="font-mono text-foreground tabular-nums">
                      {formatMoney(split.surplusInPaidCurrency, paidCurrency)}
                    </strong>
                    .
                  </p>
                </div>
              </div>

              {impactWallet && activeWallets.length > 0 ? (
                <div className="space-y-2 pt-2 border-t border-warning/25">
                  <p className="text-[11px] font-medium text-foreground">
                    ¿Dónde querés imputar ese sobrante como{" "}
                    <strong>
                      {isReceivable ? "Ingreso extra" : "Gasto extra"}
                    </strong>
                    ?
                  </p>
                  <div className="space-y-2.5">
                    <GlassOptionPicker
                      id="pdp-surplus-wallet"
                      label="Billetera sobrante"
                      value={surplusWalletId}
                      onChange={setSurplusWalletId}
                      accent={isReceivable ? "income" : "red"}
                      options={activeWallets.map((w) => ({
                        value: w.id,
                        label: w.name,
                        color: w.color,
                        walletKind: w.kind,
                      }))}
                    />
                    {reserves.length > 0 ? (
                      <GlassOptionPicker
                        id="pdp-surplus-reserve"
                        label="Reserva (opc.)"
                        value={surplusReserveId}
                        onChange={setSurplusReserveId}
                        accent="neutral"
                        icon={
                          <WalletIconLucide
                            className="h-[15px] w-[15px]"
                            strokeWidth={2}
                          />
                        }
                        options={[
                          {
                            value: "",
                            label: "Saldo disponible",
                            muted: true,
                          },
                          ...reserves.map((r) => ({
                            value: r.id,
                            label: r.name,
                            color: r.color,
                          })),
                        ]}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Fecha */}
          <div className="space-y-1.5">
            <label
              htmlFor="pdp-date"
              className="block text-xs font-semibold text-foreground pl-0.5"
            >
              {isReceivable ? "Fecha del cobro" : "Fecha del pago"}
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
          <div className="rounded-[14px] glass-subtle border border-border/85 p-3 space-y-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={impactWallet}
              onClick={() => {
                setImpactWallet((prev) => !prev);
                setError(null);
              }}
              className="w-full flex items-start justify-between gap-3 text-left cursor-pointer"
            >
              <div className="space-y-0.5">
                <span className="block text-xs font-bold text-foreground">
                  Registrar en billetera
                </span>
                <span className="block text-[11px] text-muted leading-snug">
                  {impactWallet
                    ? isReceivable
                      ? "Creará un Ingreso real en la billetera seleccionada."
                      : "Creará un Gasto real en la billetera seleccionada."
                    : "Registro sin movimiento de billetera (ej. compensación)."}
                </span>
              </div>
              <span
                aria-hidden="true"
                className={`mt-0.5 w-10 h-[22px] rounded-full p-[2px] flex items-center shrink-0 transition-colors duration-200 ${
                  impactWallet
                    ? isReceivable
                      ? "bg-income justify-end"
                      : "bg-brand-red justify-end"
                    : "bg-pill justify-start border border-border"
                }`}
              >
                <span className="w-[18px] h-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(74,62,54,0.16)]" />
              </span>
            </button>

            {impactWallet ? (
              <div className="pt-2.5 border-t border-border/65">
                {activeWallets.length === 0 ? (
                  <p className="text-xs text-brand-red">
                    No tenés billeteras activas. Desactivá el registro en
                    billetera o creá una desde Inicio.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <GlassOptionPicker
                      id="pdp-wallet"
                      label={isReceivable ? "Ingresó en" : "Salió de"}
                      value={walletId}
                      onChange={handleWalletChange}
                      accent={isReceivable ? "income" : "blue"}
                      options={activeWallets.map((w) => ({
                        value: w.id,
                        label: w.name,
                        color: w.color,
                        walletKind: w.kind,
                      }))}
                    />
                    {reserves.length > 0 ? (
                      <GlassOptionPicker
                        id="pdp-reserve"
                        label="Reserva (opc.)"
                        value={reserveId}
                        onChange={setReserveId}
                        accent="neutral"
                        icon={
                          <WalletIconLucide
                            className="h-[15px] w-[15px]"
                            strokeWidth={2}
                          />
                        }
                        options={[
                          {
                            value: "",
                            label: "Saldo disponible",
                            muted: true,
                          },
                          ...reserves.map((r) => ({
                            value: r.id,
                            label: r.name,
                            color: r.color,
                          })),
                        ]}
                      />
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* Nota */}
          <div className="space-y-1.5">
            <label
              htmlFor="pdp-note"
              className="block text-xs font-semibold text-foreground pl-0.5"
            >
              Nota <span className="text-muted font-normal">(opcional)</span>
            </label>
            <div className="relative">
              <FileText
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
                strokeWidth={2}
              />
              <input
                id="pdp-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ej: Transferencia Mercado Pago"
                className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-border/85 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
              />
            </div>
          </div>

        </form>
      ) : null}
    </BottomSheet>
  );
}
