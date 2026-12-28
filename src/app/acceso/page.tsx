import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { AppLogo } from "@/components/AppLogo";
import { GoogleLoginForm } from "@/app/acceso/GoogleLoginForm";
import {
  LAST_ACCOUNT_COOKIE,
  parseLastAccount,
} from "@/lib/auth/last-account";

export const metadata: Metadata = {
  title: "Acceso",
};

function LoginFormFallback() {
  return (
    <div
      className="h-12 w-full rounded-xl bg-pill animate-pulse"
      aria-hidden="true"
    />
  );
}

async function LoginSection() {
  const cookieStore = await cookies();
  const lastAccount = parseLastAccount(
    cookieStore.get(LAST_ACCOUNT_COOKIE)?.value
  );

  return <GoogleLoginForm lastAccount={lastAccount} />;
}

export default function AccesoPage() {
  return (
    <div className="pwa-app-shell flex flex-col items-center justify-center bg-background text-foreground px-4 pt-[calc(var(--pwa-top-inset)+2.5rem)] pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
      <div className="w-full max-w-sm rounded-3xl bg-surface border border-border p-7 sm:p-8 shadow-[0_14px_40px_rgba(0,0,0,0.06)]">
        <div className="flex flex-col items-center text-center">
          <AppLogo size="lg" />
          <h1 className="mt-6 text-xl font-bold tracking-tight text-foreground">
            Iniciar sesión
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Ingresá con tu cuenta de Google para gestionar tus ingresos,
            reservas y gastos.
          </p>
        </div>

        <div className="mt-7">
          <Suspense fallback={<LoginFormFallback />}>
            <LoginSection />
          </Suspense>
        </div>

        <div className="mt-6 pt-5 border-t border-border/70 flex items-center justify-center gap-2 text-xs text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-income shrink-0" />
          <span>Sesión persistente con cookies seguras</span>
        </div>
      </div>
    </div>
  );
}
