import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FeedbackAdminView } from "@/components/feedback/FeedbackAdminView";
import { isFeedbackAdmin, mapFeedbackRow } from "@/lib/feedback";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Bandeja de feedback",
};

function FeedbackAdminSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2 pb-1">
        <div className="h-8 w-56 rounded-xl bg-glass-subtle animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded-full bg-glass-subtle animate-pulse" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="h-24 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
        <div className="h-24 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
        <div className="h-24 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
        <div className="h-24 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
      </div>

      <div className="h-28 rounded-[var(--radius-xl)] glass-panel animate-pulse" />

      <div className="space-y-3.5">
        <div className="h-40 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
        <div className="h-40 rounded-[var(--radius-lg)] glass-panel animate-pulse" />
      </div>
    </div>
  );
}

async function FeedbackAdminLoader() {
  if (!isSupabaseConfigured()) {
    redirect("/");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/acceso");
  }

  if (!isFeedbackAdmin(user.email)) {
    redirect("/");
  }

  const { data, error } = await supabase
    .from("user_feedback")
    .select(
      "id, user_id, user_email, user_name, type, message, page_path, status, created_at, updated_at"
    )
    .order("created_at", { ascending: false });

  const items = (data ?? []).map((row) =>
    mapFeedbackRow(row as Record<string, unknown>)
  );

  return (
    <FeedbackAdminView
      initialItems={items}
      loadError={
        error
          ? "No se pudieron cargar los mensajes. Verificá que la migración user_feedback esté aplicada en Supabase."
          : null
      }
    />
  );
}

export default function FeedbackAdminPage() {
  return (
    <Suspense fallback={<FeedbackAdminSkeleton />}>
      <FeedbackAdminLoader />
    </Suspense>
  );
}
