import type {
  Currency,
  Reserve,
  Transaction,
  Wallet,
  WalletYieldDay,
} from "@/lib/wallets";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export function normalizeKey(raw: string): string {
  return raw.trim().toLocaleLowerCase("es-AR");
}

const TRANSACTION_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Devuelve la hora actual "HH:MM" en horario de Argentina (ej: "14:35").
 */
export function getTodayArgentinaTime(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const rawHour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const hour = rawHour === "24" ? "00" : rawHour.padStart(2, "0");
  const minute = (parts.find((p) => p.type === "minute")?.value ?? "00").padStart(2, "0");
  return `${hour}:${minute}`;
}

/**
 * Valida y normaliza una hora en formato "HH:MM" (24 hs).
 */
export function normalizeTransactionTime(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return TRANSACTION_TIME_REGEX.test(trimmed) ? trimmed : null;
}

export function getMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (year && month >= 1 && month <= 12) {
    return `${MONTH_NAMES[month - 1]} ${year}`;
  }
  return "Este mes";
}

export function getTransactionDisplayTitle(
  tx: Transaction,
  walletsById: Map<string, Pick<Wallet, "name">>,
  reservesById: Map<string, Pick<Reserve, "name">>
): string {
  if (tx.name?.trim()) return tx.name.trim();
  if (tx.category?.trim()) return tx.category.trim();

  const fromW = tx.from_wallet_id
    ? walletsById.get(tx.from_wallet_id)?.name ?? "Billetera"
    : null;
  const toW = tx.to_wallet_id
    ? walletsById.get(tx.to_wallet_id)?.name ?? "Billetera"
    : null;
  const fromR = tx.from_reserve_id
    ? reservesById.get(tx.from_reserve_id)?.name ?? null
    : null;
  const toR = tx.to_reserve_id
    ? reservesById.get(tx.to_reserve_id)?.name ?? null
    : null;

  switch (tx.type) {
    case "income":
      return "Ingreso";
    case "expense":
      return "Gasto";
    case "transfer":
      if (tx.from_wallet_id === tx.to_wallet_id) {
        if (!fromR && toR) return `Reserva → ${toR}`;
        if (fromR && !toR) return `Liberado de ${fromR}`;
        if (fromR && toR) return `${fromR} → ${toR}`;
      }
      if (fromW && toW) {
        return toR ? `${fromW} → ${toW} (${toR})` : `${fromW} → ${toW}`;
      }
      return "Transferencia";
    case "exchange":
      return `Cambio ${tx.currency} → ${tx.to_currency ?? "USD"}`;
    case "adjustment":
      return "Ajuste de saldo";
  }
}

export function getTransactionRouteLabel(
  tx: Transaction,
  walletsById: Map<string, Pick<Wallet, "name">>,
  reservesById: Map<string, Pick<Reserve, "name">>
): string {
  const formatEndpoint = (walletId: string | null, reserveId: string | null) => {
    if (!walletId) return null;
    const wName = walletsById.get(walletId)?.name ?? "Billetera";
    const rName = reserveId ? reservesById.get(reserveId)?.name ?? null : null;
    return rName ? `${wName} · ${rName}` : wName;
  };

  const fromLabel = formatEndpoint(tx.from_wallet_id, tx.from_reserve_id);
  const toLabel = formatEndpoint(tx.to_wallet_id, tx.to_reserve_id);

  if (tx.type === "income") {
    return toLabel ?? "";
  }
  if (tx.type === "expense") {
    return fromLabel ?? "";
  }
  if (tx.type === "adjustment") {
    return toLabel ?? fromLabel ?? "";
  }
  if (fromLabel && toLabel) {
    return `${fromLabel} → ${toLabel}`;
  }
  return fromLabel ?? toLabel ?? "";
}

export interface TransactionMonthGroup {
  key: string;
  label: string;
  incomesArs: number;
  expensesArs: number;
  incomesUsd: number;
  expensesUsd: number;
  items: Transaction[];
}

