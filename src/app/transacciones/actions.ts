"use server";

import { revalidatePath } from "next/cache";
import { normalizeHexColor } from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  mapReserveRow,
  mapTransactionCategoryRow,
  mapTransactionRow,
  mapWalletRow,
  normalizeTransactionTime,
  parseCategoryIconName,
  type CategoryIconName,
  type TransactionCategory,
} from "@/lib/transactions";
import {
  computeLedgerState,
  makePositionKey,
  parseCurrency,
  parseTransactionType,
  type Currency,
  type TransactionType,
} from "@/lib/wallets";

export interface TransactionActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

function revalidateAllMoneyPaths() {
  revalidatePath("/");
  revalidatePath("/billeteras", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/ingresos", "layout");
  revalidatePath("/ingresos-programados");
  revalidatePath("/cuotas");
  revalidatePath("/suscripciones");
  revalidatePath("/dolar");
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

/**
 * Calcula el saldo actual de una posición (billetera + reserva + moneda)
 * opcionalmente excluyendo una transacción (cuando se edita).
 */
async function getReservePositionBalance(
  userId: string,
  walletId: string,
  reserveId: string,
  currency: Currency,
  excludeTxId?: string
): Promise<number> {
  const supabase = await createClient();
  const [walletsRes, reservesRes, txsRes] = await Promise.all([
    supabase
      .from("wallets")
      .select("id, name, kind, color, initial_balance_ars, initial_balance_usd, archived, note, created_at, updated_at")
      .eq("user_id", userId),
    supabase
      .from("reserves")
      .select("id, name, color, monthly_amount, monthly_currency, goal_amount, goal_currency, spending_limit, spending_limit_period, spending_limit_alert_pct, default_wallet_id, note, created_at")
      .eq("user_id", userId),
    supabase
      .from("transactions")
      .select("id, type, name, category, currency, amount, to_currency, to_amount, exchange_rate, from_wallet_id, from_reserve_id, reserve_amount, to_wallet_id, to_reserve_id, subscription_id, transaction_date, note, created_at")
      .eq("user_id", userId),
  ]);

  const wallets = (walletsRes.data ?? []).map((r) => mapWalletRow(r as Record<string, unknown>));
  const reserves = (reservesRes.data ?? []).map((r) => mapReserveRow(r as Record<string, unknown>));
  const txs = (txsRes.data ?? [])
    .map((r) => mapTransactionRow(r as Record<string, unknown>))
    .filter((tx) => !excludeTxId || tx.id !== excludeTxId);

  const ledger = computeLedgerState(wallets, reserves, txs);
  const pos = ledger.positionsByKey.get(makePositionKey(walletId, reserveId));
  if (!pos) return 0;
  return currency === "USD" ? Math.max(0, pos.usd) : Math.max(0, pos.ars);
}

interface ValidatedTransactionPayload {
  type: TransactionType;
  name: string | null;
  category: string | null;
  currency: Currency;
  amount: number;
  to_currency: Currency | null;
  to_amount: number | null;
  exchange_rate: number | null;
  from_wallet_id: string | null;
  from_reserve_id: string | null;
  reserve_amount: number | null;
  to_wallet_id: string | null;
  to_reserve_id: string | null;
  transaction_date: string;
  transaction_time?: string | null;
  note: string | null;
}

async function validateAndBuildTransaction(
  userId: string,
  formData: FormData,
  excludeTxId?: string
): Promise<
  | { error: string; data?: undefined }
  | { error: null; data: ValidatedTransactionPayload }
> {
  const type = parseTransactionType(String(formData.get("type") ?? "expense"));
  const name = String(formData.get("name") ?? "").trim() || null;
  const category = String(formData.get("category") ?? "").trim() || null;
  const currency = parseCurrency(String(formData.get("currency") ?? "ARS"));
  const amount = parsePositiveNumber(formData.get("amount"));
  const transactionDate = String(formData.get("transaction_date") ?? "").trim();
  const hasTransactionTime = formData.has("transaction_time");
  const transactionTime = hasTransactionTime
    ? normalizeTransactionTime(
        formData.get("transaction_time")
          ? String(formData.get("transaction_time"))
          : null
      )
    : null;
  const timeField =
    excludeTxId && !hasTransactionTime
      ? {}
      : { transaction_time: transactionTime };
  const note = String(formData.get("note") ?? "").trim() || null;

  const fromWalletId = String(formData.get("from_wallet_id") ?? "").trim() || null;
  const fromReserveId = String(formData.get("from_reserve_id") ?? "").trim() || null;
  const toWalletId = String(formData.get("to_wallet_id") ?? "").trim() || null;
  const toReserveId = String(formData.get("to_reserve_id") ?? "").trim() || null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
    return { error: "Seleccioná una fecha válida." };
  }

  if (!amount) {
    return { error: "Ingresá un monto válido mayor a 0." };
  }

  if (type === "income") {
    if (!name && !category) {
      return { error: "Ingresá un nombre o elegí una etiqueta para el ingreso." };
    }
    if (!toWalletId) {
      return { error: "Elegí la billetera donde ingresó el dinero." };
    }
    return {
      error: null,
      data: {
        type: "income",
        name,
        category,
        currency,
        amount,
        to_currency: null,
        to_amount: null,
        exchange_rate: null,
        from_wallet_id: null,
        from_reserve_id: null,
        reserve_amount: null,
        to_wallet_id: toWalletId,
        to_reserve_id: toReserveId,
        transaction_date: transactionDate,
        ...timeField,
        note,
      },
    };
  }

  if (type === "expense") {
    if (!name && !category) {
      return { error: "Ingresá un nombre o elegí una categoría para el gasto." };
    }
    if (!fromWalletId) {
      return { error: "Elegí la billetera desde donde pagaste." };
    }

    let reserveAmount: number | null = null;
    if (fromReserveId) {
      const availableInReserve = await getReservePositionBalance(
        userId,
        fromWalletId,
        fromReserveId,
        currency,
        excludeTxId
      );
      reserveAmount = Math.round(Math.min(amount, availableInReserve) * 100) / 100;
    }

    return {
      error: null,
      data: {
        type: "expense",
        name,
        category,
        currency,
        amount,
        to_currency: null,
        to_amount: null,
        exchange_rate: null,
        from_wallet_id: fromWalletId,
        from_reserve_id: fromReserveId,
        reserve_amount: reserveAmount,
        to_wallet_id: null,
        to_reserve_id: null,
        transaction_date: transactionDate,
        ...timeField,
        note,
      },
    };
  }

  if (type === "transfer") {
    if (!fromWalletId || !toWalletId) {
      return { error: "Elegí la billetera de origen y la billetera de destino." };
    }
    if (
      fromWalletId === toWalletId &&
      (fromReserveId ?? "") === (toReserveId ?? "")
    ) {
      return {
        error: "El origen y el destino no pueden ser iguales. Elegí una reserva o billetera distinta.",
      };
    }

    if (fromReserveId) {
      const availableInReserve = await getReservePositionBalance(
        userId,
        fromWalletId,
        fromReserveId,
        currency,
        excludeTxId
      );
      if (amount > availableInReserve + 0.005) {
        return {
          error: `Esa reserva solo tiene ${currency === "USD" ? `US$ ${availableInReserve}` : `$ ${availableInReserve}`} disponibles en la billetera seleccionada.`,
        };
      }
    }

    return {
      error: null,
      data: {
        type: "transfer",
        name,
        category: null,
        currency,
        amount,
        to_currency: null,
        to_amount: null,
        exchange_rate: null,
        from_wallet_id: fromWalletId,
        from_reserve_id: fromReserveId,
        reserve_amount: null,
        to_wallet_id: toWalletId,
        to_reserve_id: toReserveId,
        transaction_date: transactionDate,
        ...timeField,
        note,
      },
    };
  }

  if (type === "exchange") {
    if (!fromWalletId || !toWalletId) {
      return { error: "Elegí las billeteras de origen y destino." };
    }
    const toCurrency: Currency = currency === "ARS" ? "USD" : "ARS";
    const toAmount = parsePositiveNumber(formData.get("to_amount"));
    if (!toAmount) {
      return { error: `Ingresá el monto recibido en ${toCurrency}.` };
    }

    const explicitRate = parsePositiveNumber(formData.get("exchange_rate"));
    const computedRate =
      explicitRate ??
      (currency === "ARS"
        ? Math.round((amount / toAmount) * 10000) / 10000
        : Math.round((toAmount / amount) * 10000) / 10000);

    if (fromReserveId) {
      const availableInReserve = await getReservePositionBalance(
        userId,
        fromWalletId,
        fromReserveId,
        currency,
        excludeTxId
      );
      if (amount > availableInReserve + 0.005) {
        return {
          error: `Esa reserva solo tiene ${currency === "USD" ? `US$ ${availableInReserve}` : `$ ${availableInReserve}`} disponibles en la billetera de origen.`,
        };
      }
    }

    return {
      error: null,
      data: {
        type: "exchange",
        name,
        category: null,
        currency,
        amount,
        to_currency: toCurrency,
        to_amount: toAmount,
        exchange_rate: computedRate,
        from_wallet_id: fromWalletId,
        from_reserve_id: fromReserveId,
        reserve_amount: null,
        to_wallet_id: toWalletId,
        to_reserve_id: toReserveId,
        transaction_date: transactionDate,
        ...timeField,
        note,
      },
    };
  }

  return { error: "Tipo de transacción inválido." };
}

export async function createTransaction(
  _prevState: TransactionActionState,
  formData: FormData
): Promise<TransactionActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const validation = await validateAndBuildTransaction(user.id, formData);
  if (validation.error || !validation.data) {
    return { status: "error", message: validation.error ?? "Datos inválidos." };
  }

  const { error } = await supabase.from("transactions").insert({
    user_id: user.id,
    ...validation.data,
  });

  if (error) {
    return { status: "error", message: "No se pudo guardar la transacción. Intentá de nuevo." };
  }

  revalidateAllMoneyPaths();
  return { status: "success", message: "Transacción registrada correctamente." };
}

