import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { ScheduledIncomesView } from "@/components/scheduled-incomes/ScheduledIncomesView";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import {
  mapScheduledIncomeOccurrenceRow,
  mapScheduledIncomeRow,
} from "@/lib/scheduled-incomes";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { mapReserveRow, mapWalletRow } from "@/lib/transactions";

export const metadata: Metadata = {
  title: "Ingresos programados",
};

function ScheduledIncomesSkeleton() {
  return (
    <div className="space-y-5">
      <div className="hidden sm:flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 w-36 rounded-full bg-glass-subtle animate-pulse" />
          <div className="h-8 w-64 rounded-xl bg-glass-subtle animate-pulse" />
        </div>
        <div className="h-10 w-36 rounded-full bg-glass-subtle animate-pulse" />
      </div>
      <div className="glass-panel rounded-[var(--radius-xl)] p-3 grid grid-cols-1 lg:grid-cols-[1.35fr_1fr_1fr] gap-3">
        <div className="h-32 rounded-[var(--radius-md)] bg-glass-subtle animate-pulse" />
        <div className="h-32 rounded-[var(--radius-md)] bg-glass-subtle animate-pulse" />
        <div className="h-32 rounded-[var(--radius-md)] bg-glass-subtle animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="h-48 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
        <div className="h-48 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
      </div>
    </div>
  );
}

async function ScheduledIncomesLoader() {
  "use cache: private";
  cacheLife("minutes");

  const todayIso = getTodayArgentinaIsoDate();

  if (!isSupabaseConfigured()) {
    return (
      <ScheduledIncomesView
        scheduledIncomes={[]}
        occurrences={[]}
        wallets={[]}
        reserves={[]}
        existingIncomeTags={[]}
        todayIso={todayIso}
      />
    );
  }

  const supabase = await createClient();
  const [incomesRes, occsRes, walletsRes, reservesRes, incomeTagsRes] =
    await Promise.all([
      supabase
        .from("scheduled_incomes")
        .select(
          "id, name, category, amount, currency, wallet_id, reserve_id, start_date, frequency_unit, frequency_interval, total_occurrences, active, reminder_enabled, note, created_at, updated_at"
        )
        .order("active", { ascending: false })
        .order("start_date", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("scheduled_income_occurrences")
        .select(
          "id, scheduled_income_id, occurrence_index, expected_date, status, transaction_id, resolved_at, created_at"
        )
        .order("occurrence_index", { ascending: true }),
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
        .select("category")
        .eq("type", "income")
        .not("category", "is", null)
        .limit(100),
    ]);

  const existingIncomeTags = Array.from(
    new Set(
      (incomeTagsRes.data ?? [])
        .map((row) => String((row as { category?: unknown }).category ?? "").trim())
        .filter(Boolean)
    )
  );

  return (
    <ScheduledIncomesView
      scheduledIncomes={(incomesRes.data ?? []).map((r) =>
        mapScheduledIncomeRow(r as Record<string, unknown>)
      )}
      occurrences={(occsRes.data ?? []).map((r) =>
        mapScheduledIncomeOccurrenceRow(r as Record<string, unknown>)
      )}
      wallets={(walletsRes.data ?? []).map((r) =>
        mapWalletRow(r as Record<string, unknown>)
      )}
      reserves={(reservesRes.data ?? []).map((r) =>
        mapReserveRow(r as Record<string, unknown>)
      )}
      existingIncomeTags={existingIncomeTags}
      todayIso={todayIso}
    />
  );
}

export default function ScheduledIncomesPage() {
  return (
    <Suspense fallback={<ScheduledIncomesSkeleton />}>
      <ScheduledIncomesLoader />
    </Suspense>
  );
}
