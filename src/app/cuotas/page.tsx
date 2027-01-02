import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { CuotasView } from "@/components/cuotas/CuotasView";
import { fetchBudgetDollarRates } from "@/lib/dolar";
import {
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import {
  mapInstallmentPaymentRow,
  mapInstallmentRow,
  type InstallmentSettings,
} from "@/lib/installments";
import {
  DEFAULT_PAGE_SIZE,
  fetchTransactionsForStats,
  fetchTransactionsPage,
} from "@/lib/queries/transactions-page";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { mapReserveRow, mapWalletRow } from "@/lib/transactions";

export const metadata: Metadata = {
  title: "Cuotas",
};

function CuotasSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-28 rounded-full bg-glass-subtle animate-pulse" />
          <div className="h-4 w-56 rounded-full bg-glass-subtle animate-pulse" />
        </div>
        <div className="h-10 w-36 rounded-full bg-glass-subtle animate-pulse" />
      </div>
      <div className="glass-panel rounded-[var(--radius-xl)] p-3.5 grid grid-cols-1 md:grid-cols-[1.28fr_1fr_1.12fr] gap-3">
        <div className="h-28 rounded-[var(--radius-md)] bg-pill/60 animate-pulse" />
        <div className="h-28 rounded-[var(--radius-md)] bg-pill/50 animate-pulse" />
        <div className="h-28 rounded-[var(--radius-md)] bg-pill/50 animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="glass-panel h-48 rounded-[var(--radius-lg)] animate-pulse" />
        <div className="glass-panel h-48 rounded-[var(--radius-lg)] animate-pulse" />
      </div>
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
        wallets={[]}
        reserves={[]}
        transactions={[]}
        initialPaymentsPage={{
          items: [],
          totalCount: 0,
          page: 1,
          pageSize: DEFAULT_PAGE_SIZE,
        }}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
        usdRate={null}
        usdRateLabel={null}
      />
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return (
      <CuotasView
        installments={[]}
        installmentPayments={[]}
        settings={{ monthly_limit: null, alert_pct: 80 }}
        wallets={[]}
        reserves={[]}
        transactions={[]}
        initialPaymentsPage={{
          items: [],
          totalCount: 0,
          page: 1,
          pageSize: DEFAULT_PAGE_SIZE,
        }}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
        usdRate={null}
        usdRateLabel={null}
      />
    );
  }

  const [
    installmentsRes,
    paymentsRes,
    settingsRes,
    walletsRes,
    reservesRes,
    statTransactions,
    initialPaymentsPage,
    dollarRates,
  ] = await Promise.all([
    supabase
      .from("installments")
      .select(
        "id, name, installments_count, installment_amount, total_amount, currency, due_day, reminder_enabled, reminder_days_before, provider, wallet_id, reserve_id, note, created_at"
      )
      .order("due_day", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("installment_payments")
      .select(
        "id, installment_id, installment_number, paid_at, transaction_id, created_at"
      )
      .order("installment_number", { ascending: true }),
    supabase
      .from("installment_settings")
      .select("monthly_limit, alert_pct")
      .maybeSingle(),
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
    fetchTransactionsForStats(supabase, user.id),
    fetchTransactionsPage(supabase, user.id, {
      installmentOnly: true,
      page: 1,
      pageSize: 20,
    }),
    fetchBudgetDollarRates(),
  ]);

  const { dolarBlue, dolarTarjeta } = dollarRates;
  const usdRate = dolarTarjeta?.venta ?? dolarBlue?.venta ?? null;
  const usdRateLabel = dolarTarjeta
    ? "Dólar Tarjeta"
    : dolarBlue
      ? "Dólar Blue"
      : null;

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
      installments={(installmentsRes.data ?? []).map((r) =>
        mapInstallmentRow(r as Record<string, unknown>)
      )}
      installmentPayments={(paymentsRes.data ?? []).map((r) =>
        mapInstallmentPaymentRow(r as Record<string, unknown>)
      )}
      settings={settings}
      wallets={(walletsRes.data ?? []).map((r) =>
        mapWalletRow(r as Record<string, unknown>)
      )}
      reserves={(reservesRes.data ?? []).map((r) =>
        mapReserveRow(r as Record<string, unknown>)
      )}
      transactions={statTransactions}
      initialPaymentsPage={initialPaymentsPage}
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
