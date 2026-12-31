import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PersonalDebtDetailView } from "@/components/deudas/PersonalDebtDetailView";
import { fetchBudgetDollarRates } from "@/lib/dolar";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import {
  collectUniquePersonNames,
  mapPersonalDebtPaymentRow,
  mapPersonalDebtRow,
} from "@/lib/personal-debts";
import { fetchDebtPaymentsPage } from "@/lib/queries/transactions-page";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { mapReserveRow, mapWalletRow } from "@/lib/transactions";

interface PersonalDebtDetailPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: "Detalle de deuda",
};

function PersonalDebtDetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-12 w-72 rounded-[var(--radius-md)] glass-subtle animate-pulse" />
      <div className="h-44 rounded-[var(--radius-xl)] glass-panel animate-pulse" />
      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4">
        <div className="h-72 rounded-[var(--radius-xl)] glass-panel animate-pulse" />
        <div className="h-72 rounded-[var(--radius-xl)] glass-panel animate-pulse" />
      </div>
    </div>
  );
}

async function PersonalDebtDetailContent({ id }: { id: string }) {
  "use cache: private";
  cacheLife("minutes");

  if (!isSupabaseConfigured()) {
    notFound();
  }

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
    debtRes,
    paymentsRes,
    initialPaymentsPage,
    allDebtsRes,
    walletsRes,
    reservesRes,
    dollarRates,
  ] = await Promise.all([
    supabase
      .from("personal_debts")
      .select(
        "id, direction, person_name, title, total_amount, currency, origin_date, due_date, status, forgiven_amount, forgiven_at, initial_transaction_id, note, created_at, updated_at"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("personal_debt_payments")
      .select(
        "id, personal_debt_id, payment_date, paid_amount, paid_currency, exchange_rate, applied_amount, surplus_amount, transaction_id, surplus_transaction_id, note, created_at"
      )
      .eq("personal_debt_id", id)
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false }),
    fetchDebtPaymentsPage(supabase, user.id, id, 1, 20),
    supabase
      .from("personal_debts")
      .select(
        "id, direction, person_name, title, total_amount, currency, origin_date, due_date, status, forgiven_amount, forgiven_at, initial_transaction_id, note, created_at, updated_at"
      ),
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
    fetchBudgetDollarRates(),
  ]);

  if (debtRes.error || !debtRes.data) {
    notFound();
  }

  const debt = mapPersonalDebtRow(debtRes.data as Record<string, unknown>);
  const payments = (paymentsRes.data ?? []).map((row) =>
    mapPersonalDebtPaymentRow(row as Record<string, unknown>)
  );
  const wallets = (walletsRes.data ?? []).map((row) =>
    mapWalletRow(row as Record<string, unknown>)
  );
  const reserves = (reservesRes.data ?? []).map((row) =>
    mapReserveRow(row as Record<string, unknown>)
  );
  const allDebts = (allDebtsRes.data ?? []).map((row) =>
    mapPersonalDebtRow(row as Record<string, unknown>)
  );
  const existingPersonNames = collectUniquePersonNames(allDebts);

  const txIds = payments
    .map((p) => p.transaction_id)
    .filter((txId): txId is string => Boolean(txId));

  const walletNameByTxId: Record<string, string> = {};
  if (txIds.length > 0) {
    const walletById = new Map(wallets.map((w) => [w.id, w.name]));
    const { data: txRows } = await supabase
      .from("transactions")
      .select("id, from_wallet_id, to_wallet_id")
      .in("id", txIds);

    for (const row of txRows ?? []) {
      const txId = String(row.id);
      const wId =
        debt.direction === "receivable"
          ? row.to_wallet_id
          : row.from_wallet_id;
      const name = wId ? walletById.get(String(wId)) : undefined;
      if (name) {
        walletNameByTxId[txId] = name;
      }
    }
  }

  const { dolarBlue } = dollarRates;
  const usdRate = dolarBlue?.venta ?? null;
  const usdRateLabel = dolarBlue ? "Dólar Blue" : null;

  return (
    <PersonalDebtDetailView
      debt={debt}
      payments={payments}
      initialPaymentsPage={initialPaymentsPage}
      walletNameByTxId={walletNameByTxId}
      wallets={wallets}
      reserves={reserves}
      existingPersonNames={existingPersonNames}
      usdRate={usdRate}
      usdRateLabel={usdRateLabel}
      todayIso={todayIso}
    />
  );
}

async function PersonalDebtDetailLoader({
  params,
}: PersonalDebtDetailPageProps) {
  const { id } = await params;
  return <PersonalDebtDetailContent id={id} />;
}

export default function PersonalDebtDetailPage({
  params,
}: PersonalDebtDetailPageProps) {
  return (
    <Suspense fallback={<PersonalDebtDetailSkeleton />}>
      <PersonalDebtDetailLoader params={params} />
    </Suspense>
  );
}
