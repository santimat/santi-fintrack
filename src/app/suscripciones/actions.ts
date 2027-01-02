"use server";

import { revalidatePath } from "next/cache";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import {
  CUSTOM_SERVICE_KEY,
  isMissingSubscriptionColumnError,
  POPULAR_SERVICE_BY_KEY,
  VALID_SUBSCRIPTION_ICON_KEYS,
} from "@/lib/subscriptions";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { mapReserveRow, mapTransactionRow, mapWalletRow } from "@/lib/transactions";
import {
  computeLedgerState,
  makePositionKey,
  parseCurrency,
  type Currency,
} from "@/lib/wallets";

export interface SubscriptionActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

function parsePositiveNumber(raw: FormDataEntryValue | null): number | null {
  const text = String(raw ?? "")
    .trim()
    .replace(",", ".");
  if (!text) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

function parseOptionalDay(raw: FormDataEntryValue | null): {
  value: number | null;
  invalid: boolean;
} {
  const text = String(raw ?? "").trim();
  if (!text) return { value: null, invalid: false };
  const num = Number(text);
  if (!Number.isInteger(num) || num < 1 || num > 31) {
    return { value: null, invalid: true };
  }
  return { value: num, invalid: false };
}

function parseReminderDays(raw: FormDataEntryValue | null): {
  value: number;
  invalid: boolean;
} {
  const text = String(raw ?? "").trim();
  if (!text) return { value: 3, invalid: false };
  const num = Number(text);
  if (!Number.isInteger(num) || num < 0 || num > 30) {
    return { value: 3, invalid: true };
  }
  return { value: num, invalid: false };
}

function revalidateSubscriptionPaths() {
  revalidatePath("/suscripciones");
  revalidatePath("/suscripciones", "layout");
  revalidatePath("/");
  revalidatePath("/billeteras", "layout");
  revalidatePath("/reservas", "layout");
}

function validateSubscriptionForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const amount = parsePositiveNumber(formData.get("amount"));
  const currency: Currency = parseCurrency(String(formData.get("currency") ?? "ARS"));
  const walletId = String(formData.get("wallet_id") ?? "").trim() || null;
  const reserveId = String(formData.get("reserve_id") ?? "").trim() || null;
  const active = String(formData.get("active") ?? "true") !== "false";
  const isTrial = String(formData.get("is_trial") ?? "false") === "true";
  const note = String(formData.get("note") ?? "").trim() || null;

  const rawServiceKey = String(formData.get("service_key") ?? "").trim();
  const serviceKey =
    rawServiceKey === CUSTOM_SERVICE_KEY || POPULAR_SERVICE_BY_KEY.has(rawServiceKey)
      ? rawServiceKey
      : null;

  const rawIcon = String(formData.get("icon") ?? "").trim();
  const icon =
    serviceKey === CUSTOM_SERVICE_KEY && VALID_SUBSCRIPTION_ICON_KEYS.has(rawIcon)
      ? rawIcon
      : null;

  if (!name) {
    return { error: "Escribí el nombre de la suscripción." } as const;
  }
  if (!amount) {
    return { error: "Ingresá un monto mensual válido mayor a 0." } as const;
  }

  const billingDayParsed = parseOptionalDay(formData.get("billing_day"));
  if (billingDayParsed.invalid) {
    return { error: "El día de cobro debe ser un número entre 1 y 31." } as const;
  }

  const billingReminderEnabled =
    !isTrial && String(formData.get("billing_reminder_enabled") ?? "false") === "true";
  const billingDaysParsed = parseReminderDays(formData.get("billing_reminder_days_before"));
  if (billingDaysParsed.invalid) {
    return { error: "Los días de anticipación de cobro deben estar entre 0 y 30." } as const;
  }
  if (billingReminderEnabled && !billingDayParsed.value) {
    return {
      error: "Para activar el recordatorio de cobro, indicá el día del mes (1 al 31).",
    } as const;
  }

  let trialStartedAt: string | null = null;
  let trialEndsAt: string | null = null;
  let trialReminderEnabled = false;
  let trialReminderDaysBefore = 3;

  if (isTrial) {
    const rawStart = String(formData.get("trial_started_at") ?? "").trim();
    const rawEnd = String(formData.get("trial_ends_at") ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawEnd)) {
      return { error: "Indicá la fecha de fin de la prueba gratis." } as const;
    }
    if (rawStart && !/^\d{4}-\d{2}-\d{2}$/.test(rawStart)) {
      return { error: "La fecha de inicio de la prueba no es válida." } as const;
    }
    if (rawStart && rawEnd < rawStart) {
      return {
        error: "La fecha de fin de la prueba no puede ser anterior al inicio.",
      } as const;
    }
    const trialDaysParsed = parseReminderDays(formData.get("trial_reminder_days_before"));
    if (trialDaysParsed.invalid) {
      return { error: "Los días de aviso de prueba deben estar entre 0 y 30." } as const;
    }
    trialStartedAt = rawStart || null;
    trialEndsAt = rawEnd;
    trialReminderEnabled =
      String(formData.get("trial_reminder_enabled") ?? "false") === "true";
    trialReminderDaysBefore = trialDaysParsed.value;
  }

  return {
    error: null,
    data: {
      name,
      amount,
      currency,
      billing_day: billingDayParsed.value,
      billing_reminder_enabled: billingReminderEnabled,
      billing_reminder_days_before: billingDaysParsed.value,
      wallet_id: walletId,
      reserve_id: reserveId,
      active,
      is_trial: isTrial,
      trial_started_at: trialStartedAt,
      trial_ends_at: trialEndsAt,
      trial_reminder_enabled: trialReminderEnabled,
      trial_reminder_days_before: trialReminderDaysBefore,
      note,
    },
    meta: {
      service_key: serviceKey,
      icon,
    },
  } as const;
}