export async function updateTransaction(
  _prevState: TransactionActionState,
  formData: FormData
): Promise<TransactionActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { status: "error", message: "No se encontró la transacción a editar." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const validation = await validateAndBuildTransaction(user.id, formData, id);
  if (validation.error || !validation.data) {
    return { status: "error", message: validation.error ?? "Datos inválidos." };
  }

  const { error } = await supabase
    .from("transactions")
    .update(validation.data)
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return { status: "error", message: "No se pudo actualizar la transacción." };
  }

  revalidateAllMoneyPaths();
  return { status: "success", message: "Transacción actualizada." };
}

export async function deleteTransaction(
  transactionId: string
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

  const { data: linkedYieldDays } = await supabase
    .from("wallet_yield_days")
    .select("id")
    .eq("transaction_id", transactionId)
    .eq("user_id", user.id);

  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", transactionId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar la transacción." };
  }

  if (linkedYieldDays && linkedYieldDays.length > 0) {
    const ids = linkedYieldDays.map((row) => String(row.id));
    await supabase
      .from("wallet_yield_days")
      .delete()
      .in("id", ids)
      .eq("user_id", user.id);
  }

  revalidateAllMoneyPaths();
  return { error: null };
}

export interface CreateCategoryResult {
  status: "success" | "error";
  message: string | null;
  persisted: boolean;
  category: TransactionCategory | null;
}

