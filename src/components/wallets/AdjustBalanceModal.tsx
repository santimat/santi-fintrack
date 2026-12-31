"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { AlertCircle, Check, FileText } from "lucide-react";
import {
  adjustWalletBalance,
  type WalletActionState,
} from "@/app/billeteras/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { DatePicker } from "@/components/DatePicker";
import { WalletIcon } from "@/components/WalletIcon";
import { GlassButton } from "@/components/ui";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import type { Currency, WalletWithBalances } from "@/lib/wallets";

const INITIAL_STATE: WalletActionState = {
  status: "idle",
  message: null,
};

interface AdjustBalanceModalProps {
  open: boolean;
  wallet: WalletWithBalances;
  defaultDate: string;
  onClose: () => void;
}

export function AdjustBalanceModal({
  open,
  wallet,
  defaultDate,
  onClose,
}: AdjustBalanceModalProps) {
  const formId = useId();
  const [state, formAction, isPending] = useActionState(
    adjustWalletBalance,
    INITIAL_STATE
  );

  const [currency, setCurrency] = useState<Currency>("ARS");
  const [scope, setScope] = useState<"available" | "total">("total");
  const [targetAmount, setTargetAmount] = useState(() =>
    wallet.totalArs > 0 ? formatArsFromNumber(wallet.totalArs) : "0"
  );
  const [date, setDate] = useState(defaultDate);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const currentTotal = currency === "USD" ? wallet.totalUsd : wallet.totalArs;
  const currentAvailable =
    currency === "USD" ? wallet.availableUsd : wallet.availableArs;
  const currentReserved =
    currency === "USD" ? wallet.reservedUsd : wallet.reservedArs;
  const currentVal = scope === "total" ? currentTotal : currentAvailable;

  const rawParsed = parseArsInput(targetAmount);
  const parsedTarget = rawParsed === "" ? NaN : Number(rawParsed);
  const delta = Number.isFinite(parsedTarget)
    ? Math.round((parsedTarget - currentVal) * 100) / 100
    : 0;
  const hasDelta = Math.abs(delta) >= 0.01;
  const isPositive = delta > 0;
  const freeAfter = Math.round((currentAvailable + delta) * 100) / 100;

  const fmt = (n: number) =>
    currency === "USD" ? formatUsd(n) : formatCurrency(n);

  function switchCurrency(next: Currency) {
    setCurrency(next);
    const val =
      next === "USD"
        ? scope === "total"
          ? wallet.totalUsd
          : wallet.availableUsd
        : scope === "total"
          ? wallet.totalArs
          : wallet.availableArs;
    setTargetAmount(val > 0 ? formatArsFromNumber(val) : "0");
  }

  function switchScope(next: "available" | "total") {
    setScope(next);
    const val =
      currency === "USD"
        ? next === "total"
          ? wallet.totalUsd
          : wallet.availableUsd
        : next === "total"
          ? wallet.totalArs
          : wallet.availableArs;
    setTargetAmount(val > 0 ? formatArsFromNumber(val) : "0");
  }

  const heroBorderClass = !hasDelta
    ? "border-border"
    : isPositive
      ? "border-[rgba(30,107,69,0.34)] shadow-[0_2px_8px_rgba(30,107,69,0.06)]"
      : "border-[rgba(168,35,35,0.34)] shadow-[0_2px_8px_rgba(168,35,35,0.06)]";

  const prefixColorClass = !hasDelta
    ? "text-muted"
    : isPositive
      ? "text-income"
      : "text-brand-red";

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title="Ajustar saldo"
      description={`${wallet.name} · Conciliá el saldo real con tu app o banco.`}
      footer={
        <>
          {/* Desktop Footer */}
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
              disabled={!hasDelta}
              icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
              label={isPending ? "Guardando..." : "Aplicar ajuste"}
            />
          </div>

          {/* Mobile Footer */}
          <div className="flex sm:hidden flex-col gap-1.5">
            <GlassButton
              type="submit"
              form={formId}
              tone="primary"
              size="md"
              fullWidth
              loading={isPending}
              disabled={!hasDelta}
              icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
              label={isPending ? "Guardando..." : "Aplicar ajuste"}
              className="h-[46px] text-[14px]"
            />
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="w-full h-8 text-xs font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </>
      }
    >
      <form id={formId} action={formAction} className="space-y-3.5">
        <input type="hidden" name="wallet_id" value={wallet.id} />
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="scope" value={scope} />
        <input
          type="hidden"
          name="target_amount"
          value={Number.isFinite(parsedTarget) ? String(parsedTarget) : ""}
        />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[13px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red font-medium"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Referencia de saldo actual + scope */}
        <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/85 px-3.5 py-3 shadow-[inset_0_1px_0_var(--glass-inset)] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] overflow-hidden text-[#FFFBF7]"
                style={{ backgroundColor: wallet.color }}
              >
                <WalletIcon kind={wallet.kind} name={wallet.name} className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
                  Saldo actual en FinTrack
                </div>
                <div className="text-[11px] text-muted truncate tabular-nums">
                  Libre {fmt(currentAvailable)} + Reservado{" "}
                  {fmt(currentReserved)}
                </div>
              </div>
            </div>
            <span className="font-mono text-[15px] sm:text-[16px] font-bold text-foreground tabular-nums shrink-0">
              {fmt(currentTotal)}
            </span>
          </div>

          <div className="inline-flex self-start rounded-full bg-pill p-0.5 text-[11px] font-semibold">
            {(
              [
                { value: "total", label: "Saldo total" },
                { value: "available", label: "Solo disponible" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => switchScope(opt.value)}
                className={`h-[24px] px-2.5 rounded-full transition-colors cursor-pointer ${
                  scope === opt.value
                    ? "bg-foreground text-background shadow-sm"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Hero box editable */}
        <div
          className={`p-3.5 sm:px-4 sm:py-3.5 rounded-[18px] sm:rounded-[var(--radius-lg)] bg-surface border-[1.5px] transition-colors flex flex-col gap-2 ${heroBorderClass}`}
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="adj-target"
              className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted"
            >
              {scope === "total" ? "Saldo real actual" : "Saldo disponible real"}
            </label>
            <div className="inline-flex p-0.5 rounded-full bg-pill gap-0.5">
              {(["ARS", "USD"] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => switchCurrency(cur)}
                  className={`h-[22px] px-2.5 rounded-full font-mono text-[10px] font-bold transition-colors cursor-pointer ${
                    currency === cur
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
              <span
                className={`font-mono text-[16px] sm:text-[18px] font-bold shrink-0 ${prefixColorClass}`}
              >
                {currency === "USD" ? "US$" : "$"}
              </span>
              <input
                id="adj-target"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(formatArsInput(e.target.value))}
                placeholder="0"
                className="w-full bg-transparent font-mono text-[26px] sm:text-[30px] font-extrabold tracking-[-0.03em] tabular-nums text-foreground placeholder:text-muted/40 focus:outline-none"
              />
            </div>

            {hasDelta ? (
              <span
                className={`px-2.5 py-1 rounded-full font-mono text-[11px] sm:text-[12px] font-bold tabular-nums shrink-0 ${
                  isPositive
                    ? "bg-income-soft text-income"
                    : "bg-brand-red-soft text-brand-red"
                }`}
              >
                {isPositive ? "+" : "−"}
                {fmt(Math.abs(delta))}
              </span>
            ) : null}
          </div>
        </div>

        {/* Explicación del impacto */}
        {hasDelta ? (
          <div
            className={`flex items-start gap-2 px-3 py-2.5 rounded-[13px] border text-[11px] sm:text-[12px] leading-[1.4] ${
              isPositive
                ? "bg-income-soft border-[rgba(30,107,69,0.18)] text-income"
                : "bg-brand-red-soft border-[rgba(168,35,35,0.18)] text-brand-red"
            }`}
          >
            <Check
              className="h-[14px] w-[14px] shrink-0 mt-0.5"
              strokeWidth={2.4}
            />
            <span>
              Se asentará un{" "}
              <strong>
                ajuste {isPositive ? "positivo" : "negativo"} de{" "}
                {isPositive ? "+" : "−"}
                {fmt(Math.abs(delta))}
              </strong>{" "}
              en tu saldo libre (pasará a <strong>{fmt(freeAfter)}</strong>).
              Tus reservas ({fmt(currentReserved)}) no se modifican.
            </span>
          </div>
        ) : (
          <div className="px-3 py-2 rounded-[12px] bg-glass-subtle border border-border/75 text-[11px] text-muted">
            El monto coincide con tu saldo actual. Editá el valor real para
            registrar la conciliación.
          </div>
        )}

        {/* Fecha + Motivo */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.3fr] gap-2.5">
          <div className="space-y-1">
            <label
              htmlFor="adj-date"
              className="block text-xs font-semibold text-foreground pl-0.5"
            >
              Fecha
            </label>
            <DatePicker
              id="adj-date"
              name="transaction_date"
              required
              value={date}
              onChange={setDate}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="adj-note"
              className="block text-xs font-semibold text-foreground pl-0.5"
            >
              Motivo{" "}
              <span className="text-muted font-normal">(opc.)</span>
            </label>
            <div className="relative">
              <FileText className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
              <input
                id="adj-note"
                name="note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ej: Conciliación fin de mes"
                className="w-full h-11 pl-9 pr-3 rounded-[13px] bg-glass-strong border border-border/90 text-[13px] text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red"
              />
            </div>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
