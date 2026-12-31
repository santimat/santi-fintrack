import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { SubscriptionsView } from "@/components/subscriptions/SubscriptionsView";
import { fetchBudgetDollarRates } from "@/lib/dolar";
import {
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import {
  isMissingSubscriptionColumnError,
  mapSubscriptionRow,
  SUBSCRIPTION_SELECT_BASE,
  SUBSCRIPTION_SELECT_FULL,
} from "@/lib/subscriptions";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  mapReserveRow,
  mapTransactionRow,
  mapWalletRow,
} from "@/lib/transactions";

export const metadata: Metadata = {
  title: "Suscripciones",
};

function SubscriptionsSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-[18px]">
      <div className="space-y-1.5">
        <div className="h-7 w-40 rounded-full bg-pill animate-pulse" />
        <div className="h-4 w-72 max-w-full rounded-full bg-pill/70 animate-pulse" />
      </div>
      <div className="h-36 sm:h-28 rounded-[var(--radius-lg)] bg-glass border border-glass-border animate-pulse" />
      <div className="flex gap-2">
        <div className="h-[34px] w-24 rounded-full bg-pill animate-pulse" />
        <div className="h-[34px] w-24 rounded-full bg-pill/70 animate-pulse" />
        <div className="h-[34px] w-24 rounded-full bg-pill/70 animate-pulse" />
      </div>
      <div className="space-y-2.5">
        <div className="h-[78px] rounded-[var(--radius-lg)] bg-glass border border-glass-border animate-pulse" />
        <div className="h-[78px] rounded-[var(--radius-lg)] bg-glass border border-glass-border animate-pulse" />
        <div className="h-[78px] rounded-[var(--radius-lg)] bg-glass border border-glass-border animate-pulse" />
      </div>
    </div>
  );
}

async function fetchSubscriptionsWithFallback(
  supabase: Awaited<ReturnType<typeof createClient>>
) {
  const full = await supabase
    .from("subscriptions")
    .select(SUBSCRIPTION_SELECT_FULL)
    .order("billing_day", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (!full.error || !isMissingSubscriptionColumnError(full.error)) {
    return full;
  }

  return supabase
    .from("subscriptions")
    .select(SUBSCRIPTION_SELECT_BASE)
    .order("billing_day", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
}

async function SubscriptionsLoader() {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const todayIso = getTodayArgentinaIsoDate();

  if (!isSupabaseConfigured()) {
    return (
      <SubscriptionsView
        subscriptions={[]}
        wallets={[]}
        reserves={[]}
        transactions={[]}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
        usdRate={null}
        usdRateLabel={null}
      />
    );
  }

  const supabase = await createClient();
  const [subsRes, walletsRes, reservesRes, txsRes, dollarRates] =
    await Promise.all([
      fetchSubscriptionsWithFallback(supabase),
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
        .order("transaction_date", { ascending: false }),
      fetchBudgetDollarRates(),
    ]);

  const { dolarBlue, dolarTarjeta } = dollarRates;
  const usdRate = dolarTarjeta?.venta ?? dolarBlue?.venta ?? null;
  const usdRateLabel = dolarTarjeta
    ? "Dólar Tarjeta"
    : dolarBlue
      ? "Dólar Blue"
      : null;

  return (
    <SubscriptionsView
      subscriptions={((subsRes.data ?? []) as unknown as Record<string, unknown>[]).map(
        (r) => mapSubscriptionRow(r)
      )}
      wallets={(walletsRes.data ?? []).map((r) =>
        mapWalletRow(r as Record<string, unknown>)
      )}
      reserves={(reservesRes.data ?? []).map((r) =>
        mapReserveRow(r as Record<string, unknown>)
      )}
      transactions={(txsRes.data ?? []).map((r) =>
        mapTransactionRow(r as Record<string, unknown>)
      )}
      currentMonthKey={currentMonthKey}
      todayIso={todayIso}
      usdRate={usdRate}
      usdRateLabel={usdRateLabel}
    />
  );
}

export default function SubscriptionsPage() {
  return (
    <Suspense fallback={<SubscriptionsSkeleton />}>
      <SubscriptionsLoader />
    </Suspense>
  );
}