export function groupTransactionsByMonth(
  items: Transaction[]
): TransactionMonthGroup[] {
  const sorted = [...items].sort((a, b) => {
    if (a.transaction_date !== b.transaction_date) {
      return b.transaction_date.localeCompare(a.transaction_date);
    }
    return b.created_at.localeCompare(a.created_at);
  });

  const map = new Map<string, TransactionMonthGroup>();

  for (const item of sorted) {
    const [yearStr, monthStr] = item.transaction_date.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const key = year && month ? `${yearStr}-${monthStr}` : "sin-fecha";
    const label =
      year && month >= 1 && month <= 12
        ? `${MONTH_NAMES[month - 1]} ${year}`
        : "Sin fecha";

    let group = map.get(key);
    if (!group) {
      group = {
        key,
        label,
        incomesArs: 0,
        expensesArs: 0,
        incomesUsd: 0,
        expensesUsd: 0,
        items: [],
      };
      map.set(key, group);
    }

    const amt = Number(item.amount) || 0;
    if (item.type === "income") {
      if (item.currency === "USD") group.incomesUsd += amt;
      else group.incomesArs += amt;
    } else if (item.type === "expense") {
      if (item.currency === "USD") group.expensesUsd += amt;
      else group.expensesArs += amt;
    }

    group.items.push(item);
  }

  return Array.from(map.values());
}

export interface CategorySummary {
  key: string;
  category: string;
  totalArs: number;
  totalUsd: number;
  count: number;
  percentage: number;
}

export function summarizeTransactionsByCategory(
  transactions: Transaction[],
  targetType: "income" | "expense"
): {
  totalArs: number;
  totalUsd: number;
  count: number;
  categories: CategorySummary[];
} {
  let totalArs = 0;
  let totalUsd = 0;
  let count = 0;
  const map = new Map<
    string,
    { category: string; totalArs: number; totalUsd: number; count: number }
  >();

  for (const tx of transactions) {
    if (tx.type !== targetType) continue;
    const amt = Number(tx.amount) || 0;
    count += 1;
    if (tx.currency === "USD") totalUsd += amt;
    else totalArs += amt;

    const cleanCat = tx.category?.trim() ?? "";
    if (!cleanCat) continue;

    const key = normalizeKey(cleanCat);
    const existing = map.get(key);
    if (existing) {
      if (tx.currency === "USD") existing.totalUsd += amt;
      else existing.totalArs += amt;
      existing.count += 1;
    } else {
      map.set(key, {
        category: cleanCat,
        totalArs: tx.currency === "USD" ? 0 : amt,
        totalUsd: tx.currency === "USD" ? amt : 0,
        count: 1,
      });
    }
  }

  const categories: CategorySummary[] = Array.from(map.entries())
    .map(([key, value]) => ({
      key,
      category: value.category,
      totalArs: value.totalArs,
      totalUsd: value.totalUsd,
      count: value.count,
      percentage: totalArs > 0 ? (value.totalArs / totalArs) * 100 : 0,
    }))
    .sort((a, b) => b.totalArs - a.totalArs || b.totalUsd - a.totalUsd);

  return { totalArs, totalUsd, count, categories };
}

export function sumExternalFlow(
  transactions: Transaction[],
  monthKey?: string
): {
  incomesArs: number;
  incomesUsd: number;
  incomesCount: number;
  expensesArs: number;
  expensesUsd: number;
  expensesCount: number;
} {
  let incomesArs = 0;
  let incomesUsd = 0;
  let incomesCount = 0;
  let expensesArs = 0;
  let expensesUsd = 0;
  let expensesCount = 0;

  for (const tx of transactions) {
    if (monthKey && !tx.transaction_date.startsWith(monthKey)) continue;
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") {
      incomesCount += 1;
      if (tx.currency === "USD") incomesUsd += amt;
      else incomesArs += amt;
    } else if (tx.type === "expense") {
      expensesCount += 1;
      if (tx.currency === "USD") expensesUsd += amt;
      else expensesArs += amt;
    }
  }

  return {
    incomesArs,
    incomesUsd,
    incomesCount,
    expensesArs,
    expensesUsd,
    expensesCount,
  };
}

export interface UsdRatePoint {
  id: string;
  date: string;
  rate: number;
  usd: number;
}

export interface UsdRateStats {
  points: UsdRatePoint[];
  weightedAverage: number;
  minRate: number;
  maxRate: number;
  totalUsdWithRate: number;
}

