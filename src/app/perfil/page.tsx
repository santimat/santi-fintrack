import type { Metadata } from "next";
import Image from "next/image";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { Sparkles, User } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Perfil",
};

async function ProfileAccountCard() {
  "use cache: private";
  cacheLife("minutes");

  let name: string | null = null;
  let email: string | null = null;
  let avatarUrl: string | null = null;

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user?.email) {
      email = user.email;
      const meta = user.user_metadata ?? {};
      name =
        typeof meta.full_name === "string"
          ? meta.full_name
          : typeof meta.name === "string"
            ? meta.name
            : null;
      const rawAvatar =
        typeof meta.avatar_url === "string"
          ? meta.avatar_url
          : typeof meta.picture === "string"
            ? meta.picture
            : null;
      avatarUrl =
        rawAvatar && rawAvatar.startsWith("https://lh3.googleusercontent.com/")
          ? rawAvatar
          : null;
    }
  }

  const initial = (name ?? email ?? "F").slice(0, 1).toUpperCase();

  return (
    <section className="rounded-2xl bg-surface border border-border p-6 flex items-center gap-4">
      {avatarUrl ? (
        <Image
          src={avatarUrl}
          alt={name ?? email ?? "Perfil"}
          width={56}
          height={56}
          referrerPolicy="no-referrer"
          className="h-14 w-14 rounded-full object-cover border border-border shrink-0"
        />
      ) : (
        <div className="h-14 w-14 rounded-full bg-foreground text-background flex items-center justify-center text-lg font-bold shrink-0">
          {initial}
        </div>
      )}
      <div className="min-w-0">
        <p className="text-base font-bold text-foreground truncate">
          {name ?? "Tu cuenta"}
        </p>
        <p className="text-sm text-muted truncate">
          {email ?? "Sin cuenta conectada"}
        </p>
      </div>
    </section>
  );
}

export default function PerfilPage() {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <User className="h-5 w-5 text-muted" />
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Perfil
        </h1>
      </div>

      <Suspense
        fallback={
          <div className="h-24 rounded-2xl bg-surface border border-border animate-pulse" />
        }
      >
        <ProfileAccountCard />
      </Suspense>

      <section className="rounded-2xl bg-surface border border-border p-6">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-pill text-foreground shrink-0">
            <Sparkles className="h-5 w-5 text-brand-red" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Perfil financiero
            </h2>
            <p className="mt-1 text-sm text-muted">
              Próximamente vas a poder definir tu perfil con el dinero
              (conservador, equilibrado, orientado al ahorro, etc.) para
              personalizar recomendaciones y metas en el dashboard.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
