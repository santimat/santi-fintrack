"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import {
  adjustWalletBalance,
  type WalletActionState,
} from "@/app/billeteras/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import {
  formatArsFromNumber,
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
  const [state, formAction, isPending] = useActionState(
    adjustWalletBalance,
    INITIAL_STATE
  );

  const [currency, setCurrency] = useState<Currency>("ARS");
  const [scope, setScope] = useState<"available" | "total">("available");
  const [targetAmount, setTargetAmount] = useState(
    formatArsFromNumber(wallet.availableArs)
  );
  const [date, setDate] = useState(defaultDate);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const currentVal =
    currency === "USD"
      ? scope === "total"
        ? wallet.totalUsd
        : wallet.availableUsd
      : scope === "total"
        ? wallet.totalArs
        : wallet.availableArs;

  const parsedTarget = Number(parseArsInput(targetAmount));
  const delta = Number.isFinite(parsedTarget)
    ? Math.round((parsedTarget - currentVal) * 100) / 100
    : 0;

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
    setTargetAmount(formatArsFromNumber(val));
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
    setTargetAmount(formatArsFromNumber(val));
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={`Ajustar saldo · ${wallet.name}`}
      description="Ingresá el saldo real que ves hoy en tu billetera. Se registrará un ajuste explícito sin inventar gastos ni ingresos."
    >
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="wallet_id" value={wallet.id} />
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="scope" value={scope} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-pill p-0.5 text-xs font-semibold">
            {(["available", "total"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => switchScope(s)}
                className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                  scope === s
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {s === "available" ? "Disponible" : "Saldo total"}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg bg-pill p-0.5 text-xs font-semibold">
            {(["ARS", "USD"] as const).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => switchCurrency(cur)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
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

        <div className="rounded-xl bg-background border border-border p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between text-muted">
            <span>
              {scope === "available" ? "Disponible actual en FinTrack" : "Saldo total actual en FinTrack"}
            </span>
            <span className="font-semibold text-foreground tabular-nums">
              {fmt(currentVal)}
            </span>
          </div>
          {Math.abs(delta) >= 0.01 ? (
            <div className="flex items-center justify-between pt-1.5 border-t border-border/70">
              <span className="text-muted">Ajuste a registrar</span>
              <span
                className={`font-bold tabular-nums ${
                  delta > 0 ? "text-income" : "text-brand-red"
                }`}
              >
                {delta > 0 ? "+" : "−"}
                {fmt(Math.abs(delta))}
              </span>
            </div>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="adj-target" className="block text-xs font-medium text-foreground">
            {scope === "available" ? "Saldo disponible real" : "Saldo total real"} ({currency})
          </label>
          <CurrencyInput
            id="adj-target"
            name="target_amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={targetAmount}
            onChange={setTargetAmount}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="adj-date" className="block text-xs font-medium text-foreground">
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

          <div className="space-y-1.5">
            <label htmlFor="adj-note" className="block text-xs font-medium text-foreground">
              Motivo <span className="text-muted font-normal">(opcional)</span>
            </label>
            <input
              id="adj-note"
              name="note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Rendimientos, redondeo..."
              className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="h-11 px-4 rounded-xl text-sm font-medium text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending || Math.abs(delta) < 0.01}
            className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium flex items-center justify-center gap-2 hover:bg-ink-soft transition-all disabled:opacity-50 cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <span>Aplicar ajuste</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
