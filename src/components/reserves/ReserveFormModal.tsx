"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { AlertCircle, FileText, Plus, Save, Tag } from "lucide-react";
import {
  createReserve,
  updateReserve,
  type ReserveActionState,
} from "@/app/reservas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { ColorPicker } from "@/components/ColorPicker";
import { CurrencyInput } from "@/components/CurrencyInput";
import { SelectField } from "@/components/SelectField";
import { GlassButton } from "@/components/ui";
import { BUDGET_TAG_COLORS, normalizeHexColor } from "@/lib/constants";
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

const PRESET_HEX_SET = new Set<string>(
  BUDGET_TAG_COLORS.map((c) => c.hex.toUpperCase())
);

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
  const formId = useId();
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

  const normalizedColor = normalizeHexColor(color, BUDGET_TAG_COLORS[3].hex);
  const isCustomColor = !PRESET_HEX_SET.has(normalizedColor);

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
      footer={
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
              icon={
                isEditing ? (
                  <Save className="h-4 w-4" />
                ) : (
                  <Plus className="h-4 w-4" strokeWidth={2.4} />
                )
              }
              label={
                isPending
                  ? "Guardando..."
                  : isEditing
                    ? "Guardar cambios"
                    : "Crear reserva"
              }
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
              icon={
                isEditing ? (
                  <Save className="h-4 w-4" />
                ) : (
                  <Plus className="h-4 w-4" strokeWidth={2.4} />
                )
              }
              label={
                isPending
                  ? "Guardando..."
                  : isEditing
                    ? "Guardar cambios"
                    : "Crear reserva"
              }
              className="h-12 text-[14px]"
            />
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="w-full h-[34px] text-[12px] font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </>
      }
    >
      <form id={formId} action={formAction} className="space-y-3.5">
        {editingReserve ? (
          <input type="hidden" name="id" value={editingReserve.id} />
        ) : null}
        <input type="hidden" name="color" value={normalizedColor} />
        <input type="hidden" name="monthly_currency" value={monthlyCurrency} />
        <input type="hidden" name="goal_currency" value={goalCurrency} />
        <input type="hidden" name="spending_limit_period" value={limitPeriod} />
        <input
          type="hidden"
          name="spending_limit_alert_pct"
          value={String(alertPct)}
        />
        <input type="hidden" name="default_wallet_id" value={defaultWalletId} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs font-medium text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Nombre */}
        <div className="space-y-1.5">
          <label
            htmlFor="res-name"
            className="block text-[12px] font-semibold text-foreground pl-0.5"
          >
            Nombre
          </label>
          <div className="relative">
            <Tag
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 z-10 h-4 w-4 text-muted"
            />
            <input
              id="res-name"
              name="name"
              type="text"
              required
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Vacaciones, Macbook, Fondo de emergencia..."
              className="w-full h-11 pl-10 pr-3.5 rounded-[14px] bg-glass-subtle backdrop-blur-[16px] border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-sm font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
            />
          </div>
        </div>

        {/* Color identificador (ColorPicker con selector libre) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-foreground pl-0.5">
              Color identificador
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-glass-subtle border border-border font-mono text-[10px] font-semibold text-muted">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: normalizedColor }}
              />
              <span>
                {normalizedColor}
                {isCustomColor ? " · Libre" : ""}
              </span>
            </span>
          </div>
          <ColorPicker value={normalizedColor} onChange={setColor} label="" />
        </div>

        {/* Aporte mensual y Meta */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="res-monthly"
                className="text-[12px] font-semibold leading-tight text-foreground pl-0.5"
              >
                Aporte mensual{" "}
                <span className="text-muted font-normal">(opc.)</span>
              </label>
              <div className="inline-flex shrink-0 rounded-full bg-pill p-0.5 gap-0.5">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setMonthlyCurrency(c)}
                    className={`h-5 px-2 rounded-full font-mono text-[10px] font-bold transition-all cursor-pointer ${
                      monthlyCurrency === c
                        ? "bg-foreground text-background shadow-xs"
                        : "text-muted hover:text-foreground"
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
              placeholder="Ej: 80.000"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="res-goal"
                className="text-[12px] font-semibold text-foreground pl-0.5"
              >
                Meta <span className="text-muted font-normal">(opc.)</span>
              </label>
              <div className="inline-flex rounded-full bg-pill p-0.5 gap-0.5">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setGoalCurrency(c)}
                    className={`h-5 px-2 rounded-full font-mono text-[10px] font-bold transition-all cursor-pointer ${
                      goalCurrency === c
                        ? "bg-foreground text-background shadow-xs"
                        : "text-muted hover:text-foreground"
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
              placeholder="Ej: 1.200"
            />
          </div>
        </div>

        {/* Transferencia inicial opcional al crear */}
        {!isEditing && activeWallets.length > 0 ? (
          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] p-3.5 space-y-2.5">
            <input
              type="hidden"
              name="initial_currency"
              value={initialCurrency}
            />
            <input
              type="hidden"
              name="initial_wallet_id"
              value={initialWalletId}
            />

            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-foreground">
                Apartar plata ahora{" "}
                <span className="text-muted font-normal">(opcional)</span>
              </span>
              <div className="inline-flex rounded-full bg-pill p-0.5 gap-0.5">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setInitialCurrency(c)}
                    className={`h-5 px-2 rounded-full font-mono text-[10px] font-bold transition-all cursor-pointer ${
                      initialCurrency === c
                        ? "bg-foreground text-background shadow-xs"
                        : "text-muted hover:text-foreground"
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
              placeholder="Ej: 120.000"
            />

            {initialAmount ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="res-init-wallet"
                  className="block text-[11px] font-semibold text-muted pl-0.5"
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
                      initialCurrency === "USD"
                        ? w.availableUsd
                        : w.availableArs;
                    return {
                      value: w.id,
                      label: w.name,
                      color: w.color,
                      walletKind: w.kind,
                      meta: `Disp: ${
                        initialCurrency === "USD"
                          ? formatUsd(avail)
                          : formatCurrency(avail)
                      }`,
                    };
                  })}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Billetera habitual */}
        {activeWallets.length > 0 ? (
          <div className="space-y-1.5">
            <label
              htmlFor="res-default-wallet"
              className="block text-[12px] font-semibold text-foreground pl-0.5"
            >
              Billetera habitual{" "}
              <span className="text-muted font-normal">(opcional)</span>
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
        <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="res-limit"
              className="text-[12px] font-bold text-foreground"
            >
              Límite de gasto ARS{" "}
              <span className="text-muted font-normal">(opc.)</span>
            </label>
            <div className="inline-flex rounded-full bg-pill p-0.5 gap-0.5">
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
                  className={`h-5 px-2.5 rounded-full text-[10px] font-bold transition-all cursor-pointer ${
                    limitPeriod === p.id
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground"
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
                    className={`h-6 px-2.5 rounded-full font-mono text-[10px] font-bold transition-all cursor-pointer ${
                      alertPct === pct
                        ? "bg-foreground text-background shadow-xs"
                        : "bg-pill text-muted hover:text-foreground"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Nota */}
        <div className="space-y-1.5">
          <label
            htmlFor="res-note"
            className="block text-[12px] font-semibold text-foreground pl-0.5"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <FileText
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 z-10 h-4 w-4 text-muted"
            />
            <input
              id="res-note"
              name="note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Detalle opcional..."
              className="w-full h-11 pl-10 pr-3.5 rounded-[14px] bg-glass-subtle backdrop-blur-[16px] border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
            />
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
