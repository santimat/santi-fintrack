export interface Income {
  id: string;
  name: string | null;
  tag: string | null;
  amount: number;
  income_date: string;
  payment_method: string | null;
  note: string | null;
  created_at: string;
}

export function getIncomeDisplayTitle(
  income: Pick<Income, "name" | "tag">
): string {
  return income.name?.trim() || income.tag?.trim() || "Ingreso";
}

export interface IncomeTagSummary {
  key: string;
  tag: string;
  total: number;
  count: number;
  percentage: number;
}

export interface IncomeMonthGroup {
  key: string;
  label: string;
  total: number;
  items: Income[];
}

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

export function getMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (year && month >= 1 && month <= 12) {
    return `${MONTH_NAMES[month - 1]} ${year}`;
  }
  return "Este mes";
}

export function sumIncomesForMonth(incomes: Income[], monthKey: string): {
  total: number;
  count: number;
} {
  if (!monthKey) return { total: 0, count: 0 };

  let total = 0;
  let count = 0;

  for (const income of incomes) {
    if (income.income_date.startsWith(monthKey)) {
      total += Number(income.amount) || 0;
      count += 1;
    }
  }

  return { total, count };
}

export function groupIncomesByMonth(incomes: Income[]): IncomeMonthGroup[] {
  const map = new Map<string, IncomeMonthGroup>();

  for (const income of incomes) {
    const [yearStr, monthStr] = income.income_date.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const key =
      year && month ? `${yearStr}-${monthStr}` : "sin-fecha";
    const label =
      year && month >= 1 && month <= 12
        ? `${MONTH_NAMES[month - 1]} ${year}`
        : "Sin fecha";

    const existing = map.get(key);
    const amount = Number(income.amount) || 0;

    if (existing) {
      existing.total += amount;
      existing.items.push(income);
    } else {
      map.set(key, {
        key,
        label,
        total: amount,
        items: [income],
      });
    }
  }

  return Array.from(map.values());
}

export function normalizeTagKey(tag: string): string {
  return tag.trim().toLocaleLowerCase("es-AR");
}

export function summarizeIncomesByTag(incomes: Income[]): {
  totalAmount: number;
  tags: IncomeTagSummary[];
  topThree: IncomeTagSummary[];
} {
  let totalAmount = 0;
  const map = new Map<string, { tag: string; total: number; count: number }>();

  for (const income of incomes) {
    const amount = Number(income.amount) || 0;
    totalAmount += amount;

    const cleanTag = income.tag?.trim() ?? "";
    if (!cleanTag) continue;

    const key = normalizeTagKey(cleanTag);
    const existing = map.get(key);

    if (existing) {
      existing.total += amount;
      existing.count += 1;
    } else {
      map.set(key, { tag: cleanTag, total: amount, count: 1 });
    }
  }

  const tags: IncomeTagSummary[] = Array.from(map.entries())
    .map(([key, value]) => ({
      key,
      tag: value.tag,
      total: value.total,
      count: value.count,
      percentage: totalAmount > 0 ? (value.total / totalAmount) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    totalAmount,
    tags,
    topThree: tags.slice(0, 3),
  };
}