export function computeUsdRateStatsFromTransactions(
  transactions: Transaction[],
  reserveId?: string
): UsdRateStats | null {
  const rated = transactions
    .filter((tx) => {
      if (reserveId && tx.to_reserve_id !== reserveId) return false;
      if (!tx.exchange_rate || Number(tx.exchange_rate) <= 0) return false;
      if (tx.type === "exchange" && tx.to_currency === "USD" && (tx.to_amount ?? 0) > 0) {
        return true;
      }
      if (tx.type === "transfer" && tx.currency === "USD" && tx.amount > 0) {
        return true;
      }
      return false;
    })
    .sort((a, b) => {
      if (a.transaction_date !== b.transaction_date) {
        return a.transaction_date.localeCompare(b.transaction_date);
      }
      return a.created_at.localeCompare(b.created_at);
    });

  if (rated.length === 0) return null;

  let weightedSum = 0;
  let totalUsd = 0;
  let minRate = Infinity;
  let maxRate = -Infinity;

  const points: UsdRatePoint[] = rated.map((tx) => {
    const rate = Number(tx.exchange_rate);
    const usd =
      tx.type === "exchange" && tx.to_amount !== null
        ? Number(tx.to_amount)
        : Number(tx.amount);
    weightedSum += rate * usd;
    totalUsd += usd;
    if (rate < minRate) minRate = rate;
    if (rate > maxRate) maxRate = rate;

    return {
      id: tx.id,
      date: tx.transaction_date,
      rate,
      usd,
    };
  });

  return {
    points,
    weightedAverage: totalUsd > 0 ? weightedSum / totalUsd : 0,
    minRate,
    maxRate,
    totalUsdWithRate: totalUsd,
  };
}

export function mapWalletRow(row: Record<string, unknown>): Wallet {
  const rawKind = String(row.kind ?? "wallet");
  return {
    id: String(row.id),
    name: String(row.name),
    kind:
      rawKind === "bank" || rawKind === "cash" || rawKind === "other"
        ? rawKind
        : "wallet",
    color: String(row.color ?? "#2E2A28"),
    initial_balance_ars: Number(row.initial_balance_ars) || 0,
    initial_balance_usd: Number(row.initial_balance_usd) || 0,
    yield_mode:
      row.yield_mode === "synced" || row.yield_mode === "manual"
        ? row.yield_mode
        : "none",
    yield_provider: row.yield_provider ? String(row.yield_provider) : null,
    yield_tna:
      row.yield_tna !== null && row.yield_tna !== undefined
        ? Number(row.yield_tna)
        : null,
    yield_started_at: row.yield_started_at
      ? String(row.yield_started_at).slice(0, 10)
      : null,
    yield_credit_reserves: Boolean(row.yield_credit_reserves),
    archived: Boolean(row.archived),
    note: row.note ? String(row.note) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at ?? row.created_at),
  };
}

export function mapReserveRow(row: Record<string, unknown>): Reserve {
  return {
    id: String(row.id),
    name: String(row.name),
    color: String(row.color ?? "#234E6B"),
    monthly_amount:
      row.monthly_amount !== null && row.monthly_amount !== undefined
        ? Number(row.monthly_amount)
        : null,
    monthly_currency: (row.monthly_currency === "USD" ? "USD" : "ARS") as Currency,
    goal_amount:
      row.goal_amount !== null && row.goal_amount !== undefined
        ? Number(row.goal_amount)
        : null,
    goal_currency: (row.goal_currency === "USD" ? "USD" : "ARS") as Currency,
    spending_limit:
      row.spending_limit !== null && row.spending_limit !== undefined
        ? Number(row.spending_limit)
        : null,
    spending_limit_period:
      row.spending_limit_period === "total" ? "total" : "monthly",
    spending_limit_alert_pct:
      row.spending_limit_alert_pct !== null &&
      row.spending_limit_alert_pct !== undefined
        ? Number(row.spending_limit_alert_pct)
        : 80,
    default_wallet_id: row.default_wallet_id ? String(row.default_wallet_id) : null,
    note: row.note ? String(row.note) : null,
    created_at: String(row.created_at),
  };
}

