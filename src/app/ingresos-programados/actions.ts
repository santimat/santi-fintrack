"use server";

import { revalidatePath } from "next/cache";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import {
  parseFrequencyUnit,
  type ScheduledIncomeFrequencyUnit,
} from "@/lib/scheduled-incomes";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { parseCurrency, type Currency } from "@/lib/wallets";

export interface ScheduledIncomeActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

function revalidateScheduledIncomePaths() {
  revalidatePath("/");
  revalidatePath("/ingresos-programados");
  revalidatePath("/billeteras", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/ingresos", "layout");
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

function parseOptionalPositiveInt(
  raw: FormDataEntryValue | null,
  max: number
): { value: number | null; invalid: boolean } {
  const text = String(raw ?? "").trim();
  if (!text) return { value: null, invalid: false };
  const num = Number(text);
  if (!Number.isInteger(num) || num < 1 || num > max) {
    return { value: null, invalid: true };
  }
  return { value: num, invalid: false };
}

function validateScheduledIncomeForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim() || null;
  const amount = parsePositiveNumber(formData.get("amount"));
  const currency: Currency = parseCurrency(
    String(formData.get("currency") ?? "ARS")
  );
  const walletId = String(formData.get("wallet_id") ?? "").trim() || null;
  const reserveId = String(formData.get("reserve_id") ?? "").trim() || null;
  const startDate = String(formData.get("start_date") ?? "").trim();
  const frequencyUnit: ScheduledIncomeFrequencyUnit = parseFrequencyUnit(
    String(formData.get("frequency_unit") ?? "month")
  );
  const rawInterval = String(formData.get("frequency_interval") ?? "1").trim();
  const parsedInterval = Number(rawInterval);
  const active = String(formData.get("active") ?? "true") !== "false";
  const reminderEnabled =
    String(formData.get("reminder_enabled") ?? "false") === "true";
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!name) {
    return { error: "Escribí un nombre para el ingreso programado." } as const;
  }
  if (!amount) {
    return { error: "Ingresá un monto estimado válido mayor a 0." } as const;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return { error: "Indicá una fecha estimada válida." } as const;
  }

  let frequencyInterval = 1;
  if (frequencyUnit === "day") {
    if (!Number.isInteger(parsedInterval) || parsedInterval < 1 || parsedInterval > 365) {
      return {
        error: "La frecuencia en días debe ser un número entero entre 1 y 365.",
      } as const;
    }
    frequencyInterval = parsedInterval;
  } else if (frequencyUnit === "month") {
    if (!Number.isInteger(parsedInterval) || parsedInterval < 1 || parsedInterval > 24) {
      return {
        error: "La frecuencia en meses debe ser un número entero entre 1 y 24.",
      } as const;
    }
    frequencyInterval = parsedInterval;
  }

  let totalOccurrences: number | null = null;
  if (frequencyUnit === "once") {
    totalOccurrences = 1;
  } else {
    const parsedTotal = parseOptionalPositiveInt(
      formData.get("total_occurrences"),
      240
    );
    if (parsedTotal.invalid) {
      return {
        error: "La cantidad de cobros debe ser un número entre 1 y 240.",
      } as const;
    }
    totalOccurrences = parsedTotal.value;
  }

  return {
    error: null,
    data: {
      name,
      category,
      amount,
      currency,
      wallet_id: walletId,
      reserve_id: reserveId,
      start_date: startDate,
      frequency_unit: frequencyUnit,
      frequency_interval: frequencyInterval,
      total_occurrences: totalOccurrences,
      active,
      reminder_enabled: reminderEnabled,
      note,
    },
  } as const;
}

export async function createScheduledIncome(
  _prevState: ScheduledIncomeActionState,
  formData: FormData
): Promise<ScheduledIncomeActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const parsed = validateScheduledIncomeForm(formData);
  if (parsed.error) {
    return { status: "error", message: parsed.error };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "error",
      message: "Tu sesión venció. Volvé a iniciar sesión.",
    };
  }

  const { error } = await supabase.from("scheduled_incomes").insert({
    user_id: user.id,
    ...parsed.data,
  });

  if (error) {
    return {
      status: "error",
      message: "No se pudo guardar el ingreso programado.",
    };
  }

  revalidateScheduledIncomePaths();
  return { status: "success", message: "Ingreso programado creado." };
}

