import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { WalletsView } from "@/components/wallets/WalletsView";
import {
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  mapReserveRow,
  mapTransactionRow,
  mapWalletRow,
  mapWalletYieldDayRow,
} from "@/lib/transactions";
import { fetchWalletYieldRates } from "@/lib/yields-server";

export const metadata: Metadata = {
  title: "Billeteras",
};

function WalletsPageSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-44 rounded-full bg-pill animate-pulse" />
          <div className="h-4 w-72 rounded-full bg-pill/80 animate-pulse" />
        </div>
        <div className="h-10 w-36 rounded-full bg-pill animate-pulse" />
      </div>
      <div className="h-36 rounded-[var(--radius-xl)] bg-glass border border-glass-border animate-pulse" />
      <div className="flex gap-2">
        <div className="h-9 w-24 rounded-full bg-pill animate-pulse" />
        <div className="h-9 w-32 rounded-full bg-pill animate-pulse" />
        <div className="h-9 w-28 rounded-full bg-pill animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="h-60 rounded-[var(--radius-xl)] bg-glass border border-glass-border animate-pulse" />
        <div className="h-60 rounded-[var(--radius-xl)] bg-glass border border-glass-border animate-pulse" />
        <div className="h-60 rounded-[var(--radius-xl)] bg-glass border border-glass-border animate-pulse" />
      </div>
    </div>
  );
}

async function WalletsContent() {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const todayIso = getTodayArgentinaIsoDate();

  if (!isSupabaseConfigured()) {
    return (
      <WalletsView
        wallets={[]}
        reserves={[]}
        transactions={[]}
        yieldRates={{}}
        walletYieldDays={[]}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
      />
    );
  }

  const supabase = await createClient();
  const [
    walletsRes,
    reservesRes,
    txsRes,
    walletYieldDaysRes,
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
    supabase
      .from("transactions")
      .select(
        "id, type, name, category, currency, amount, to_currency, to_amount, exchange_rate, from_wallet_id, from_reserve_id, reserve_amount, to_wallet_id, to_reserve_id, subscription_id, transaction_date, transaction_time, note, created_at"
      )
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("wallet_yield_days")
      .select(
        "id, wallet_id, yield_date, status, estimated_amount, confirmed_amount, tna_applied, transaction_id, resolved_at, created_at"
      )
      .order("yield_date", { ascending: false }),
    fetchWalletYieldRates(),
  ]);

  const wallets = (walletsRes.data ?? []).map((r) =>
    mapWalletRow(r as Record<string, unknown>)
  );
  const reserves = (reservesRes.data ?? []).map((r) =>
    mapReserveRow(r as Record<string, unknown>)
  );
  const transactions = (txsRes.data ?? []).map((r) =>
    mapTransactionRow(r as Record<string, unknown>)
  );
  const walletYieldDays =
    walletYieldDaysRes.error || !walletYieldDaysRes.data
      ? []
      : walletYieldDaysRes.data.map((r) =>
          mapWalletYieldDayRow(r as Record<string, unknown>)
        );

  return (
    <WalletsView
      wallets={wallets}
      reserves={reserves}
      transactions={transactions}
      yieldRates={yieldRates}
      walletYieldDays={walletYieldDays}
      currentMonthKey={currentMonthKey}
      todayIso={todayIso}
    />
  );
}

export default function BilleterasPage() {
  return (
    <Suspense fallback={<WalletsPageSkeleton />}>
      <WalletsContent />
    </Suspense>
  );
}
