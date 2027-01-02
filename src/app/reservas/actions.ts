"use server";

import { revalidatePath } from "next/cache";
import { BUDGET_TAG_COLORS, normalizeHexColor } from "@/lib/constants";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { normalizeTransactionTime } from "@/lib/transactions";
import {
  parseCurrency,
  type Currency,
  type ReserveLimitPeriod,
} from "@/lib/wallets";

export interface ReserveActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const VALID_LIMIT_PERIODS = new Set<ReserveLimitPeriod>(["monthly", "total"]);

function parseAlertPct(raw: FormDataEntryValue | null): number {
  const num = Number(String(raw ?? "").trim());
  if (!Number.isInteger(num) || num < 50 || num > 99) return 80;
  return num;
}

function parseOptionalPositiveNumber(raw: FormDataEntryValue | null): {
  value: number | null;
  invalid: boolean;
} {
  const text = String(raw ?? "")
    .trim()
    .replace(",", ".");
  if (!text) return { value: null, invalid: false };
  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0) {
    return { value: null, invalid: true };
  }
  return { value: Math.round(num * 100) / 100, invalid: false };
}

function revalidateReservePaths() {
  revalidatePath("/reservas", "layout");
  revalidatePath("/billeteras", "layout");
  revalidatePath("/");
  revalidatePath("/dolar");
  revalidatePath("/suscripciones");
  revalidatePath("/cuotas");
}

