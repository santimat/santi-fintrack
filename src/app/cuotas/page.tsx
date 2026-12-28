import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { CuotasView } from "@/components/cuotas/CuotasView";
import type { BudgetCurrency } from "@/lib/budgets";
import { fetchBudgetDollarRates } from "@/lib/dolar";
import {
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import type {
  BudgetInstallment,
  BudgetInstallmentPayment,
  InstallmentSettings,
} from "@/lib/installments";
import { collectUsedPaymentMethods } from "@/lib/payment-methods";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Cuotas",
};

function CuotasSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-32 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="h-11 w-72 rounded-xl bg-pill animate-pulse" />
      <div className="h-52 rounded-2xl bg-surface border border-border animate-pulse" />
    </div>
  );
}

async function CuotasLoader() {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const todayIso = getTodayArgentinaIsoDate();

  if (!isSupabaseConfigured()) {
    return (
      <CuotasView
        installments={[]}
        installmentPayments={[]}
        settings={{ monthly_limit: null, alert_pct: 80 }}
        existingPaymentMethods={[]}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
        usdRate={null}
        usdRateLabel={null}
      />
    );
  }

  const supabase = await createClient();

  const [
    installmentsRes,
    paymentsRes,
    settingsRes,
    initialBalancesRes,
    incomesRes,
    expensesRes,
    dollarRates,
  ] = await Promise.all([
    supabase
      .from("budget_installments")
      .select(
        "id, budget_id, name, installments_count, installment_amount, total_amount, currency, due_day, reminder_enabled, reminder_days_before, payment_method, note, created_at"
      )
      .order("due_day", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("budget_installment_payments")
      .select(
        "id, installment_id, installment_number, paid_at, expense_id, created_at"
      )
      .order("installment_number", { ascending: true }),
    supabase
      .from("installment_settings")
      .select("monthly_limit, alert_pct")
      .maybeSingle(),
    supabase.from("initial_balances").select("payment_method"),
    supabase.from("incomes").select("payment_method"),
    supabase.from("expenses").select("payment_method"),
    fetchBudgetDollarRates(),
  ]);

  const { dolarBlue, dolarTarjeta } = dollarRates;
  const usdRate = dolarTarjeta?.venta ?? dolarBlue?.venta ?? null;
  const usdRateLabel = dolarTarjeta
    ? "Dólar Tarjeta"
    : dolarBlue
      ? "Dólar Blue"
      : null;

  const installments: BudgetInstallment[] = (installmentsRes.data ?? []).map(
    (row) => ({
      id: row.id,
      budget_id: row.budget_id ?? null,
      name: row.name,
      installments_count: Number(row.installments_count),
      installment_amount: Number(row.installment_amount),
      total_amount: Number(row.total_amount),
      currency: (row.currency === "USD" ? "USD" : "ARS") as BudgetCurrency,
      due_day: row.due_day !== null ? Number(row.due_day) : null,
      reminder_enabled: Boolean(row.reminder_enabled),
      reminder_days_before:
        row.reminder_days_before !== null
          ? Number(row.reminder_days_before)
          : 3,
      payment_method: row.payment_method ?? null,
      note: row.note ?? null,
      created_at: row.created_at,
    })
  );

  const installmentPayments: BudgetInstallmentPayment[] = (
    paymentsRes.data ?? []
  ).map((row) => ({
    id: row.id,
    installment_id: row.installment_id,
    installment_number: Number(row.installment_number),
    paid_at: row.paid_at,
    expense_id: row.expense_id ?? null,
    created_at: row.created_at,
  }));

  const existingPaymentMethods = collectUsedPaymentMethods(
    installments,
    (initialBalancesRes.data ?? []).map((r) => ({
      payment_method: r.payment_method ?? null,
    })),
    (incomesRes.data ?? []).map((r) => ({
      payment_method: r.payment_method ?? null,
    })),
    (expensesRes.data ?? []).map((r) => ({
      payment_method: r.payment_method ?? null,
    }))
  );

  const settings: InstallmentSettings = {
    monthly_limit:
      settingsRes.data?.monthly_limit !== null &&
      settingsRes.data?.monthly_limit !== undefined
        ? Number(settingsRes.data.monthly_limit)
        : null,
    alert_pct:
      settingsRes.data?.alert_pct !== null &&
      settingsRes.data?.alert_pct !== undefined
        ? Number(settingsRes.data.alert_pct)
        : 80,
  };

  return (
    <CuotasView
      installments={installments}
      installmentPayments={installmentPayments}
      settings={settings}
      existingPaymentMethods={existingPaymentMethods}
      currentMonthKey={currentMonthKey}
      todayIso={todayIso}
      usdRate={usdRate}
      usdRateLabel={usdRateLabel}
    />
  );
}

export default function CuotasPage() {
  return (
    <Suspense fallback={<CuotasSkeleton />}>
      <CuotasLoader />
    </Suspense>
  );
}
