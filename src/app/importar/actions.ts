"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface ImportMovementPayloadItem {
  kind: "income" | "expense";
  name?: string | null;
  label: string;
  amount: number;
  date: string;
  payment_method: string | null;
  budget_id: string | null;
  note: string | null;
}

export interface ImportBatchResult {
  status: "success" | "error";
  message: string;
  importedIncomes: number;
  importedExpenses: number;
}

export async function importMovementsBatch(
  items: ImportMovementPayloadItem[]
): Promise<ImportBatchResult> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
      importedIncomes: 0,
      importedExpenses: 0,
    };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return {
      status: "error",
      message: "Seleccioná al menos un movimiento para importar.",
      importedIncomes: 0,
      importedExpenses: 0,
    };
  }

  if (items.length > 500) {
    return {
      status: "error",
      message: "Podés importar hasta 500 movimientos por lote.",
      importedIncomes: 0,
      importedExpenses: 0,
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
      importedIncomes: 0,
      importedExpenses: 0,
    };
  }

  const incomesToInsert: Array<{
    user_id: string;
    name: string | null;
    tag: string | null;
    amount: number;
    income_date: string;
    payment_method: string | null;
    note: string | null;
  }> = [];

  const expensesToInsert: Array<{
    user_id: string;
    name: string | null;
    category: string | null;
    amount: number;
    expense_date: string;
    budget_id: string | null;
    payment_method: string | null;
    installments_count: null;
    installment_amount: null;
    note: string | null;
  }> = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const cleanName = String(item.name ?? "").trim() || null;
    const cleanLabel = String(item.label ?? "").trim() || null;
    const displayRef = cleanName ?? cleanLabel ?? `#${i + 1}`;
    const amount = Math.round(Number(item.amount) * 100) / 100;
    const date = String(item.date ?? "").trim();
    const paymentMethod = String(item.payment_method ?? "").trim() || null;
    const note = String(item.note ?? "").trim() || null;

    if (!cleanName && !cleanLabel) {
      return {
        status: "error",
        message: `Falta un nombre o etiqueta en el movimiento #${i + 1}.`,
        importedIncomes: 0,
        importedExpenses: 0,
      };
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        status: "error",
        message: `Monto inválido en "${displayRef}".`,
        importedIncomes: 0,
        importedExpenses: 0,
      };
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return {
        status: "error",
        message: `Fecha inválida en "${displayRef}".`,
        importedIncomes: 0,
        importedExpenses: 0,
      };
    }

    if (item.kind === "income") {
      incomesToInsert.push({
        user_id: user.id,
        name: cleanName,
        tag: cleanLabel,
        amount,
        income_date: date,
        payment_method: paymentMethod,
        note,
      });
    } else if (item.kind === "expense") {
      expensesToInsert.push({
        user_id: user.id,
        name: cleanName,
        category: cleanLabel,
        amount,
        expense_date: date,
        budget_id: String(item.budget_id ?? "").trim() || null,
        payment_method: paymentMethod,
        installments_count: null,
        installment_amount: null,
        note,
      });
    } else {
      return {
        status: "error",
        message: "Tipo de movimiento inválido.",
        importedIncomes: 0,
        importedExpenses: 0,
      };
    }
  }

  if (incomesToInsert.length > 0) {
    const { error } = await supabase.from("incomes").insert(incomesToInsert);
    if (error) {
      return {
        status: "error",
        message: "No se pudieron guardar los ingresos importados.",
        importedIncomes: 0,
        importedExpenses: 0,
      };
    }
  }

  if (expensesToInsert.length > 0) {
    const { error } = await supabase.from("expenses").insert(expensesToInsert);
    if (error) {
      return {
        status: "error",
        message:
          incomesToInsert.length > 0
            ? `Se guardaron ${incomesToInsert.length} ingresos, pero hubo un error al guardar los gastos.`
            : "No se pudieron guardar los gastos importados.",
        importedIncomes: incomesToInsert.length,
        importedExpenses: 0,
      };
    }
  }

  revalidatePath("/");
  revalidatePath("/ingresos", "layout");
  revalidatePath("/reservas", "layout");

  const total = incomesToInsert.length + expensesToInsert.length;
  return {
    status: "success",
    message: `Se importaron ${total} ${total === 1 ? "movimiento" : "movimientos"} correctamente.`,
    importedIncomes: incomesToInsert.length,
    importedExpenses: expensesToInsert.length,
  };
}
