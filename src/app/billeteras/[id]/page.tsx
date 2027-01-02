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
  DEFAULT_PAGE_SIZE,
  fetchTransactionsForStats,
  fetchTransactionsPage,
} from "@/lib/queries/transactions-page";
import {
  mapReserveRow,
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
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-[15px] bg-pill animate-pulse" />
          <div className="space-y-2">
            <div className="h-6 w-44 rounded-full bg-pill animate-pulse" />
            <div className="h-3.5 w-60 rounded-full bg-pill/80 animate-pulse" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 rounded-full bg-pill animate-pulse" />
          <div className="h-9 w-20 rounded-full bg-pill animate-pulse" />
        </div>
      </div>
      <div className="h-40 rounded-[var(--radius-xl)] bg-glass border border-glass-border animate-pulse" />
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-[18px]">
        <div className="space-y-4">
          <div className="h-44 rounded-[var(--radius-xl)] bg-glass border border-glass-border animate-pulse" />
          <div className="h-48 rounded-[var(--radius-xl)] bg-glass border border-glass-border animate-pulse" />
        </div>
        <div className="h-80 rounded-[var(--radius-xl)] bg-glass border border-glass-border animate-pulse" />
      </div>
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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    notFound();
  }

  const [
    walletsRes,
    reservesRes,
    statTransactions,
    transactionsPage,
    walletYieldDaysRes,
    originSources,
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
        walletId: id,
        walletFilter: "all",
        page: 1,
        pageSize: DEFAULT_PAGE_SIZE,
      }),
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

  const mappedTransactions = statTransactions;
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
      initialTransactionsPage={transactionsPage}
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
