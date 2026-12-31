"use client";

import { useActionState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import {
  signInWithGoogle,
  type LoginActionState,
} from "@/app/acceso/actions";
import type { LastAccount } from "@/lib/auth/last-account";

const INITIAL_STATE: LoginActionState = { error: null };

const URL_ERROR_MESSAGES: Record<string, string> = {
  oauth:
    "No pudimos completar el inicio de sesión con Google. Intentá de nuevo.",
  config:
    process.env.NODE_ENV === "development"
      ? "Faltan configurar las variables de Supabase en .env.local."
      : "El servicio de acceso no está disponible en este momento. Intentá más tarde.",
};

interface GoogleLoginFormProps {
  lastAccount: LastAccount | null;
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

export function GoogleLoginForm({ lastAccount }: GoogleLoginFormProps) {
  const searchParams = useSearchParams();
  const [state, formAction, isPending] = useActionState(
    signInWithGoogle,
    INITIAL_STATE
  );

  const urlErrorKey = searchParams.get("error");
  const errorMessage =
    state.error ??
    (urlErrorKey ? (URL_ERROR_MESSAGES[urlErrorKey] ?? null) : null);

  const firstName = lastAccount?.name?.split(" ")[0] ?? null;
  const initials = (lastAccount?.name ?? lastAccount?.email ?? "G")
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="space-y-3">
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-3 text-xs text-brand-red"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {lastAccount ? (
        <>
          <div className="rounded-2xl bg-background border border-border p-3.5 flex items-center gap-3">
            {lastAccount.avatarUrl ? (
              <Image
                src={lastAccount.avatarUrl}
                alt={lastAccount.name ?? lastAccount.email}
                width={40}
                height={40}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-full object-cover shrink-0 border border-border"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-foreground text-background flex items-center justify-center text-sm font-semibold shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Última cuenta usada
              </p>
              {lastAccount.name ? (
                <p className="text-sm font-semibold text-foreground truncate">
                  {lastAccount.name}
                </p>
              ) : null}
              <p className="text-xs text-muted truncate">{lastAccount.email}</p>
            </div>
          </div>

          <form action={formAction}>
            <input type="hidden" name="loginHint" value={lastAccount.email} />
            <button
              type="submit"
              disabled={isPending}
              className="w-full h-12 px-4 rounded-xl bg-foreground text-background font-medium text-sm flex items-center justify-center gap-3 transition-all hover:bg-ink-soft active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-60 disabled:pointer-events-none cursor-pointer"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Conectando con Google...</span>
                </>
              ) : (
                <>
                  <GoogleIcon />
                  <span className="truncate">
                    Continuar como {firstName ?? lastAccount.email}
                  </span>
                </>
              )}
            </button>
          </form>

          <form action={formAction}>
            <button
              type="submit"
              disabled={isPending}
              className="w-full h-10 px-4 rounded-xl bg-transparent border border-border text-muted font-medium text-xs flex items-center justify-center transition-colors hover:bg-pill/70 hover:text-foreground disabled:opacity-60 disabled:pointer-events-none cursor-pointer"
            >
              Usar otra cuenta de Google
            </button>
          </form>
        </>
      ) : (
        <form action={formAction}>
          <button
            type="submit"
            disabled={isPending}
            className="w-full h-12 px-4 rounded-xl bg-foreground text-background font-medium text-sm flex items-center justify-center gap-3 transition-all hover:bg-ink-soft active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-60 disabled:pointer-events-none cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Conectando con Google...</span>
              </>
            ) : (
              <>
                <GoogleIcon />
                <span>Continuar con Google</span>
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
