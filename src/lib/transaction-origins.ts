import type { SupabaseClient } from "@supabase/supabase-js";
import {
  formatOccurrencePeriodLabel,
  parseFrequencyUnit,
} from "@/lib/scheduled-incomes";
import type { Transaction } from "@/lib/wallets";

export type TransactionOriginKind =
  | "subscription"
  | "installment"
  | "scheduled_income"
  | "personal_debt";

export interface TransactionOrigin {
  kind: TransactionOriginKind;
  label: string;
  title: string;
  href: string;
}

export interface TransactionOriginSourceData {
  subscriptions: Array<{ id: string; name: string }>;
  installments: Array<{
    id: string;
    name: string;
    installments_count: number;
  }>;
  installmentPayments: Array<{
    installment_id: string;
    installment_number: number;
    transaction_id: string | null;
  }>;
  scheduledIncomes: Array<{
    id: string;
    name: string;
    frequency_unit: string;
    total_occurrences: number | null;
  }>;
  scheduledIncomeOccurrences: Array<{
    scheduled_income_id: string;
    occurrence_index: number;
    expected_date: string;
    transaction_id: string | null;
  }>;
  personalDebts?: Array<{
    id: string;
    person_name: string;
    title: string;
    initial_transaction_id: string | null;
  }>;
  personalDebtPayments?: Array<{
    personal_debt_id: string;
    transaction_id: string | null;
    surplus_transaction_id: string | null;
  }>;
}

export function buildTransactionOriginsMap(
  transactions: Pick<Transaction, "id" | "subscription_id">[],
  sources: TransactionOriginSourceData
): Record<string, TransactionOrigin> {
  const origins: Record<string, TransactionOrigin> = {};

  const subsById = new Map(sources.subscriptions.map((s) => [s.id, s]));
  const installmentsById = new Map(sources.installments.map((i) => [i.id, i]));
  const scheduledById = new Map(sources.scheduledIncomes.map((s) => [s.id, s]));

  for (const tx of transactions) {
    if (tx.subscription_id) {
      const sub = subsById.get(tx.subscription_id);
      if (sub) {
        origins[tx.id] = {
          kind: "subscription",
          label: "Suscripción",
          title: sub.name,
          href: "/suscripciones",
        };
      }
    }
  }

  for (const payment of sources.installmentPayments) {
    if (!payment.transaction_id) continue;
    const plan = installmentsById.get(payment.installment_id);
    if (!plan) continue;
    origins[payment.transaction_id] = {
      kind: "installment",
      label: "Compra en Cuotas",
      title: `${plan.name} · Cuota ${payment.installment_number}/${plan.installments_count}`,
      href: "/cuotas",
    };
  }

  for (const occ of sources.scheduledIncomeOccurrences) {
    if (!occ.transaction_id) continue;
    const income = scheduledById.get(occ.scheduled_income_id);
    if (!income) continue;
    const periodLabel = formatOccurrencePeriodLabel(
      {
        frequency_unit: parseFrequencyUnit(income.frequency_unit),
        total_occurrences: income.total_occurrences,
      },
      occ.occurrence_index,
      occ.expected_date
    );
    origins[occ.transaction_id] = {
      kind: "scheduled_income",
      label: "Ingreso Programado",
      title: `${income.name} · ${periodLabel}`,
      href: "/ingresos-programados",
    };
  }

  const personalDebtsById = new Map(
    (sources.personalDebts ?? []).map((d) => [d.id, d])
  );

  for (const debt of sources.personalDebts ?? []) {
    if (!debt.initial_transaction_id) continue;
    origins[debt.initial_transaction_id] = {
      kind: "personal_debt",
      label: "Deuda Personal",
      title: `${debt.title} (${debt.person_name})`,
      href: "/deudas",
    };
  }

  for (const payment of sources.personalDebtPayments ?? []) {
    const debt = personalDebtsById.get(payment.personal_debt_id);
    if (!debt) continue;
    if (payment.transaction_id) {
      origins[payment.transaction_id] = {
        kind: "personal_debt",
        label: "Deuda Personal",
        title: `${debt.title} (${debt.person_name})`,
        href: "/deudas",
      };
    }
    if (payment.surplus_transaction_id) {
      origins[payment.surplus_transaction_id] = {
        kind: "personal_debt",
        label: "Deuda Personal",
        title: `Redondeo · ${debt.title} (${debt.person_name})`,
        href: "/deudas",
      };
    }
  }

  return origins;
}

export async function fetchTransactionOriginSources(
  supabase: SupabaseClient
): Promise<TransactionOriginSourceData> {
  const [
    subsRes,
    installmentsRes,
    paymentsRes,
    scheduledRes,
    occsRes,
    personalDebtsRes,
    personalDebtPaymentsRes,
  ] = await Promise.all([
    supabase.from("subscriptions").select("id, name"),
    supabase.from("installments").select("id, name, installments_count"),
    supabase
      .from("installment_payments")
      .select("installment_id, installment_number, transaction_id")
      .not("transaction_id", "is", null),
    supabase
      .from("scheduled_incomes")
      .select("id, name, frequency_unit, total_occurrences"),
    supabase
      .from("scheduled_income_occurrences")
      .select(
        "scheduled_income_id, occurrence_index, expected_date, transaction_id"
      )
      .not("transaction_id", "is", null),
    supabase
      .from("personal_debts")
      .select("id, person_name, title, initial_transaction_id"),
    supabase
      .from("personal_debt_payments")
      .select("personal_debt_id, transaction_id, surplus_transaction_id")
      .or("transaction_id.not.is.null,surplus_transaction_id.not.is.null"),
  ]);

  return {
    subscriptions: (subsRes.data ?? []).map((r) => ({
      id: String(r.id),
      name: String(r.name ?? ""),
    })),
    installments: (installmentsRes.data ?? []).map((r) => ({
      id: String(r.id),
      name: String(r.name ?? ""),
      installments_count: Number(r.installments_count ?? 1),
    })),
    installmentPayments: (paymentsRes.data ?? []).map((r) => ({
      installment_id: String(r.installment_id),
      installment_number: Number(r.installment_number ?? 1),
      transaction_id: r.transaction_id ? String(r.transaction_id) : null,
    })),
    scheduledIncomes: (scheduledRes.data ?? []).map((r) => ({
      id: String(r.id),
      name: String(r.name ?? ""),
      frequency_unit: String(r.frequency_unit ?? "month"),
      total_occurrences:
        r.total_occurrences !== null && r.total_occurrences !== undefined
          ? Number(r.total_occurrences)
          : null,
    })),
    scheduledIncomeOccurrences: (occsRes.data ?? []).map((r) => ({
      scheduled_income_id: String(r.scheduled_income_id),
      occurrence_index: Number(r.occurrence_index ?? 1),
      expected_date: String(r.expected_date ?? "").slice(0, 10),
      transaction_id: r.transaction_id ? String(r.transaction_id) : null,
    })),
    personalDebts: (personalDebtsRes.data ?? []).map((r) => ({
      id: String(r.id),
      person_name: String(r.person_name ?? ""),
      title: String(r.title ?? ""),
      initial_transaction_id: r.initial_transaction_id
        ? String(r.initial_transaction_id)
        : null,
    })),
    personalDebtPayments: (personalDebtPaymentsRes.data ?? []).map((r) => ({
      personal_debt_id: String(r.personal_debt_id),
      transaction_id: r.transaction_id ? String(r.transaction_id) : null,
      surplus_transaction_id: r.surplus_transaction_id
        ? String(r.surplus_transaction_id)
        : null,
    })),
  };
}
