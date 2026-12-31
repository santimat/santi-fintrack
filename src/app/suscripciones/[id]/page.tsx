import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SubscriptionDetailView } from "@/components/subscriptions/SubscriptionDetailView";
import { fetchBudgetDollarRates } from "@/lib/dolar";
import {
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import {
  fetchTransactionsForStats,
  fetchTransactionsPage,
} from "@/lib/queries/transactions-page";
import {
  isMissingSubscriptionColumnError,
  mapSubscriptionRow,
  SUBSCRIPTION_SELECT_BASE,
  SUBSCRIPTION_SELECT_FULL,
} from "@/lib/subscriptions";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { mapReserveRow, mapWalletRow } from "@/lib/transactions";

interface SubscriptionDetailPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: "Detalle de suscripción",
};

function SubscriptionDetailSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-[18px]">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-[15px] bg-pill animate-pulse" />
          <div className="space-y-2">
            <div className="h-6 w-44 rounded-full bg-pill animate-pulse" />
            <div className="h-3.5 w-60 rounded-full bg-pill/70 animate-pulse" />
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2">
          <div className="h-[34px] w-20 rounded-full bg-pill animate-pulse" />
          <div className="h-[34px] w-20 rounded-full bg-pill animate-pulse" />
          <div className="h-[34px] w-32 rounded-full bg-pill animate-pulse" />
        </div>
      </div>
      <div className="h-36 rounded-[var(--radius-lg)] bg-glass border border-glass-border animate-pulse" />
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.6fr] gap-4">
        <div className="h-72 rounded-[var(--radius-lg)] bg-glass border border-glass-border animate-pulse" />
        <div className="h-72 rounded-[var(--radius-lg)] bg-glass border border-glass-border animate-pulse" />
      </div>
    </div>
  );
}

async function fetchSubscriptionByIdWithFallback(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string
) {
  const full = await supabase
    .from("subscriptions")
    .select(SUBSCRIPTION_SELECT_FULL)
    .eq("id", id)
    .maybeSingle();

  if (!full.error || !isMissingSubscriptionColumnError(full.error)) {
    return full;
  }

  return supabase
    .from("subscriptions")
    .select(SUBSCRIPTION_SELECT_BASE)
    .eq("id", id)
    .maybeSingle();
}

async function SubscriptionDetailContent({ id }: { id: string }) {
  "use cache: private";
  cacheLife("minutes");

  if (!isSupabaseConfigured()) {
    notFound();
  }

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const todayIso = getTodayArgentinaIsoDate();
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    notFound();
  }

  const [
    subRes,
    walletsRes,
    reservesRes,
    statTransactions,
    initialPaymentsPage,
    dollarRates,
  ] = await Promise.all([
    fetchSubscriptionByIdWithFallback(supabase, id),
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
      subscriptionId: id,
      page: 1,
      pageSize: 20,
    }),
    fetchBudgetDollarRates(),
  ]);

  if (subRes.error || !subRes.data) {
    notFound();
  }

  const subscription = mapSubscriptionRow(
    subRes.data as unknown as Record<string, unknown>
  );
  const { dolarBlue, dolarTarjeta } = dollarRates;
  const usdRate = dolarTarjeta?.venta ?? dolarBlue?.venta ?? null;
  const usdRateLabel = dolarTarjeta
    ? "Dólar Tarjeta"
    : dolarBlue
      ? "Dólar Blue"
      : null;

  return (
    <SubscriptionDetailView
      subscription={subscription}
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

async function SubscriptionDetailLoader({
  params,
}: SubscriptionDetailPageProps) {
  const { id } = await params;
  return <SubscriptionDetailContent id={id} />;
}

export default function SubscriptionDetailPage({
  params,
}: SubscriptionDetailPageProps) {
  return (
    <Suspense fallback={<SubscriptionDetailSkeleton />}>
      <SubscriptionDetailLoader params={params} />
    </Suspense>
  );
}
