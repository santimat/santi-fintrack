export type Currency = "ARS" | "USD";
export type WalletKind = "wallet" | "bank" | "cash" | "other";
export type ReserveLimitPeriod = "monthly" | "total";
export type ReserveLimitStatus = "ok" | "warning" | "exceeded";
export type TransactionType =
  | "income"
  | "expense"
  | "transfer"
  | "exchange"
  | "adjustment";

export const WALLET_KIND_OPTIONS: ReadonlyArray<{
  value: WalletKind;
  label: string;
}> = [
  { value: "wallet", label: "Billetera virtual" },
  { value: "cash", label: "Efectivo" },
  { value: "bank", label: "Banco" },
  { value: "other", label: "Otro" },
];

export const RESERVE_ALERT_PCT_OPTIONS = [70, 80, 90] as const;

export interface Wallet {
  id: string;
  name: string;
  kind: WalletKind;
  color: string;
  initial_balance_ars: number;
  initial_balance_usd: number;
  yield_mode: "none" | "synced" | "manual";
  yield_provider: string | null;
  yield_tna: number | null;
  yield_started_at: string | null;
  yield_credit_reserves?: boolean;
  archived: boolean;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface WalletYieldDay {
  id: string;
  wallet_id: string;
  yield_date: string;
  status: "confirmed" | "skipped";
  estimated_amount: number | null;
  confirmed_amount: number | null;
  tna_applied: number | null;
  transaction_id: string | null;
  resolved_at: string;
  created_at: string;
}

export interface Reserve {
  id: string;
  name: string;
  color: string;
  monthly_amount: number | null;
  monthly_currency: Currency;
  goal_amount: number | null;
  goal_currency: Currency;
  spending_limit: number | null;
  spending_limit_period: ReserveLimitPeriod;
  spending_limit_alert_pct: number;
  default_wallet_id: string | null;
  note: string | null;
  created_at: string;
}

export interface Transaction {
  id: string;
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
  subscription_id: string | null;
  transaction_date: string;
  transaction_time?: string | null;
  note: string | null;
  created_at: string;
}

export interface WalletReserveSlice {
  reserveId: string;
  reserveName: string;
  reserveColor: string;
  ars: number;
  usd: number;
}

export interface WalletWithBalances extends Wallet {
  availableArs: number;
  reservedArs: number;
  totalArs: number;
  availableUsd: number;
  reservedUsd: number;
  totalUsd: number;
  hasArsActivity: boolean;
  hasUsdActivity: boolean;
  transactionsCount: number;
  reservesBreakdown: WalletReserveSlice[];
}

export interface ReserveWalletPosition {
  walletId: string;
  walletName: string;
  walletKind: WalletKind;
  walletArchived: boolean;
  ars: number;
  usd: number;
}

export interface ReserveWithBalances extends Reserve {
  totalArs: number;
  totalUsd: number;
  positions: ReserveWalletPosition[];
  spentArs: number;
  spentThisMonthArs: number;
  spentUsd: number;
  spentThisMonthUsd: number;
  contributedThisMonthArs: number;
  contributedThisMonthUsd: number;
  limitSpentArs: number;
  limitProgress: number | null;
  limitStatus: ReserveLimitStatus | null;
  goalProgress: number | null;
  monthlyProgress: number | null;
  transactionsCount: number;
}

export interface LedgerOverview {
  wallets: WalletWithBalances[];
  activeWallets: WalletWithBalances[];
  archivedWallets: WalletWithBalances[];
  reserves: ReserveWithBalances[];
  walletsById: Map<string, WalletWithBalances>;
  reservesById: Map<string, ReserveWithBalances>;
  /** Key: `${walletId}:${reserveId}` -> { ars, usd } */
  positionsByKey: Map<string, { ars: number; usd: number }>;
  totalAvailableArs: number;
  totalReservedArs: number;
  totalBalanceArs: number;
  totalAvailableUsd: number;
  totalReservedUsd: number;
  totalBalanceUsd: number;
  totalMonthlyReserveArs: number;
  totalMonthlyReserveUsd: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function parseWalletKind(raw: string | null | undefined): WalletKind {
  if (raw === "bank" || raw === "cash" || raw === "other") return raw;
  return "wallet";
}

export function parseCurrency(raw: string | null | undefined): Currency {
  return raw === "USD" ? "USD" : "ARS";
}

export function parseTransactionType(
  raw: string | null | undefined
): TransactionType {
  if (
    raw === "income" ||
    raw === "expense" ||
    raw === "transfer" ||
    raw === "exchange" ||
    raw === "adjustment"
  ) {
    return raw;
  }
  return "expense";
}

export function computeReserveLimitMetrics(
  spendingLimit: number | null,
  alertPct: number,
  spentForPeriod: number
): {
  limitProgress: number | null;
  limitStatus: ReserveLimitStatus | null;
} {
  if (!spendingLimit || spendingLimit <= 0) {
    return { limitProgress: null, limitStatus: null };
  }

  const progress = Math.max(0, (spentForPeriod / spendingLimit) * 100);
  const clampedAlert = Math.min(99, Math.max(50, alertPct || 80));

  let status: ReserveLimitStatus = "ok";
  if (spentForPeriod >= spendingLimit) {
    status = "exceeded";
  } else if (progress >= clampedAlert) {
    status = "warning";
  }

  return { limitProgress: progress, limitStatus: status };
}

export function makePositionKey(walletId: string, reserveId: string): string {
  return `${walletId}:${reserveId}`;
}

/**
 * Motor contable único (fuente de verdad para Home, Billeteras, Reservas y Dólar).
 * Garantiza en todos los casos: Saldo Total = Saldo Disponible + Saldo Reservado.
 */
export function computeLedgerState(
  wallets: Wallet[],
  reserves: Reserve[],
  transactions: Transaction[],
  currentMonthKey = ""
): LedgerOverview {
  const walletMap = new Map<
    string,
    {
      wallet: Wallet;
      availableArs: number;
      availableUsd: number;
      hasArsActivity: boolean;
      hasUsdActivity: boolean;
      transactionsCount: number;
    }
  >();

  for (const w of wallets) {
    const initArs = Number(w.initial_balance_ars) || 0;
    const initUsd = Number(w.initial_balance_usd) || 0;
    walletMap.set(w.id, {
      wallet: w,
      availableArs: initArs,
      availableUsd: initUsd,
      hasArsActivity: initArs > 0,
      hasUsdActivity: initUsd > 0,
      transactionsCount: 0,
    });
  }

  const reserveStats = new Map<
    string,
    {
      reserve: Reserve;
      spentArs: number;
      spentThisMonthArs: number;
      spentUsd: number;
      spentThisMonthUsd: number;
      contributedThisMonthArs: number;
      contributedThisMonthUsd: number;
      transactionsCount: number;
    }
  >();

  for (const r of reserves) {
    reserveStats.set(r.id, {
      reserve: r,
      spentArs: 0,
      spentThisMonthArs: 0,
      spentUsd: 0,
      spentThisMonthUsd: 0,
      contributedThisMonthArs: 0,
      contributedThisMonthUsd: 0,
      transactionsCount: 0,
    });
  }

  const positions = new Map<string, { ars: number; usd: number }>();

  const addToPosition = (
    walletId: string,
    reserveId: string,
    currency: Currency,
    delta: number
  ) => {
    const key = makePositionKey(walletId, reserveId);
    const existing = positions.get(key) ?? { ars: 0, usd: 0 };
    if (currency === "USD") {
      existing.usd = round2(existing.usd + delta);
    } else {
      existing.ars = round2(existing.ars + delta);
    }
    positions.set(key, existing);
  };

  const addToAvailable = (
    walletId: string,
    currency: Currency,
    delta: number
  ) => {
    const entry = walletMap.get(walletId);
    if (!entry) return;
    if (currency === "USD") {
      entry.availableUsd = round2(entry.availableUsd + delta);
      entry.hasUsdActivity = true;
    } else {
      entry.availableArs = round2(entry.availableArs + delta);
      entry.hasArsActivity = true;
    }
  };

  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0;
    if (amount <= 0) continue;

    const isCurrentMonth =
      Boolean(currentMonthKey) &&
      tx.transaction_date.startsWith(currentMonthKey);

    // Track transaction counts per wallet & reserve
    if (tx.from_wallet_id) {
      const fromW = walletMap.get(tx.from_wallet_id);
      if (fromW) {
        fromW.transactionsCount += 1;
        if (tx.currency === "USD") fromW.hasUsdActivity = true;
        else fromW.hasArsActivity = true;
      }
    }
    if (tx.to_wallet_id && tx.to_wallet_id !== tx.from_wallet_id) {
      const toW = walletMap.get(tx.to_wallet_id);
      if (toW) {
        toW.transactionsCount += 1;
        const targetCur = tx.to_currency ?? tx.currency;
        if (targetCur === "USD") toW.hasUsdActivity = true;
        else toW.hasArsActivity = true;
      }
    } else if (tx.to_wallet_id) {
      const toW = walletMap.get(tx.to_wallet_id);
      if (toW) {
        const targetCur = tx.to_currency ?? tx.currency;
        if (targetCur === "USD") toW.hasUsdActivity = true;
        else toW.hasArsActivity = true;
        if (!tx.from_wallet_id) {
          toW.transactionsCount += 1;
        }
      }
    }

    if (tx.from_reserve_id && reserveStats.has(tx.from_reserve_id)) {
      reserveStats.get(tx.from_reserve_id)!.transactionsCount += 1;
    }
    if (
      tx.to_reserve_id &&
      tx.to_reserve_id !== tx.from_reserve_id &&
      reserveStats.has(tx.to_reserve_id)
    ) {
      reserveStats.get(tx.to_reserve_id)!.transactionsCount += 1;
    }

    // 1. Outflow leg
    if (tx.from_wallet_id && walletMap.has(tx.from_wallet_id)) {
      if (
        tx.from_reserve_id &&
        reserveStats.has(tx.from_reserve_id)
      ) {
        if (tx.type === "expense") {
          const fromRes =
            tx.reserve_amount !== null && tx.reserve_amount !== undefined
              ? Math.min(amount, Math.max(0, Number(tx.reserve_amount)))
              : amount;
          const fromAvail = round2(amount - fromRes);

          if (fromRes > 0) {
            addToPosition(tx.from_wallet_id, tx.from_reserve_id, tx.currency, -fromRes);
          }
          if (fromAvail > 0) {
            addToAvailable(tx.from_wallet_id, tx.currency, -fromAvail);
          }

          const stat = reserveStats.get(tx.from_reserve_id)!;
          if (tx.currency === "USD") {
            stat.spentUsd = round2(stat.spentUsd + amount);
            if (isCurrentMonth) {
              stat.spentThisMonthUsd = round2(stat.spentThisMonthUsd + amount);
            }
          } else {
            stat.spentArs = round2(stat.spentArs + amount);
            if (isCurrentMonth) {
              stat.spentThisMonthArs = round2(stat.spentThisMonthArs + amount);
            }
          }
        } else {
          // transfer / exchange / adjustment leaving a reserve
          addToPosition(tx.from_wallet_id, tx.from_reserve_id, tx.currency, -amount);

          if (isCurrentMonth && tx.type === "transfer" && tx.to_reserve_id !== tx.from_reserve_id) {
            const stat = reserveStats.get(tx.from_reserve_id)!;
            if (tx.currency === "USD") {
              stat.contributedThisMonthUsd = round2(stat.contributedThisMonthUsd - amount);
            } else {
              stat.contributedThisMonthArs = round2(stat.contributedThisMonthArs - amount);
            }
          }
        }
      } else {
        addToAvailable(tx.from_wallet_id, tx.currency, -amount);
      }
    }

    // 2. Inflow leg
    if (tx.to_wallet_id && walletMap.has(tx.to_wallet_id)) {
      const inAmount =
        tx.type === "exchange" && tx.to_amount !== null
          ? Number(tx.to_amount) || 0
          : amount;
      const inCurrency: Currency =
        tx.type === "exchange" && tx.to_currency
          ? tx.to_currency
          : tx.currency;

      if (tx.to_reserve_id && reserveStats.has(tx.to_reserve_id)) {
        addToPosition(tx.to_wallet_id, tx.to_reserve_id, inCurrency, inAmount);

        if (
          isCurrentMonth &&
          (tx.type === "income" || tx.type === "transfer" || tx.type === "exchange")
        ) {
          const stat = reserveStats.get(tx.to_reserve_id)!;
          const sameReserveExchange =
            tx.type === "exchange" && tx.from_reserve_id === tx.to_reserve_id;
          if (inCurrency === "USD") {
            stat.contributedThisMonthUsd = round2(
              stat.contributedThisMonthUsd + inAmount
            );
            if (!sameReserveExchange && tx.exchange_rate && tx.exchange_rate > 0) {
              stat.contributedThisMonthArs = round2(
                stat.contributedThisMonthArs + inAmount * tx.exchange_rate
              );
            }
          } else if (!sameReserveExchange) {
            stat.contributedThisMonthArs = round2(
              stat.contributedThisMonthArs + inAmount
            );
          }
        }
      } else {
        addToAvailable(tx.to_wallet_id, inCurrency, inAmount);
      }
    }
  }

