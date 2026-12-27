"use server";

import { revalidatePath } from "next/cache";
import { BUDGET_TAG_COLORS } from "@/lib/constants";
import type {
  BudgetCurrency,
  BudgetLimitPeriod,
  BudgetMovementType,
} from "@/lib/budgets";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface BudgetActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const VALID_COLORS = new Set<string>(BUDGET_TAG_COLORS.map((c) => c.hex));
const VALID_CURRENCIES = new Set<BudgetCurrency>(["ARS", "USD"]);
const VALID_LIMIT_PERIODS = new Set<BudgetLimitPeriod>(["monthly", "total"]);
const VALID_MOVEMENT_TYPES = new Set<BudgetMovementType>([
  "add_ars",
  "withdraw_ars",
  "buy_usd",
  "withdraw_usd",
]);

function parseAlertPct(raw: FormDataEntryValue | null): number {
  const num = Number(String(raw ?? "").trim());
  if (!Number.isInteger(num) || num < 50 || num > 99) {
    return 80;
  }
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
  return { value: num, invalid: false };
}

function getTodayArgentinaIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export async function createBudget(
  _prevState: BudgetActionState,
  formData: FormData
): Promise<BudgetActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const name = String(formData.get("name") ?? "").trim();
  const rawColor = String(formData.get("color") ?? "").trim();
  const color = VALID_COLORS.has(rawColor)
    ? rawColor
    : BUDGET_TAG_COLORS[3].hex;
  const rawCurrency = String(formData.get("goal_currency") ?? "ARS") as BudgetCurrency;
  const goalCurrency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const note = String(formData.get("note") ?? "").trim();

  if (!name) {
    return { status: "error", message: "Escribí un nombre para el budget." };
  }

  const rawMonthlyCurrency = String(
    formData.get("monthly_currency") ?? "ARS"
  ) as BudgetCurrency;
  const monthlyCurrency: BudgetCurrency = VALID_CURRENCIES.has(
    rawMonthlyCurrency
  )
    ? rawMonthlyCurrency
    : "ARS";
  const monthlyAmountParsed = parseOptionalPositiveNumber(
    formData.get("monthly_amount")
  );
  if (monthlyAmountParsed.invalid) {
    return {
      status: "error",
      message: "El aporte mensual debe ser un monto válido mayor a 0.",
    };
  }

  const goalParsed = parseOptionalPositiveNumber(formData.get("goal_amount"));
  if (goalParsed.invalid) {
    return {
      status: "error",
      message: "La meta debe ser un monto válido mayor a 0.",
    };
  }

  const spendingLimitParsed = parseOptionalPositiveNumber(
    formData.get("spending_limit")
  );
  if (spendingLimitParsed.invalid) {
    return {
      status: "error",
      message: "El límite de gasto debe ser un monto válido mayor a 0.",
    };
  }

  const rawLimitPeriod = String(
    formData.get("spending_limit_period") ?? "monthly"
  ) as BudgetLimitPeriod;
  const spendingLimitPeriod: BudgetLimitPeriod = VALID_LIMIT_PERIODS.has(
    rawLimitPeriod
  )
    ? rawLimitPeriod
    : "monthly";
  const spendingLimitAlertPct = parseAlertPct(
    formData.get("spending_limit_alert_pct")
  );

  const initialArsParsed = parseOptionalPositiveNumber(
    formData.get("initial_ars")
  );
  if (initialArsParsed.invalid) {
    return {
      status: "error",
      message: "Los pesos iniciales deben ser un monto válido mayor a 0.",
    };
  }

  const initialUsdParsed = parseOptionalPositiveNumber(
    formData.get("initial_usd")
  );
  if (initialUsdParsed.invalid) {
    return {
      status: "error",
      message: "Los dólares iniciales deben ser un monto válido mayor a 0.",
    };
  }

  const initialUsdRateParsed = parseOptionalPositiveNumber(
    formData.get("initial_usd_rate")
  );
  if (initialUsdRateParsed.invalid) {
    return {
      status: "error",
      message: "La cotización del dólar debe ser un monto válido mayor a 0.",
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
    .from("budgets")
    .insert({
      user_id: user.id,
      name,
      color,
      monthly_amount: monthlyAmountParsed.value,
      monthly_currency: monthlyCurrency,
      goal_amount: goalParsed.value,
      goal_currency: goalCurrency,
      spending_limit: spendingLimitParsed.value,
      spending_limit_period: spendingLimitPeriod,
      spending_limit_alert_pct: spendingLimitAlertPct,
      note: note || null,
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      status: "error",
      message: "No se pudo crear el budget. Intentá de nuevo.",
    };
  }

  const today = getTodayArgentinaIso();
  const initialMovements: Array<{
    user_id: string;
    budget_id: string;
    type: BudgetMovementType;
    amount_ars: number;
    amount_usd: number;
    usd_rate: number | null;
    movement_date: string;
    note: string;
  }> = [];

  if (initialArsParsed.value) {
    initialMovements.push({
      user_id: user.id,
      budget_id: created.id,
      type: "add_ars",
      amount_ars: initialArsParsed.value,
      amount_usd: 0,
      usd_rate: null,
      movement_date: today,
      note: "Reserva inicial",
    });
  }

  if (initialUsdParsed.value) {
    initialMovements.push({
      user_id: user.id,
      budget_id: created.id,
      type: "buy_usd",
      amount_ars: 0,
      amount_usd: initialUsdParsed.value,
      usd_rate: initialUsdRateParsed.value,
      movement_date: today,
      note: "Dólares iniciales",
    });
  }

  if (initialMovements.length > 0) {
    await supabase.from("budget_movements").insert(initialMovements);
  }

  revalidatePath("/budgets", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Budget creado correctamente.",
  };
}

export async function updateBudget(
  _prevState: BudgetActionState,
  formData: FormData
): Promise<BudgetActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const rawColor = String(formData.get("color") ?? "").trim();
  const color = VALID_COLORS.has(rawColor)
    ? rawColor
    : BUDGET_TAG_COLORS[3].hex;
  const rawCurrency = String(formData.get("goal_currency") ?? "ARS") as BudgetCurrency;
  const goalCurrency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const note = String(formData.get("note") ?? "").trim();

  if (!id || !name) {
    return { status: "error", message: "Escribí un nombre para el budget." };
  }

  const rawMonthlyCurrency = String(
    formData.get("monthly_currency") ?? "ARS"
  ) as BudgetCurrency;
  const monthlyCurrency: BudgetCurrency = VALID_CURRENCIES.has(
    rawMonthlyCurrency
  )
    ? rawMonthlyCurrency
    : "ARS";
  const monthlyAmountParsed = parseOptionalPositiveNumber(
    formData.get("monthly_amount")
  );
  if (monthlyAmountParsed.invalid) {
    return {
      status: "error",
      message: "El aporte mensual debe ser un monto válido mayor a 0.",
    };
  }

  const goalParsed = parseOptionalPositiveNumber(formData.get("goal_amount"));
  if (goalParsed.invalid) {
    return {
      status: "error",
      message: "La meta debe ser un monto válido mayor a 0.",
    };
  }

  const spendingLimitParsed = parseOptionalPositiveNumber(
    formData.get("spending_limit")
  );
  if (spendingLimitParsed.invalid) {
    return {
      status: "error",
      message: "El límite de gasto debe ser un monto válido mayor a 0.",
    };
  }

  const rawLimitPeriod = String(
    formData.get("spending_limit_period") ?? "monthly"
  ) as BudgetLimitPeriod;
  const spendingLimitPeriod: BudgetLimitPeriod = VALID_LIMIT_PERIODS.has(
    rawLimitPeriod
  )
    ? rawLimitPeriod
    : "monthly";
  const spendingLimitAlertPct = parseAlertPct(
    formData.get("spending_limit_alert_pct")
  );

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
    .from("budgets")
    .update({
      name,
      color,
      monthly_amount: monthlyAmountParsed.value,
      monthly_currency: monthlyCurrency,
      goal_amount: goalParsed.value,
      goal_currency: goalCurrency,
      spending_limit: spendingLimitParsed.value,
      spending_limit_period: spendingLimitPeriod,
      spending_limit_alert_pct: spendingLimitAlertPct,
      note: note || null,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar el budget.",
    };
  }

  revalidatePath("/budgets", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Budget actualizado.",
  };
}

