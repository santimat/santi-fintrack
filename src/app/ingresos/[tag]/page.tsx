import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { IncomeTagDetailView } from "@/components/incomes/IncomeTagDetailView";
import { getCurrentArgentinaMonthKey } from "@/lib/format";
import { normalizeTagKey, type Income } from "@/lib/incomes";
import { collectUsedPaymentMethods } from "@/lib/payment-methods";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

interface TagPageProps {
  params: Promise<{ tag: string }>;
}

export async function generateMetadata({
  params,
}: TagPageProps): Promise<Metadata> {
  const { tag } = await params;
  const decodedTag = decodeURIComponent(tag);
  return {
    title: `Ingresos · ${decodedTag}`,
  };
}

function TagDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-3 pb-6 border-b border-border/80">
        <div className="h-4 w-28 rounded bg-pill animate-pulse" />
        <div className="h-8 w-48 rounded-lg bg-pill animate-pulse" />
      </div>
      <div className="h-28 rounded-2xl bg-surface border border-border animate-pulse" />
    </div>
  );
}

async function TagDetailContent({ decodedTag }: { decodedTag: string }) {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const targetKey = normalizeTagKey(decodedTag);

  if (!isSupabaseConfigured()) {
    return (
      <IncomeTagDetailView
        tagName={decodedTag}
        incomes={[]}
        existingTags={[]}
        existingPaymentMethods={[]}
        currentMonthKey={currentMonthKey}
      />
    );
  }

  const supabase = await createClient();
  const [incomesRes, expenseMethodsRes] = await Promise.all([
    supabase
      .from("incomes")
      .select(
        "id, name, tag, amount, income_date, payment_method, note, created_at"
      )
      .order("income_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("expenses").select("payment_method"),
  ]);

  const allRows = incomesRes.data ?? [];
  const seenTagKeys = new Set<string>();
  const existingTags: string[] = [];
  for (const row of allRows) {
    const clean = row.tag?.trim() ?? "";
    if (!clean) continue;
    const key = normalizeTagKey(clean);
    if (!seenTagKeys.has(key)) {
      seenTagKeys.add(key);
      existingTags.push(clean);
    }
  }

  const existingPaymentMethods = collectUsedPaymentMethods(
    allRows.map((r) => ({ payment_method: r.payment_method ?? null })),
    (expenseMethodsRes.data ?? []).map((r) => ({
      payment_method: r.payment_method ?? null,
    }))
  );

  const matching: Income[] = allRows
    .filter((row) => row.tag && normalizeTagKey(row.tag) === targetKey)
    .map((row) => ({
      id: row.id,
      name: row.name ?? null,
      tag: row.tag ?? null,
      amount: Number(row.amount),
      income_date: row.income_date,
      payment_method: row.payment_method ?? null,
      note: row.note,
      created_at: row.created_at,
    }));

  const displayName = matching[0]?.tag ?? decodedTag;

  return (
    <IncomeTagDetailView
      tagName={displayName}
      incomes={matching}
      existingTags={existingTags}
      existingPaymentMethods={existingPaymentMethods}
      currentMonthKey={currentMonthKey}
    />
  );
}

async function TagDetailLoader({ params }: TagPageProps) {
  const { tag } = await params;
  const decodedTag = decodeURIComponent(tag).trim();
  return <TagDetailContent decodedTag={decodedTag} />;
}

export default function IncomeTagPage({ params }: TagPageProps) {
  return (
    <Suspense fallback={<TagDetailSkeleton />}>
      <TagDetailLoader params={params} />
    </Suspense>
  );
}