  // Build WalletWithBalances & ReserveWithBalances
  const walletsWithBalances: WalletWithBalances[] = [];
  const walletsById = new Map<string, WalletWithBalances>();

  for (const w of wallets) {
    const state = walletMap.get(w.id)!;
    const reservesBreakdown: WalletReserveSlice[] = [];
    let reservedArs = 0;
    let reservedUsd = 0;

    for (const r of reserves) {
      const pos = positions.get(makePositionKey(w.id, r.id));
      if (!pos) continue;
      const posArs = round2(pos.ars);
      const posUsd = round2(pos.usd);
      if (Math.abs(posArs) < 0.005 && Math.abs(posUsd) < 0.005) continue;

      reservedArs = round2(reservedArs + posArs);
      reservedUsd = round2(reservedUsd + posUsd);
      reservesBreakdown.push({
        reserveId: r.id,
        reserveName: r.name,
        reserveColor: r.color,
        ars: posArs,
        usd: posUsd,
      });
    }

    reservesBreakdown.sort((a, b) => b.ars - a.ars || b.usd - a.usd);

    const availableArs = round2(state.availableArs);
    const availableUsd = round2(state.availableUsd);
    const totalArs = round2(availableArs + reservedArs);
    const totalUsd = round2(availableUsd + reservedUsd);

    const item: WalletWithBalances = {
      ...w,
      availableArs,
      reservedArs,
      totalArs,
      availableUsd,
      reservedUsd,
      totalUsd,
      hasArsActivity:
        state.hasArsActivity ||
        Math.abs(totalArs) >= 0.005 ||
        Math.abs(reservedArs) >= 0.005,
      hasUsdActivity:
        state.hasUsdActivity ||
        Math.abs(totalUsd) >= 0.005 ||
        Math.abs(reservedUsd) >= 0.005,
      transactionsCount: state.transactionsCount,
      reservesBreakdown,
    };

    walletsWithBalances.push(item);
    walletsById.set(w.id, item);
  }

