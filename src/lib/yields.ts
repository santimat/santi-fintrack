import { normalizeKey } from "@/lib/transactions";
import type { Transaction, Wallet, WalletYieldDay } from "@/lib/wallets";

export type WalletYieldMode = "none" | "synced" | "manual";

export interface YieldProviderDefinition {
  id: string;
  label: string;
  source: "fci" | "otros";
  fundName: string;
}

export const YIELD_PROVIDERS: ReadonlyArray<YieldProviderDefinition> = [
  {
    id: "mercado_pago",
    label: "Mercado Pago",
    source: "fci",
    fundName: "Mercado Fondo - Clase A",
  },
  {
    id: "uala",
    label: "Ualá",
    source: "otros",
    fundName: "UALA",
  },
  {
    id: "uala_plus_1",
    label: "Ualá Plus 1",
    source: "otros",
    fundName: "UALA PLUS 1",
  },
  {
    id: "uala_plus_2",
    label: "Ualá Plus 2",
    source: "otros",
    fundName: "UALA PLUS 2",
  },
  {
    id: "naranja_x",
    label: "Naranja X",
    source: "otros",
    fundName: "NARANJA X",
  },
  {
    id: "brubank",
    label: "Brubank Cuenta Max",
    source: "otros",
    fundName: "BRUBANK CUENTA MAX",
  },
  {
    id: "belo",
    label: "Belo",
    source: "otros",
    fundName: "BELO",
  },
  {
    id: "fiwind",
    label: "Fiwind",
    source: "otros",
    fundName: "FIWIND",
  },
  {
    id: "cocos",
    label: "Cocos Ahorro",
    source: "fci",
    fundName: "Cocos Ahorro - Clase A",
  },
  {
    id: "reba",
    label: "Reba",
    source: "otros",
    fundName: "REBA",
  },
  {
    id: "bna",
    label: "BNA (Cuenta Remunerada)",
    source: "otros",
    fundName: "BNA",
  },
  {
    id: "supervielle",
    label: "Supervielle",
    source: "otros",
    fundName: "SUPERVIELLE",
  },
];

export const YIELD_PROVIDERS_BY_ID = new Map<string, YieldProviderDefinition>(
  YIELD_PROVIDERS.map((p) => [p.id, p])
);

export function parseWalletYieldMode(raw: unknown): WalletYieldMode {
  if (raw === "synced" || raw === "manual" || raw === "none") return raw;
  return "none";
}

export interface YieldProviderRate {
  providerId: string;
  label: string;
  tna: number; // percentage, e.g. 24.5
  capArs: number | null;
  updatedAt: string | null; // YYYY-MM-DD
  note: string | null;
}

export interface PendingWalletYieldDay {
  walletId: string;
  walletName: string;
  walletColor: string;
  yieldDate: string;
  estimatedAmountArs: number;
  baseBalanceArs: number;
  tna: number;
  providerLabel: string;
  daysAgo: number;
}

const MAX_PENDING_LOOKBACK_DAYS = 60;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function parseIsoDateUtc(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
}

function formatUtcDateIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return iso;
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcDateIso(dt);
}

