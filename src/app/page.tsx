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
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  mapReserveRow,
  mapTransactionRow,
  mapWalletRow,
} from "@/lib/transactions";

function HomeSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-40 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="h-36 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="h-56 rounded-2xl bg-surface border border-border animate-pulse" />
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
        installments={[]}
        installmentPayments={[]}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
        usdRate={null}
      />
    );
  }

  const supabase = await createClient();

  const [
    walletsRes,
    reservesRes,
    txsRes,
    installmentsRes,
    paymentsRes,
    dollarRates,
  ] = await Promise.all([
    supabase
      .from("wallets")
      .select(
        "id, name, kind, color, initial_balance_ars, initial_balance_usd, archived, note, created_at, updated_at"
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("reserves")
      .select(
        "id, name, color, monthly_amount, monthly_currency, goal_amount, goal_currency, spending_limit, spending_limit_period, spending_limit_alert_pct, default_wallet_id, note, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("transactions")
      .select(
        "id, type, name, category, currency, amount, to_currency, to_amount, exchange_rate, from_wallet_id, from_reserve_id, reserve_amount, to_wallet_id, to_reserve_id, subscription_id, transaction_date, note, created_at"
      )
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("installments")
      .select(
        "id, name, installments_count, installment_amount, total_amount, currency, due_day, reminder_enabled, reminder_days_before, provider, wallet_id, reserve_id, note, created_at"
      ),
    supabase
      .from("installment_payments")
      .select("id, installment_id, installment_number, paid_at, transaction_id, created_at"),
    fetchBudgetDollarRates(),
  ]);

  const usdRate =
    dollarRates.dolarTarjeta?.venta ?? dollarRates.dolarBlue?.venta ?? null;

  return (
    <HomeDashboardView
      wallets={(walletsRes.data ?? []).map((r) => mapWalletRow(r as Record<string, unknown>))}
      reserves={(reservesRes.data ?? []).map((r) => mapReserveRow(r as Record<string, unknown>))}
      transactions={(txsRes.data ?? []).map((r) => mapTransactionRow(r as Record<string, unknown>))}
      installments={(installmentsRes.data ?? []).map((r) =>
        mapInstallmentRow(r as Record<string, unknown>)
      )}
      installmentPayments={(paymentsRes.data ?? []).map((r) =>
        mapInstallmentPaymentRow(r as Record<string, unknown>)
      )}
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
