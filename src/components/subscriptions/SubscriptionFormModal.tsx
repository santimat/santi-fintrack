"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, Bell, Loader2 } from "lucide-react";
import {
  createSubscription,
  updateSubscription,
  type SubscriptionActionState,
} from "@/app/suscripciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { WalletIcon } from "@/components/WalletIcon";
import { formatArsFromNumber, getTodayIsoDate } from "@/lib/format";
import {
  formatReminderDaysLabel,
  QUICK_REMINDER_DAYS_OPTIONS,
} from "@/lib/installments";
import {
  addDaysToIsoDate,
  QUICK_TRIAL_DURATION_DAYS,
  type Subscription,
} from "@/lib/subscriptions";
import type { Currency, Reserve, Wallet } from "@/lib/wallets";

const INITIAL_STATE: SubscriptionActionState = {
  status: "idle",
  message: null,
};

interface SubscriptionFormModalProps {
  open: boolean;
  wallets: Wallet[];
  reserves: Reserve[];
  editingSubscription?: Subscription | null;
  onClose: () => void;
}

export function SubscriptionFormModal({
  open,
  wallets,
  reserves,
  editingSubscription = null,
  onClose,
}: SubscriptionFormModalProps) {
  const isEditing = Boolean(editingSubscription);
  const activeWallets = wallets.filter(
    (w) => !w.archived || w.id === editingSubscription?.wallet_id
  );

  const [state, formAction, isPending] = useActionState(
    isEditing ? updateSubscription : createSubscription,
    INITIAL_STATE
  );

  const [name, setName] = useState(editingSubscription?.name ?? "");
  const [amount, setAmount] = useState(
    editingSubscription ? formatArsFromNumber(editingSubscription.amount) : ""
  );
  const [currency, setCurrency] = useState<Currency>(
    editingSubscription?.currency ?? "ARS"
  );
  const [billingDay, setBillingDay] = useState(
    editingSubscription?.billing_day ? String(editingSubscription.billing_day) : ""
  );
  const [billingReminderEnabled, setBillingReminderEnabled] = useState(
    editingSubscription?.billing_reminder_enabled ?? false
  );
  const [billingReminderDays, setBillingReminderDays] = useState(
    editingSubscription?.billing_reminder_days_before ?? 3
  );
  const [walletId, setWalletId] = useState(
    editingSubscription?.wallet_id ?? activeWallets[0]?.id ?? ""
  );
  const [reserveId, setReserveId] = useState(
    editingSubscription?.reserve_id ?? ""
  );
  const [active, setActive] = useState(editingSubscription?.active ?? true);
  const [isTrial, setIsTrial] = useState(editingSubscription?.is_trial ?? false);
  const [trialStartedAt, setTrialStartedAt] = useState(
    editingSubscription?.trial_started_at ?? getTodayIsoDate()
  );
  const [trialEndsAt, setTrialEndsAt] = useState(
    editingSubscription?.trial_ends_at ?? addDaysToIsoDate(getTodayIsoDate(), 30)
  );
  const [trialReminderEnabled, setTrialReminderEnabled] = useState(
    editingSubscription?.trial_reminder_enabled ?? true
  );
  const [trialReminderDays, setTrialReminderDays] = useState(
    editingSubscription?.trial_reminder_days_before ?? 3
  );
  const [note, setNote] = useState(editingSubscription?.note ?? "");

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
      title={isEditing ? "Editar suscripción" : "Nueva suscripción"}
      description="Seguí tus servicios mensuales y pruebas gratis. Podés asociar una billetera y/o reserva habitual."
    >
      <form action={formAction} className="space-y-4">
        {editingSubscription ? (
          <input type="hidden" name="id" value={editingSubscription.id} />
        ) : null}
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="wallet_id" value={walletId} />
        <input type="hidden" name="reserve_id" value={reserveId} />
        <input type="hidden" name="active" value={active ? "true" : "false"} />
        <input type="hidden" name="is_trial" value={isTrial ? "true" : "false"} />
        <input
          type="hidden"
          name="billing_reminder_enabled"
          value={billingReminderEnabled ? "true" : "false"}
        />
        <input
          type="hidden"
          name="billing_reminder_days_before"
          value={String(billingReminderDays)}
        />
        <input
          type="hidden"
          name="trial_reminder_enabled"
          value={trialReminderEnabled ? "true" : "false"}
        />
        <input
          type="hidden"
          name="trial_reminder_days_before"
          value={String(trialReminderDays)}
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
          <label htmlFor="sub-name" className="block text-xs font-medium text-foreground">
            Servicio
          </label>
          <input
            id="sub-name"
            name="name"
            type="text"
            required
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Spotify, Gimnasio, Adobe, Google One..."
            className="w-full h-11 px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
        </div>

        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-8 space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="sub-amount" className="text-xs font-medium text-foreground">
                Monto mensual
              </label>
              <div className="inline-flex rounded-md bg-pill p-0.5 text-[10px] font-semibold">
                {(["ARS", "USD"] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      currency === cur ? "bg-foreground text-background" : "text-muted"
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
            <CurrencyInput
              id="sub-amount"
              name="amount"
              prefix={currency === "USD" ? "US$" : "$"}
              required
              value={amount}
              onChange={setAmount}
            />
          </div>

          <div className="col-span-4 space-y-1.5">
            <label htmlFor="sub-day" className="block text-xs font-medium text-foreground">
              Día cobro
            </label>
            <input
              id="sub-day"
              name="billing_day"
              type="number"
              min={1}
              max={31}
              value={billingDay}
              onChange={(e) => setBillingDay(e.target.value)}
              placeholder="Ej: 15"
              className="w-full h-11 px-3 rounded-xl bg-background border border-border text-sm tabular-nums text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Billetera habitual */}
        {activeWallets.length > 0 ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              Billetera habitual <span className="text-muted font-normal">(opcional)</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setWalletId("")}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                  walletId === ""
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-foreground border-border hover:bg-pill"
                }`}
              >
                Ninguna
              </button>
              {activeWallets.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWalletId(w.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    walletId === w.id
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <WalletIcon kind={w.kind} className="h-3.5 w-3.5 shrink-0" />
                  <span>{w.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Reserva habitual */}
        {reserves.length > 0 ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              Reserva habitual <span className="text-muted font-normal">(opcional)</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setReserveId("")}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                  reserveId === ""
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-foreground border-border hover:bg-pill"
                }`}
              >
                Sin reserva (Disponible)
              </button>
              {reserves.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setReserveId(r.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    reserveId === r.id
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  <span>{r.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Modo prueba gratis vs recordatorio de cobro */}
        <div className="rounded-xl bg-background/70 border border-border p-3.5 space-y-3">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs font-semibold text-foreground">
              Está en período de prueba gratis
            </span>
            <input
              type="checkbox"
              checked={isTrial}
              onChange={(e) => setIsTrial(e.target.checked)}
              className="h-4 w-4 accent-brand-red rounded cursor-pointer"
            />
          </label>

          {isTrial ? (
            <div className="space-y-3 pt-2 border-t border-border/70">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TRIAL_DURATION_DAYS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() =>
                      setTrialEndsAt(addDaysToIsoDate(trialStartedAt, days))
                    }
                    className="px-2 py-1 rounded-lg bg-pill text-[11px] font-medium text-foreground hover:bg-border cursor-pointer"
                  >
                    {days} días
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="sub-trial-start" className="text-[11px] text-muted">
                    Inicio prueba
                  </label>
                  <DatePicker
                    id="sub-trial-start"
                    name="trial_started_at"
                    value={trialStartedAt}
                    onChange={setTrialStartedAt}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sub-trial-end" className="text-[11px] text-muted">
                    Fin prueba
                  </label>
                  <DatePicker
                    id="sub-trial-end"
                    name="trial_ends_at"
                    required
                    value={trialEndsAt}
                    onChange={setTrialEndsAt}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={trialReminderEnabled}
                  onChange={(e) => setTrialReminderEnabled(e.target.checked)}
                  className="h-4 w-4 accent-brand-red rounded cursor-pointer"
                />
                <Bell className="h-3.5 w-3.5 text-muted" />
                <span>Avisar antes de que venza la prueba</span>
              </label>

              {trialReminderEnabled ? (
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REMINDER_DAYS_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setTrialReminderDays(d)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                        trialReminderDays === d
                          ? "bg-foreground text-background"
                          : "bg-pill text-foreground hover:bg-border"
                      }`}
                    >
                      {formatReminderDaysLabel(d)}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2 pt-2 border-t border-border/70">
              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={billingReminderEnabled}
                  onChange={(e) => setBillingReminderEnabled(e.target.checked)}
                  className="h-4 w-4 accent-brand-red rounded cursor-pointer"
                />
                <Bell className="h-3.5 w-3.5 text-muted" />
                <span>Recordarme antes del día de cobro</span>
              </label>

              {billingReminderEnabled ? (
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REMINDER_DAYS_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setBillingReminderDays(d)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                        billingReminderDays === d
                          ? "bg-foreground text-background"
                          : "bg-pill text-foreground hover:bg-border"
                      }`}
                    >
                      {formatReminderDaysLabel(d)}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {isEditing ? (
          <label className="flex items-center justify-between gap-2 rounded-xl bg-background border border-border px-3.5 py-2.5 cursor-pointer">
            <span className="text-xs font-medium text-foreground">Suscripción activa</span>
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="h-4 w-4 accent-brand-red rounded cursor-pointer"
            />
          </label>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="sub-note" className="block text-xs font-medium text-foreground">
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="sub-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Plan familiar, cuenta asociada..."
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
              <span>{isEditing ? "Guardar cambios" : "Guardar suscripción"}</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
