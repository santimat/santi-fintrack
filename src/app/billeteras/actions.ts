"use server";

import { revalidatePath } from "next/cache";
import { normalizeHexColor } from "@/lib/constants";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  getTodayArgentinaTime,
  mapReserveRow,
  mapTransactionRow,
  mapWalletRow,
} from "@/lib/transactions";
import {
  computeLedgerState,
  parseCurrency,
  parseWalletKind,
  type Currency,
  type WalletKind,
} from "@/lib/wallets";
import {
  parseWalletYieldMode,
  YIELD_PROVIDERS_BY_ID,
  type WalletYieldMode,
} from "@/lib/yields";

export interface WalletActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

function parseNonNegativeNumber(raw: FormDataEntryValue | null): {
  value: number;
  invalid: boolean;
} {
  const text = String(raw ?? "")
    .trim()
    .replace(",", ".");
  if (!text) return { value: 0, invalid: false };
  const num = Number(text);
  if (!Number.isFinite(num) || num < 0) {
    return { value: 0, invalid: true };
  }
  return { value: Math.round(num * 100) / 100, invalid: false };
}

function parseYieldConfig(formData: FormData):
  | { error: string; data?: undefined }
  | {
      error: null;
      data: {
        yield_mode: WalletYieldMode;
        yield_provider: string | null;
        yield_tna: number | null;
        yield_credit_reserves: boolean;
      };
    } {
  const yieldMode = parseWalletYieldMode(String(formData.get("yield_mode") ?? "none"));
  if (yieldMode === "none") {
    return {
      error: null,
      data: {
        yield_mode: "none",
        yield_provider: null,
        yield_tna: null,
        yield_credit_reserves: false,
      },
    };
  }

  const creditReservesValues = formData.getAll("yield_credit_reserves");
  const yieldCreditReserves = creditReservesValues.some((entry) => {
    const val = String(entry).trim().toLowerCase();
    return val === "true" || val === "on" || val === "1";
  });

  if (yieldMode === "synced") {
    const provider = String(formData.get("yield_provider") ?? "").trim();
    if (!provider || !YIELD_PROVIDERS_BY_ID.has(provider)) {
      return {
        error: "Elegí una billetera o fondo sincronizado válido para la TNA.",
      };
    }
    return {
      error: null,
      data: {
        yield_mode: "synced",
        yield_provider: provider,
        yield_tna: null,
        yield_credit_reserves: yieldCreditReserves,
      },
    };
  }

  const rawTna = String(formData.get("yield_tna") ?? "")
    .trim()
    .replace(",", ".");
  const tna = Number(rawTna);
  if (!rawTna || !Number.isFinite(tna) || tna <= 0 || tna > 1000) {
    return {
      error: "Ingresá una TNA manual válida entre 0,01% y 1000%.",
    };
  }

  return {
    error: null,
    data: {
      yield_mode: "manual",
      yield_provider: null,
      yield_tna: Math.round(tna * 100) / 100,
      yield_credit_reserves: yieldCreditReserves,
    },
  };
}

