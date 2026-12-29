"use server";

import { revalidatePath } from "next/cache";
import type { BudgetCurrency } from "@/lib/budgets";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import { getInitialPaidDate } from "@/lib/installments";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface InstallmentActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const VALID_CURRENCIES = new Set<BudgetCurrency>(["ARS", "USD"]);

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
  return { value: num, invalid: false };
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

export async function createInstallment(
  _prevState: InstallmentActionState,
  formData: FormData
): Promise<InstallmentActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const name = String(formData.get("name") ?? "").trim();
  const rawCurrency = String(
    formData.get("currency") ?? "ARS"
  ) as BudgetCurrency;
  const currency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!name) {
    return {
      status: "error",
      message: "Escribí el nombre de la compra (ej. Heladera, Zapatillas...).",
    };
  }

  const count = Number(String(formData.get("installments_count") ?? "").trim());
  if (!Number.isInteger(count) || count < 1 || count > 120) {
    return {
      status: "error",
      message: "Ingresá una cantidad de cuotas válida (entre 1 y 120).",
    };
  }

  const amountParsed = parseOptionalPositiveNumber(
    formData.get("installment_amount")
  );
  if (amountParsed.invalid || !amountParsed.value) {
    return {
      status: "error",
      message: "Ingresá un monto por cuota válido mayor a 0.",
    };
  }

  const rawInitialPaid = String(
    formData.get("initial_paid_count") ?? "0"
  ).trim();
  const initialPaidCount = rawInitialPaid ? Number(rawInitialPaid) : 0;
  if (
    !Number.isInteger(initialPaidCount) ||
    initialPaidCount < 0 ||
    initialPaidCount > count
  ) {
    return {
      status: "error",
      message: `Las cuotas ya pagas deben estar entre 0 y ${count}.`,
    };
  }

  const dueDayParsed = parseOptionalDueDay(formData.get("due_day"));
  if (dueDayParsed.invalid) {
    return {
      status: "error",
      message: "El día de vencimiento debe ser un número entre 1 y 31.",
    };
  }

  const reminderEnabled =
    String(formData.get("reminder_enabled") ?? "false") === "true";
  const reminderDaysParsed = parseReminderDaysBefore(
    formData.get("reminder_days_before")
  );
  if (reminderDaysParsed.invalid) {
    return {
      status: "error",
      message: "Los días de anticipación deben estar entre 0 y 30.",
    };
  }

  if (reminderEnabled && !dueDayParsed.value) {
    return {
      status: "error",
      message:
        "Para activar el recordatorio, indicá el día de vencimiento del mes (1 al 31).",
    };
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

  const { data: created, error } = await supabase
    .from("budget_installments")
    .insert({
      user_id: user.id,
      budget_id: null,
      name,
      installments_count: count,
      installment_amount: Math.round(amountParsed.value * 100) / 100,
      currency,
      due_day: dueDayParsed.value,
      reminder_enabled: reminderEnabled,
      reminder_days_before: reminderDaysParsed.value,
      payment_method: paymentMethod || null,
      note: note || null,
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      status: "error",
      message: "No se pudo guardar la compra en cuotas. Intentá de nuevo.",
    };
  }

  if (initialPaidCount > 0) {
    const today = getTodayArgentinaIsoDate();
    const initialRows = Array.from({ length: initialPaidCount }, (_, idx) => {
      const monthsBack = initialPaidCount - 1 - idx;
      return {
        user_id: user.id,
        installment_id: created.id,
        installment_number: idx + 1,
        paid_at: getInitialPaidDate(today, dueDayParsed.value, monthsBack),
        expense_id: null,
      };
    });

    await supabase.from("budget_installment_payments").insert(initialRows);
  }

  revalidatePath("/cuotas");
  revalidatePath("/");

  return {
    status: "success",
    message: "Compra en cuotas agregada.",
  };
}

