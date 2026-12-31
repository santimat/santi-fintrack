"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface LoginActionState {
  error: string | null;
}

async function getOrigin(): Promise<string> {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredSiteUrl) {
    return configuredSiteUrl.replace(/\/$/, "");
  }

  const headerStore = await headers();
  const forwardedHost = headerStore.get("x-forwarded-host");
  const host = forwardedHost ?? headerStore.get("host") ?? "localhost:3000";
  const proto =
    headerStore.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https");

  return `${proto}://${host}`;
}

export async function signInWithGoogle(
  _prevState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        process.env.NODE_ENV === "development"
          ? "Todavía no se cargaron las credenciales de Supabase en .env.local."
          : "El servicio de acceso no está disponible en este momento. Intentá más tarde.",
    };
  }

  const rawHint = formData.get("loginHint");
  const loginHint =
    typeof rawHint === "string" && rawHint.includes("@")
      ? rawHint.trim()
      : null;

  const origin = await getOrigin();
  const callbackUrl = new URL("/auth/callback", origin);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl.toString(),
      queryParams: loginHint
        ? { login_hint: loginHint }
        : { prompt: "select_account" },
    },
  });

  if (error || !data.url) {
    return {
      error:
        process.env.NODE_ENV === "development"
          ? "No se pudo iniciar el acceso con Google. Revisá la configuración OAuth en Supabase."
          : "No pudimos iniciar el acceso con Google. Intentá de nuevo en unos minutos.",
    };
  }

  redirect(data.url);
}
