"use server";

import { revalidatePath } from "next/cache";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import { getInitialPaidDate } from "@/lib/installments";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { mapReserveRow, mapTransactionRow, mapWalletRow } from "@/lib/transactions";
import {
  computeLedgerState,
  makePositionKey,
  parseCurrency,
  type Currency,
} from "@/lib/wallets";

export interface InstallmentActionState {
  status: "idle" | "success" | "error";
  message: string | null;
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

function parseOptionalDueDay(raw: FormDataEntryValue | null): {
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

function parseReminderDaysBefore(raw: FormDataEntryValue | null): {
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

function revalidateInstallmentPaths() {
  revalidatePath("/cuotas");
  revalidatePath("/");
  revalidatePath("/billeteras", "layout");
  revalidatePath("/reservas", "layout");
}

export async function createInstallment(
  _prevState: InstallmentActionState,
  formData: FormData
): Promise<InstallmentActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const count = Number(String(formData.get("installments_count") ?? "").trim());
  const amountParsed = parseOptionalPositiveNumber(formData.get("installment_amount"));
  const currency: Currency = parseCurrency(String(formData.get("currency") ?? "ARS"));
  const provider = String(formData.get("provider") ?? "").trim() || null;
  const walletId = String(formData.get("wallet_id") ?? "").trim() || null;
  const reserveId = String(formData.get("reserve_id") ?? "").trim() || null;
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!name) {
    return { status: "error", message: "Escribí el nombre de la compra." };
  }
  if (!Number.isInteger(count) || count < 1 || count > 120) {
    return { status: "error", message: "La cantidad de cuotas debe estar entre 1 y 120." };
  }
  if (amountParsed.invalid || !amountParsed.value) {
    return { status: "error", message: "Ingresá un monto por cuota válido mayor a 0." };
  }

  const dueDayParsed = parseOptionalDueDay(formData.get("due_day"));
  if (dueDayParsed.invalid) {
    return { status: "error", message: "El día de vencimiento debe estar entre 1 y 31." };
  }

  const reminderEnabled = String(formData.get("reminder_enabled") ?? "false") === "true";
  const reminderDaysParsed = parseReminderDaysBefore(formData.get("reminder_days_before"));
  if (reminderDaysParsed.invalid) {
    return { status: "error", message: "Los días de anticipación deben estar entre 0 y 30." };
  }
  if (reminderEnabled && !dueDayParsed.value) {
    return {
      status: "error",
      message: "Para activar el recordatorio, indicá el día de vencimiento del mes (1 al 31).",
    };
  }

  const rawPaidCount = String(formData.get("initial_paid_count") ?? "0").trim();
  const initialPaidCount = rawPaidCount ? Number(rawPaidCount) : 0;
  if (!Number.isInteger(initialPaidCount) || initialPaidCount < 0 || initialPaidCount > count) {
    return {
      status: "error",
      message: "Las cuotas ya pagas deben estar entre 0 y el total de cuotas.",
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
    .from("installments")
    .insert({
      user_id: user.id,
      name,
      installments_count: count,
      installment_amount: amountParsed.value,
      currency,
      due_day: dueDayParsed.value,
      reminder_enabled: reminderEnabled,
      reminder_days_before: reminderDaysParsed.value,
      provider,
      wallet_id: walletId,
      reserve_id: reserveId,
      note,
    })
    .select("id")
    .single();

  if (error || !created) {
    return { status: "error", message: "No se pudo guardar la compra en cuotas." };
  }

  if (initialPaidCount > 0) {
    const today = getTodayArgentinaIsoDate();
    const rows = Array.from({ length: initialPaidCount }, (_, idx) => ({
      user_id: user.id,
      installment_id: created.id,
      installment_number: idx + 1,
      paid_at: getInitialPaidDate(
        today,
        dueDayParsed.value,
        initialPaidCount - 1 - idx
      ),
      transaction_id: null,
    }));
    await supabase.from("installment_payments").insert(rows);
  }

  revalidateInstallmentPaths();
  return { status: "success", message: "Compra en cuotas registrada." };
}

export async function updateInstallment(
  _prevState: InstallmentActionState,
  formData: FormData
): Promise<InstallmentActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const count = Number(String(formData.get("installments_count") ?? "").trim());
  const amountParsed = parseOptionalPositiveNumber(formData.get("installment_amount"));
  const currency: Currency = parseCurrency(String(formData.get("currency") ?? "ARS"));
  const provider = String(formData.get("provider") ?? "").trim() || null;
  const walletId = String(formData.get("wallet_id") ?? "").trim() || null;
  const reserveId = String(formData.get("reserve_id") ?? "").trim() || null;
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!id || !name) {
    return { status: "error", message: "Escribí el nombre de la compra." };
  }
  if (!Number.isInteger(count) || count < 1 || count > 120) {
    return { status: "error", message: "La cantidad de cuotas debe estar entre 1 y 120." };
  }
  if (amountParsed.invalid || !amountParsed.value) {
    return { status: "error", message: "Ingresá un monto por cuota válido mayor a 0." };
  }

  const dueDayParsed = parseOptionalDueDay(formData.get("due_day"));
  if (dueDayParsed.invalid) {
    return { status: "error", message: "El día de vencimiento debe estar entre 1 y 31." };
  }

  const reminderEnabled = String(formData.get("reminder_enabled") ?? "false") === "true";
  const reminderDaysParsed = parseReminderDaysBefore(formData.get("reminder_days_before"));
  if (reminderDaysParsed.invalid) {
    return { status: "error", message: "Los días de anticipación deben estar entre 0 y 30." };
  }
  if (reminderEnabled && !dueDayParsed.value) {
    return {
      status: "error",
      message: "Para activar el recordatorio, indicá el día de vencimiento del mes (1 al 31).",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const { error } = await supabase
    .from("installments")
    .update({
      name,
      installments_count: count,
      installment_amount: amountParsed.value,
      currency,
      due_day: dueDayParsed.value,
      reminder_enabled: reminderEnabled,
      reminder_days_before: reminderDaysParsed.value,
      provider,
      wallet_id: walletId,
      reserve_id: reserveId,
      note,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return { status: "error", message: "No se pudo actualizar la compra en cuotas." };
  }

  await supabase
    .from("installment_payments")
    .delete()
    .eq("installment_id", id)
    .eq("user_id", user.id)
    .gt("installment_number", count);

  revalidateInstallmentPaths();
  return { status: "success", message: "Compra actualizada." };
}

export async function deleteInstallment(
  installmentId: string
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
    .from("installments")
    .delete()
    .eq("id", installmentId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar la compra en cuotas." };
  }

  revalidateInstallmentPaths();
  return { error: null };
}

export async function toggleInstallmentCuota(input: {
  installmentId: string;
  installmentNumber: number;
  paid: boolean;
  paidAt?: string;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const num = Math.floor(Number(input.installmentNumber));
  if (!input.installmentId || !Number.isInteger(num) || num < 1 || num > 120) {
    return { error: "Número de cuota inválido." };
  }

  const rawPaidAt = input.paidAt?.trim() ?? "";
  if (rawPaidAt && !/^\d{4}-\d{2}-\d{2}$/.test(rawPaidAt)) {
    return { error: "Seleccioná una fecha de pago válida." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  if (input.paid) {
    const paidAt = rawPaidAt || getTodayArgentinaIsoDate();
    const { data: existing } = await supabase
      .from("installment_payments")
      .select("id, transaction_id")
      .eq("installment_id", input.installmentId)
      .eq("installment_number", num)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase
        .from("installment_payments")
        .update({ paid_at: paidAt })
        .eq("id", existing.id)
        .eq("user_id", user.id);
      if (error) return { error: "No se pudo actualizar la fecha de pago." };

      if (existing.transaction_id) {
        await supabase
          .from("transactions")
          .update({ transaction_date: paidAt })
          .eq("id", existing.transaction_id)
          .eq("user_id", user.id);
      }
    } else {
      const { error } = await supabase.from("installment_payments").insert({
        user_id: user.id,
        installment_id: input.installmentId,
        installment_number: num,
        paid_at: paidAt,
        transaction_id: null,
      });
      if (error) return { error: "No se pudo marcar la cuota como paga." };
    }
  } else {
    const { data: deletedRows, error } = await supabase
      .from("installment_payments")
      .delete()
      .eq("installment_id", input.installmentId)
      .eq("installment_number", num)
      .eq("user_id", user.id)
      .select("transaction_id");

    if (error) return { error: "No se pudo desmarcar la cuota." };

    const txIds = (deletedRows ?? [])
      .map((row) => row.transaction_id)
      .filter((id): id is string => Boolean(id));

    if (txIds.length > 0) {
      await supabase
        .from("transactions")
        .delete()
        .in("id", txIds)
        .eq("user_id", user.id);
    }
  }

  revalidateInstallmentPaths();
  return { error: null };
}

export async function payInstallmentCuotaWithTransaction(input: {
  installmentId: string;
  installmentNumber: number;
  installmentsCount: number;
  purchaseName: string;
  amount: number;
  currency: Currency;
  walletId: string;
  reserveId: string | null;
  note: string | null;
  paidAt?: string;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const num = Math.floor(Number(input.installmentNumber));
  const total = Math.floor(Number(input.installmentsCount));
  const amount = Math.round(Number(input.amount) * 100) / 100;

  if (!input.installmentId || !Number.isInteger(num) || num < 1 || num > 120) {
    return { error: "Número de cuota inválido." };
  }
  if (!input.walletId) {
    return { error: "Elegí la billetera desde donde pagás la cuota." };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Monto inválido para registrar el pago." };
  }

  const rawPaidAt = input.paidAt?.trim() ?? "";
  if (rawPaidAt && !/^\d{4}-\d{2}-\d{2}$/.test(rawPaidAt)) {
    return { error: "Seleccioná una fecha de pago válida." };
  }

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

  const paidAt = rawPaidAt || getTodayArgentinaIsoDate();
  const cleanName = input.purchaseName.trim() || "Cuota";
  const txName = `${cleanName} (Cuota ${num}/${total})`;

  const { data: createdTx, error: txError } = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      type: "expense",
      name: txName,
      category: "Cuotas",
      currency: input.currency,
      amount,
      from_wallet_id: input.walletId,
      from_reserve_id: input.reserveId || null,
      reserve_amount: reserveAmount,
      transaction_date: paidAt,
      note: input.note?.trim() || null,
    })
    .select("id")
    .single();

  if (txError || !createdTx) {
    return { error: "No se pudo registrar el gasto de la cuota." };
  }

  const { error: payError } = await supabase.from("installment_payments").upsert(
    {
      user_id: user.id,
      installment_id: input.installmentId,
      installment_number: num,
      paid_at: paidAt,
      transaction_id: createdTx.id,
    },
    { onConflict: "installment_id,installment_number" }
  );

  if (payError) {
    await supabase
      .from("transactions")
      .delete()
      .eq("id", createdTx.id)
      .eq("user_id", user.id);
    return { error: "No se pudo marcar la cuota como paga." };
  }

  revalidateInstallmentPaths();
  return { error: null };
}

export async function saveInstallmentSettings(
  _prevState: InstallmentActionState,
  formData: FormData
): Promise<InstallmentActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const limitParsed = parseOptionalPositiveNumber(formData.get("monthly_limit"));
  if (limitParsed.invalid) {
    return { status: "error", message: "Ingresá un monto máximo válido mayor a 0 (o dejalo vacío)." };
  }

  const rawAlertPct = String(formData.get("alert_pct") ?? "80").trim();
  const alertPct = rawAlertPct ? Number(rawAlertPct) : 80;
  if (!Number.isInteger(alertPct) || alertPct < 50 || alertPct > 99) {
    return { status: "error", message: "El porcentaje de alerta debe estar entre 50% y 99%." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció." };
  }

  const { error } = await supabase.from("installment_settings").upsert(
    {
      user_id: user.id,
      monthly_limit: limitParsed.value,
      alert_pct: alertPct,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return { status: "error", message: "No se pudo guardar el límite mensual." };
  }

  revalidateInstallmentPaths();
  return {
    status: "success",
    message: limitParsed.value !== null ? "Límite mensual actualizado." : "Límite mensual desactivado.",
  };
}
