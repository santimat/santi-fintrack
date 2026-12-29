"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import {
  createReserve,
  updateReserve,
  type ReserveActionState,
} from "@/app/reservas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { ColorPicker } from "@/components/ColorPicker";
import { CurrencyInput } from "@/components/CurrencyInput";
import { SelectField } from "@/components/SelectField";
import { BUDGET_TAG_COLORS } from "@/lib/constants";
import { formatArsFromNumber, formatCurrency, formatUsd } from "@/lib/format";
import {
  RESERVE_ALERT_PCT_OPTIONS,
  type Currency,
  type Reserve,
  type ReserveLimitPeriod,
  type WalletWithBalances,
} from "@/lib/wallets";

const INITIAL_STATE: ReserveActionState = {
  status: "idle",
  message: null,
};

interface ReserveFormModalProps {
  open: boolean;
  wallets: WalletWithBalances[];
  editingReserve?: Reserve | null;
  onClose: () => void;
}

export function ReserveFormModal({
  open,
  wallets,
  editingReserve = null,
  onClose,
}: ReserveFormModalProps) {
  const isEditing = Boolean(editingReserve);
  const activeWallets = wallets.filter(
    (w) => !w.archived || w.id === editingReserve?.default_wallet_id
  );

  const [state, formAction, isPending] = useActionState(
    isEditing ? updateReserve : createReserve,
    INITIAL_STATE
  );

  const [name, setName] = useState(editingReserve?.name ?? "");
  const [color, setColor] = useState(
    editingReserve?.color ?? BUDGET_TAG_COLORS[3].hex
  );
  const [monthlyAmount, setMonthlyAmount] = useState(
    editingReserve?.monthly_amount
      ? formatArsFromNumber(editingReserve.monthly_amount)
      : ""
  );
  const [monthlyCurrency, setMonthlyCurrency] = useState<Currency>(
    editingReserve?.monthly_currency ?? "ARS"
  );
  const [goalAmount, setGoalAmount] = useState(
    editingReserve?.goal_amount
      ? formatArsFromNumber(editingReserve.goal_amount)
      : ""
  );
  const [goalCurrency, setGoalCurrency] = useState<Currency>(
    editingReserve?.goal_currency ?? "ARS"
  );
  const [spendingLimit, setSpendingLimit] = useState(
    editingReserve?.spending_limit
      ? formatArsFromNumber(editingReserve.spending_limit)
      : ""
  );
  const [limitPeriod, setLimitPeriod] = useState<ReserveLimitPeriod>(
    editingReserve?.spending_limit_period ?? "monthly"
  );
  const [alertPct, setAlertPct] = useState(
    editingReserve?.spending_limit_alert_pct ?? 80
  );
  const [defaultWalletId, setDefaultWalletId] = useState(
    editingReserve?.default_wallet_id ?? activeWallets[0]?.id ?? ""
  );

  // Opcional al crear: transferir un monto inicial desde una billetera
  const [initialAmount, setInitialAmount] = useState("");
  const [initialCurrency, setInitialCurrency] = useState<Currency>("ARS");
  const [initialWalletId, setInitialWalletId] = useState(
    activeWallets[0]?.id ?? ""
  );
  const [note, setNote] = useState(editingReserve?.note ?? "");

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
      title={isEditing ? "Editar reserva" : "Nueva reserva"}
      description="Apartá dinero real dentro de tus billeteras para un objetivo concreto (puede combinar ARS y USD en distintas billeteras)."
    >
      <form action={formAction} className="space-y-4">
        {editingReserve ? (
          <input type="hidden" name="id" value={editingReserve.id} />
        ) : null}
        <input type="hidden" name="color" value={color} />
        <input type="hidden" name="monthly_currency" value={monthlyCurrency} />
        <input type="hidden" name="goal_currency" value={goalCurrency} />
        <input type="hidden" name="spending_limit_period" value={limitPeriod} />
        <input type="hidden" name="spending_limit_alert_pct" value={String(alertPct)} />
        <input type="hidden" name="default_wallet_id" value={defaultWalletId} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="res-name" className="block text-xs font-medium text-foreground">
            Nombre
          </label>
          <input
            id="res-name"
            name="name"
            type="text"
            required
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Vacaciones, Macbook, Fondo de emergencia..."
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
        </div>

        <ColorPicker value={color} onChange={setColor} />

        {/* Aporte mensual y Meta */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="res-monthly" className="text-xs font-medium text-foreground">
                Aporte mensual <span className="text-muted font-normal">(opc.)</span>
              </label>
              <div className="inline-flex rounded-md bg-pill p-0.5 text-[10px] font-semibold">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setMonthlyCurrency(c)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      monthlyCurrency === c ? "bg-foreground text-background" : "text-muted"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <CurrencyInput
              id="res-monthly"
              name="monthly_amount"
              prefix={monthlyCurrency === "USD" ? "US$" : "$"}
              value={monthlyAmount}
              onChange={setMonthlyAmount}
              placeholder="Ej: 20.000"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="res-goal" className="text-xs font-medium text-foreground">
                Meta <span className="text-muted font-normal">(opc.)</span>
              </label>
              <div className="inline-flex rounded-md bg-pill p-0.5 text-[10px] font-semibold">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setGoalCurrency(c)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      goalCurrency === c ? "bg-foreground text-background" : "text-muted"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <CurrencyInput
              id="res-goal"
              name="goal_amount"
              prefix={goalCurrency === "USD" ? "US$" : "$"}
              value={goalAmount}
              onChange={setGoalAmount}
              placeholder="Ej: 1.500"
            />
          </div>
        </div>

        {/* Transferencia inicial opcional al crear */}
        {!isEditing && activeWallets.length > 0 ? (
          <div className="rounded-xl bg-background/70 border border-border p-3.5 space-y-3">
            <input type="hidden" name="initial_currency" value={initialCurrency} />
            <input type="hidden" name="initial_wallet_id" value={initialWalletId} />

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Apartar plata ahora <span className="text-muted font-normal">(opcional)</span>
              </span>
              <div className="inline-flex rounded-md bg-pill p-0.5 text-[10px] font-semibold">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setInitialCurrency(c)}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      initialCurrency === c ? "bg-foreground text-background" : "text-muted"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <CurrencyInput
              id="res-init-amt"
              name="initial_amount"
              prefix={initialCurrency === "USD" ? "US$" : "$"}
              value={initialAmount}
              onChange={setInitialAmount}
              placeholder="Ej: 20.000"
            />

            {initialAmount ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="res-init-wallet"
                  className="block text-[11px] font-medium text-muted"
                >
                  Sale del Saldo Disponible de
                </label>
                <SelectField
                  id="res-init-wallet"
                  value={initialWalletId}
                  onChange={setInitialWalletId}
                  ariaLabel="Billetera de origen del monto inicial"
                  surface="surface"
                  compact
                  options={activeWallets.map((w) => {
                    const avail =
                      initialCurrency === "USD" ? w.availableUsd : w.availableArs;
                    return {
                      value: w.id,
                      label: w.name,
                      color: w.color,
                      walletKind: w.kind,
                      meta:
                        initialCurrency === "USD"
                          ? formatUsd(avail)
                          : formatCurrency(avail),
                    };
                  })}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Billetera sugerida */}
        {activeWallets.length > 0 ? (
          <div className="space-y-1.5">
            <label
              htmlFor="res-default-wallet"
              className="block text-xs font-medium text-foreground"
            >
              Billetera habitual <span className="text-muted font-normal">(opcional)</span>
            </label>
            <SelectField
              id="res-default-wallet"
              value={defaultWalletId}
              onChange={setDefaultWalletId}
              ariaLabel="Billetera habitual"
              options={[
                { value: "", label: "Ninguna", muted: true },
                ...activeWallets.map((w) => ({
                  value: w.id,
                  label: w.name,
                  color: w.color,
                  walletKind: w.kind,
                })),
              ]}
            />
          </div>
        ) : null}

        {/* Límite de gasto opcional */}
        <div className="rounded-xl bg-background/70 border border-border p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="res-limit" className="text-xs font-medium text-foreground">
              Límite de gasto ARS <span className="text-muted font-normal">(opc.)</span>
            </label>
            <div className="inline-flex rounded-md bg-pill p-0.5 text-[10px] font-semibold">
              {(
                [
                  { id: "monthly", label: "Mensual" },
                  { id: "total", label: "Total" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setLimitPeriod(p.id)}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    limitPeriod === p.id ? "bg-foreground text-background" : "text-muted"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <CurrencyInput
            id="res-limit"
            name="spending_limit"
            prefix="$"
            value={spendingLimit}
            onChange={setSpendingLimit}
            placeholder="Sin límite"
          />

          {spendingLimit ? (
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
              <span>Avisar al alcanzar:</span>
              <div className="inline-flex gap-1">
                {RESERVE_ALERT_PCT_OPTIONS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setAlertPct(pct)}
                    className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                      alertPct === pct
                        ? "bg-foreground text-background"
                        : "bg-pill text-foreground hover:bg-border"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="res-note" className="block text-xs font-medium text-foreground">
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="res-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Detalle opcional..."
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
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
            disabled={isPending}
            className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium flex items-center justify-center gap-2 hover:bg-ink-soft transition-all disabled:opacity-60 cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <span>{isEditing ? "Guardar cambios" : "Crear reserva"}</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
