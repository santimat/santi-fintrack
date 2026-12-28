import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { DolarView } from "@/components/dolar/DolarView";
import { fetchAllDolares } from "@/lib/dolar";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Dólar Blue",
};

function DolarSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="h-48 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="h-24 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="h-24 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="h-24 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="h-24 rounded-2xl bg-surface border border-border animate-pulse" />
      </div>
    </div>
  );
}

async function DolarLoader() {
  "use cache: private";
  cacheLife("minutes");

  const quotesPromise = fetchAllDolares();

  let savedUsdInBudgets = 0;

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const [quotes, movementsRes] = await Promise.all([
      quotesPromise,
      supabase
        .from("budget_movements")
        .select("type, amount_usd")
        .in("type", ["buy_usd", "withdraw_usd"]),
    ]);

    for (const row of movementsRes.data ?? []) {
      const usd = Number(row.amount_usd) || 0;
      if (row.type === "buy_usd") savedUsdInBudgets += usd;
      if (row.type === "withdraw_usd") savedUsdInBudgets -= usd;
    }

    return (
      <DolarView
        initialQuotes={quotes}
        savedUsdInBudgets={Math.max(0, savedUsdInBudgets)}
      />
    );
  }

  const quotes = await quotesPromise;
  return <DolarView initialQuotes={quotes} savedUsdInBudgets={0} />;
}

export default function DolarPage() {
  return (
    <Suspense fallback={<DolarSkeleton />}>
      <DolarLoader />
    </Suspense>
  );
}