export function mapTransactionRow(row: Record<string, unknown>): Transaction {
  const rawType = String(row.type ?? "expense");
  return {
    id: String(row.id),
    type:
      rawType === "income" ||
      rawType === "expense" ||
      rawType === "transfer" ||
      rawType === "exchange" ||
      rawType === "adjustment"
        ? rawType
        : "expense",
    name: row.name ? String(row.name) : null,
    category: row.category ? String(row.category) : null,
    currency: (row.currency === "USD" ? "USD" : "ARS") as Currency,
    amount: Number(row.amount) || 0,
    to_currency:
      row.to_currency === "USD"
        ? "USD"
        : row.to_currency === "ARS"
          ? "ARS"
          : null,
    to_amount:
      row.to_amount !== null && row.to_amount !== undefined
        ? Number(row.to_amount)
        : null,
    exchange_rate:
      row.exchange_rate !== null && row.exchange_rate !== undefined
        ? Number(row.exchange_rate)
        : null,
    from_wallet_id: row.from_wallet_id ? String(row.from_wallet_id) : null,
    from_reserve_id: row.from_reserve_id ? String(row.from_reserve_id) : null,
    reserve_amount:
      row.reserve_amount !== null && row.reserve_amount !== undefined
        ? Number(row.reserve_amount)
        : null,
    to_wallet_id: row.to_wallet_id ? String(row.to_wallet_id) : null,
    to_reserve_id: row.to_reserve_id ? String(row.to_reserve_id) : null,
    subscription_id: row.subscription_id ? String(row.subscription_id) : null,
    transaction_date: String(row.transaction_date),
    transaction_time: normalizeTransactionTime(
      row.transaction_time ? String(row.transaction_time) : null
    ),
    note: row.note ? String(row.note) : null,
    created_at: String(row.created_at),
  };
}

export function mapWalletYieldDayRow(
  row: Record<string, unknown>
): WalletYieldDay {
  return {
    id: String(row.id),
    wallet_id: String(row.wallet_id),
    yield_date: String(row.yield_date).slice(0, 10),
    status: row.status === "skipped" ? "skipped" : "confirmed",
    estimated_amount:
      row.estimated_amount !== null && row.estimated_amount !== undefined
        ? Number(row.estimated_amount)
        : null,
    confirmed_amount:
      row.confirmed_amount !== null && row.confirmed_amount !== undefined
        ? Number(row.confirmed_amount)
        : null,
    tna_applied:
      row.tna_applied !== null && row.tna_applied !== undefined
        ? Number(row.tna_applied)
        : null,
    transaction_id: row.transaction_id ? String(row.transaction_id) : null,
    resolved_at: String(row.resolved_at ?? row.created_at ?? ""),
    created_at: String(row.created_at ?? ""),
  };
}

export type CategoryIconName =
  | "shopping-cart"
  | "utensils"
  | "coffee"
  | "bus"
  | "zap"
  | "home"
  | "dumbbell"
  | "heart"
  | "shopping-bag"
  | "graduation-cap"
  | "plane"
  | "gamepad-2";

export const CATEGORY_ICON_NAMES: readonly CategoryIconName[] = [
  "shopping-cart",
  "utensils",
  "coffee",
  "bus",
  "zap",
  "home",
  "dumbbell",
  "heart",
  "shopping-bag",
  "graduation-cap",
  "plane",
  "gamepad-2",
] as const;

export interface TransactionCategory {
  id: string;
  kind: "expense" | "income";
  name: string;
  icon: CategoryIconName;
  color: string;
  created_at: string;
}

export function parseCategoryIconName(raw: string | null | undefined): CategoryIconName {
  if (raw && (CATEGORY_ICON_NAMES as readonly string[]).includes(raw)) {
    return raw as CategoryIconName;
  }
  return "shopping-cart";
}

export function mapTransactionCategoryRow(
  row: Record<string, unknown>
): TransactionCategory {
  return {
    id: String(row.id),
    kind: row.kind === "income" ? "income" : "expense",
    name: String(row.name ?? "").trim(),
    icon: parseCategoryIconName(row.icon ? String(row.icon) : null),
    color: String(row.color ?? "#234E6B"),
    created_at: String(row.created_at ?? ""),
  };
}