function diffIsoDays(fromIso: string, toIso: string): number {
  const from = parseIsoDateUtc(fromIso);
  const to = parseIsoDateUtc(toIso);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

function getWalletArsDelta(tx: Transaction, walletId: string): number {
  let delta = 0;

  if (tx.type === "income") {
    if (tx.to_wallet_id === walletId && tx.currency === "ARS") {
      delta += tx.amount;
    }
  } else if (tx.type === "expense") {
    if (tx.from_wallet_id === walletId && tx.currency === "ARS") {
      delta -= tx.amount;
    }
  } else if (tx.type === "transfer") {
    if (tx.currency === "ARS") {
      if (tx.from_wallet_id === walletId && tx.to_wallet_id !== walletId) {
        delta -= tx.amount;
      } else if (tx.to_wallet_id === walletId && tx.from_wallet_id !== walletId) {
        delta += tx.amount;
      }
    }
  } else if (tx.type === "exchange") {
    if (tx.from_wallet_id === walletId && tx.currency === "ARS") {
      delta -= tx.amount;
    }
    if (
      tx.to_wallet_id === walletId &&
      tx.to_currency === "ARS" &&
      tx.to_amount !== null
    ) {
      delta += tx.to_amount;
    }
  } else if (tx.type === "adjustment") {
    if (tx.currency === "ARS") {
      if (tx.to_wallet_id === walletId) delta += tx.amount;
      if (tx.from_wallet_id === walletId) delta -= tx.amount;
    }
  }

  return delta;
}

interface ResolvedWalletYieldRate {
  mode: "synced" | "manual";
  providerLabel: string;
  tna: number | null;
  capArs: number | null;
  updatedAt: string | null;
  note: string | null;
  rateUnavailable: boolean;
}

function resolveWalletYieldRate(
  wallet: Pick<Wallet, "yield_mode" | "yield_provider" | "yield_tna">,
  ratesByProvider: Record<string, YieldProviderRate>
): ResolvedWalletYieldRate | null {
  if (wallet.yield_mode === "none") {
    return null;
  }

  if (wallet.yield_mode === "manual") {
    return {
      mode: "manual",
      providerLabel: "TNA manual",
      tna:
        wallet.yield_tna !== null && wallet.yield_tna > 0
          ? wallet.yield_tna
          : null,
      capArs: null,
      updatedAt: null,
      note: null,
      rateUnavailable: false,
    };
  }

  const providerId = wallet.yield_provider ?? "";
  const def = YIELD_PROVIDERS_BY_ID.get(providerId);
  const liveRate = ratesByProvider[providerId];
  const providerLabel = liveRate?.label ?? def?.label ?? "Sincronizado";

  if (liveRate) {
    return {
      mode: "synced",
      providerLabel,
      tna: liveRate.tna,
      capArs: liveRate.capArs,
      updatedAt: liveRate.updatedAt,
      note: liveRate.note,
      rateUnavailable: false,
    };
  }

  return {
    mode: "synced",
    providerLabel,
    tna: null,
    capArs: null,
    updatedAt: null,
    note: null,
    rateUnavailable: true,
  };
}

export function collectPendingWalletYieldDays(
  wallets: Wallet[],
  transactions: Transaction[],
  yieldDays: WalletYieldDay[],
  ratesByProvider: Record<string, YieldProviderRate>,
  todayIso: string
): PendingWalletYieldDay[] {
  if (!parseIsoDateUtc(todayIso)) {
    return [];
  }

  const minStartIso = addDaysIso(todayIso, -MAX_PENDING_LOOKBACK_DAYS);
  const resolvedKeys = new Set<string>(
    yieldDays.map((yd) => `${yd.wallet_id}:${yd.yield_date}`)
  );

  const pending: PendingWalletYieldDay[] = [];

  for (const wallet of wallets) {
    if (wallet.archived || wallet.yield_mode === "none") continue;

    const resolvedRate = resolveWalletYieldRate(wallet, ratesByProvider);
    if (!resolvedRate || resolvedRate.tna === null || resolvedRate.tna <= 0) {
      continue;
    }

    const rawStart = wallet.yield_started_at ?? todayIso;
    const effectiveStart = rawStart < minStartIso ? minStartIso : rawStart;
    if (effectiveStart > todayIso) continue;

    let openingBalance = wallet.initial_balance_ars;
    const deltasByDate = new Map<string, number>();
    const recordedYieldDates = new Set<string>();

    for (const tx of transactions) {
      const delta = getWalletArsDelta(tx, wallet.id);
      if (delta !== 0) {
        if (tx.transaction_date < effectiveStart) {
          openingBalance += delta;
        } else if (tx.transaction_date <= todayIso) {
          deltasByDate.set(
            tx.transaction_date,
            (deltasByDate.get(tx.transaction_date) ?? 0) + delta
          );
        }
      }

      if (
        tx.type === "income" &&
        tx.to_wallet_id === wallet.id &&
        tx.currency === "ARS" &&
        tx.transaction_date >= effectiveStart &&
        tx.transaction_date <= todayIso &&
        normalizeKey(tx.category ?? "") === "rendimientos"
      ) {
        recordedYieldDates.add(tx.transaction_date);
      }
    }

    const dailyRate = resolvedRate.tna / 100 / 365;
    let runningBalance = openingBalance;
    let pendingCompoundedYield = 0;

    let cursorIso = effectiveStart;
    while (cursorIso <= todayIso) {
      // Saldo de apertura del día (antes de movimientos de cursorIso) + capitalización de días pendientes previos
      const baseBalance = Math.max(
        0,
        round2(runningBalance + pendingCompoundedYield)
      );
      const remuneratedBalance =
        resolvedRate.capArs !== null
          ? Math.min(baseBalance, resolvedRate.capArs)
          : baseBalance;
      const estimatedAmountArs = round2(remuneratedBalance * dailyRate);

      const isResolved =
        resolvedKeys.has(`${wallet.id}:${cursorIso}`) ||
        recordedYieldDates.has(cursorIso);

      if (!isResolved && estimatedAmountArs > 0) {
        pending.push({
          walletId: wallet.id,
          walletName: wallet.name,
          walletColor: wallet.color,
          yieldDate: cursorIso,
          estimatedAmountArs,
          baseBalanceArs: round2(remuneratedBalance),
          tna: resolvedRate.tna,
          providerLabel: resolvedRate.providerLabel,
          daysAgo: Math.max(0, diffIsoDays(cursorIso, todayIso)),
        });
        pendingCompoundedYield = round2(
          pendingCompoundedYield + estimatedAmountArs
        );
      }

      // Al cierre del día se incorporan los movimientos de cursorIso para el día siguiente
      runningBalance = round2(
        runningBalance + (deltasByDate.get(cursorIso) ?? 0)
      );
      cursorIso = addDaysIso(cursorIso, 1);
    }
  }

  pending.sort((a, b) => {
    if (a.yieldDate !== b.yieldDate) {
      return a.yieldDate.localeCompare(b.yieldDate);
    }
    return a.walletName.localeCompare(b.walletName, "es-AR");
  });

  return pending;
}

export interface WalletYieldSummary {
  mode: "synced" | "manual";
  providerLabel: string;
  tna: number | null;
  capArs: number | null;
  updatedAt: string | null;
  note: string | null;
  rateUnavailable: boolean;
  todayEstimatedArs: number;
  unsettledMonthArs: number;
  unsettledDaysCount: number;
  monthTotalEstimatedArs: number;
  projectedFullMonthArs: number;
  recordedThisMonthArs: number;
  lastRecordedYieldDate: string | null;
  currentRemuneratedBalanceArs: number;
}

export function computeWalletMonthlyYield(
  wallet: Pick<
    Wallet,
    "id" | "initial_balance_ars" | "yield_mode" | "yield_provider" | "yield_tna"
  > & { yield_started_at?: string | null },
  transactions: Transaction[],
  ratesByProvider: Record<string, YieldProviderRate>,
  todayIso: string,
  yieldDays: WalletYieldDay[] = []
): WalletYieldSummary | null {
  const resolvedRate = resolveWalletYieldRate(wallet, ratesByProvider);
  if (!resolvedRate) {
    return null;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(todayIso);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const todayDay = Number(match[3]);
  const monthPrefix = `${match[1]}-${match[2]}`;
  const monthStartIso = `${monthPrefix}-01`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const minStartIso = addDaysIso(todayIso, -MAX_PENDING_LOOKBACK_DAYS);
  const rawPendingStart = wallet.yield_started_at ?? todayIso;
  const effectivePendingStart =
    rawPendingStart < minStartIso ? minStartIso : rawPendingStart;
  const simStartIso =
    effectivePendingStart < monthStartIso
      ? effectivePendingStart
      : monthStartIso;

  const resolvedDates = new Set<string>(
    yieldDays
      .filter((yd) => yd.wallet_id === wallet.id)
      .map((yd) => yd.yield_date)
  );

  let openingBalance = wallet.initial_balance_ars;
  const deltasByDate = new Map<string, number>();
  const recordedYieldDates = new Set<string>();
  let recordedThisMonthArs = 0;
  let lastRecordedYieldDate: string | null = null;

  for (const tx of transactions) {
    const delta = getWalletArsDelta(tx, wallet.id);
    if (delta !== 0) {
      if (tx.transaction_date < simStartIso) {
        openingBalance += delta;
      } else if (tx.transaction_date <= todayIso) {
        deltasByDate.set(
          tx.transaction_date,
          (deltasByDate.get(tx.transaction_date) ?? 0) + delta
        );
      }
    }

    if (
      tx.type === "income" &&
      tx.to_wallet_id === wallet.id &&
      tx.currency === "ARS" &&
      tx.transaction_date >= simStartIso &&
      tx.transaction_date <= todayIso &&
      normalizeKey(tx.category ?? "") === "rendimientos"
    ) {
      recordedYieldDates.add(tx.transaction_date);
      if (tx.transaction_date >= monthStartIso) {
        recordedThisMonthArs += tx.amount;
        if (!lastRecordedYieldDate || tx.transaction_date > lastRecordedYieldDate) {
          lastRecordedYieldDate = tx.transaction_date;
        }
      }
    }
  }

  let runningBalance = openingBalance;
  let pendingCompoundedYield = 0;
  let monthTotalEstimated = 0;
  let unsettledMonth = 0;
  let unsettledDaysCount = 0;
  let todayEstimated = 0;
  let currentRemuneratedBalance = 0;

  const dailyRate =
    resolvedRate.tna !== null && resolvedRate.tna > 0
      ? resolvedRate.tna / 100 / 365
      : 0;

  let cursorIso = simStartIso;
  while (cursorIso <= todayIso) {
    // Saldo de apertura del día + capitalización de rendimientos pendientes previos
    const baseBalance = Math.max(
      0,
      round2(runningBalance + pendingCompoundedYield)
    );
    const remuneratedBalance =
      resolvedRate.capArs !== null
        ? Math.min(baseBalance, resolvedRate.capArs)
        : baseBalance;
    const dayYield = dailyRate > 0 ? round2(remuneratedBalance * dailyRate) : 0;

    if (cursorIso >= monthStartIso) {
      monthTotalEstimated += dayYield;
    }

    const isResolved =
      resolvedDates.has(cursorIso) || recordedYieldDates.has(cursorIso);
    if (cursorIso >= effectivePendingStart && !isResolved && dayYield > 0) {
      unsettledMonth += dayYield;
      unsettledDaysCount += 1;
      pendingCompoundedYield = round2(pendingCompoundedYield + dayYield);
    }

    if (cursorIso === todayIso) {
      todayEstimated = dayYield;
      currentRemuneratedBalance = remuneratedBalance;
    }

    runningBalance = round2(
      runningBalance + (deltasByDate.get(cursorIso) ?? 0)
    );
    cursorIso = addDaysIso(cursorIso, 1);
  }

  // Proyección para los días restantes del mes usando el saldo de cierre de hoy
  const closingBase = Math.max(
    0,
    round2(runningBalance + pendingCompoundedYield)
  );
  const closingRemunerated =
    resolvedRate.capArs !== null
      ? Math.min(closingBase, resolvedRate.capArs)
      : closingBase;
  const remainingDays = Math.max(0, daysInMonth - todayDay);
  const projectedFullMonth =
    monthTotalEstimated + closingRemunerated * dailyRate * remainingDays;

  return {
    mode: resolvedRate.mode,
    providerLabel: resolvedRate.providerLabel,
    tna: resolvedRate.tna,
    capArs: resolvedRate.capArs,
    updatedAt: resolvedRate.updatedAt,
    note: resolvedRate.note,
    rateUnavailable: resolvedRate.rateUnavailable,
    todayEstimatedArs: round2(todayEstimated),
    unsettledMonthArs: round2(unsettledMonth),
    unsettledDaysCount,
    monthTotalEstimatedArs: round2(monthTotalEstimated),
    projectedFullMonthArs: round2(projectedFullMonth),
    recordedThisMonthArs: round2(recordedThisMonthArs),
    lastRecordedYieldDate,
    currentRemuneratedBalanceArs: round2(currentRemuneratedBalance),
  };
}