export async function createTransactionCategory(input: {
  kind: "expense" | "income";
  name: string;
  icon: CategoryIconName;
  color: string;
}): Promise<CreateCategoryResult> {
  const cleanName = input.name.trim();
  if (!cleanName) {
    return {
      status: "error",
      message: "Ingresá un nombre para la categoría.",
      persisted: false,
      category: null,
    };
  }

  const normalizedKind = input.kind === "income" ? "income" : "expense";
  const normalizedIcon = parseCategoryIconName(input.icon);
  const normalizedColor = normalizeHexColor(input.color, "#234E6B");

  const fallbackCategory: TransactionCategory = {
    id: `local-${normalizedKind}-${cleanName.toLocaleLowerCase("es-AR").replace(/\s+/g, "-")}-${Date.now()}`,
    kind: normalizedKind,
    name: cleanName,
    icon: normalizedIcon,
    color: normalizedColor,
    created_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured()) {
    return {
      status: "success",
      message: null,
      persisted: false,
      category: fallbackCategory,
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
      persisted: false,
      category: null,
    };
  }

  const { data, error } = await supabase
    .from("transaction_categories")
    .insert({
      user_id: user.id,
      kind: normalizedKind,
      name: cleanName,
      icon: normalizedIcon,
      color: normalizedColor,
    })
    .select("id, kind, name, icon, color, created_at")
    .single();

  if (error) {
    // Si la tabla todavía no fue migrada en el entorno remoto, permitimos uso local sin romper el flujo.
    const errCode = (error as { code?: string }).code ?? "";
    if (errCode === "42P01" || errCode === "PGRST205") {
      return {
        status: "success",
        message: null,
        persisted: false,
        category: fallbackCategory,
      };
    }
    if (errCode === "23505") {
      return {
        status: "error",
        message: "Ya existe una categoría con ese nombre.",
        persisted: false,
        category: null,
      };
    }
    return {
      status: "error",
      message: "No se pudo guardar la categoría. Intentá de nuevo.",
      persisted: false,
      category: null,
    };
  }

  revalidatePath("/");
  return {
    status: "success",
    message: null,
    persisted: true,
    category: mapTransactionCategoryRow(data as Record<string, unknown>),
  };
}
