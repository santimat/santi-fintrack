import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { CsvImportView } from "@/components/import/CsvImportView";
import type { ExistingMovementSignature } from "@/lib/csv-import";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  mapReserveRow,
  mapTransactionRow,
  mapWalletRow,
  summarizeTransactionsByCategory,
} from "@/lib/transactions";

export const metadata: Metadata = {
  title: "Importar CSV",
};

function ImportSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="h-56 rounded-2xl bg-surface border border-border animate-pulse" />
    </div>
  );
}

async function ImportLoader() {
  "use cache: private";
  cacheLife("minutes");

  if (!isSupabaseConfigured()) {
    return (
      <CsvImportView
        wallets={[]}
        reserves={[]}
        existingSignatures={[]}
        existingIncomeTags={[]}
        existingExpenseCategories={[]}
      />
    );
  }

  const supabase = await createClient();
  const [walletsRes, reservesRes, txsRes] = await Promise.all([
    supabase
      .from("wallets")
      .select(
        "id, name, kind, color, initial_balance_ars, initial_balance_usd, archived, note, created_at, updated_at"
      )
      .eq("archived", false)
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
  ]);

  const wallets = (walletsRes.data ?? []).map((r) =>
    mapWalletRow(r as Record<string, unknown>)
  );
  const reserves = (reservesRes.data ?? []).map((r) =>
    mapReserveRow(r as Record<string, unknown>)
  );
  const txs = (txsRes.data ?? []).map((r) =>
    mapTransactionRow(r as Record<string, unknown>)
  );

  const existingSignatures: ExistingMovementSignature[] = txs
    .filter((tx) => tx.type === "income" || tx.type === "expense" || tx.type === "transfer")
    .map((tx) => ({
      kind: tx.type as "income" | "expense" | "transfer",
      date: tx.transaction_date,
      amount: tx.amount,
    }));

  const existingIncomeTags = summarizeTransactionsByCategory(
    txs,
    "income"
  ).categories.map((c) => c.category);
  const existingExpenseCategories = summarizeTransactionsByCategory(
    txs,
    "expense"
  ).categories.map((c) => c.category);

  return (
    <CsvImportView
      wallets={wallets}
      reserves={reserves}
      existingSignatures={existingSignatures}
      existingIncomeTags={existingIncomeTags}
      existingExpenseCategories={existingExpenseCategories}
    />
  );
}

export default function ImportPage() {
  return (
    <Suspense fallback={<ImportSkeleton />}>
      <ImportLoader />
    </Suspense>
  );
}
