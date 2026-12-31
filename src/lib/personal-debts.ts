import { parseCurrency, type Currency } from "@/lib/wallets";

export type PersonalDebtDirection = "receivable" | "payable";
export type PersonalDebtStatus = "active" | "settled" | "forgiven";

export interface PersonalDebt {
  id: string;
  direction: PersonalDebtDirection;
  person_name: string;
  title: string;
  total_amount: number;
  currency: Currency;
  origin_date: string;
  due_date: string | null;
  status: PersonalDebtStatus;
  forgiven_amount: number;
  forgiven_at: string | null;
  initial_transaction_id: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface PersonalDebtPayment {
  id: string;
  personal_debt_id: string;
  payment_date: string;
  paid_amount: number;
  paid_currency: Currency;
  exchange_rate: number | null;
  applied_amount: number;
  surplus_amount: number;
  transaction_id: string | null;
  surplus_transaction_id: string | null;
  note: string | null;
  created_at: string;
}

export interface PersonalDebtComputed {
  debt: PersonalDebt;
  paidAmount: number;
  remainingAmount: number;
  progressPct: number;
  effectiveStatus: PersonalDebtStatus;
  payments: PersonalDebtPayment[];
}

export interface PersonalDebtsSummary {
  receivableArs: number;
  receivableUsd: number;
  payableArs: number;
  payableUsd: number;
  activeCount: number;
  settledCount: number;
  forgivenCount: number;
}

export interface PersonDebtGroup {
  normalizedKey: string;
  personName: string;
  receivableArs: number;
  receivableUsd: number;
  payableArs: number;
  payableUsd: number;
  activeCount: number;
  debts: PersonalDebtComputed[];
}

export interface PaymentSurplusSplit {
  appliedInDebtCurrency: number;
  debtPortionInPaidCurrency: number;
  surplusInPaidCurrency: number;
  hasSurplus: boolean;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function parsePersonalDebtDirection(raw: unknown): PersonalDebtDirection {
  return raw === "payable" ? "payable" : "receivable";
}

export function parsePersonalDebtStatus(raw: unknown): PersonalDebtStatus {
  if (raw === "settled" || raw === "forgiven") return raw;
  return "active";
}

export function mapPersonalDebtRow(row: Record<string, unknown>): PersonalDebt {
  return {
    id: String(row.id),
    direction: parsePersonalDebtDirection(row.direction),
    person_name: String(row.person_name ?? "").trim(),
    title: String(row.title ?? "").trim(),
    total_amount: roundMoney(Number(row.total_amount ?? 0)),
    currency: parseCurrency(typeof row.currency === "string" ? row.currency : null),
    origin_date: String(row.origin_date ?? "").slice(0, 10),
    due_date: row.due_date ? String(row.due_date).slice(0, 10) : null,
    status: parsePersonalDebtStatus(row.status),
    forgiven_amount: roundMoney(Math.max(0, Number(row.forgiven_amount ?? 0))),
    forgiven_at: row.forgiven_at ? String(row.forgiven_at) : null,
    initial_transaction_id: row.initial_transaction_id
      ? String(row.initial_transaction_id)
      : null,
    note: row.note ? String(row.note) : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? row.created_at ?? ""),
  };
}

export function mapPersonalDebtPaymentRow(
  row: Record<string, unknown>
): PersonalDebtPayment {
  return {
    id: String(row.id),
    personal_debt_id: String(row.personal_debt_id),
    payment_date: String(row.payment_date ?? "").slice(0, 10),
    paid_amount: roundMoney(Number(row.paid_amount ?? 0)),
    paid_currency: parseCurrency(
      typeof row.paid_currency === "string" ? row.paid_currency : null
    ),
    exchange_rate:
      row.exchange_rate !== null && row.exchange_rate !== undefined
        ? Number(row.exchange_rate)
        : null,
    applied_amount: roundMoney(Number(row.applied_amount ?? 0)),
    surplus_amount: roundMoney(Math.max(0, Number(row.surplus_amount ?? 0))),
    transaction_id: row.transaction_id ? String(row.transaction_id) : null,
    surplus_transaction_id: row.surplus_transaction_id
      ? String(row.surplus_transaction_id)
      : null,
    note: row.note ? String(row.note) : null,
    created_at: String(row.created_at ?? ""),
  };
}

export function computePersonalDebtState(
  debt: PersonalDebt,
  payments: PersonalDebtPayment[]
): PersonalDebtComputed {
  const debtPayments = payments
    .filter((payment) => payment.personal_debt_id === debt.id)
    .sort((a, b) => {
      const dateDiff = b.payment_date.localeCompare(a.payment_date);
      if (dateDiff !== 0) return dateDiff;
      return b.created_at.localeCompare(a.created_at);
    });

  const paidAmount = roundMoney(
    debtPayments.reduce((sum, payment) => sum + Number(payment.applied_amount || 0), 0)
  );
  const forgivenPart = debt.status === "forgiven" ? debt.forgiven_amount : 0;
  const remainingAmount = Math.max(
    0,
    roundMoney(debt.total_amount - paidAmount - forgivenPart)
  );

  let effectiveStatus: PersonalDebtStatus = "active";
  if (debt.status === "forgiven") {
    effectiveStatus = "forgiven";
  } else if (paidAmount >= debt.total_amount) {
    effectiveStatus = "settled";
  }

  const coveredAmount = paidAmount + forgivenPart;
  const progressPct =
    debt.total_amount > 0
      ? Math.min(100, Math.max(0, Math.round((coveredAmount / debt.total_amount) * 100)))
      : 0;

  return {
    debt,
    paidAmount,
    remainingAmount,
    progressPct,
    effectiveStatus,
    payments: debtPayments,
  };
}

export function convertPaymentToDebtCurrency(
  paidAmount: number,
  paidCurrency: Currency,
  debtCurrency: Currency,
  exchangeRate: number | null
): number {
  const safePaid = roundMoney(Math.max(0, paidAmount));
  if (paidCurrency === debtCurrency) {
    return safePaid;
  }

  if (!exchangeRate || !Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    return 0;
  }

  if (debtCurrency === "USD" && paidCurrency === "ARS") {
    return roundMoney(safePaid / exchangeRate);
  }

  return roundMoney(safePaid * exchangeRate);
}

export function splitPaymentAndSurplus(
  paidAmount: number,
  paidCurrency: Currency,
  debtCurrency: Currency,
  exchangeRate: number | null,
  remainingInDebtCurrency: number
): PaymentSurplusSplit {
  const safePaid = roundMoney(Math.max(0, paidAmount));
  const safeRemaining = roundMoney(Math.max(0, remainingInDebtCurrency));

  if (safeRemaining <= 0) {
    return {
      appliedInDebtCurrency: 0,
      debtPortionInPaidCurrency: 0,
      surplusInPaidCurrency: safePaid,
      hasSurplus: safePaid > 0,
    };
  }

  const converted = convertPaymentToDebtCurrency(
    safePaid,
    paidCurrency,
    debtCurrency,
    exchangeRate
  );

  if (converted <= safeRemaining) {
    return {
      appliedInDebtCurrency: converted,
      debtPortionInPaidCurrency: safePaid,
      surplusInPaidCurrency: 0,
      hasSurplus: false,
    };
  }

  const appliedInDebtCurrency = safeRemaining;
  let rawDebtPortionInPaidCurrency = appliedInDebtCurrency;

  if (paidCurrency !== debtCurrency) {
    if (!exchangeRate || !Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      rawDebtPortionInPaidCurrency = safePaid;
    } else if (debtCurrency === "USD" && paidCurrency === "ARS") {
      rawDebtPortionInPaidCurrency = roundMoney(appliedInDebtCurrency * exchangeRate);
    } else {
      rawDebtPortionInPaidCurrency = roundMoney(appliedInDebtCurrency / exchangeRate);
    }
  }

  const debtPortionInPaidCurrency = Math.min(
    safePaid,
    Math.max(0, rawDebtPortionInPaidCurrency)
  );
  const surplusInPaidCurrency = Math.max(
    0,
    roundMoney(safePaid - debtPortionInPaidCurrency)
  );

  return {
    appliedInDebtCurrency,
    debtPortionInPaidCurrency,
    surplusInPaidCurrency,
    hasSurplus: surplusInPaidCurrency > 0,
  };
}

export function summarizePersonalDebts(
  debts: PersonalDebt[],
  payments: PersonalDebtPayment[]
): PersonalDebtsSummary {
  let receivableArs = 0;
  let receivableUsd = 0;
  let payableArs = 0;
  let payableUsd = 0;
  let activeCount = 0;
  let settledCount = 0;
  let forgivenCount = 0;

  for (const debt of debts) {
    const state = computePersonalDebtState(debt, payments);
    if (state.effectiveStatus === "active") {
      activeCount += 1;
      if (debt.direction === "receivable") {
        if (debt.currency === "USD") receivableUsd += state.remainingAmount;
        else receivableArs += state.remainingAmount;
      } else {
        if (debt.currency === "USD") payableUsd += state.remainingAmount;
        else payableArs += state.remainingAmount;
      }
    } else if (state.effectiveStatus === "settled") {
      settledCount += 1;
    } else {
      forgivenCount += 1;
    }
  }

  return {
    receivableArs: roundMoney(receivableArs),
    receivableUsd: roundMoney(receivableUsd),
    payableArs: roundMoney(payableArs),
    payableUsd: roundMoney(payableUsd),
    activeCount,
    settledCount,
    forgivenCount,
  };
}

function normalizePersonKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("es-AR");
}

