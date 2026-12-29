"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, Loader2, TrendingUp } from "lucide-react";
import {
  createWallet,
  updateWallet,
  type WalletActionState,
} from "@/app/billeteras/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { WalletIcon } from "@/components/WalletIcon";
import { BUDGET_TAG_COLORS } from "@/lib/constants";
import { formatArsFromNumber } from "@/lib/format";
import {
  WALLET_KIND_OPTIONS,
  type Wallet,
  type WalletKind,
} from "@/lib/wallets";
import {
  YIELD_PROVIDERS,
  type WalletYieldMode,
  type YieldProviderRate,
} from "@/lib/yields";

const INITIAL_STATE: WalletActionState = {
  status: "idle",
  message: null,
};

interface WalletFormModalProps {
  open: boolean;
  editingWallet?: Wallet | null;
  yieldRates?: Record<string, YieldProviderRate>;
  onClose: () => void;
}

export function WalletFormModal({
  open,
  editingWallet = null,
  yieldRates = {},
  onClose,
}: WalletFormModalProps) {
  const isEditing = Boolean(editingWallet);
  const [state, formAction, isPending] = useActionState(
    isEditing ? updateWallet : createWallet,
    INITIAL_STATE
  );

  const [name, setName] = useState(editingWallet?.name ?? "");
  const [kind, setKind] = useState<WalletKind>(editingWallet?.kind ?? "wallet");
  const [color, setColor] = useState(editingWallet?.color ?? "#2E2A28");
  const [initialArs, setInitialArs] = useState(
    editingWallet && editingWallet.initial_balance_ars > 0
      ? formatArsFromNumber(editingWallet.initial_balance_ars)
      : ""
  );
  const [initialUsd, setInitialUsd] = useState(
    editingWallet && editingWallet.initial_balance_usd > 0
      ? formatArsFromNumber(editingWallet.initial_balance_usd)
      : ""
  );
  const [note, setNote] = useState(editingWallet?.note ?? "");
  const [yieldMode, setYieldMode] = useState<WalletYieldMode>(
    editingWallet?.yield_mode ?? "none"
  );
  const [yieldProvider, setYieldProvider] = useState(
    editingWallet?.yield_provider ?? "mercado_pago"
  );
  const [yieldTna, setYieldTna] = useState(
    editingWallet?.yield_tna ? String(editingWallet.yield_tna) : ""
  );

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
      title={isEditing ? "Editar billetera" : "Nueva billetera"}
      description="Cada billetera representa un lugar real donde guardás dinero (en ARS, USD o ambos)."
    >
      <form action={formAction} className="space-y-4">
        {editingWallet ? (
          <input type="hidden" name="id" value={editingWallet.id} />
        ) : null}
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="color" value={color} />
        <input type="hidden" name="yield_mode" value={yieldMode} />
        <input
          type="hidden"
          name="yield_provider"
          value={yieldMode === "synced" ? yieldProvider : ""}
        />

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
          <label htmlFor="wallet-name" className="block text-xs font-medium text-foreground">
            Nombre
          </label>
          <input
            id="wallet-name"
            name="name"
            type="text"
            required
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Mercado Pago, Efectivo, Banco Galicia, Ualá..."
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-foreground">Tipo</span>
          <div className="grid grid-cols-2 gap-2">
            {WALLET_KIND_OPTIONS.map((opt) => {
              const selected = kind === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setKind(opt.value)}
                  className={`inline-flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    selected
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <WalletIcon kind={opt.value} className="h-4 w-4 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-foreground">Color</span>
          <div className="flex flex-wrap gap-2">
            {BUDGET_TAG_COLORS.map((c) => {
              const selected = color === c.hex;
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  aria-label={c.label}
                  className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                    selected ? "ring-2 ring-offset-2 ring-foreground scale-110" : "hover:scale-105"
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="wallet-init-ars" className="block text-xs font-medium text-foreground">
              Saldo inicial ARS <span className="text-muted font-normal">(opcional)</span>
            </label>
            <CurrencyInput
              id="wallet-init-ars"
              name="initial_balance_ars"
              prefix="$"
              value={initialArs}
              onChange={setInitialArs}
              placeholder="0"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="wallet-init-usd" className="block text-xs font-medium text-foreground">
              Saldo inicial USD <span className="text-muted font-normal">(opcional)</span>
            </label>
            <CurrencyInput
              id="wallet-init-usd"
              name="initial_balance_usd"
              prefix="US$"
              value={initialUsd}
              onChange={setInitialUsd}
              placeholder="0"
            />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background/60 p-3.5 space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-brand-green shrink-0" />
            <div>
              <p className="text-xs font-semibold text-foreground">
                Rendimiento anual (TNA)
              </p>
              <p className="text-[11px] text-muted">
                Estima rendimientos diarios sobre el Saldo Total en ARS.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-pill">
            {(
              [
                { value: "none", label: "Sin TNA" },
                { value: "synced", label: "Sincronizado" },
                { value: "manual", label: "Manual" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setYieldMode(opt.value)}
                className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  yieldMode === opt.value
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {yieldMode === "synced" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="wallet-yield-provider"
                className="block text-[11px] font-medium text-muted"
              >
                Billetera / Fondo (ArgentinaDatos)
              </label>
              <select
                id="wallet-yield-provider"
                value={yieldProvider}
                onChange={(e) => setYieldProvider(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-foreground"
              >
                {YIELD_PROVIDERS.map((p) => {
                  const rate = yieldRates[p.id];
                  return (
                    <option key={p.id} value={p.id}>
                      {p.label}
                      {rate ? ` · ${rate.tna.toFixed(2)}% TNA` : ""}
                    </option>
                  );
                })}
              </select>
              {yieldRates[yieldProvider] ? (
                <p className="text-[11px] text-muted">
                  TNA actual:{" "}
                  <span className="font-semibold text-brand-green tabular-nums">
                    {yieldRates[yieldProvider].tna.toFixed(2)}%
                  </span>
                  {yieldRates[yieldProvider].capArs
                    ? ` · Tope remunerado: $${yieldRates[yieldProvider].capArs.toLocaleString("es-AR")}`
                    : ""}
                </p>
              ) : null}
            </div>
          ) : null}

          {yieldMode === "manual" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="wallet-yield-tna"
                className="block text-[11px] font-medium text-muted"
              >
                Tasa Nominal Anual (% TNA)
              </label>
              <div className="relative">
                <input
                  id="wallet-yield-tna"
                  name="yield_tna"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="1000"
                  required
                  value={yieldTna}
                  onChange={(e) => setYieldTna(e.target.value)}
                  placeholder="Ej: 28.5"
                  className="w-full h-10 pl-3 pr-8 rounded-xl bg-background border border-border text-sm text-foreground tabular-nums placeholder:text-muted/60 focus:outline-none focus:border-foreground"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">
                  %
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="wallet-note" className="block text-xs font-medium text-foreground">
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="wallet-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: Alias, cuenta sueldo, caja de ahorro..."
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
              <span>{isEditing ? "Guardar cambios" : "Crear billetera"}</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