export async function createReserve(
  _prevState: ReserveActionState,
  formData: FormData
): Promise<ReserveActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const rawColor = String(formData.get("color") ?? "").trim();
  const color = normalizeHexColor(rawColor, BUDGET_TAG_COLORS[3].hex);
  const monthlyCurrency: Currency = parseCurrency(String(formData.get("monthly_currency") ?? "ARS"));
  const goalCurrency: Currency = parseCurrency(String(formData.get("goal_currency") ?? "ARS"));
  const defaultWalletId = String(formData.get("default_wallet_id") ?? "").trim() || null;
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!name) {
    return { status: "error", message: "Escribí un nombre para la reserva." };
  }

  const monthlyParsed = parseOptionalPositiveNumber(formData.get("monthly_amount"));
  if (monthlyParsed.invalid) {
    return { status: "error", message: "El aporte mensual debe ser un monto válido mayor a 0." };
  }

  const goalParsed = parseOptionalPositiveNumber(formData.get("goal_amount"));
  if (goalParsed.invalid) {
    return { status: "error", message: "La meta debe ser un monto válido mayor a 0." };
  }

  const limitParsed = parseOptionalPositiveNumber(formData.get("spending_limit"));
  if (limitParsed.invalid) {
    return { status: "error", message: "El límite de gasto debe ser un monto válido mayor a 0." };
  }

  const rawLimitPeriod = String(formData.get("spending_limit_period") ?? "monthly") as ReserveLimitPeriod;
  const spendingLimitPeriod: ReserveLimitPeriod = VALID_LIMIT_PERIODS.has(rawLimitPeriod)
    ? rawLimitPeriod
    : "monthly";
  const spendingLimitAlertPct = parseAlertPct(formData.get("spending_limit_alert_pct"));

  // Transferencia inicial opcional desde una billetera real
  const initialAmountParsed = parseOptionalPositiveNumber(formData.get("initial_amount"));
  if (initialAmountParsed.invalid) {
    return { status: "error", message: "El monto inicial a reservar debe ser mayor a 0." };
  }
  const initialCurrency: Currency = parseCurrency(String(formData.get("initial_currency") ?? "ARS"));
  const initialWalletId =
    String(formData.get("initial_wallet_id") ?? "").trim() || defaultWalletId;

  if (initialAmountParsed.value && !initialWalletId) {
    return {
      status: "error",
      message: "Elegí de qué billetera sale el monto inicial a reservar.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const { data: created, error } = await supabase
    .from("reserves")
    .insert({
      user_id: user.id,
      name,
      color,
      monthly_amount: monthlyParsed.value,
      monthly_currency: monthlyCurrency,
      goal_amount: goalParsed.value,
      goal_currency: goalCurrency,
      spending_limit: limitParsed.value,
      spending_limit_period: spendingLimitPeriod,
      spending_limit_alert_pct: spendingLimitAlertPct,
      default_wallet_id: defaultWalletId,
      note,
    })
    .select("id")
    .single();

  if (error || !created) {
    return { status: "error", message: "No se pudo crear la reserva." };
  }

  if (initialAmountParsed.value && initialWalletId) {
    const transactionTime = normalizeTransactionTime(
      formData.get("transaction_time")
        ? String(formData.get("transaction_time"))
        : null
    );
    await supabase.from("transactions").insert({
      user_id: user.id,
      type: "transfer",
      name: `Reserva inicial · ${name}`,
      currency: initialCurrency,
      amount: initialAmountParsed.value,
      from_wallet_id: initialWalletId,
      from_reserve_id: null,
      to_wallet_id: initialWalletId,
      to_reserve_id: created.id,
      transaction_date: getTodayArgentinaIsoDate(),
      transaction_time: transactionTime,
      note: "Reserva inicial",
    });
  }

  revalidateReservePaths();
  return { status: "success", message: "Reserva creada correctamente." };
}

export async function updateReserve(
  _prevState: ReserveActionState,
  formData: FormData
): Promise<ReserveActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const rawColor = String(formData.get("color") ?? "").trim();
  const color = normalizeHexColor(rawColor, BUDGET_TAG_COLORS[3].hex);
  const monthlyCurrency: Currency = parseCurrency(String(formData.get("monthly_currency") ?? "ARS"));
  const goalCurrency: Currency = parseCurrency(String(formData.get("goal_currency") ?? "ARS"));
  const defaultWalletId = String(formData.get("default_wallet_id") ?? "").trim() || null;
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!id || !name) {
    return { status: "error", message: "Escribí un nombre para la reserva." };
  }

  const monthlyParsed = parseOptionalPositiveNumber(formData.get("monthly_amount"));
  if (monthlyParsed.invalid) {
    return { status: "error", message: "El aporte mensual debe ser un monto válido mayor a 0." };
  }

  const goalParsed = parseOptionalPositiveNumber(formData.get("goal_amount"));
  if (goalParsed.invalid) {
    return { status: "error", message: "La meta debe ser un monto válido mayor a 0." };
  }

  const limitParsed = parseOptionalPositiveNumber(formData.get("spending_limit"));
  if (limitParsed.invalid) {
    return { status: "error", message: "El límite de gasto debe ser un monto válido mayor a 0." };
  }

  const rawLimitPeriod = String(formData.get("spending_limit_period") ?? "monthly") as ReserveLimitPeriod;
  const spendingLimitPeriod: ReserveLimitPeriod = VALID_LIMIT_PERIODS.has(rawLimitPeriod)
    ? rawLimitPeriod
    : "monthly";
  const spendingLimitAlertPct = parseAlertPct(formData.get("spending_limit_alert_pct"));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const { error } = await supabase
    .from("reserves")
    .update({
      name,
      color,
      monthly_amount: monthlyParsed.value,
      monthly_currency: monthlyCurrency,
      goal_amount: goalParsed.value,
      goal_currency: goalCurrency,
      spending_limit: limitParsed.value,
      spending_limit_period: spendingLimitPeriod,
      spending_limit_alert_pct: spendingLimitAlertPct,
      default_wallet_id: defaultWalletId,
      note,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return { status: "error", message: "No se pudo actualizar la reserva." };
  }

  revalidateReservePaths();
  return { status: "success", message: "Reserva actualizada." };
}

/**
 * Al eliminar una reserva, la FK `ON DELETE SET NULL` devuelve automáticamente
 * cualquier saldo reservado al Saldo Disponible de cada Billetera donde estaba alojado.
 */
export async function deleteReserve(
  reserveId: string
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
    .from("reserves")
    .delete()
    .eq("id", reserveId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar la reserva." };
  }

  revalidateReservePaths();
  return { error: null };
}
