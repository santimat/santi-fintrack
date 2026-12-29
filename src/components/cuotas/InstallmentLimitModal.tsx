"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, Loader2, ShieldAlert } from "lucide-react";
import {
  saveInstallmentSettings,
  type InstallmentActionState,
} from "@/app/cuotas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { RESERVE_ALERT_PCT_OPTIONS } from "@/lib/wallets";
import { formatArsFromNumber, formatCurrency } from "@/lib/format";
import type { InstallmentSettings } from "@/lib/installments";

const INITIAL_STATE: InstallmentActionState = {
  status: "idle",
  message: null,
};

interface InstallmentLimitModalProps {
  open: boolean;
  settings: InstallmentSettings;
  currentMonthlyArs: number;
  onClose: () => void;
}

export function InstallmentLimitModal({
  open,
  settings,
  currentMonthlyArs,
  onClose,
}: InstallmentLimitModalProps) {
  const [state, formAction, isPending] = useActionState(
    saveInstallmentSettings,
    INITIAL_STATE
  );

  const [monthlyLimit, setMonthlyLimit] = useState(
    settings.monthly_limit
      ? formatArsFromNumber(Number(settings.monthly_limit))
      : ""
  );
  const [alertPct, setAlertPct] = useState<number>(settings.alert_pct || 80);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title="Límite mensual en cuotas"
      description="Definí un tope mensual solo para advertirte cuando estés cerca o lo superes. No bloquea la carga de nuevas cuotas."
    >
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="alert_pct" value={String(alertPct)} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        <div className="rounded-xl bg-background/70 border border-border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-muted">Tu compromiso mensual actual</span>
          <span className="font-semibold text-foreground tabular-nums">
            {formatCurrency(currentMonthlyArs)}
          </span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="installment-monthly-limit"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-warning shrink-0" />
            <span>Monto máximo mensual (ARS)</span>
          </label>
          <CurrencyInput
            id="installment-monthly-limit"
            name="monthly_limit"
            value={monthlyLimit}
            onChange={setMonthlyLimit}
            placeholder="Dejalo vacío para desactivar"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-foreground">
            Advertir al alcanzar
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {RESERVE_ALERT_PCT_OPTIONS.map((pct) => {
              const selected = alertPct === pct;
              return (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setAlertPct(pct)}
                  className={`h-9 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    selected
                      ? "bg-foreground text-background"
                      : "bg-pill text-foreground hover:bg-border"
                  }`}
                >
                  {pct}%
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 flex items-center justify-between gap-2">
          {settings.monthly_limit ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => setMonthlyLimit("")}
              className="h-11 px-3 rounded-xl text-xs font-medium text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
            >
              Limpiar monto
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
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
              disabled={isPending}
              className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-ink-soft transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <span>Guardar límite</span>
              )}
            </button>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
