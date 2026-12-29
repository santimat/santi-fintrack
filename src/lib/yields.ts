import { normalizeKey } from "@/lib/transactions";
import type { Transaction, Wallet } from "@/lib/wallets";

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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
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
  >,
  transactions: Transaction[],
  ratesByProvider: Record<string, YieldProviderRate>,
  todayIso: string
): WalletYieldSummary | null {
  if (wallet.yield_mode === "none") {
    return null;
  }

  let tna: number | null = null;
  let capArs: number | null = null;
  let updatedAt: string | null = null;
  let note: string | null = null;
  let providerLabel = "TNA manual";
  let rateUnavailable = false;

  if (wallet.yield_mode === "manual") {
    tna =
      wallet.yield_tna !== null && wallet.yield_tna > 0
        ? wallet.yield_tna
        : null;
  } else {
    const providerId = wallet.yield_provider ?? "";
    const def = YIELD_PROVIDERS_BY_ID.get(providerId);
    const liveRate = ratesByProvider[providerId];
    providerLabel = liveRate?.label ?? def?.label ?? "Sincronizado";
    if (liveRate) {
      tna = liveRate.tna;
      capArs = liveRate.capArs;
      updatedAt = liveRate.updatedAt;
      note = liveRate.note;
    } else {
      rateUnavailable = true;
    }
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

  let openingBalance = wallet.initial_balance_ars;
  const deltasByDate = new Map<string, number>();
  let recordedThisMonthArs = 0;
  let lastRecordedYieldDate: string | null = null;

  for (const tx of transactions) {
    const delta = getWalletArsDelta(tx, wallet.id);
    if (delta !== 0) {
      if (tx.transaction_date < monthStartIso) {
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
      tx.transaction_date >= monthStartIso &&
      tx.transaction_date <= todayIso &&
      normalizeKey(tx.category ?? "") === "rendimientos"
    ) {
      recordedThisMonthArs += tx.amount;
      if (!lastRecordedYieldDate || tx.transaction_date > lastRecordedYieldDate) {
        lastRecordedYieldDate = tx.transaction_date;
      }
    }
  }

  let runningBalance = openingBalance;
  let monthTotalEstimated = 0;
  let unsettledMonth = 0;
  let unsettledDaysCount = 0;
  let currentRemuneratedBalance = 0;

  const dailyRate = tna !== null && tna > 0 ? tna / 100 / 365 : 0;

  for (let day = 1; day <= todayDay; day += 1) {
    const dayIso = `${monthPrefix}-${String(day).padStart(2, "0")}`;
    runningBalance += deltasByDate.get(dayIso) ?? 0;

    const positiveBalance = Math.max(0, runningBalance);
    const remuneratedBalance =
      capArs !== null ? Math.min(positiveBalance, capArs) : positiveBalance;

    currentRemuneratedBalance = remuneratedBalance;

    if (dailyRate > 0) {
      const dayYield = remuneratedBalance * dailyRate;
      monthTotalEstimated += dayYield;
      if (!lastRecordedYieldDate || dayIso > lastRecordedYieldDate) {
        unsettledMonth += dayYield;
        unsettledDaysCount += 1;
      }
    }
  }

  const todayEstimated = currentRemuneratedBalance * dailyRate;
  const remainingDays = Math.max(0, daysInMonth - todayDay);
  const projectedFullMonth = monthTotalEstimated + todayEstimated * remainingDays;

  return {
    mode: wallet.yield_mode,
    providerLabel,
    tna,
    capArs,
    updatedAt,
    note,
    rateUnavailable,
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
