"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { AlertCircle, Check, ShieldAlert } from "lucide-react";
import {
  saveInstallmentSettings,
  type InstallmentActionState,
} from "@/app/cuotas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { GlassButton } from "@/components/ui";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  parseArsInput,
} from "@/lib/format";
import type { InstallmentSettings } from "@/lib/installments";
import {
  computeReserveLimitMetrics,
  RESERVE_ALERT_PCT_OPTIONS,
} from "@/lib/wallets";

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
  const formId = useId();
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

  const numericLimitStr = parseArsInput(monthlyLimit);
  const parsedLimit = Number(numericLimitStr) || 0;
  const effectiveLimit = parsedLimit > 0 ? parsedLimit : null;
  const alertThresholdAmount = effectiveLimit
    ? Math.round((effectiveLimit * alertPct) / 100)
    : null;

  const { limitProgress, limitStatus } = computeReserveLimitMetrics(
    effectiveLimit,
    alertPct,
    currentMonthlyArs
  );
  const roundedProgress = Math.round(limitProgress ?? 0);

  const barColorClass =
    limitStatus === "exceeded"
      ? "bg-brand-red"
      : limitStatus === "warning"
        ? "bg-warning"
        : "bg-foreground";

  const statusTextClass =
    limitStatus === "exceeded"
      ? "text-brand-red"
      : limitStatus === "warning"
        ? "text-warning"
        : "text-income";

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title="Límite mensual en cuotas"
      description="Definí un tope mensual solo para advertirte cuando estés cerca o lo superes. No bloquea la carga de nuevas cuotas."
      footer={
        <div className="flex items-center justify-between gap-2.5">
          {monthlyLimit || settings.monthly_limit ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => setMonthlyLimit("")}
              className="px-2.5 py-2 rounded-[10px] text-[12px] font-semibold text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              Limpiar monto
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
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
              label={isPending ? "Guardando..." : "Guardar límite"}
            />
          </div>
        </div>
      }
    >
      <form id={formId} action={formAction} className="space-y-4">
        <input type="hidden" name="alert_pct" value={String(alertPct)} />
        <input type="hidden" name="monthly_limit" value={numericLimitStr} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[12px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Current monthly commitment summary */}
        <div className="glass-well rounded-[14px] px-3.5 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] text-muted">
              Tu compromiso mensual actual
            </div>
            {effectiveLimit ? (
              <div className={`mt-0.5 text-[11px] font-semibold ${statusTextClass}`}>
                {roundedProgress}% del tope configurado
              </div>
            ) : (
              <div className="mt-0.5 text-[11px] text-muted">
                Sin tope activo
              </div>
            )}
          </div>
          <span className="font-mono text-[18px] font-bold text-foreground tabular-nums shrink-0">
            {formatCurrency(currentMonthlyArs)}
          </span>
        </div>

        {/* Currency Input (Doop hero style) */}
        <div className="space-y-1.5">
          <label
            htmlFor="installment-monthly-limit"
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-foreground"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-warning shrink-0" />
            <span>Monto máximo mensual (ARS)</span>
          </label>
          <div className="glass-well rounded-[14px] h-[54px] px-4 flex items-center gap-2 bg-glass-strong focus-within:border-brand-red focus-within:ring-2 focus-within:ring-brand-red/30 transition-all">
            <span className="font-mono text-[20px] font-bold text-muted select-none">
              $
            </span>
            <input
              id="installment-monthly-limit"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={monthlyLimit}
              onChange={(e) => setMonthlyLimit(formatArsInput(e.target.value))}
              placeholder="Sin límite"
              className="w-full bg-transparent font-mono text-[24px] sm:text-[26px] font-bold tracking-[-0.03em] text-foreground placeholder:text-muted/50 placeholder:text-[18px] placeholder:font-medium tabular-nums focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted px-0.5">
            <span>Dejalo vacío para desactivar</span>
            {alertThresholdAmount !== null ? (
              <span className="font-mono tabular-nums">
                Alerta en {formatCurrency(alertThresholdAmount)}
              </span>
            ) : null}
          </div>
        </div>

        {/* Alert Percentage Options (70%, 80%, 90%) */}
        <div className="space-y-2">
          <span className="block text-[12px] font-semibold text-foreground">
            Advertir al alcanzar
          </span>
          <div className="grid grid-cols-3 gap-2">
            {RESERVE_ALERT_PCT_OPTIONS.map((pct) => {
              const selected = alertPct === pct;
              return (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setAlertPct(pct)}
                  className={`h-10 rounded-[12px] border font-mono text-[13px] font-bold tabular-nums inline-flex items-center justify-center transition-all cursor-pointer ${
                    selected
                      ? "bg-foreground text-background border-transparent shadow-[0_2px_6px_rgba(74,62,54,0.10)]"
                      : "bg-pill text-foreground border-transparent hover:bg-border/80"
                  }`}
                >
                  {pct}%
                </button>
              );
            })}
          </div>
        </div>

        {/* Live mini progress preview */}
        {effectiveLimit ? (
          <div className="h-[6px] rounded-full bg-pill overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
              style={{ width: `${Math.min(100, Math.max(0, roundedProgress))}%` }}
            />
          </div>
        ) : null}

      </form>
    </BottomSheet>
  );
}
