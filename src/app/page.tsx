import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { HomeDashboardView } from "@/components/home/HomeDashboardView";
import { fetchBudgetDollarRates } from "@/lib/dolar";
import {
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import {
  mapInstallmentPaymentRow,
  mapInstallmentRow,
} from "@/lib/installments";
import {
  mapPersonalDebtPaymentRow,
  mapPersonalDebtRow,
} from "@/lib/personal-debts";
import {
  mapScheduledIncomeOccurrenceRow,
  mapScheduledIncomeRow,
} from "@/lib/scheduled-incomes";
import { buildTransactionOriginsMap } from "@/lib/transaction-origins";
import { fetchWalletYieldRates } from "@/lib/yields-server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_PAGE_SIZE,
  fetchTransactionsForStats,
  fetchTransactionsPage,
} from "@/lib/queries/transactions-page";
import {
  mapReserveRow,
  mapTransactionCategoryRow,
  mapWalletRow,
  mapWalletYieldDayRow,
} from "@/lib/transactions";

function HomeSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-44 rounded-[var(--radius-xl)] glass-card animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="h-16 rounded-[var(--radius-lg)] glass-card animate-pulse" />
        <div className="h-16 rounded-[var(--radius-lg)] glass-card animate-pulse" />
        <div className="h-16 rounded-[var(--radius-lg)] glass-card animate-pulse" />
      </div>
      <div className="h-52 rounded-[var(--radius-xl)] glass-card animate-pulse" />
      <div className="h-64 rounded-[var(--radius-xl)] glass-card animate-pulse" />
    </div>
  );
}

