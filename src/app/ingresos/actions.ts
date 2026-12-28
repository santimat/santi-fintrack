"use server";

import { revalidatePath } from "next/cache";
import { normalizeTagKey } from "@/lib/incomes";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface IncomeActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

export interface RenameTagActionState {
  status: "idle" | "success" | "error";
  message: string | null;
  newTag: string | null;
}

function validateIncomeFields(formData: FormData) {
  const rawName = String(formData.get("name") ?? "").trim();
  const rawTag = String(formData.get("tag") ?? "").trim();
  const rawAmount = String(formData.get("amount") ?? "")
    .trim()
    .replace(",", ".");
  const rawDate = String(formData.get("income_date") ?? "").trim();
  const rawPaymentMethod = String(formData.get("payment_method") ?? "").trim();
  const rawNote = String(formData.get("note") ?? "").trim();

  if (!rawName && !rawTag) {
    return {
      error: "Ingresá un nombre o elegí una etiqueta para el ingreso.",
    } as const;
  }

  const amount = Number(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Ingresá un monto válido mayor a 0." } as const;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return { error: "Seleccioná una fecha válida." } as const;
  }

  return {
    error: null,
    data: {
      name: rawName || null,
      tag: rawTag || null,
      amount,
      income_date: rawDate,
      payment_method: rawPaymentMethod || null,
      note: rawNote || null,
    },
  } as const;
}

export async function createIncome(
  _prevState: IncomeActionState,
  formData: FormData
): Promise<IncomeActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const validation = validateIncomeFields(formData);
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

  const { error } = await supabase.from("incomes").insert({
    user_id: user.id,
    ...validation.data,
  });

  if (error) {
    return {
      status: "error",
      message:
        error.code === "42P01"
          ? "Falta crear la tabla 'incomes' en Supabase (ejecutá supabase/schema.sql)."
          : "No se pudo guardar el ingreso. Intentá de nuevo.",
    };
  }

  revalidatePath("/ingresos", "layout");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Ingreso registrado correctamente.",
  };
}

export async function updateIncome(
  _prevState: IncomeActionState,
  formData: FormData
): Promise<IncomeActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { status: "error", message: "No se encontró el ingreso a editar." };
  }

  const validation = validateIncomeFields(formData);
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
    .from("incomes")
    .update(validation.data)
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar el ingreso. Intentá de nuevo.",
    };
  }

  revalidatePath("/ingresos", "layout");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Ingreso actualizado correctamente.",
  };
}

export async function renameIncomeTag(
  _prevState: RenameTagActionState,
  formData: FormData
): Promise<RenameTagActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
      newTag: null,
    };
  }

  const currentTag = String(formData.get("currentTag") ?? "").trim();
  const newTag = String(formData.get("newTag") ?? "").trim();

  if (!currentTag || !newTag) {
    return {
      status: "error",
      message: "Ingresá un nombre válido para la etiqueta.",
      newTag: null,
    };
  }

  if (currentTag === newTag) {
    return {
      status: "success",
      message: null,
      newTag,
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
      newTag: null,
    };
  }

  const targetKey = normalizeTagKey(currentTag);
  const { data: rows, error: fetchError } = await supabase
    .from("incomes")
    .select("id, tag")
    .eq("user_id", user.id);

  if (fetchError) {
    return {
      status: "error",
      message: "No se pudieron cargar los movimientos de esta etiqueta.",
      newTag: null,
    };
  }

  const matchingIds = (rows ?? [])
    .filter((row) => row.tag && normalizeTagKey(row.tag) === targetKey)
    .map((row) => row.id);

  if (matchingIds.length === 0) {
    return {
      status: "success",
      message: null,
      newTag,
    };
  }

  const { error: updateError } = await supabase
    .from("incomes")
    .update({ tag: newTag })
    .in("id", matchingIds)
    .eq("user_id", user.id);

  if (updateError) {
    return {
      status: "error",
      message: "No se pudo renombrar la etiqueta. Intentá de nuevo.",
      newTag: null,
    };
  }

  revalidatePath("/ingresos", "layout");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Etiqueta actualizada.",
    newTag,
  };
}

export async function deleteIncome(
  incomeId: string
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
    .from("incomes")
    .delete()
    .eq("id", incomeId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar el ingreso." };
  }

  revalidatePath("/ingresos", "layout");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return { error: null };
}
