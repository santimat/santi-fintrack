import { buildClampedIsoDate, diffIsoDatesInDays } from "@/lib/installments";
import { addDaysToIsoDate } from "@/lib/subscriptions";
import { getMonthLabel } from "@/lib/transactions";
import { parseCurrency, type Currency } from "@/lib/wallets";

export type ScheduledIncomeFrequencyUnit = "once" | "day" | "month";
export type ScheduledIncomeOccurrenceStatus = "confirmed" | "skipped";

export type FrequencyPresetId =
  | "once"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "bimonthly"
  | "quarterly"
  | "custom";

export const FREQUENCY_PRESETS: ReadonlyArray<{
  id: FrequencyPresetId;
  label: string;
  shortLabel: string;
  unit?: ScheduledIncomeFrequencyUnit;
  interval?: number;
}> = [
  { id: "once", label: "Pago único", shortLabel: "Único", unit: "once", interval: 1 },
  { id: "weekly", label: "Semanal", shortLabel: "Semanal", unit: "day", interval: 7 },
  { id: "biweekly", label: "Cada 15 días", shortLabel: "15 días", unit: "day", interval: 15 },
  { id: "monthly", label: "Mensual", shortLabel: "Mensual", unit: "month", interval: 1 },
  { id: "bimonthly", label: "Bimestral (cada 2 meses)", shortLabel: "Cada 2 m", unit: "month", interval: 2 },
  { id: "quarterly", label: "Trimestral (cada 3 meses)", shortLabel: "Cada 3 m", unit: "month", interval: 3 },
  { id: "custom", label: "Personalizada", shortLabel: "Otra" },
];

