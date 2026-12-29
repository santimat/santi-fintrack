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
  mapReserveRow,
  mapTransactionRow,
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
    <div className="space-y-6">
      <div className="h-8 w-48 rounded-lg bg-pill animate-pulse" />
      <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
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
  const [walletsRes, reservesRes, txsRes, dolarBlue, originSources] =
    await Promise.all([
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
      fetchDolarBlue(),
      fetchTransactionOriginSources(supabase),
    ]);

  const reserves = (reservesRes.data ?? []).map((r) =>
    mapReserveRow(r as Record<string, unknown>)
  );

  if (!reserves.some((r) => r.id === id)) {
    notFound();
  }

  const mappedTransactions = (txsRes.data ?? []).map((r) =>
    mapTransactionRow(r as Record<string, unknown>)
  );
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
