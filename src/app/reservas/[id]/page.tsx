import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReserveDetailView } from "@/components/reserves/ReserveDetailView";
import { fetchDolarBlue } from "@/lib/dolar";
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
import {
  DEFAULT_PAGE_SIZE,
  fetchTransactionsForStats,
  fetchTransactionsPage,
} from "@/lib/queries/transactions-page";
import {
  mapReserveRow,
  mapWalletRow,
} from "@/lib/transactions";

interface ReserveDetailPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: "Detalle de Reserva",
};

function ReserveDetailSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-full bg-pill animate-pulse" />
          <div className="h-4 w-72 max-w-[70vw] rounded-full bg-pill/80 animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-[34px] w-20 rounded-full bg-pill animate-pulse" />
          <div className="h-[34px] w-[34px] rounded-full bg-pill animate-pulse" />
        </div>
      </div>
      <div className="h-64 rounded-[var(--radius-xl)] glass-panel animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-44 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
        <div className="h-44 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
      </div>
    </div>
  );
}

async function ReserveDetailContent({ id }: { id: string }) {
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
    dolarBlue,
    originSources,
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
      fetchTransactionsForStats(supabase, user.id),
      fetchTransactionsPage(supabase, user.id, {
        reserveId: id,
        page: 1,
        pageSize: DEFAULT_PAGE_SIZE,
      }),
      fetchDolarBlue(),
      fetchTransactionOriginSources(supabase),
    ]);

  const reserves = (reservesRes.data ?? []).map((r) =>
    mapReserveRow(r as Record<string, unknown>)
  );

  if (!reserves.some((r) => r.id === id)) {
    notFound();
  }

  const mappedTransactions = statTransactions;
  const originsByTxId = buildTransactionOriginsMap(
    mappedTransactions,
    originSources
  );

  return (
    <ReserveDetailView
      reserveId={id}
      wallets={(walletsRes.data ?? []).map((r) => mapWalletRow(r as Record<string, unknown>))}
      reserves={reserves}
      transactions={mappedTransactions}
      initialTransactionsPage={transactionsPage}
      originsByTxId={originsByTxId}
      currentMonthKey={currentMonthKey}
      todayIso={todayIso}
      dolarBlue={dolarBlue}
    />
  );
}

async function ReserveDetailLoader({ params }: ReserveDetailPageProps) {
  const { id } = await params;
  return <ReserveDetailContent id={id} />;
}

export default function ReserveDetailPage({ params }: ReserveDetailPageProps) {
  return (
    <Suspense fallback={<ReserveDetailSkeleton />}>
      <ReserveDetailLoader params={params} />
    </Suspense>
  );
}