export async function createSubscription(
  _prevState: SubscriptionActionState,
  formData: FormData
): Promise<SubscriptionActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const validation = validateSubscriptionForm(formData);
  if (validation.error) {
    return { status: "error", message: validation.error };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  let { error } = await supabase.from("subscriptions").insert({
    user_id: user.id,
    ...validation.data,
    ...validation.meta,
  });

  if (isMissingSubscriptionColumnError(error)) {
    const retry = await supabase.from("subscriptions").insert({
      user_id: user.id,
      ...validation.data,
    });
    error = retry.error;
  }

  if (error) {
    return { status: "error", message: "No se pudo guardar la suscripción." };
  }

  revalidateSubscriptionPaths();
  return { status: "success", message: "Suscripción creada." };
}

export async function updateSubscription(
  _prevState: SubscriptionActionState,
  formData: FormData
): Promise<SubscriptionActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { status: "error", message: "No se encontró la suscripción." };
  }

  const validation = validateSubscriptionForm(formData);
  if (validation.error) {
    return { status: "error", message: validation.error };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  let { error } = await supabase
    .from("subscriptions")
    .update({
      ...validation.data,
      ...validation.meta,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (isMissingSubscriptionColumnError(error)) {
    const retry = await supabase
      .from("subscriptions")
      .update(validation.data)
      .eq("id", id)
      .eq("user_id", user.id);
    error = retry.error;
  }

  if (error) {
    return { status: "error", message: "No se pudo actualizar la suscripción." };
  }

  revalidateSubscriptionPaths();
  return { status: "success", message: "Suscripción actualizada." };
}

export async function toggleSubscriptionActive(
  subscriptionId: string,
  active: boolean
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const { error } = await supabase
    .from("subscriptions")
    .update({ active })
    .eq("id", subscriptionId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo actualizar el estado." };
  }

  revalidateSubscriptionPaths();
  return { error: null };
}

export async function deleteSubscription(
  subscriptionId: string
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const { error } = await supabase
    .from("subscriptions")
    .delete()
    .eq("id", subscriptionId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar la suscripción." };
  }

  revalidateSubscriptionPaths();
  return { error: null };
}

export async function paySubscription(input: {
  subscriptionId: string;
  name: string;
  amount: number;
  currency: Currency;
  walletId: string;
  reserveId: string | null;
  paidAt?: string;
  note?: string | null;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!input.subscriptionId || !input.walletId || !Number.isFinite(amount) || amount <= 0) {
    return { error: "Completá billetera y monto válidos para registrar el pago." };
  }

  const rawDate = input.paidAt?.trim() ?? "";
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : getTodayArgentinaIsoDate();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  let reserveAmount: number | null = null;
  if (input.reserveId) {
    const [walletsRes, reservesRes, txsRes] = await Promise.all([
      supabase
        .from("wallets")
        .select("id, name, kind, color, initial_balance_ars, initial_balance_usd, archived, note, created_at, updated_at")
        .eq("user_id", user.id),
      supabase
        .from("reserves")
        .select("id, name, color, monthly_amount, monthly_currency, goal_amount, goal_currency, spending_limit, spending_limit_period, spending_limit_alert_pct, default_wallet_id, note, created_at")
        .eq("user_id", user.id),
      supabase
        .from("transactions")
        .select("id, type, name, category, currency, amount, to_currency, to_amount, exchange_rate, from_wallet_id, from_reserve_id, reserve_amount, to_wallet_id, to_reserve_id, subscription_id, transaction_date, note, created_at")
        .eq("user_id", user.id),
    ]);
    const ledger = computeLedgerState(
      (walletsRes.data ?? []).map((r) => mapWalletRow(r as Record<string, unknown>)),
      (reservesRes.data ?? []).map((r) => mapReserveRow(r as Record<string, unknown>)),
      (txsRes.data ?? []).map((r) => mapTransactionRow(r as Record<string, unknown>))
    );
    const pos = ledger.positionsByKey.get(makePositionKey(input.walletId, input.reserveId));
    const availableInReserve = pos
      ? input.currency === "USD"
        ? Math.max(0, pos.usd)
        : Math.max(0, pos.ars)
      : 0;
    reserveAmount = Math.round(Math.min(amount, availableInReserve) * 100) / 100;
  }

  const { error } = await supabase.from("transactions").insert({
    user_id: user.id,
    type: "expense",
    name: input.name.trim() || "Suscripción",
    category: "Suscripciones",
    currency: input.currency,
    amount,
    from_wallet_id: input.walletId,
    from_reserve_id: input.reserveId || null,
    reserve_amount: reserveAmount,
    subscription_id: input.subscriptionId,
    transaction_date: paidAt,
    note: input.note?.trim() || null,
  });

  if (error) {
    return { error: "No se pudo registrar el pago de la suscripción." };
  }

  revalidateSubscriptionPaths();
  return { error: null };
}