export async function updateInstallment(
  _prevState: InstallmentActionState,
  formData: FormData
): Promise<InstallmentActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const rawCurrency = String(
    formData.get("currency") ?? "ARS"
  ) as BudgetCurrency;
  const currency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!id || !name) {
    return {
      status: "error",
      message: "Escribí el nombre de la compra.",
    };
  }

  const count = Number(String(formData.get("installments_count") ?? "").trim());
  if (!Number.isInteger(count) || count < 1 || count > 120) {
    return {
      status: "error",
      message: "Ingresá una cantidad de cuotas válida (entre 1 y 120).",
    };
  }

  const amountParsed = parseOptionalPositiveNumber(
    formData.get("installment_amount")
  );
  if (amountParsed.invalid || !amountParsed.value) {
    return {
      status: "error",
      message: "Ingresá un monto por cuota válido mayor a 0.",
    };
  }

  const dueDayParsed = parseOptionalDueDay(formData.get("due_day"));
  if (dueDayParsed.invalid) {
    return {
      status: "error",
      message: "El día de vencimiento debe ser un número entre 1 y 31.",
    };
  }

  const reminderEnabled =
    String(formData.get("reminder_enabled") ?? "false") === "true";
  const reminderDaysParsed = parseReminderDaysBefore(
    formData.get("reminder_days_before")
  );
  if (reminderDaysParsed.invalid) {
    return {
      status: "error",
      message: "Los días de anticipación deben estar entre 0 y 30.",
    };
  }

  if (reminderEnabled && !dueDayParsed.value) {
    return {
      status: "error",
      message:
        "Para activar el recordatorio, indicá el día de vencimiento del mes (1 al 31).",
    };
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
    .from("budget_installments")
    .update({
      name,
      installments_count: count,
      installment_amount: Math.round(amountParsed.value * 100) / 100,
      currency,
      due_day: dueDayParsed.value,
      reminder_enabled: reminderEnabled,
      reminder_days_before: reminderDaysParsed.value,
      payment_method: paymentMethod || null,
      note: note || null,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar la compra en cuotas.",
    };
  }

  await supabase
    .from("budget_installment_payments")
    .delete()
    .eq("installment_id", id)
    .eq("user_id", user.id)
    .gt("installment_number", count);

  revalidatePath("/cuotas");
  revalidatePath("/");

  return {
    status: "success",
    message: "Compra actualizada.",
  };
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
    .from("budget_installments")
    .delete()
    .eq("id", installmentId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar la compra en cuotas." };
  }

  revalidatePath("/cuotas");
  revalidatePath("/");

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
      .from("budget_installment_payments")
      .select("id, expense_id")
      .eq("installment_id", input.installmentId)
      .eq("installment_number", num)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase
        .from("budget_installment_payments")
        .update({ paid_at: paidAt })
        .eq("id", existing.id)
        .eq("user_id", user.id);

      if (error) {
        return { error: "No se pudo actualizar la fecha de pago." };
      }

      if (existing.expense_id) {
        await supabase
          .from("expenses")
          .update({ expense_date: paidAt })
          .eq("id", existing.expense_id)
          .eq("user_id", user.id);
      }
    } else {
      const { error } = await supabase
        .from("budget_installment_payments")
        .insert({
          user_id: user.id,
          installment_id: input.installmentId,
          installment_number: num,
          paid_at: paidAt,
          expense_id: null,
        });

      if (error) {
        return { error: "No se pudo marcar la cuota como paga." };
      }
    }
  } else {
    const { data: deletedRows, error } = await supabase
      .from("budget_installment_payments")
      .delete()
      .eq("installment_id", input.installmentId)
      .eq("installment_number", num)
      .eq("user_id", user.id)
      .select("expense_id");

    if (error) {
      return { error: "No se pudo desmarcar la cuota." };
    }

    const expenseIds = (deletedRows ?? [])
      .map((row) => row.expense_id)
      .filter((id): id is string => Boolean(id));

    if (expenseIds.length > 0) {
      await supabase
        .from("expenses")
        .delete()
        .in("id", expenseIds)
        .eq("user_id", user.id);
    }
  }

  revalidatePath("/cuotas");
  revalidatePath("/reservas", "layout");
  revalidatePath("/medios", "layout");
  revalidatePath("/");

  return { error: null };
}

export async function payInstallmentCuotaWithExpense(input: {
  installmentId: string;
  installmentNumber: number;
  installmentsCount: number;
  purchaseName: string;
  amountArs: number;
  paymentMethod: string | null;
  note: string | null;
  paidAt?: string;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const num = Math.floor(Number(input.installmentNumber));
  const total = Math.floor(Number(input.installmentsCount));
  const amount = Math.round(Number(input.amountArs) * 100) / 100;

  if (!input.installmentId || !Number.isInteger(num) || num < 1 || num > 120) {
    return { error: "Número de cuota inválido." };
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

  const paidAt = rawPaidAt || getTodayArgentinaIsoDate();
  const cleanName = input.purchaseName.trim() || "Cuota";
  const expenseName = `${cleanName} (Cuota ${num}/${total})`;

  const { data: createdExpense, error: expError } = await supabase
    .from("expenses")
    .insert({
      user_id: user.id,
      name: expenseName,
      category: "Cuotas",
      amount,
      expense_date: paidAt,
      budget_id: null,
      subscription_id: null,
      payment_method: input.paymentMethod || null,
      installments_count: null,
      installment_amount: null,
      note: input.note?.trim() || null,
    })
    .select("id")
    .single();

  if (expError || !createdExpense) {
    return { error: "No se pudo registrar el gasto de la cuota." };
  }

  const { error: payError } = await supabase
    .from("budget_installment_payments")
    .upsert(
      {
        user_id: user.id,
        installment_id: input.installmentId,
        installment_number: num,
        paid_at: paidAt,
        expense_id: createdExpense.id,
      },
      { onConflict: "installment_id,installment_number" }
    );

  if (payError) {
    await supabase
      .from("expenses")
      .delete()
      .eq("id", createdExpense.id)
      .eq("user_id", user.id);
    return { error: "No se pudo marcar la cuota como paga." };
  }

  revalidatePath("/cuotas");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return { error: null };
}

export async function saveInstallmentSettings(
  _prevState: InstallmentActionState,
  formData: FormData
): Promise<InstallmentActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const limitParsed = parseOptionalPositiveNumber(
    formData.get("monthly_limit")
  );
  if (limitParsed.invalid) {
    return {
      status: "error",
      message: "Ingresá un monto máximo válido mayor a 0 (o dejalo vacío).",
    };
  }

  const rawAlertPct = String(formData.get("alert_pct") ?? "80").trim();
  const alertPct = rawAlertPct ? Number(rawAlertPct) : 80;
  if (!Number.isInteger(alertPct) || alertPct < 50 || alertPct > 99) {
    return {
      status: "error",
      message: "El porcentaje de alerta debe estar entre 50% y 99%.",
    };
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

  const { error } = await supabase.from("installment_settings").upsert(
    {
      user_id: user.id,
      monthly_limit:
        limitParsed.value !== null
          ? Math.round(limitParsed.value * 100) / 100
          : null,
      alert_pct: alertPct,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return {
      status: "error",
      message: "No se pudo guardar el límite mensual. Intentá de nuevo.",
    };
  }

  revalidatePath("/cuotas");
  revalidatePath("/");

  return {
    status: "success",
    message:
      limitParsed.value !== null
        ? "Límite mensual actualizado."
        : "Límite mensual desactivado.",
  };
}