export async function deleteBudget(
  budgetId: string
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
    .from("budgets")
    .delete()
    .eq("id", budgetId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar el budget." };
  }

  revalidatePath("/budgets", "layout");
  revalidatePath("/");

  return { error: null };
}

export async function addBudgetMovement(
  _prevState: BudgetActionState,
  formData: FormData
): Promise<BudgetActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const budgetId = String(formData.get("budget_id") ?? "").trim();
  const rawType = String(formData.get("type") ?? "").trim() as BudgetMovementType;
  const movementDate = String(formData.get("movement_date") ?? "").trim();
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!budgetId || !VALID_MOVEMENT_TYPES.has(rawType)) {
    return { status: "error", message: "Tipo de movimiento inválido." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(movementDate)) {
    return { status: "error", message: "Seleccioná una fecha válida." };
  }

  const arsParsed = parseOptionalPositiveNumber(formData.get("amount_ars"));
  const usdParsed = parseOptionalPositiveNumber(formData.get("amount_usd"));
  const usdRateParsed = parseOptionalPositiveNumber(formData.get("usd_rate"));

  if (arsParsed.invalid || usdParsed.invalid || usdRateParsed.invalid) {
    return { status: "error", message: "Ingresá un monto válido mayor a 0." };
  }

  let amountArs = 0;
  let amountUsd = 0;
  let usdRate: number | null = null;

  if (rawType === "add_ars" || rawType === "withdraw_ars") {
    if (!arsParsed.value) {
      return { status: "error", message: "Ingresá un monto en pesos mayor a 0." };
    }
    amountArs = arsParsed.value;
  } else if (rawType === "buy_usd") {
    if (!usdParsed.value) {
      return {
        status: "error",
        message: "Ingresá la cantidad de dólares comprados.",
      };
    }
    amountUsd = usdParsed.value;
    amountArs = arsParsed.value ?? 0;
    usdRate = usdRateParsed.value;
  } else if (rawType === "withdraw_usd") {
    if (!usdParsed.value) {
      return {
        status: "error",
        message: "Ingresá la cantidad de dólares a retirar.",
      };
    }
    amountUsd = usdParsed.value;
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

  const { error } = await supabase.from("budget_movements").insert({
    user_id: user.id,
    budget_id: budgetId,
    type: rawType,
    amount_ars: amountArs,
    amount_usd: amountUsd,
    usd_rate: usdRate,
    movement_date: movementDate,
    payment_method: paymentMethod || null,
    note: note || null,
  });

  if (error) {
    return {
      status: "error",
      message: "No se pudo guardar el movimiento. Intentá de nuevo.",
    };
  }

  revalidatePath("/budgets", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Movimiento registrado.",
  };
}

export async function updateBudgetMovement(
  _prevState: BudgetActionState,
  formData: FormData
): Promise<BudgetActionState> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado en .env.local.",
    };
  }

  const id = String(formData.get("id") ?? "").trim();
  const rawType = String(formData.get("type") ?? "").trim() as BudgetMovementType;
  const movementDate = String(formData.get("movement_date") ?? "").trim();
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!id || !VALID_MOVEMENT_TYPES.has(rawType)) {
    return { status: "error", message: "Movimiento inválido." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(movementDate)) {
    return { status: "error", message: "Seleccioná una fecha válida." };
  }

  const arsParsed = parseOptionalPositiveNumber(formData.get("amount_ars"));
  const usdParsed = parseOptionalPositiveNumber(formData.get("amount_usd"));
  const usdRateParsed = parseOptionalPositiveNumber(formData.get("usd_rate"));

  if (arsParsed.invalid || usdParsed.invalid || usdRateParsed.invalid) {
    return { status: "error", message: "Ingresá un monto válido mayor a 0." };
  }

  let amountArs = 0;
  let amountUsd = 0;
  let usdRate: number | null = null;

  if (rawType === "add_ars" || rawType === "withdraw_ars") {
    if (!arsParsed.value) {
      return { status: "error", message: "Ingresá un monto en pesos mayor a 0." };
    }
    amountArs = arsParsed.value;
  } else if (rawType === "buy_usd") {
    if (!usdParsed.value) {
      return {
        status: "error",
        message: "Ingresá la cantidad de dólares comprados.",
      };
    }
    amountUsd = usdParsed.value;
    amountArs = arsParsed.value ?? 0;
    usdRate = usdRateParsed.value;
  } else if (rawType === "withdraw_usd") {
    if (!usdParsed.value) {
      return {
        status: "error",
        message: "Ingresá la cantidad de dólares a retirar.",
      };
    }
    amountUsd = usdParsed.value;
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
    .from("budget_movements")
    .update({
      type: rawType,
      amount_ars: amountArs,
      amount_usd: amountUsd,
      usd_rate: usdRate,
      movement_date: movementDate,
      payment_method: paymentMethod || null,
      note: note || null,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar el movimiento. Intentá de nuevo.",
    };
  }

  revalidatePath("/budgets", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Movimiento actualizado.",
  };
}

export async function deleteBudgetMovement(
  movementId: string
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
    .from("budget_movements")
    .delete()
    .eq("id", movementId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar el movimiento." };
  }

  revalidatePath("/budgets", "layout");
  revalidatePath("/");

  return { error: null };
}