async function HomeLoader() {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const todayIso = getTodayArgentinaIsoDate();

  if (!isSupabaseConfigured()) {
    return (
      <HomeDashboardView
        wallets={[]}
        reserves={[]}
        transactions={[]}
        initialTransactionsPage={{
          items: [],
          totalCount: 0,
          page: 1,
          pageSize: DEFAULT_PAGE_SIZE,
        }}
        categories={[]}
        installments={[]}
        installmentPayments={[]}
        scheduledIncomes={[]}
        scheduledIncomeOccurrences={[]}
        personalDebts={[]}
        personalDebtPayments={[]}
        originsByTxId={{}}
        yieldRates={{}}
        walletYieldDays={[]}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
        usdRate={null}
      />
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <HomeDashboardView
        wallets={[]}
        reserves={[]}
        transactions={[]}
        initialTransactionsPage={{
          items: [],
          totalCount: 0,
          page: 1,
          pageSize: DEFAULT_PAGE_SIZE,
        }}
        categories={[]}
        installments={[]}
        installmentPayments={[]}
        scheduledIncomes={[]}
        scheduledIncomeOccurrences={[]}
        personalDebts={[]}
        personalDebtPayments={[]}
        originsByTxId={{}}
        yieldRates={{}}
        walletYieldDays={[]}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
        usdRate={null}
      />
    );
  }

  const [
    walletsRes,
    reservesRes,
    statTransactions,
    transactionsPage,
    categoriesRes,
    installmentsRes,
    paymentsRes,
    subsRes,
    scheduledIncomesRes,
    scheduledIncomeOccsRes,
    personalDebtsRes,
    personalDebtPaymentsRes,
    walletYieldDaysRes,
    dollarRates,
    yieldRates,
  ] = await Promise.all([
    supabase
      .from("wallets")
      .select(
        "id, name, kind, color, initial_balance_ars, initial_balance_usd, yield_mode, yield_provider, yield_tna, yield_started_at, yield_credit_reserves, archived, note, created_at, updated_at"
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("reserves")
      .select(
        "id, name, color, monthly_amount, monthly_currency, goal_amount, goal_currency, spending_limit, spending_limit_period, spending_limit_alert_pct, default_wallet_id, note, created_at"
      )
      .order("created_at", { ascending: false }),
    fetchTransactionsForStats(supabase, user.id),
    fetchTransactionsPage(supabase, user.id, {
      page: 1,
      pageSize: DEFAULT_PAGE_SIZE,
    }),
    supabase
      .from("transaction_categories")
      .select("id, kind, name, icon, color, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("installments")
      .select(
        "id, name, installments_count, installment_amount, total_amount, currency, due_day, reminder_enabled, reminder_days_before, provider, wallet_id, reserve_id, note, created_at"
      ),
    supabase
      .from("installment_payments")
      .select("id, installment_id, installment_number, paid_at, transaction_id, created_at"),
    supabase.from("subscriptions").select("id, name"),
    supabase
      .from("scheduled_incomes")
      .select(
        "id, name, category, amount, currency, wallet_id, reserve_id, start_date, frequency_unit, frequency_interval, total_occurrences, active, reminder_enabled, note, created_at, updated_at"
      ),
    supabase
      .from("scheduled_income_occurrences")
      .select(
        "id, scheduled_income_id, occurrence_index, expected_date, status, transaction_id, resolved_at, created_at"
      ),
    supabase
      .from("personal_debts")
      .select(
        "id, direction, person_name, title, total_amount, currency, origin_date, due_date, status, forgiven_amount, forgiven_at, initial_transaction_id, note, created_at, updated_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("personal_debt_payments")
      .select(
        "id, personal_debt_id, payment_date, paid_amount, paid_currency, exchange_rate, applied_amount, surplus_amount, transaction_id, surplus_transaction_id, note, created_at"
      )
      .order("payment_date", { ascending: false }),
    supabase
      .from("wallet_yield_days")
      .select(
        "id, wallet_id, yield_date, status, estimated_amount, confirmed_amount, tna_applied, transaction_id, resolved_at, created_at"
      )
      .order("yield_date", { ascending: false }),
    fetchBudgetDollarRates(),
    fetchWalletYieldRates(),
  ]);

  const usdRate =
    dollarRates.dolarTarjeta?.venta ?? dollarRates.dolarBlue?.venta ?? null;

  const mappedTransactions = statTransactions;
  const mappedCategories =
    categoriesRes.error || !categoriesRes.data
      ? []
      : categoriesRes.data.map((r) =>
          mapTransactionCategoryRow(r as Record<string, unknown>)
        );
  const mappedInstallments = (installmentsRes.data ?? []).map((r) =>
    mapInstallmentRow(r as Record<string, unknown>)
  );
  const mappedInstallmentPayments = (paymentsRes.data ?? []).map((r) =>
    mapInstallmentPaymentRow(r as Record<string, unknown>)
  );
  const mappedScheduledIncomes = (scheduledIncomesRes.data ?? []).map((r) =>
    mapScheduledIncomeRow(r as Record<string, unknown>)
  );
  const mappedScheduledIncomeOccs = (scheduledIncomeOccsRes.data ?? []).map(
    (r) => mapScheduledIncomeOccurrenceRow(r as Record<string, unknown>)
  );
  const mappedPersonalDebts = (personalDebtsRes.data ?? []).map((r) =>
    mapPersonalDebtRow(r as Record<string, unknown>)
  );
  const mappedPersonalDebtPayments = (personalDebtPaymentsRes.data ?? []).map(
    (r) => mapPersonalDebtPaymentRow(r as Record<string, unknown>)
  );
  const mappedWalletYieldDays =
    walletYieldDaysRes.error || !walletYieldDaysRes.data
      ? []
      : walletYieldDaysRes.data.map((r) =>
          mapWalletYieldDayRow(r as Record<string, unknown>)
        );

  const originsByTxId = buildTransactionOriginsMap(mappedTransactions, {
    subscriptions: (subsRes.data ?? []).map((r) => ({
      id: String(r.id),
      name: String(r.name ?? ""),
    })),
    installments: mappedInstallments,
    installmentPayments: mappedInstallmentPayments,
    scheduledIncomes: mappedScheduledIncomes,
    scheduledIncomeOccurrences: mappedScheduledIncomeOccs,
    personalDebts: mappedPersonalDebts,
    personalDebtPayments: mappedPersonalDebtPayments,
  });

  return (
    <HomeDashboardView
      wallets={(walletsRes.data ?? []).map((r) => mapWalletRow(r as Record<string, unknown>))}
      reserves={(reservesRes.data ?? []).map((r) => mapReserveRow(r as Record<string, unknown>))}
      transactions={mappedTransactions}
      initialTransactionsPage={transactionsPage}
      categories={mappedCategories}
      installments={mappedInstallments}
      installmentPayments={mappedInstallmentPayments}
      scheduledIncomes={mappedScheduledIncomes}
      scheduledIncomeOccurrences={mappedScheduledIncomeOccs}
      personalDebts={mappedPersonalDebts}
      personalDebtPayments={mappedPersonalDebtPayments}
      originsByTxId={originsByTxId}
      yieldRates={yieldRates}
      walletYieldDays={mappedWalletYieldDays}
      currentMonthKey={currentMonthKey}
      todayIso={todayIso}
      usdRate={usdRate}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeLoader />
    </Suspense>
  );
}