function revalidateAllMoneyPaths() {
  revalidatePath("/");
  revalidatePath("/billeteras", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/ingresos", "layout");
  revalidatePath("/cuotas");
  revalidatePath("/suscripciones");
  revalidatePath("/dolar");
  revalidatePath("/importar");
}

export async function createWallet(
  _prevState: WalletActionState,
  formData: FormData
): Promise<WalletActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const kind: WalletKind = parseWalletKind(String(formData.get("kind") ?? "wallet"));
  const rawColor = String(formData.get("color") ?? "").trim();
  const color = normalizeHexColor(rawColor, "#2E2A28");
  const note = String(formData.get("note") ?? "").trim();

  if (!name) {
    return { status: "error", message: "Escribí un nombre para la billetera." };
  }

  const arsParsed = parseNonNegativeNumber(formData.get("initial_balance_ars"));
  if (arsParsed.invalid) {
    return { status: "error", message: "El saldo inicial en ARS debe ser mayor o igual a 0." };
  }

  const usdParsed = parseNonNegativeNumber(formData.get("initial_balance_usd"));
  if (usdParsed.invalid) {
    return { status: "error", message: "El saldo inicial en USD debe ser mayor o igual a 0." };
  }

  const yieldParsed = parseYieldConfig(formData);
  if (yieldParsed.error || !yieldParsed.data) {
    return { status: "error", message: yieldParsed.error ?? "Configuración de rendimiento inválida." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const yieldStartedAt =
    yieldParsed.data.yield_mode !== "none" ? getTodayArgentinaIsoDate() : null;

  const { error } = await supabase.from("wallets").insert({
    user_id: user.id,
    name,
    kind,
    color,
    initial_balance_ars: arsParsed.value,
    initial_balance_usd: usdParsed.value,
    ...yieldParsed.data,
    yield_started_at: yieldStartedAt,
    note: note || null,
  });

  if (error) {
    if (error.code === "23505") {
      return { status: "error", message: "Ya tenés una billetera con ese nombre." };
    }
    return { status: "error", message: "No se pudo crear la billetera." };
  }

  revalidateAllMoneyPaths();
  return { status: "success", message: "Billetera creada correctamente." };
}

export async function updateWallet(
  _prevState: WalletActionState,
  formData: FormData
): Promise<WalletActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const kind: WalletKind = parseWalletKind(String(formData.get("kind") ?? "wallet"));
  const rawColor = String(formData.get("color") ?? "").trim();
  const color = normalizeHexColor(rawColor, "#2E2A28");
  const note = String(formData.get("note") ?? "").trim();

  if (!id || !name) {
    return { status: "error", message: "Escribí un nombre para la billetera." };
  }

  const arsParsed = parseNonNegativeNumber(formData.get("initial_balance_ars"));
  if (arsParsed.invalid) {
    return { status: "error", message: "El saldo inicial en ARS debe ser mayor o igual a 0." };
  }

  const usdParsed = parseNonNegativeNumber(formData.get("initial_balance_usd"));
  if (usdParsed.invalid) {
    return { status: "error", message: "El saldo inicial en USD debe ser mayor o igual a 0." };
  }

  const yieldParsed = parseYieldConfig(formData);
  if (yieldParsed.error || !yieldParsed.data) {
    return { status: "error", message: yieldParsed.error ?? "Configuración de rendimiento inválida." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const { data: existingWallet } = await supabase
    .from("wallets")
    .select("yield_mode, yield_started_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  let nextYieldStartedAt: string | null = null;
  if (yieldParsed.data.yield_mode !== "none") {
    const prevMode = existingWallet?.yield_mode;
    const prevStartedAt =
      typeof existingWallet?.yield_started_at === "string"
        ? existingWallet.yield_started_at.slice(0, 10)
        : null;
    nextYieldStartedAt =
      prevMode && prevMode !== "none" && prevStartedAt
        ? prevStartedAt
        : getTodayArgentinaIsoDate();
  }

  const { error } = await supabase
    .from("wallets")
    .update({
      name,
      kind,
      color,
      initial_balance_ars: arsParsed.value,
      initial_balance_usd: usdParsed.value,
      ...yieldParsed.data,
      yield_started_at: nextYieldStartedAt,
      note: note || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    if (error.code === "23505") {
      return { status: "error", message: "Ya tenés otra billetera con ese nombre." };
    }
    return { status: "error", message: "No se pudo actualizar la billetera." };
  }

  revalidateAllMoneyPaths();
  return { status: "success", message: "Billetera actualizada." };
}

export async function adjustWalletBalance(
  _prevState: WalletActionState,
  formData: FormData
): Promise<WalletActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const walletId = String(formData.get("wallet_id") ?? "").trim();
  const currency: Currency = parseCurrency(String(formData.get("currency") ?? "ARS"));
  const targetScope = String(formData.get("scope") ?? "available") === "total" ? "total" : "available";
  const rawTarget = String(formData.get("target_amount") ?? "")
    .trim()
    .replace(",", ".");
  const note = String(formData.get("note") ?? "").trim();
  const rawDate = String(formData.get("transaction_date") ?? "").trim();
  const txDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : getTodayArgentinaIsoDate();

  if (!walletId) {
    return { status: "error", message: "Elegí una billetera válida." };
  }

  const targetAmount = Number(rawTarget);
  if (!Number.isFinite(targetAmount)) {
    return { status: "error", message: "Ingresá un monto válido para el saldo real." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Tu sesión venció. Volvé a iniciar sesión." };
  }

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

  const wallets = (walletsRes.data ?? []).map((r) => mapWalletRow(r as Record<string, unknown>));
  const reserves = (reservesRes.data ?? []).map((r) => mapReserveRow(r as Record<string, unknown>));
  const txs = (txsRes.data ?? []).map((r) => mapTransactionRow(r as Record<string, unknown>));

  const ledger = computeLedgerState(wallets, reserves, txs);
  const wallet = ledger.walletsById.get(walletId);
  if (!wallet) {
    return { status: "error", message: "No se encontró la billetera." };
  }

  const currentVal =
    currency === "USD"
      ? targetScope === "total"
        ? wallet.totalUsd
        : wallet.availableUsd
      : targetScope === "total"
        ? wallet.totalArs
        : wallet.availableArs;

  const delta = Math.round((targetAmount - currentVal) * 100) / 100;
  if (Math.abs(delta) < 0.01) {
    return { status: "success", message: "El saldo ya coincide, no fue necesario ajustar." };
  }

  const absDelta = Math.abs(delta);
  const isPositive = delta > 0;

  const { error } = await supabase.from("transactions").insert({
    user_id: user.id,
    type: "adjustment",
    name: "Ajuste de saldo",
    currency,
    amount: absDelta,
    to_wallet_id: isPositive ? walletId : null,
    from_wallet_id: isPositive ? null : walletId,
    transaction_date: txDate,
    note: note || null,
  });

  if (error) {
    return { status: "error", message: "No se pudo registrar el ajuste de saldo." };
  }

  revalidateAllMoneyPaths();
  return { status: "success", message: "Saldo ajustado correctamente." };
}

export async function toggleArchiveWallet(
  walletId: string,
  archived: boolean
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
    .from("wallets")
    .update({ archived, updated_at: new Date().toISOString() })
    .eq("id", walletId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo actualizar el estado de la billetera." };
  }

  revalidateAllMoneyPaths();
  return { error: null };
}

export async function deleteWallet(
  walletId: string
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

  const { count } = await supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .or(`from_wallet_id.eq.${walletId},to_wallet_id.eq.${walletId}`);

  if ((count ?? 0) > 0) {
    return {
      error:
        "Esta billetera ya tiene transacciones registradas. Archivala para ocultarla sin perder el historial.",
    };
  }

  const { error } = await supabase
    .from("wallets")
    .delete()
    .eq("id", walletId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar la billetera." };
  }

  revalidateAllMoneyPaths();
  return { error: null };
}

function normalizeYieldIncludedDates(
  yieldDate: string,
  includedDates?: string[]
): string[] {
  const unique = new Set<string>(
    (includedDates && includedDates.length > 0 ? includedDates : [yieldDate]).filter(
      (d) => /^\d{4}-\d{2}-\d{2}$/.test(d)
    )
  );
  unique.add(yieldDate);
  return Array.from(unique).sort();
}

export interface ConfirmWalletYieldDayInput {
  walletId: string;
  yieldDate: string;
  amount: number;
  estimatedAmount: number;
  tnaApplied: number | null;
  note?: string | null;
  includedDates?: string[];
  pocketAllocations?: Array<{ reserveId: string | null; amount: number }>;
}

export async function confirmWalletYieldDay(
  input: ConfirmWalletYieldDayInput
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  if (!input.walletId || !/^\d{4}-\d{2}-\d{2}$/.test(input.yieldDate)) {
    return { error: "Datos de rendimiento inválidos." };
  }

  const validAllocations = (input.pocketAllocations ?? [])
    .map((item) => ({
      reserveId: item.reserveId ? item.reserveId.trim() || null : null,
      amount: Math.round(Number(item.amount) * 100) / 100,
    }))
    .filter((item) => Number.isFinite(item.amount) && item.amount > 0);

  const hasPocketAllocations = validAllocations.length > 0;
  const roundedAmount = hasPocketAllocations
    ? Math.round(
        validAllocations.reduce((sum, item) => sum + item.amount, 0) * 100
      ) / 100
    : Math.round(Number(input.amount) * 100) / 100;

  if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) {
    return { error: "Ingresá un monto válido mayor a 0." };
  }

  const datesToResolve = normalizeYieldIncludedDates(
    input.yieldDate,
    input.includedDates
  );

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const { data: existingDays } = await supabase
    .from("wallet_yield_days")
    .select("id, status, transaction_id, yield_date")
    .eq("wallet_id", input.walletId)
    .in("yield_date", datesToResolve)
    .eq("user_id", user.id);

  const alreadyConfirmed = (existingDays ?? []).some(
    (day) => day.status === "confirmed" && Boolean(day.transaction_id)
  );
  if (alreadyConfirmed) {
    return { error: "El rendimiento de ese día ya fue confirmado." };
  }

  const cleanNote = input.note?.trim() || null;
  const txTime = getTodayArgentinaTime();
  const txName =
    datesToResolve.length > 1 ? "Rendimiento acumulado" : "Rendimiento diario";

  const txRowsToInsert = hasPocketAllocations
    ? validAllocations.map((item) => ({
        user_id: user.id,
        type: "income" as const,
        name: txName,
        category: "Rendimientos",
        currency: "ARS" as const,
        amount: item.amount,
        to_wallet_id: input.walletId,
        to_reserve_id: item.reserveId,
        transaction_date: input.yieldDate,
        transaction_time: txTime,
        note: cleanNote,
      }))
    : [
        {
          user_id: user.id,
          type: "income" as const,
          name: txName,
          category: "Rendimientos",
          currency: "ARS" as const,
          amount: roundedAmount,
          to_wallet_id: input.walletId,
          to_reserve_id: null,
          transaction_date: input.yieldDate,
          transaction_time: txTime,
          note: cleanNote,
        },
      ];

  const { data: createdTxs, error: txError } = await supabase
    .from("transactions")
    .insert(txRowsToInsert)
    .select("id, to_reserve_id");

  if (txError || !createdTxs || createdTxs.length === 0) {
    return { error: "No se pudo registrar el ingreso de rendimiento." };
  }

  const createdTxIds = createdTxs.map((tx) => String(tx.id));
  const primaryTx =
    createdTxs.find((tx) => tx.to_reserve_id === null) ?? createdTxs[0];
  const primaryTxId = String(primaryTx.id);

  const estimatedAmount = Number.isFinite(input.estimatedAmount)
    ? Math.round(input.estimatedAmount * 100) / 100
    : null;
  const tnaApplied =
    input.tnaApplied !== null && Number.isFinite(input.tnaApplied)
      ? Math.round(input.tnaApplied * 100) / 100
      : null;

  const resolvedAt = new Date().toISOString();
  const dayRowsToUpsert = datesToResolve.map((dateIso) => ({
    user_id: user.id,
    wallet_id: input.walletId,
    yield_date: dateIso,
    status: "confirmed" as const,
    estimated_amount: dateIso === input.yieldDate ? estimatedAmount : null,
    confirmed_amount: dateIso === input.yieldDate ? roundedAmount : null,
    tna_applied: tnaApplied,
    transaction_id: primaryTxId,
    resolved_at: resolvedAt,
  }));

  const { error: dayError } = await supabase
    .from("wallet_yield_days")
    .upsert(dayRowsToUpsert, { onConflict: "wallet_id,yield_date" });

  if (dayError) {
    await supabase
      .from("transactions")
      .delete()
      .in("id", createdTxIds)
      .eq("user_id", user.id);
    return {
      error:
        "No se pudo guardar la confirmación del día. Verificá que la migración de base de datos esté aplicada.",
    };
  }

  revalidateAllMoneyPaths();
  revalidatePath("/billeteras");
  revalidatePath(`/billeteras/${input.walletId}`);
  revalidatePath("/reservas");
  return { error: null };
}

export interface SkipWalletYieldDayInput {
  walletId: string;
  yieldDate: string;
  estimatedAmount: number;
  tnaApplied: number | null;
  includedDates?: string[];
}

export async function skipWalletYieldDay(
  input: SkipWalletYieldDayInput
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  if (!input.walletId || !/^\d{4}-\d{2}-\d{2}$/.test(input.yieldDate)) {
    return { error: "Datos de rendimiento inválidos." };
  }

  const datesToSkip = normalizeYieldIncludedDates(
    input.yieldDate,
    input.includedDates
  );

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const estimatedAmount = Number.isFinite(input.estimatedAmount)
    ? Math.round(input.estimatedAmount * 100) / 100
    : null;
  const tnaApplied =
    input.tnaApplied !== null && Number.isFinite(input.tnaApplied)
      ? Math.round(input.tnaApplied * 100) / 100
      : null;

  const resolvedAt = new Date().toISOString();
  const skipRows = datesToSkip.map((dateIso) => ({
    user_id: user.id,
    wallet_id: input.walletId,
    yield_date: dateIso,
    status: "skipped" as const,
    estimated_amount: dateIso === input.yieldDate ? estimatedAmount : null,
    confirmed_amount: null,
    tna_applied: tnaApplied,
    transaction_id: null,
    resolved_at: resolvedAt,
  }));

  const { error } = await supabase
    .from("wallet_yield_days")
    .upsert(skipRows, { onConflict: "wallet_id,yield_date" });

  if (error) {
    return { error: "No se pudo omitir el rendimiento de ese día." };
  }

  revalidateAllMoneyPaths();
  revalidatePath("/billeteras");
  revalidatePath(`/billeteras/${input.walletId}`);
  revalidatePath("/reservas");
  return { error: null };
}
