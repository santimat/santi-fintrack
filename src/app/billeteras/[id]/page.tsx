import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WalletDetailView } from "@/components/wallets/WalletDetailView";
import {
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  buildTransactionOriginsMap,
  fetchTransactionOriginSources,
} from "@/lib/transaction-origins";
import { fetchWalletYieldRates } from "@/lib/yields-server";
import {
  mapReserveRow,
  mapTransactionRow,
  mapWalletRow,
  mapWalletYieldDayRow,
} from "@/lib/transactions";

interface WalletDetailPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: "Billetera",
};

function WalletDetailSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-10 w-52 rounded-xl bg-pill animate-pulse" />
      <div className="h-36 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="h-48 rounded-2xl bg-surface border border-border animate-pulse" />
    </div>
  );
}

async function WalletDetailContent({ id }: { id: string }) {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const todayIso = getTodayArgentinaIsoDate();
  if (!isSupabaseConfigured()) {
    notFound();
  }

  const supabase = await createClient();
  const [
    walletsRes,
    reservesRes,
    txsRes,
    walletYieldDaysRes,
    originSources,
    yieldRates,
  ] = await Promise.all([
      supabase
        .from("wallets")
        .select(
          "id, name, kind, color, initial_balance_ars, initial_balance_usd, yield_mode, yield_provider, yield_tna, yield_started_at, archived, note, created_at, updated_at"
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
        .from("wallet_yield_days")
        .select(
          "id, wallet_id, yield_date, status, estimated_amount, confirmed_amount, tna_applied, transaction_id, resolved_at, created_at"
        )
        .eq("wallet_id", id)
        .order("yield_date", { ascending: false }),
      fetchTransactionOriginSources(supabase),
      fetchWalletYieldRates(),
    ]);

  const wallets = (walletsRes.data ?? []).map((r) =>
    mapWalletRow(r as Record<string, unknown>)
  );

  if (!wallets.some((w) => w.id === id)) {
    notFound();
  }

  const mappedTransactions = (txsRes.data ?? []).map((r) =>
    mapTransactionRow(r as Record<string, unknown>)
  );
  const mappedWalletYieldDays =
    walletYieldDaysRes.error || !walletYieldDaysRes.data
      ? []
      : walletYieldDaysRes.data.map((r) =>
          mapWalletYieldDayRow(r as Record<string, unknown>)
        );
  const originsByTxId = buildTransactionOriginsMap(
    mappedTransactions,
    originSources
  );

  return (
    <WalletDetailView
      walletId={id}
      wallets={wallets}
      reserves={(reservesRes.data ?? []).map((r) =>
        mapReserveRow(r as Record<string, unknown>)
      )}
      transactions={mappedTransactions}
      originsByTxId={originsByTxId}
      yieldRates={yieldRates}
      walletYieldDays={mappedWalletYieldDays}
      currentMonthKey={currentMonthKey}
      todayIso={todayIso}
    />
  );
}

async function WalletDetailLoader({ params }: WalletDetailPageProps) {
  const { id } = await params;
  return <WalletDetailContent id={id} />;
}

export default function WalletDetailPage({ params }: WalletDetailPageProps) {
  return (
    <Suspense fallback={<WalletDetailSkeleton />}>
      <WalletDetailLoader params={params} />
    </Suspense>
  );
}