  walletsWithBalances.sort((a, b) => {
    if (a.archived !== b.archived) return a.archived ? 1 : -1;
    if (b.totalArs !== a.totalArs) return b.totalArs - a.totalArs;
    if (b.totalUsd !== a.totalUsd) return b.totalUsd - a.totalUsd;
    return a.name.localeCompare(b.name, "es-AR");
  });

  const reservesWithBalances: ReserveWithBalances[] = [];
  const reservesById = new Map<string, ReserveWithBalances>();
  let totalMonthlyReserveArs = 0;
  let totalMonthlyReserveUsd = 0;

  for (const r of reserves) {
    const stat = reserveStats.get(r.id)!;
    const walletPositions: ReserveWalletPosition[] = [];
    let totalArs = 0;
    let totalUsd = 0;

    for (const w of wallets) {
      const pos = positions.get(makePositionKey(w.id, r.id));
      if (!pos) continue;
      const posArs = round2(pos.ars);
      const posUsd = round2(pos.usd);
      if (Math.abs(posArs) < 0.005 && Math.abs(posUsd) < 0.005) continue;

      totalArs = round2(totalArs + posArs);
      totalUsd = round2(totalUsd + posUsd);
      walletPositions.push({
        walletId: w.id,
        walletName: w.name,
        walletKind: w.kind,
        walletArchived: w.archived,
        ars: posArs,
        usd: posUsd,
      });
    }

    walletPositions.sort((a, b) => b.ars - a.ars || b.usd - a.usd);

    const contributedThisMonthArs = Math.max(0, round2(stat.contributedThisMonthArs));
    const contributedThisMonthUsd = Math.max(0, round2(stat.contributedThisMonthUsd));

    let goalProgress: number | null = null;
    if (r.goal_amount && r.goal_amount > 0) {
      const current = r.goal_currency === "USD" ? totalUsd : totalArs;
      goalProgress = Math.max(0, Math.min(100, (current / r.goal_amount) * 100));
    }

    let monthlyProgress: number | null = null;
    if (r.monthly_amount && r.monthly_amount > 0) {
      const currentMonthly =
        r.monthly_currency === "USD"
          ? contributedThisMonthUsd
          : contributedThisMonthArs;
      monthlyProgress = Math.max(0, (currentMonthly / r.monthly_amount) * 100);
      if (r.monthly_currency === "USD") {
        totalMonthlyReserveUsd = round2(totalMonthlyReserveUsd + r.monthly_amount);
      } else {
        totalMonthlyReserveArs = round2(totalMonthlyReserveArs + r.monthly_amount);
      }
    }

    const limitSpentArs =
      r.spending_limit_period === "total"
        ? stat.spentArs
        : stat.spentThisMonthArs;
    const { limitProgress, limitStatus } = computeReserveLimitMetrics(
      r.spending_limit,
      r.spending_limit_alert_pct,
      limitSpentArs
    );

    const item: ReserveWithBalances = {
      ...r,
      totalArs,
      totalUsd,
      positions: walletPositions,
      spentArs: stat.spentArs,
      spentThisMonthArs: stat.spentThisMonthArs,
      spentUsd: stat.spentUsd,
      spentThisMonthUsd: stat.spentThisMonthUsd,
      contributedThisMonthArs,
      contributedThisMonthUsd,
      limitSpentArs,
      limitProgress,
      limitStatus,
      goalProgress,
      monthlyProgress,
      transactionsCount: stat.transactionsCount,
    };

    reservesWithBalances.push(item);
    reservesById.set(r.id, item);
  }

  let totalAvailableArs = 0;
  let totalReservedArs = 0;
  let totalAvailableUsd = 0;
  let totalReservedUsd = 0;

  for (const w of walletsWithBalances) {
    totalAvailableArs = round2(totalAvailableArs + w.availableArs);
    totalReservedArs = round2(totalReservedArs + w.reservedArs);
    totalAvailableUsd = round2(totalAvailableUsd + w.availableUsd);
    totalReservedUsd = round2(totalReservedUsd + w.reservedUsd);
  }

  return {
    wallets: walletsWithBalances,
    activeWallets: walletsWithBalances.filter((w) => !w.archived),
    archivedWallets: walletsWithBalances.filter((w) => w.archived),
    reserves: reservesWithBalances,
    walletsById,
    reservesById,
    positionsByKey: positions,
    totalAvailableArs,
    totalReservedArs,
    totalBalanceArs: round2(totalAvailableArs + totalReservedArs),
    totalAvailableUsd,
    totalReservedUsd,
    totalBalanceUsd: round2(totalAvailableUsd + totalReservedUsd),
    totalMonthlyReserveArs,
    totalMonthlyReserveUsd,
  };
}