export async function updateScheduledIncome(
  _prevState: ScheduledIncomeActionState,
  formData: FormData
): Promise<ScheduledIncomeActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { status: "error", message: "Falta el identificador del ingreso programado." };
  }

  const parsed = validateScheduledIncomeForm(formData);
  if (parsed.error) {
    return { status: "error", message: parsed.error };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "error",
      message: "Tu sesión venció. Volvé a iniciar sesión.",
    };
  }

  const { error } = await supabase
    .from("scheduled_incomes")
    .update({
      ...parsed.data,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar el ingreso programado.",
    };
  }

  revalidateScheduledIncomePaths();
  return { status: "success", message: "Ingreso programado actualizado." };
}

export async function toggleScheduledIncomeActive(
  scheduledIncomeId: string,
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
    .from("scheduled_incomes")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", scheduledIncomeId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo actualizar el estado." };
  }

  revalidateScheduledIncomePaths();
  return { error: null };
}

export async function deleteScheduledIncome(
  scheduledIncomeId: string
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
    .from("scheduled_incomes")
    .delete()
    .eq("id", scheduledIncomeId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar el ingreso programado." };
  }

  revalidateScheduledIncomePaths();
  return { error: null };
}

export async function confirmScheduledIncomeOccurrence(input: {
  scheduledIncomeId: string;
  occurrenceIndex: number;
  expectedDate: string;
  name: string;
  category: string | null;
  amount: number;
  currency: Currency;
  walletId: string;
  reserveId: string | null;
  confirmedDate?: string;
  note?: string | null;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const amount = Math.round(Number(input.amount) * 100) / 100;
  const occurrenceIndex = Math.trunc(Number(input.occurrenceIndex));
  if (
    !input.scheduledIncomeId ||
    !input.walletId ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isInteger(occurrenceIndex) ||
    occurrenceIndex < 1
  ) {
    return {
      error: "Completá billetera y monto válidos para confirmar el cobro.",
    };
  }

  const rawDate = input.confirmedDate?.trim() ?? "";
  const confirmedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : getTodayArgentinaIsoDate();

  const expectedDate = /^\d{4}-\d{2}-\d{2}$/.test(input.expectedDate)
    ? input.expectedDate
    : confirmedDate;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const { data: existingOcc } = await supabase
    .from("scheduled_income_occurrences")
    .select("id")
    .eq("user_id", user.id)
    .eq("scheduled_income_id", input.scheduledIncomeId)
    .eq("occurrence_index", occurrenceIndex)
    .maybeSingle();

  if (existingOcc) {
    revalidateScheduledIncomePaths();
    return { error: "Este cobro ya fue registrado u omitido." };
  }

  const { data: createdTx, error: txError } = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      type: "income",
      name: input.name.trim() || "Ingreso programado",
      category: input.category?.trim() || null,
      currency: input.currency,
      amount,
      to_wallet_id: input.walletId,
      to_reserve_id: input.reserveId || null,
      transaction_date: confirmedDate,
      note: input.note?.trim() || null,
    })
    .select("id")
    .single();

  if (txError || !createdTx?.id) {
    return { error: "No se pudo registrar el ingreso en el ledger." };
  }

  const { error: occError } = await supabase
    .from("scheduled_income_occurrences")
    .insert({
      user_id: user.id,
      scheduled_income_id: input.scheduledIncomeId,
      occurrence_index: occurrenceIndex,
      expected_date: expectedDate,
      status: "confirmed",
      transaction_id: createdTx.id,
    });

  if (occError) {
    await supabase
      .from("transactions")
      .delete()
      .eq("id", createdTx.id)
      .eq("user_id", user.id);
    return { error: "No se pudo vincular el cobro confirmado." };
  }

  revalidateScheduledIncomePaths();
  return { error: null };
}

export async function skipScheduledIncomeOccurrence(input: {
  scheduledIncomeId: string;
  occurrenceIndex: number;
  expectedDate: string;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const occurrenceIndex = Math.trunc(Number(input.occurrenceIndex));
  if (
    !input.scheduledIncomeId ||
    !Number.isInteger(occurrenceIndex) ||
    occurrenceIndex < 1 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.expectedDate)
  ) {
    return { error: "Datos inválidos para omitir el cobro." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const { error } = await supabase.from("scheduled_income_occurrences").insert({
    user_id: user.id,
    scheduled_income_id: input.scheduledIncomeId,
    occurrence_index: occurrenceIndex,
    expected_date: input.expectedDate,
    status: "skipped",
    transaction_id: null,
  });

  if (error) {
    if (error.code === "23505") {
      revalidateScheduledIncomePaths();
      return { error: null };
    }
    return { error: "No se pudo omitir este cobro." };
  }

  revalidateScheduledIncomePaths();
  return { error: null };
}