export interface ScheduledIncome {
  id: string;
  name: string;
  category: string | null;
  amount: number;
  currency: Currency;
  wallet_id: string | null;
  reserve_id: string | null;
  start_date: string;
  frequency_unit: ScheduledIncomeFrequencyUnit;
  frequency_interval: number;
  total_occurrences: number | null;
  active: boolean;
  reminder_enabled: boolean;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScheduledIncomeOccurrence {
  id: string;
  scheduled_income_id: string;
  occurrence_index: number;
  expected_date: string;
  status: ScheduledIncomeOccurrenceStatus;
  transaction_id: string | null;
  resolved_at: string;
  created_at: string;
}

export interface ScheduledIncomeDueItem {
  scheduledIncome: ScheduledIncome;
  occurrenceIndex: number;
  expectedDate: string;
  daysUntilExpected: number; // <= 0 when due/overdue, > 0 when upcoming
  isPending: boolean;
  periodLabel: string;
}

export interface ScheduledIncomeComputedState {
  income: ScheduledIncome;
  pending: ScheduledIncomeDueItem[];
  nextUpcoming: ScheduledIncomeDueItem | null;
  confirmedCount: number;
  skippedCount: number;
  resolvedCount: number;
  isCompleted: boolean;
  resolvedOccurrences: ScheduledIncomeOccurrence[];
}

export function parseFrequencyUnit(raw: unknown): ScheduledIncomeFrequencyUnit {
  if (raw === "once" || raw === "day" || raw === "month") return raw;
  return "month";
}

export function getFrequencyPresetId(
  unit: ScheduledIncomeFrequencyUnit,
  interval: number
): FrequencyPresetId {
  if (unit === "once") return "once";
  if (unit === "day" && interval === 7) return "weekly";
  if (unit === "day" && interval === 15) return "biweekly";
  if (unit === "month" && interval === 1) return "monthly";
  if (unit === "month" && interval === 2) return "bimonthly";
  if (unit === "month" && interval === 3) return "quarterly";
  return "custom";
}

export function formatFrequencyLabel(
  unit: ScheduledIncomeFrequencyUnit,
  interval: number
): string {
  if (unit === "once") return "Pago único";
  if (unit === "day") {
    if (interval === 1) return "Diario";
    if (interval === 7) return "Semanal";
    if (interval === 14) return "Cada 2 semanas";
    if (interval === 15) return "Cada 15 días";
    return `Cada ${interval} días`;
  }
  if (interval === 1) return "Mensual";
  if (interval === 2) return "Bimestral";
  if (interval === 3) return "Trimestral";
  if (interval === 6) return "Semestral";
  if (interval === 12) return "Anual";
  return `Cada ${interval} meses`;
}

export function computeOccurrenceDate(
  startDate: string,
  unit: ScheduledIncomeFrequencyUnit,
  interval: number,
  occurrenceIndex: number
): string {
  const safeIndex = Math.max(1, Math.trunc(occurrenceIndex));
  if (safeIndex === 1 || unit === "once") {
    return startDate;
  }

  const step = safeIndex - 1;
  const safeInterval = Math.max(1, Math.trunc(interval));

  if (unit === "day") {
    return addDaysToIsoDate(startDate, step * safeInterval);
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(startDate);
  if (!match) return startDate;

  const startYear = Number(match[1]);
  const startMonth = Number(match[2]);
  const startDay = Number(match[3]);

  const totalMonthsFromZero = startYear * 12 + (startMonth - 1) + step * safeInterval;
  const targetYear = Math.floor(totalMonthsFromZero / 12);
  const targetMonth = (totalMonthsFromZero % 12) + 1;

  return buildClampedIsoDate(targetYear, targetMonth, startDay);
}

export function formatOccurrencePeriodLabel(
  income: Pick<ScheduledIncome, "frequency_unit" | "total_occurrences">,
  occurrenceIndex: number,
  expectedDate: string
): string {
  if (income.frequency_unit === "once") {
    return "Pago único";
  }
  if (income.frequency_unit === "month") {
    const monthLabel = getMonthLabel(expectedDate.slice(0, 7));
    return income.total_occurrences
      ? `${monthLabel} (${occurrenceIndex}/${income.total_occurrences})`
      : monthLabel;
  }
  return income.total_occurrences
    ? `Cobro ${occurrenceIndex}/${income.total_occurrences}`
    : `Cobro #${occurrenceIndex}`;
}

const MAX_SCAN_OCCURRENCES = 240;

export function computeScheduledIncomeState(
  income: ScheduledIncome,
  occurrences: ScheduledIncomeOccurrence[],
  todayIso: string
): ScheduledIncomeComputedState {
  const resolvedOccurrences = occurrences
    .filter((occ) => occ.scheduled_income_id === income.id)
    .sort((a, b) => a.occurrence_index - b.occurrence_index);

  const resolvedByIndex = new Map<number, ScheduledIncomeOccurrence>();
  let confirmedCount = 0;
  let skippedCount = 0;

  for (const occ of resolvedOccurrences) {
    resolvedByIndex.set(occ.occurrence_index, occ);
    if (occ.status === "confirmed") confirmedCount += 1;
    else skippedCount += 1;
  }

  const maxLimit =
    income.frequency_unit === "once"
      ? 1
      : income.total_occurrences !== null
        ? Math.min(income.total_occurrences, MAX_SCAN_OCCURRENCES)
        : MAX_SCAN_OCCURRENCES;

  const pending: ScheduledIncomeDueItem[] = [];
  let nextUpcoming: ScheduledIncomeDueItem | null = null;

  for (let idx = 1; idx <= maxLimit; idx += 1) {
    if (resolvedByIndex.has(idx)) {
      continue;
    }

    const expectedDate = computeOccurrenceDate(
      income.start_date,
      income.frequency_unit,
      income.frequency_interval,
      idx
    );
    const daysUntilExpected = diffIsoDatesInDays(todayIso, expectedDate);
    const isPending = daysUntilExpected <= 0;
    const item: ScheduledIncomeDueItem = {
      scheduledIncome: income,
      occurrenceIndex: idx,
      expectedDate,
      daysUntilExpected,
      isPending,
      periodLabel: formatOccurrencePeriodLabel(income, idx, expectedDate),
    };

    if (isPending) {
      if (income.active) {
        pending.push(item);
      }
      continue;
    }

    if (income.active) {
      nextUpcoming = item;
    }
    break;
  }

  const resolvedCount = confirmedCount + skippedCount;
  const isCompleted =
    (income.frequency_unit === "once" && resolvedCount >= 1) ||
    (income.total_occurrences !== null && resolvedCount >= income.total_occurrences);

  return {
    income,
    pending,
    nextUpcoming,
    confirmedCount,
    skippedCount,
    resolvedCount,
    isCompleted,
    resolvedOccurrences,
  };
}

export function collectPendingScheduledIncomes(
  incomes: ScheduledIncome[],
  occurrences: ScheduledIncomeOccurrence[],
  todayIso: string
): ScheduledIncomeDueItem[] {
  const allPending: ScheduledIncomeDueItem[] = [];

  for (const income of incomes) {
    if (!income.active) continue;
    const state = computeScheduledIncomeState(income, occurrences, todayIso);
    allPending.push(...state.pending);
  }

  return allPending.sort((a, b) => {
    const dateDiff = a.expectedDate.localeCompare(b.expectedDate);
    if (dateDiff !== 0) return dateDiff;
    return a.scheduledIncome.name.localeCompare(b.scheduledIncome.name, "es-AR");
  });
}

export function mapScheduledIncomeRow(
  row: Record<string, unknown>
): ScheduledIncome {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    category: row.category ? String(row.category) : null,
    amount: Number(row.amount ?? 0),
    currency: parseCurrency(typeof row.currency === "string" ? row.currency : null),
    wallet_id: row.wallet_id ? String(row.wallet_id) : null,
    reserve_id: row.reserve_id ? String(row.reserve_id) : null,
    start_date: String(row.start_date ?? "").slice(0, 10),
    frequency_unit: parseFrequencyUnit(row.frequency_unit),
    frequency_interval: Math.max(1, Number(row.frequency_interval ?? 1)),
    total_occurrences:
      row.total_occurrences !== null && row.total_occurrences !== undefined
        ? Number(row.total_occurrences)
        : null,
    active: row.active !== false,
    reminder_enabled: Boolean(row.reminder_enabled),
    note: row.note ? String(row.note) : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? row.created_at ?? ""),
  };
}

export function mapScheduledIncomeOccurrenceRow(
  row: Record<string, unknown>
): ScheduledIncomeOccurrence {
  return {
    id: String(row.id),
    scheduled_income_id: String(row.scheduled_income_id),
    occurrence_index: Number(row.occurrence_index ?? 1),
    expected_date: String(row.expected_date ?? "").slice(0, 10),
    status: row.status === "skipped" ? "skipped" : "confirmed",
    transaction_id: row.transaction_id ? String(row.transaction_id) : null,
    resolved_at: String(row.resolved_at ?? row.created_at ?? ""),
    created_at: String(row.created_at ?? ""),
  };
}
