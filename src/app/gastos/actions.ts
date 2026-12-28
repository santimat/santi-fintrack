"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface ExpenseActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

function validateExpenseFields(formData: FormData) {
  const rawName = String(formData.get("name") ?? "").trim();
  const rawCategory = String(formData.get("category") ?? "").trim();
  const rawAmount = String(formData.get("amount") ?? "")
    .trim()
    .replace(",", ".");
  const rawDate = String(formData.get("expense_date") ?? "").trim();
  const rawBudgetId = String(formData.get("budget_id") ?? "").trim();
  const rawPaymentMethod = String(formData.get("payment_method") ?? "").trim();
  const isInstallments = String(formData.get("is_installments") ?? "") === "true";
  const rawInstallmentsCount = String(
    formData.get("installments_count") ?? ""
  ).trim();
  const rawInstallmentAmount = String(formData.get("installment_amount") ?? "")
    .trim()
    .replace(",", ".");
  const rawNote = String(formData.get("note") ?? "").trim();

  if (!rawName && !rawCategory) {
    return {
      error: "Ingresá un nombre o elegí una etiqueta para el gasto.",
    } as const;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return { error: "Seleccioná una fecha válida." } as const;
  }

  let amount: number;
  let installments_count: number | null = null;
  let installment_amount: number | null = null;

  if (isInstallments) {
    const count = Number(rawInstallmentsCount);
    if (!Number.isInteger(count) || count < 2 || count > 120) {
      return {
        error: "Ingresá una cantidad de cuotas válida (entre 2 y 120).",
      } as const;
    }

    const perInstallment = Number(rawInstallmentAmount);
    if (!Number.isFinite(perInstallment) || perInstallment <= 0) {
      return {
        error: "Ingresá un monto por cuota válido mayor a 0.",
      } as const;
    }

    installments_count = count;
    installment_amount = Math.round(perInstallment * 100) / 100;
    amount = Math.round(count * installment_amount * 100) / 100;
  } else {
    amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: "Ingresá un monto válido mayor a 0." } as const;
    }
  }

  return {
    error: null,
    data: {
      name: rawName || null,
      category: rawCategory || null,
      amount,
      expense_date: rawDate,
      budget_id: rawBudgetId || null,
      payment_method: rawPaymentMethod || null,
      installments_count,
      installment_amount,
      note: rawNote || null,
    },
  } as const;
}

export async function createExpense(
  _prevState: ExpenseActionState,
  formData: FormData
): Promise<ExpenseActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const validation = validateExpenseFields(formData);
  if (validation.error) {
    return { status: "error", message: validation.error };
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

  const { error } = await supabase.from("expenses").insert({
    user_id: user.id,
    ...validation.data,
  });

  if (error) {
    return {
      status: "error",
      message: "No se pudo guardar el gasto. Intentá de nuevo.",
    };
  }

  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");

  return {
    status: "success",
    message: "Gasto registrado correctamente.",
  };
}

export async function updateExpense(
  _prevState: ExpenseActionState,
  formData: FormData
): Promise<ExpenseActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { status: "error", message: "No se encontró el gasto a editar." };
  }

  const validation = validateExpenseFields(formData);
  if (validation.error) {
    return { status: "error", message: validation.error };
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
    .from("expenses")
    .update(validation.data)
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar el gasto. Intentá de nuevo.",
    };
  }

  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");

  return {
    status: "success",
    message: "Gasto actualizado correctamente.",
  };
}

export async function deleteExpense(
  expenseId: string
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
    .from("expenses")
    .delete()
    .eq("id", expenseId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar el gasto." };
  }

  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");

  return { error: null };
}
