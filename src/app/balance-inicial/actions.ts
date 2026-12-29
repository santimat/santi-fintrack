"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface InitialBalanceActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

function validateInitialBalanceFields(formData: FormData) {
  const rawPaymentMethod = String(formData.get("payment_method") ?? "").trim();
  const rawAmount = String(formData.get("amount") ?? "")
    .trim()
    .replace(",", ".");
  const rawCurrency = String(formData.get("currency") ?? "ARS").trim();
  const currency = rawCurrency === "USD" ? "USD" : "ARS";
  const rawNote = String(formData.get("note") ?? "").trim();

  if (!rawPaymentMethod) {
    return {
      error: "Elegí un medio de pago (ej: Efectivo, Mercado Pago, Dólares).",
    } as const;
  }

  if (rawAmount === "") {
    return {
      error: "Ingresá el monto del balance inicial.",
    } as const;
  }

  const amount = Number(rawAmount);
  if (!Number.isFinite(amount) || amount < 0) {
    return {
      error: "Ingresá un monto válido mayor o igual a 0.",
    } as const;
  }

  return {
    error: null,
    data: {
      payment_method: rawPaymentMethod,
      amount: Math.round(amount * 100) / 100,
      currency,
      note: rawNote || null,
    },
  } as const;
}

function mapSupabaseInitialBalanceError(code?: string) {
  if (code === "42P01" || code === "PGRST205") {
    return "Falta crear la tabla 'initial_balances' en Supabase (ejecutá supabase/schema.sql).";
  }
  if (code === "23505") {
    return "Ya tenés un balance inicial cargado para ese medio de pago en esa moneda.";
  }
  return "No se pudo guardar el balance inicial. Intentá de nuevo.";
}

export async function saveInitialBalance(
  _prevState: InitialBalanceActionState,
  formData: FormData
): Promise<InitialBalanceActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const validation = validateInitialBalanceFields(formData);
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

  const id = String(formData.get("id") ?? "").trim();
  const nowIso = new Date().toISOString();

  if (id) {
    const { error } = await supabase
      .from("initial_balances")
      .update({
        ...validation.data,
        updated_at: nowIso,
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return {
        status: "error",
        message: mapSupabaseInitialBalanceError(error.code),
      };
    }
  } else {
    const normalizedKey = validation.data.payment_method
      .trim()
      .toLowerCase();

    const { data: existing, error: fetchError } = await supabase
      .from("initial_balances")
      .select("id")
      .eq("user_id", user.id)
      .eq("payment_method_key", normalizedKey)
      .eq("currency", validation.data.currency)
      .maybeSingle();

    if (fetchError) {
      return {
        status: "error",
        message: mapSupabaseInitialBalanceError(fetchError.code),
      };
    }

    if (existing?.id) {
      const { error } = await supabase
        .from("initial_balances")
        .update({
          ...validation.data,
          updated_at: nowIso,
        })
        .eq("id", existing.id)
        .eq("user_id", user.id);

      if (error) {
        return {
          status: "error",
          message: mapSupabaseInitialBalanceError(error.code),
        };
      }
    } else {
      const { error } = await supabase.from("initial_balances").insert({
        user_id: user.id,
        ...validation.data,
        updated_at: nowIso,
      });

      if (error) {
        return {
          status: "error",
          message: mapSupabaseInitialBalanceError(error.code),
        };
      }
    }
  }

  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");

  return {
    status: "success",
    message: "Balance inicial guardado correctamente.",
  };
}

export async function deleteInitialBalance(
  id: string
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const cleanId = id.trim();
  if (!cleanId) {
    return { error: "Balance inicial inválido." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const { error } = await supabase
    .from("initial_balances")
    .delete()
    .eq("id", cleanId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar el balance inicial." };
  }

  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/reservas", "layout");

  return { error: null };
}
