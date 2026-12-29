"use server";

import { revalidatePath } from "next/cache";
import { BUDGET_TAG_COLORS } from "@/lib/constants";
import type {
  BudgetCurrency,
  BudgetKind,
  BudgetLimitPeriod,
  BudgetMovementType,
} from "@/lib/budgets";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import { getInitialPaidDate } from "@/lib/installments";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface BudgetActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

const VALID_COLORS = new Set<string>(BUDGET_TAG_COLORS.map((c) => c.hex));
const VALID_CURRENCIES = new Set<BudgetCurrency>(["ARS", "USD"]);
const VALID_KINDS = new Set<BudgetKind>([
  "savings",
  "subscriptions",
  "installments",
]);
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
  return getTodayArgentinaIsoDate();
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
  const rawKind = String(formData.get("kind") ?? "savings") as BudgetKind;
  const kind: BudgetKind = VALID_KINDS.has(rawKind) ? rawKind : "savings";
  const rawCurrency = String(formData.get("goal_currency") ?? "ARS") as BudgetCurrency;
  const goalCurrency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!name) {
    return { status: "error", message: "Escribí un nombre para la reserva." };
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
      kind,
      monthly_amount:
        kind === "subscriptions" || kind === "installments"
          ? null
          : monthlyAmountParsed.value,
      monthly_currency: monthlyCurrency,
      goal_amount: goalParsed.value,
      goal_currency: goalCurrency,
      spending_limit: spendingLimitParsed.value,
      spending_limit_period: spendingLimitPeriod,
      spending_limit_alert_pct: spendingLimitAlertPct,
      payment_method: paymentMethod || null,
      note: note || null,
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      status: "error",
      message: "No se pudo crear la reserva. Intentá de nuevo.",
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
    payment_method: string | null;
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
      payment_method: paymentMethod || null,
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
      payment_method: paymentMethod || null,
      note: "Dólares iniciales",
    });
  }

  if (initialMovements.length > 0) {
    await supabase.from("budget_movements").insert(initialMovements);
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/dolar");

  return {
    status: "success",
    message: "Reserva creada correctamente.",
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
  const rawKind = String(formData.get("kind") ?? "savings") as BudgetKind;
  const kind: BudgetKind = VALID_KINDS.has(rawKind) ? rawKind : "savings";
  const rawCurrency = String(formData.get("goal_currency") ?? "ARS") as BudgetCurrency;
  const goalCurrency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!id || !name) {
    return { status: "error", message: "Escribí un nombre para la reserva." };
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
      kind,
      monthly_amount:
        kind === "subscriptions" || kind === "installments"
          ? null
          : monthlyAmountParsed.value,
      monthly_currency: monthlyCurrency,
      goal_amount: goalParsed.value,
      goal_currency: goalCurrency,
      spending_limit: spendingLimitParsed.value,
      spending_limit_period: spendingLimitPeriod,
      spending_limit_alert_pct: spendingLimitAlertPct,
      payment_method: paymentMethod || null,
      note: note || null,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar la reserva.",
    };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Reserva actualizada.",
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
    return { error: "No se pudo eliminar la reserva." };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/dolar");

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
  const sourcePaymentMethod = String(
    formData.get("source_payment_method") ?? ""
  ).trim();
  const affectsBalance =
    String(formData.get("affects_balance") ?? "true") !== "false";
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
    source_payment_method:
      rawType === "add_ars" || rawType === "buy_usd"
        ? sourcePaymentMethod || null
        : null,
    affects_balance: affectsBalance,
    note: note || null,
  });

  if (error) {
    return {
      status: "error",
      message: "No se pudo guardar el movimiento. Intentá de nuevo.",
    };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/dolar");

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
  const sourcePaymentMethod = String(
    formData.get("source_payment_method") ?? ""
  ).trim();
  const affectsBalance =
    String(formData.get("affects_balance") ?? "true") !== "false";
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
      source_payment_method:
        rawType === "add_ars" || rawType === "buy_usd"
          ? sourcePaymentMethod || null
          : null,
      affects_balance: affectsBalance,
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

  revalidatePath("/reservas", "layout");
  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/dolar");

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

  revalidatePath("/reservas", "layout");
  revalidatePath("/");
  revalidatePath("/medios", "layout");
  revalidatePath("/dolar");

  return { error: null };
}