export function groupPersonalDebtsByPerson(
  debts: PersonalDebt[],
  payments: PersonalDebtPayment[]
): PersonDebtGroup[] {
  const groups = new Map<string, PersonDebtGroup>();

  for (const debt of debts) {
    const state = computePersonalDebtState(debt, payments);
    const normalizedKey = normalizePersonKey(debt.person_name);
    let group = groups.get(normalizedKey);

    if (!group) {
      group = {
        normalizedKey,
        personName: debt.person_name.trim(),
        receivableArs: 0,
        receivableUsd: 0,
        payableArs: 0,
        payableUsd: 0,
        activeCount: 0,
        debts: [],
      };
      groups.set(normalizedKey, group);
    }

    group.debts.push(state);

    if (state.effectiveStatus === "active") {
      group.activeCount += 1;
      if (debt.direction === "receivable") {
        if (debt.currency === "USD") {
          group.receivableUsd = roundMoney(group.receivableUsd + state.remainingAmount);
        } else {
          group.receivableArs = roundMoney(group.receivableArs + state.remainingAmount);
        }
      } else {
        if (debt.currency === "USD") {
          group.payableUsd = roundMoney(group.payableUsd + state.remainingAmount);
        } else {
          group.payableArs = roundMoney(group.payableArs + state.remainingAmount);
        }
      }
    }
  }

  return Array.from(groups.values()).sort((a, b) =>
    a.personName.localeCompare(b.personName, "es-AR")
  );
}

export function collectUniquePersonNames(debts: PersonalDebt[]): string[] {
  const seen = new Map<string, string>();
  for (const debt of debts) {
    const trimmed = debt.person_name.trim();
    if (!trimmed) continue;
    const key = normalizePersonKey(trimmed);
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, "es-AR"));
}

export function getPersonInitials(name: string): string {
  const cleaned = name
    .replace(/[()]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return "?";
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0] ?? ""}${cleaned[1][0] ?? ""}`.toUpperCase();
}

export function getDaysDifferenceIso(targetIso: string, fromIso: string): number {
  const [ty, tm, td] = targetIso.slice(0, 10).split("-").map(Number);
  const [fy, fm, fd] = fromIso.slice(0, 10).split("-").map(Number);
  if (!ty || !tm || !td || !fy || !fm || !fd) return 0;
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  return Math.round((targetUtc - fromUtc) / 86_400_000);
}
