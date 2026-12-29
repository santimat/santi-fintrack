import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { DolarView } from "@/components/dolar/DolarView";
import { fetchAllDolares } from "@/lib/dolar";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  mapReserveRow,
  mapTransactionRow,
  mapWalletRow,
} from "@/lib/transactions";
import { computeLedgerState } from "@/lib/wallets";

export const metadata: Metadata = {
  title: "Dólar Blue",
};

function DolarSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="h-48 rounded-2xl bg-surface border border-border animate-pulse" />
    </div>
  );
}

async function DolarLoader() {
  "use cache: private";
  cacheLife("minutes");

  const quotesPromise = fetchAllDolares();

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const [quotes, walletsRes, reservesRes, txsRes] = await Promise.all([
      quotesPromise,
      supabase
        .from("wallets")
        .select(
          "id, name, kind, color, initial_balance_ars, initial_balance_usd, archived, note, created_at, updated_at"
        ),
      supabase
        .from("reserves")
        .select(
          "id, name, color, monthly_amount, monthly_currency, goal_amount, goal_currency, spending_limit, spending_limit_period, spending_limit_alert_pct, default_wallet_id, note, created_at"
        ),
      supabase
        .from("transactions")
        .select(
          "id, type, name, category, currency, amount, to_currency, to_amount, exchange_rate, from_wallet_id, from_reserve_id, reserve_amount, to_wallet_id, to_reserve_id, subscription_id, transaction_date, note, created_at"
        ),
    ]);

    const ledger = computeLedgerState(
      (walletsRes.data ?? []).map((r) => mapWalletRow(r as Record<string, unknown>)),
      (reservesRes.data ?? []).map((r) => mapReserveRow(r as Record<string, unknown>)),
      (txsRes.data ?? []).map((r) => mapTransactionRow(r as Record<string, unknown>))
    );

    return (
      <DolarView
        initialQuotes={quotes}
        totalUsdBalance={Math.max(0, ledger.totalBalanceUsd)}
        availableUsdBalance={Math.max(0, ledger.totalAvailableUsd)}
        reservedUsdBalance={Math.max(0, ledger.totalReservedUsd)}
      />
    );
  }

  const quotes = await quotesPromise;
  return (
    <DolarView
      initialQuotes={quotes}
      totalUsdBalance={0}
      availableUsdBalance={0}
      reservedUsdBalance={0}
    />
  );
}

export default function DolarPage() {
  return (
    <Suspense fallback={<DolarSkeleton />}>
      <DolarLoader />
    </Suspense>
  );
}