function parseOptionalBillingDay(raw: FormDataEntryValue | null): {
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

export async function createBudgetSubscription(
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
  const name = String(formData.get("name") ?? "").trim();
  const rawCurrency = String(
    formData.get("currency") ?? "ARS"
  ) as BudgetCurrency;
  const currency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!budgetId || !name) {
    return {
      status: "error",
      message: "Escribí el nombre del servicio (ej. Spotify, Netflix...).",
    };
  }

  const amountParsed = parseOptionalPositiveNumber(formData.get("amount"));
  if (amountParsed.invalid || !amountParsed.value) {
    return {
      status: "error",
      message: "Ingresá un monto válido mayor a 0.",
    };
  }

  const billingDayParsed = parseOptionalBillingDay(formData.get("billing_day"));
  if (billingDayParsed.invalid) {
    return {
      status: "error",
      message: "El día de cobro debe ser un número entre 1 y 31.",
    };
  }

  const isTrial = String(formData.get("is_trial") ?? "false") === "true";
  const billingReminderEnabled =
    !isTrial &&
    String(formData.get("billing_reminder_enabled") ?? "false") === "true";
  const rawBillingReminderDays = String(
    formData.get("billing_reminder_days_before") ?? "3"
  ).trim();
  const parsedBillingDays = Number(rawBillingReminderDays);
  const billingReminderDaysBefore =
    Number.isFinite(parsedBillingDays) &&
    Number.isInteger(parsedBillingDays) &&
    parsedBillingDays >= 0 &&
    parsedBillingDays <= 30
      ? parsedBillingDays
      : 3;

  if (billingReminderEnabled && !billingDayParsed.value) {
    return {
      status: "error",
      message:
        "Para activar el recordatorio de cobro, indicá el día de cobro del mes (1 al 31).",
    };
  }
  const rawTrialStartedAt = String(
    formData.get("trial_started_at") ?? ""
  ).trim();
  const trialStartedAt = isTrial ? rawTrialStartedAt : null;
  const rawTrialEndsAt = String(formData.get("trial_ends_at") ?? "").trim();
  const trialEndsAt = isTrial ? rawTrialEndsAt : null;
  const trialReminderEnabled =
    isTrial &&
    String(formData.get("trial_reminder_enabled") ?? "false") === "true";
  const rawTrialReminderDays = String(
    formData.get("trial_reminder_days_before") ?? "3"
  ).trim();
  const parsedTrialDays = Number(rawTrialReminderDays);
  const trialReminderDaysBefore =
    Number.isFinite(parsedTrialDays) &&
    Number.isInteger(parsedTrialDays) &&
    parsedTrialDays >= 0 &&
    parsedTrialDays <= 30
      ? parsedTrialDays
      : 3;

  if (isTrial) {
    if (!trialStartedAt || !/^\d{4}-\d{2}-\d{2}$/.test(trialStartedAt)) {
      return {
        status: "error",
        message: "Elegí la fecha en que comenzó la prueba gratis.",
      };
    }
    if (!trialEndsAt || !/^\d{4}-\d{2}-\d{2}$/.test(trialEndsAt)) {
      return {
        status: "error",
        message: "Elegí la fecha en que termina la prueba gratis.",
      };
    }
    if (trialEndsAt < trialStartedAt) {
      return {
        status: "error",
        message:
          "La fecha de fin de prueba no puede ser anterior a la fecha de inicio.",
      };
    }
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

  const { error } = await supabase.from("budget_subscriptions").insert({
    user_id: user.id,
    budget_id: budgetId,
    name,
    amount: amountParsed.value,
    currency,
    billing_day: billingDayParsed.value,
    billing_reminder_enabled: billingReminderEnabled,
    billing_reminder_days_before: billingReminderDaysBefore,
    payment_method: paymentMethod || null,
    active: true,
    is_trial: isTrial,
    trial_started_at: trialStartedAt,
    trial_ends_at: trialEndsAt,
    trial_reminder_enabled: trialReminderEnabled,
    trial_reminder_days_before: trialReminderDaysBefore,
    note: note || null,
  });

  if (error) {
    return {
      status: "error",
      message: "No se pudo guardar la suscripción. Intentá de nuevo.",
    };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Suscripción agregada.",
  };
}

export async function updateBudgetSubscription(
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
  const rawCurrency = String(
    formData.get("currency") ?? "ARS"
  ) as BudgetCurrency;
  const currency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const active = String(formData.get("active") ?? "true") !== "false";

  if (!id || !name) {
    return {
      status: "error",
      message: "Escribí el nombre del servicio.",
    };
  }

  const amountParsed = parseOptionalPositiveNumber(formData.get("amount"));
  if (amountParsed.invalid || !amountParsed.value) {
    return {
      status: "error",
      message: "Ingresá un monto válido mayor a 0.",
    };
  }

  const billingDayParsed = parseOptionalBillingDay(formData.get("billing_day"));
  if (billingDayParsed.invalid) {
    return {
      status: "error",
      message: "El día de cobro debe ser un número entre 1 y 31.",
    };
  }

  const isTrial = String(formData.get("is_trial") ?? "false") === "true";
  const billingReminderEnabled =
    !isTrial &&
    String(formData.get("billing_reminder_enabled") ?? "false") === "true";
  const rawBillingReminderDays = String(
    formData.get("billing_reminder_days_before") ?? "3"
  ).trim();
  const parsedBillingDays = Number(rawBillingReminderDays);
  const billingReminderDaysBefore =
    Number.isFinite(parsedBillingDays) &&
    Number.isInteger(parsedBillingDays) &&
    parsedBillingDays >= 0 &&
    parsedBillingDays <= 30
      ? parsedBillingDays
      : 3;

  if (billingReminderEnabled && !billingDayParsed.value) {
    return {
      status: "error",
      message:
        "Para activar el recordatorio de cobro, indicá el día de cobro del mes (1 al 31).",
    };
  }
  const rawTrialStartedAt = String(
    formData.get("trial_started_at") ?? ""
  ).trim();
  const trialStartedAt = isTrial ? rawTrialStartedAt : null;
  const rawTrialEndsAt = String(formData.get("trial_ends_at") ?? "").trim();
  const trialEndsAt = isTrial ? rawTrialEndsAt : null;
  const trialReminderEnabled =
    isTrial &&
    String(formData.get("trial_reminder_enabled") ?? "false") === "true";
  const rawTrialReminderDays = String(
    formData.get("trial_reminder_days_before") ?? "3"
  ).trim();
  const parsedTrialDays = Number(rawTrialReminderDays);
  const trialReminderDaysBefore =
    Number.isFinite(parsedTrialDays) &&
    Number.isInteger(parsedTrialDays) &&
    parsedTrialDays >= 0 &&
    parsedTrialDays <= 30
      ? parsedTrialDays
      : 3;

  if (isTrial) {
    if (!trialStartedAt || !/^\d{4}-\d{2}-\d{2}$/.test(trialStartedAt)) {
      return {
        status: "error",
        message: "Elegí la fecha en que comenzó la prueba gratis.",
      };
    }
    if (!trialEndsAt || !/^\d{4}-\d{2}-\d{2}$/.test(trialEndsAt)) {
      return {
        status: "error",
        message: "Elegí la fecha en que termina la prueba gratis.",
      };
    }
    if (trialEndsAt < trialStartedAt) {
      return {
        status: "error",
        message:
          "La fecha de fin de prueba no puede ser anterior a la fecha de inicio.",
      };
    }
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
    .from("budget_subscriptions")
    .update({
      name,
      amount: amountParsed.value,
      currency,
      billing_day: billingDayParsed.value,
      billing_reminder_enabled: billingReminderEnabled,
      billing_reminder_days_before: billingReminderDaysBefore,
      payment_method: paymentMethod || null,
      active,
      is_trial: isTrial,
      trial_started_at: trialStartedAt,
      trial_ends_at: trialEndsAt,
      trial_reminder_enabled: trialReminderEnabled,
      trial_reminder_days_before: trialReminderDaysBefore,
      note: note || null,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar la suscripción.",
    };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Suscripción actualizada.",
  };
}

export async function toggleBudgetSubscriptionActive(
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
    .from("budget_subscriptions")
    .update({ active })
    .eq("id", subscriptionId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo actualizar el estado de la suscripción." };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return { error: null };
}

export async function deleteBudgetSubscription(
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
    .from("budget_subscriptions")
    .delete()
    .eq("id", subscriptionId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar la suscripción." };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return { error: null };
}

export async function payBudgetSubscription(input: {
  subscriptionId: string;
  budgetId: string;
  amountArs: number;
  serviceName: string;
  paymentMethod: string | null;
  note: string | null;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const amount = Math.round(Number(input.amountArs) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Monto inválido para registrar el pago." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const today = getTodayArgentinaIso();

  const { error } = await supabase.from("expenses").insert({
    user_id: user.id,
    name: input.serviceName.trim() || null,
    category: "Suscripciones",
    amount,
    expense_date: today,
    budget_id: input.budgetId,
    subscription_id: input.subscriptionId,
    payment_method: input.paymentMethod || null,
    installments_count: null,
    installment_amount: null,
    note: input.note?.trim() || null,
  });

  if (error) {
    return { error: "No se pudo registrar el pago de la suscripción." };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return { error: null };
}

// ============================================================
// COMPRAS EN CUOTAS (budget_installments & budget_installment_payments)
// ============================================================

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

export async function createBudgetInstallment(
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
  const name = String(formData.get("name") ?? "").trim();
  const rawCurrency = String(
    formData.get("currency") ?? "ARS"
  ) as BudgetCurrency;
  const currency: BudgetCurrency = VALID_CURRENCIES.has(rawCurrency)
    ? rawCurrency
    : "ARS";
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!budgetId || !name) {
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

  const dueDayParsed = parseOptionalBillingDay(formData.get("due_day"));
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
      budget_id: budgetId,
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
    const today = getTodayArgentinaIso();
    const initialPaidAt = getInitialPaidDate(today, dueDayParsed.value);
    const initialRows = Array.from({ length: initialPaidCount }, (_, idx) => ({
      user_id: user.id,
      installment_id: created.id,
      installment_number: idx + 1,
      paid_at: initialPaidAt,
      expense_id: null,
    }));

    await supabase.from("budget_installment_payments").insert(initialRows);
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Compra en cuotas agregada.",
  };
}

export async function updateBudgetInstallment(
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

  const dueDayParsed = parseOptionalBillingDay(formData.get("due_day"));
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

  // Si se redujo la cantidad de cuotas, eliminar pagos con número mayor al nuevo total
  await supabase
    .from("budget_installment_payments")
    .delete()
    .eq("installment_id", id)
    .eq("user_id", user.id)
    .gt("installment_number", count);

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return {
    status: "success",
    message: "Compra actualizada.",
  };
}

export async function deleteBudgetInstallment(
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

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return { error: null };
}

export async function toggleInstallmentPayment(input: {
  installmentId: string;
  installmentNumber: number;
  paid: boolean;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const num = Math.floor(Number(input.installmentNumber));
  if (!input.installmentId || !Number.isInteger(num) || num < 1 || num > 120) {
    return { error: "Número de cuota inválido." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  if (input.paid) {
    const today = getTodayArgentinaIso();
    const { error } = await supabase
      .from("budget_installment_payments")
      .upsert(
        {
          user_id: user.id,
          installment_id: input.installmentId,
          installment_number: num,
          paid_at: today,
          expense_id: null,
        },
        { onConflict: "installment_id,installment_number" }
      );

    if (error) {
      return { error: "No se pudo marcar la cuota como paga." };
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

  revalidatePath("/reservas", "layout");
  revalidatePath("/cuotas");
  revalidatePath("/medios", "layout");
  revalidatePath("/");

  return { error: null };
}

export async function payInstallmentWithExpense(input: {
  installmentId: string;
  installmentNumber: number;
  installmentsCount: number;
  budgetId: string;
  purchaseName: string;
  amountArs: number;
  paymentMethod: string | null;
  note: string | null;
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

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const today = getTodayArgentinaIso();
  const cleanName = input.purchaseName.trim() || "Cuota";
  const expenseName = `${cleanName} (Cuota ${num}/${total})`;

  const { data: createdExpense, error: expError } = await supabase
    .from("expenses")
    .insert({
      user_id: user.id,
      name: expenseName,
      category: "Cuotas",
      amount,
      expense_date: today,
      budget_id: input.budgetId,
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
        paid_at: today,
        expense_id: createdExpense.id,
      },
      { onConflict: "installment_id,installment_number" }
    );

  if (payError) {
    // Revertir gasto si falló el registro de la cuota
    await supabase
      .from("expenses")
      .delete()
      .eq("id", createdExpense.id)
      .eq("user_id", user.id);
    return { error: "No se pudo marcar la cuota como paga." };
  }

  revalidatePath("/reservas", "layout");
  revalidatePath("/");

  return { error: null };
}
