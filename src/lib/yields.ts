import { normalizeKey } from "@/lib/transactions";
import type { Reserve, Transaction, Wallet, WalletYieldDay } from "@/lib/wallets";

export type WalletYieldMode = "none" | "synced" | "manual";

export const FCI_CUTOFF_TIME = "16:00";

const AVAILABLE_POCKET_KEY = "__available__";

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
  referenceTna30d?: number | null;
  source?: "fci" | "otros";
}

export interface PendingYieldPocketBreakdown {
  reserveId: string | null; // null = Saldo disponible
  label: string;
  color: string | null;
  baseBalanceArs: number;
  estimatedAmountArs: number;
}

export interface PendingWalletYieldDay {
  walletId: string;
  walletName: string;
  walletColor: string;
  yieldDate: string;
  includedDates: string[];
  creditReserves: boolean;
  pocketBreakdown: PendingYieldPocketBreakdown[];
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

function isBusinessDayIso(iso: string): boolean {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return false;
  const dow = dt.getUTCDay();
  return dow !== 0 && dow !== 6;
}

function nextBusinessDayIso(iso: string): string {
  let cursor = addDaysIso(iso, 1);
  while (!isBusinessDayIso(cursor)) {
    cursor = addDaysIso(cursor, 1);
  }
  return cursor;
}

function isFciWallet(
  wallet: Pick<Wallet, "yield_mode" | "yield_provider">
): boolean {
  if (wallet.yield_mode !== "synced") return false;
  return YIELD_PROVIDERS_BY_ID.get(wallet.yield_provider ?? "")?.source === "fci";
}

function getLastLiquidatableIso(
  todayIso: string,
  updatedAt: string | null,
  isFci: boolean
): string {
  if (!isFci) return todayIso;
  if (updatedAt && parseIsoDateUtc(updatedAt) && updatedAt < todayIso) {
    return updatedAt;
  }
  return todayIso;
}

function getEffectiveTxDate(tx: Transaction, isFci: boolean): string {
  if (!isFci) return tx.transaction_date;
  const txTime = tx.transaction_time ?? null;
  if (
    !isBusinessDayIso(tx.transaction_date) ||
    (txTime !== null && txTime >= FCI_CUTOFF_TIME)
  ) {
    return nextBusinessDayIso(tx.transaction_date);
  }
  return tx.transaction_date;
}

interface PocketDeltaEntry {
  pocketKey: string;
  delta: number;
}

function getWalletPocketArsDeltas(
  tx: Transaction,
  walletId: string
): {
  totalDelta: number;
  isInternalTransfer: boolean;
  entries: PocketDeltaEntry[];
} {
  const amount = Number(tx.amount) || 0;
  if (amount <= 0) {
    return { totalDelta: 0, isInternalTransfer: false, entries: [] };
  }

  const entries: PocketDeltaEntry[] = [];
  let totalDelta = 0;
  const isInternalTransfer =
    tx.type === "transfer" &&
    tx.from_wallet_id === walletId &&
    tx.to_wallet_id === walletId &&
    tx.currency === "ARS";

  // Outflow leg
  if (tx.from_wallet_id === walletId && tx.currency === "ARS") {
    if (tx.from_reserve_id) {
      if (tx.type === "expense") {
        const fromRes =
          tx.reserve_amount !== null && tx.reserve_amount !== undefined
            ? Math.min(amount, Math.max(0, Number(tx.reserve_amount)))
            : amount;
        const fromAvail = round2(amount - fromRes);
        if (fromRes > 0) {
          entries.push({ pocketKey: tx.from_reserve_id, delta: -fromRes });
        }
        if (fromAvail > 0) {
          entries.push({ pocketKey: AVAILABLE_POCKET_KEY, delta: -fromAvail });
        }
        totalDelta = round2(totalDelta - amount);
      } else {
        entries.push({ pocketKey: tx.from_reserve_id, delta: -amount });
        totalDelta = round2(totalDelta - amount);
      }
    } else {
      entries.push({ pocketKey: AVAILABLE_POCKET_KEY, delta: -amount });
      totalDelta = round2(totalDelta - amount);
    }
  }

  // Inflow leg
  if (tx.to_wallet_id === walletId) {
    const inAmount =
      tx.type === "exchange" && tx.to_amount !== null
        ? Number(tx.to_amount) || 0
        : amount;
    const inCurrency =
      tx.type === "exchange" && tx.to_currency ? tx.to_currency : tx.currency;

    if (inCurrency === "ARS" && inAmount > 0) {
      const targetKey = tx.to_reserve_id ?? AVAILABLE_POCKET_KEY;
      entries.push({ pocketKey: targetKey, delta: inAmount });
      totalDelta = round2(totalDelta + inAmount);
    }
  }

  return { totalDelta, isInternalTransfer, entries };
}

function addMapNumber(
  map: Map<string, number>,
  key: string,
  delta: number
): void {
  if (delta === 0) return;
  map.set(key, round2((map.get(key) ?? 0) + delta));
}

function addDatePocketDelta(
  byDate: Map<string, Map<string, number>>,
  dateIso: string,
  pocketKey: string,
  delta: number
): void {
  if (delta === 0) return;
  let dateMap = byDate.get(dateIso);
  if (!dateMap) {
    dateMap = new Map<string, number>();
    byDate.set(dateIso, dateMap);
  }
  addMapNumber(dateMap, pocketKey, delta);
}

interface DayPocketAllocation {
  pocketKey: string;
  baseBalanceArs: number;
  estimatedAmountArs: number;
}

function computeDayPocketAllocations(
  pocketRunning: Map<string, number>,
  pocketIntradayOut: Map<string, number> | undefined,
  pocketPendingYield: Map<string, number>,
  targetRemuneratedTotal: number,
  targetDayYield: number,
  dailyRate: number
): DayPocketAllocation[] {
  if (targetRemuneratedTotal <= 0 && targetDayYield <= 0) {
    return [];
  }

  const keys = new Set<string>([
    ...pocketRunning.keys(),
    ...(pocketIntradayOut ? pocketIntradayOut.keys() : []),
    ...pocketPendingYield.keys(),
  ]);

  const positive: Array<{ pocketKey: string; rawBase: number }> = [];
  let sumPositive = 0;

  for (const key of keys) {
    const rawBase = round2(
      (pocketRunning.get(key) ?? 0) +
        (pocketIntradayOut?.get(key) ?? 0) +
        (pocketPendingYield.get(key) ?? 0)
    );
    if (rawBase > 0) {
      positive.push({ pocketKey: key, rawBase });
      sumPositive = round2(sumPositive + rawBase);
    }
  }

  if (positive.length === 0 || sumPositive <= 0) {
    return [];
  }

  const needsScale = Math.abs(sumPositive - targetRemuneratedTotal) > 0.005;
  const scale = needsScale ? targetRemuneratedTotal / sumPositive : 1;

  const allocations: DayPocketAllocation[] = positive.map((item) => {
    const baseBalanceArs = round2(item.rawBase * scale);
    const estimatedAmountArs =
      dailyRate > 0 ? round2(baseBalanceArs * dailyRate) : 0;
    return {
      pocketKey: item.pocketKey,
      baseBalanceArs,
      estimatedAmountArs,
    };
  });

  // Ajustar centavos de redondeo en el bolsillo de mayor saldo
  let largestIdx = 0;
  for (let i = 1; i < allocations.length; i++) {
    if (allocations[i].baseBalanceArs > allocations[largestIdx].baseBalanceArs) {
      largestIdx = i;
    }
  }

  if (needsScale) {
    const sumBase = allocations.reduce((acc, a) => round2(acc + a.baseBalanceArs), 0);
    const baseDiff = round2(targetRemuneratedTotal - sumBase);
    if (Math.abs(baseDiff) > 0) {
      allocations[largestIdx].baseBalanceArs = Math.max(
        0,
        round2(allocations[largestIdx].baseBalanceArs + baseDiff)
      );
    }
  }

  if (targetDayYield > 0) {
    const sumEst = allocations.reduce(
      (acc, a) => round2(acc + a.estimatedAmountArs),
      0
    );
    const estDiff = round2(targetDayYield - sumEst);
    if (Math.abs(estDiff) > 0) {
      allocations[largestIdx].estimatedAmountArs = Math.max(
        0,
        round2(allocations[largestIdx].estimatedAmountArs + estDiff)
      );
    }
  }

  return allocations;
}

function buildPocketBreakdown(
  estimatedByPocket: Map<string, number>,
  baseByPocket: Map<string, number>,
  reservesById: Map<string, Reserve>
): PendingYieldPocketBreakdown[] {
  const breakdown: PendingYieldPocketBreakdown[] = [];

  for (const [key, rawEst] of estimatedByPocket.entries()) {
    const estimatedAmountArs = round2(rawEst);
    if (estimatedAmountArs <= 0) continue;

    const baseBalanceArs = Math.max(0, round2(baseByPocket.get(key) ?? 0));
    if (key === AVAILABLE_POCKET_KEY) {
      breakdown.push({
        reserveId: null,
        label: "Saldo disponible",
        color: null,
        baseBalanceArs,
        estimatedAmountArs,
      });
    } else {
      const reserve = reservesById.get(key);
      breakdown.push({
        reserveId: key,
        label: reserve?.name ?? "Reserva",
        color: reserve?.color ?? null,
        baseBalanceArs,
        estimatedAmountArs,
      });
    }
  }

  breakdown.sort((a, b) => {
    if (a.reserveId === null && b.reserveId !== null) return -1;
    if (b.reserveId === null && a.reserveId !== null) return 1;
    if (b.estimatedAmountArs !== a.estimatedAmountArs) {
      return b.estimatedAmountArs - a.estimatedAmountArs;
    }
    return a.label.localeCompare(b.label, "es-AR");
  });

  return breakdown;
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
  todayIso: string,
  reserves: Reserve[] = []
): PendingWalletYieldDay[] {
  if (!parseIsoDateUtc(todayIso)) {
    return [];
  }

  const minStartIso = addDaysIso(todayIso, -MAX_PENDING_LOOKBACK_DAYS);
  const resolvedKeys = new Set<string>(
    yieldDays.map((yd) => `${yd.wallet_id}:${yd.yield_date}`)
  );
  const reservesById = new Map<string, Reserve>(reserves.map((r) => [r.id, r]));

  const pending: PendingWalletYieldDay[] = [];

  for (const wallet of wallets) {
    if (wallet.archived || wallet.yield_mode === "none") continue;

    const resolvedRate = resolveWalletYieldRate(wallet, ratesByProvider);
    if (!resolvedRate || resolvedRate.tna === null || resolvedRate.tna <= 0) {
      continue;
    }

    const isFci = isFciWallet(wallet);
    const creditReserves = Boolean(wallet.yield_credit_reserves);
    const lastLiquidatableIso = getLastLiquidatableIso(
      todayIso,
      resolvedRate.updatedAt,
      isFci
    );

    const rawStart = wallet.yield_started_at ?? todayIso;
    const effectiveStart = rawStart < minStartIso ? minStartIso : rawStart;
    if (effectiveStart > lastLiquidatableIso) continue;

    let openingBalance = wallet.initial_balance_ars;
    const intradayOutByDate = new Map<string, number>();
    const closingDeltaByDate = new Map<string, number>();
    const recordedYieldDates = new Set<string>();

    const pocketRunning = new Map<string, number>();
    if (wallet.initial_balance_ars !== 0) {
      pocketRunning.set(AVAILABLE_POCKET_KEY, wallet.initial_balance_ars);
    }
    const pocketIntradayByDate = new Map<string, Map<string, number>>();
    const pocketClosingByDate = new Map<string, Map<string, number>>();

    for (const tx of transactions) {
      const { totalDelta, isInternalTransfer, entries } =
        getWalletPocketArsDeltas(tx, wallet.id);

      if (entries.length > 0) {
        const effectiveDate = getEffectiveTxDate(tx, isFci);
        if (effectiveDate < effectiveStart) {
          openingBalance = round2(openingBalance + totalDelta);
          if (creditReserves) {
            for (const entry of entries) {
              addMapNumber(pocketRunning, entry.pocketKey, entry.delta);
            }
          }
        } else if (effectiveDate <= lastLiquidatableIso) {
          if (isFci) {
            if (isInternalTransfer) {
              if (creditReserves) {
                for (const entry of entries) {
                  addDatePocketDelta(
                    pocketClosingByDate,
                    effectiveDate,
                    entry.pocketKey,
                    entry.delta
                  );
                }
              }
            } else {
              for (const entry of entries) {
                if (entry.delta < 0) {
                  addMapNumber(intradayOutByDate, effectiveDate, entry.delta);
                  if (creditReserves) {
                    addDatePocketDelta(
                      pocketIntradayByDate,
                      effectiveDate,
                      entry.pocketKey,
                      entry.delta
                    );
                  }
                } else if (entry.delta > 0) {
                  addMapNumber(closingDeltaByDate, effectiveDate, entry.delta);
                  if (creditReserves) {
                    addDatePocketDelta(
                      pocketClosingByDate,
                      effectiveDate,
                      entry.pocketKey,
                      entry.delta
                    );
                  }
                }
              }
            }
          } else {
            addMapNumber(closingDeltaByDate, effectiveDate, totalDelta);
            if (creditReserves) {
              for (const entry of entries) {
                addDatePocketDelta(
                  pocketClosingByDate,
                  effectiveDate,
                  entry.pocketKey,
                  entry.delta
                );
              }
            }
          }
        }
      }

      if (
        tx.type === "income" &&
        tx.to_wallet_id === wallet.id &&
        tx.currency === "ARS" &&
        tx.transaction_date >= effectiveStart &&
        tx.transaction_date <= lastLiquidatableIso &&
        normalizeKey(tx.category ?? "") === "rendimientos"
      ) {
        recordedYieldDates.add(tx.transaction_date);
      }
    }

    const dailyRate = resolvedRate.tna / 100 / 365;
    let runningBalance = openingBalance;
    let pendingCompoundedYield = 0;
    const pocketPendingYield = new Map<string, number>();

    // Acumulador de grupo para FCI (fines de semana y días previos no hábiles)
    let groupDates: string[] = [];
    let groupEstimatedArs = 0;
    let groupPocketEstimated = new Map<string, number>();
    let groupPocketBase = new Map<string, number>();

    let cursorIso = effectiveStart;
    while (cursorIso <= lastLiquidatableIso) {
      const intradayOut = intradayOutByDate.get(cursorIso) ?? 0;
      const baseBalance = Math.max(
        0,
        round2(runningBalance + intradayOut + pendingCompoundedYield)
      );
      const remuneratedBalance =
        resolvedRate.capArs !== null
          ? Math.min(baseBalance, resolvedRate.capArs)
          : baseBalance;
      const estimatedAmountArs = round2(remuneratedBalance * dailyRate);

      const isResolved =
        resolvedKeys.has(`${wallet.id}:${cursorIso}`) ||
        recordedYieldDates.has(cursorIso);

      let dayPocketAllocations: DayPocketAllocation[] = [];
      if (creditReserves && !isResolved && estimatedAmountArs > 0) {
        dayPocketAllocations = computeDayPocketAllocations(
          pocketRunning,
          pocketIntradayByDate.get(cursorIso),
          pocketPendingYield,
          remuneratedBalance,
          estimatedAmountArs,
          dailyRate
        );
      }

      if (!isResolved && estimatedAmountArs > 0) {
        pendingCompoundedYield = round2(
          pendingCompoundedYield + estimatedAmountArs
        );
        if (creditReserves) {
          for (const alloc of dayPocketAllocations) {
            addMapNumber(
              pocketPendingYield,
              alloc.pocketKey,
              alloc.estimatedAmountArs
            );
          }
        }

        if (isFci) {
          groupDates.push(cursorIso);
          groupEstimatedArs = round2(groupEstimatedArs + estimatedAmountArs);
          if (creditReserves) {
            for (const alloc of dayPocketAllocations) {
              addMapNumber(
                groupPocketEstimated,
                alloc.pocketKey,
                alloc.estimatedAmountArs
              );
              groupPocketBase.set(alloc.pocketKey, alloc.baseBalanceArs);
            }
          }
        } else {
          let pocketBreakdown: PendingYieldPocketBreakdown[] = [];
          if (creditReserves) {
            const estMap = new Map<string, number>();
            const baseMap = new Map<string, number>();
            for (const alloc of dayPocketAllocations) {
              estMap.set(alloc.pocketKey, alloc.estimatedAmountArs);
              baseMap.set(alloc.pocketKey, alloc.baseBalanceArs);
            }
            pocketBreakdown = buildPocketBreakdown(estMap, baseMap, reservesById);
          }

          pending.push({
            walletId: wallet.id,
            walletName: wallet.name,
            walletColor: wallet.color,
            yieldDate: cursorIso,
            includedDates: [cursorIso],
            creditReserves,
            pocketBreakdown,
            estimatedAmountArs,
            baseBalanceArs: round2(remuneratedBalance),
            tna: resolvedRate.tna,
            providerLabel: resolvedRate.providerLabel,
            daysAgo: Math.max(0, diffIsoDays(cursorIso, todayIso)),
          });
        }
      }

      if (isFci && isBusinessDayIso(cursorIso) && groupDates.length > 0) {
        if (groupEstimatedArs > 0) {
          const pocketBreakdown = creditReserves
            ? buildPocketBreakdown(
                groupPocketEstimated,
                groupPocketBase,
                reservesById
              )
            : [];

          pending.push({
            walletId: wallet.id,
            walletName: wallet.name,
            walletColor: wallet.color,
            yieldDate: cursorIso,
            includedDates: [...groupDates],
            creditReserves,
            pocketBreakdown,
            estimatedAmountArs: round2(groupEstimatedArs),
            baseBalanceArs: round2(remuneratedBalance),
            tna: resolvedRate.tna,
            providerLabel: resolvedRate.providerLabel,
            daysAgo: Math.max(0, diffIsoDays(cursorIso, todayIso)),
          });
        }

        groupDates = [];
        groupEstimatedArs = 0;
        groupPocketEstimated = new Map<string, number>();
        groupPocketBase = new Map<string, number>();
      }

      // Al cierre del día se incorporan egresos intradía y entradas para el día siguiente
      runningBalance = round2(
        runningBalance + intradayOut + (closingDeltaByDate.get(cursorIso) ?? 0)
      );
      if (creditReserves) {
        const intradayMap = pocketIntradayByDate.get(cursorIso);
        if (intradayMap) {
          for (const [key, delta] of intradayMap.entries()) {
            addMapNumber(pocketRunning, key, delta);
          }
        }
        const closingMap = pocketClosingByDate.get(cursorIso);
        if (closingMap) {
          for (const [key, delta] of closingMap.entries()) {
            addMapNumber(pocketRunning, key, delta);
          }
        }
      }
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
  > & { yield_started_at?: string | null; yield_credit_reserves?: boolean },
  transactions: Transaction[],
  ratesByProvider: Record<string, YieldProviderRate>,
  todayIso: string,
  yieldDays: WalletYieldDay[] = [],
  reserves: Reserve[] = []
): WalletYieldSummary | null {
  void reserves;
  const resolvedRate = resolveWalletYieldRate(wallet, ratesByProvider);
  if (!resolvedRate) {
    return null;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(todayIso);
  if (!match) {
    return null;
  }

  const isFci = isFciWallet(wallet);
  const lastLiquidatableIso = getLastLiquidatableIso(
    todayIso,
    resolvedRate.updatedAt,
    isFci
  );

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
  const intradayOutByDate = new Map<string, number>();
  const closingDeltaByDate = new Map<string, number>();
  const recordedYieldDates = new Set<string>();
  let recordedThisMonthArs = 0;
  let lastRecordedYieldDate: string | null = null;

  for (const tx of transactions) {
    const { totalDelta, isInternalTransfer, entries } =
      getWalletPocketArsDeltas(tx, wallet.id);

    if (entries.length > 0) {
      const effectiveDate = getEffectiveTxDate(tx, isFci);
      if (effectiveDate < simStartIso) {
        openingBalance = round2(openingBalance + totalDelta);
      } else if (effectiveDate <= todayIso) {
        if (isFci) {
          if (!isInternalTransfer) {
            for (const entry of entries) {
              if (entry.delta < 0) {
                addMapNumber(intradayOutByDate, effectiveDate, entry.delta);
              } else if (entry.delta > 0) {
                addMapNumber(closingDeltaByDate, effectiveDate, entry.delta);
              }
            }
          }
        } else {
          addMapNumber(closingDeltaByDate, effectiveDate, totalDelta);
        }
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
  let pendingGroupDatesCount = 0;
  let pendingGroupAmount = 0;
  let todayEstimated = 0;
  let currentRemuneratedBalance = 0;

  const dailyRate =
    resolvedRate.tna !== null && resolvedRate.tna > 0
      ? resolvedRate.tna / 100 / 365
      : 0;

  let cursorIso = simStartIso;
  while (cursorIso <= todayIso) {
    const intradayOut = intradayOutByDate.get(cursorIso) ?? 0;
    const baseBalance = Math.max(
      0,
      round2(runningBalance + intradayOut + pendingCompoundedYield)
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
    const isLiquidatableWindow =
      cursorIso >= effectivePendingStart && cursorIso <= lastLiquidatableIso;

    if (isLiquidatableWindow && !isResolved && dayYield > 0) {
      pendingCompoundedYield = round2(pendingCompoundedYield + dayYield);
      if (isFci) {
        pendingGroupDatesCount += 1;
        pendingGroupAmount = round2(pendingGroupAmount + dayYield);
      } else {
        unsettledMonth += dayYield;
        unsettledDaysCount += 1;
      }
    }

    if (
      isFci &&
      cursorIso <= lastLiquidatableIso &&
      isBusinessDayIso(cursorIso) &&
      pendingGroupDatesCount > 0
    ) {
      unsettledMonth += pendingGroupAmount;
      unsettledDaysCount += 1;
      pendingGroupDatesCount = 0;
      pendingGroupAmount = 0;
    }

    if (cursorIso === todayIso) {
      todayEstimated = dayYield;
      currentRemuneratedBalance = remuneratedBalance;
    }

    runningBalance = round2(
      runningBalance + intradayOut + (closingDeltaByDate.get(cursorIso) ?? 0)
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
