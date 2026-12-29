import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PersonalDebtsView } from "@/components/deudas/PersonalDebtsView";
import { fetchBudgetDollarRates } from "@/lib/dolar";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import {
  mapPersonalDebtPaymentRow,
  mapPersonalDebtRow,
} from "@/lib/personal-debts";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { mapReserveRow, mapWalletRow } from "@/lib/transactions";

export const metadata: Metadata = {
  title: "Deudas personales",
};

function PersonalDebtsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-20 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="h-28 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="h-28 rounded-2xl bg-surface border border-border animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
      </div>
    </div>
  );
}

async function PersonalDebtsLoader() {
  "use cache: private";
  cacheLife("minutes");

  const todayIso = getTodayArgentinaIsoDate();

  if (!isSupabaseConfigured()) {
    return (
      <PersonalDebtsView
        debts={[]}
        payments={[]}
        wallets={[]}
        reserves={[]}
        usdRate={null}
        usdRateLabel={null}
        todayIso={todayIso}
      />
    );
  }

  const supabase = await createClient();
  const [debtsRes, paymentsRes, walletsRes, reservesRes, dollarRates] =
    await Promise.all([
      supabase
        .from("personal_debts")
        .select(
          "id, direction, person_name, title, total_amount, currency, origin_date, due_date, status, forgiven_amount, forgiven_at, initial_transaction_id, note, created_at, updated_at"
        )
        .order("origin_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("personal_debt_payments")
        .select(
          "id, personal_debt_id, payment_date, paid_amount, paid_currency, exchange_rate, applied_amount, surplus_amount, transaction_id, surplus_transaction_id, note, created_at"
        )
        .order("payment_date", { ascending: false })
        .order("created_at", { ascending: false }),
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
      fetchBudgetDollarRates(),
    ]);

  const { dolarBlue } = dollarRates;
  const usdRate = dolarBlue?.venta ?? null;
  const usdRateLabel = dolarBlue ? "Dólar Blue" : null;

  return (
    <PersonalDebtsView
      debts={(debtsRes.data ?? []).map((row) =>
        mapPersonalDebtRow(row as Record<string, unknown>)
      )}
      payments={(paymentsRes.data ?? []).map((row) =>
        mapPersonalDebtPaymentRow(row as Record<string, unknown>)
      )}
      wallets={(walletsRes.data ?? []).map((row) =>
        mapWalletRow(row as Record<string, unknown>)
      )}
      reserves={(reservesRes.data ?? []).map((row) =>
        mapReserveRow(row as Record<string, unknown>)
      )}
      usdRate={usdRate}
      usdRateLabel={usdRateLabel}
      todayIso={todayIso}
    />
  );
}

export default function PersonalDebtsPage() {
  return (
    <Suspense fallback={<PersonalDebtsSkeleton />}>
      <PersonalDebtsLoader />
    </Suspense>
  );
}
