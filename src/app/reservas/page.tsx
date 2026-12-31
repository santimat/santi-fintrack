import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { ReservesView } from "@/components/reserves/ReservesView";
import { fetchDolarBlue } from "@/lib/dolar";
import { getCurrentArgentinaMonthKey } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  mapReserveRow,
  mapTransactionRow,
  mapWalletRow,
} from "@/lib/transactions";

export const metadata: Metadata = {
  title: "Reservas",
};

function ReservesSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 pb-1">
        <div className="space-y-2">
          <div className="h-7 w-40 rounded-full bg-pill animate-pulse" />
          <div className="h-4 w-72 max-w-[70vw] rounded-full bg-pill/80 animate-pulse" />
        </div>
        <div className="hidden sm:block h-10 w-36 rounded-full bg-pill animate-pulse" />
      </div>
      <div className="h-44 rounded-[var(--radius-xl)] glass-panel animate-pulse" />
      <div className="flex items-center gap-2">
        <div className="h-[34px] w-24 rounded-full bg-pill animate-pulse" />
        <div className="h-[34px] w-28 rounded-full bg-pill/80 animate-pulse" />
        <div className="h-[34px] w-28 rounded-full bg-pill/80 animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-44 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
        <div className="h-44 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
      </div>
    </div>
  );
}

async function ReservesLoader() {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();

  if (!isSupabaseConfigured()) {
    return (
      <ReservesView
        wallets={[]}
        reserves={[]}
        transactions={[]}
        currentMonthKey={currentMonthKey}
        dolarBlue={null}
      />
    );
  }

  const supabase = await createClient();
  const [walletsRes, reservesRes, txsRes, dolarBlue] = await Promise.all([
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
  ]);

  return (
    <ReservesView
      wallets={(walletsRes.data ?? []).map((r) => mapWalletRow(r as Record<string, unknown>))}
      reserves={(reservesRes.data ?? []).map((r) => mapReserveRow(r as Record<string, unknown>))}
      transactions={(txsRes.data ?? []).map((r) => mapTransactionRow(r as Record<string, unknown>))}
      currentMonthKey={currentMonthKey}
      dolarBlue={dolarBlue}
    />
  );
}

export default function ReservesPage() {
  return (
    <Suspense fallback={<ReservesSkeleton />}>
      <ReservesLoader />
    </Suspense>
  );
}
