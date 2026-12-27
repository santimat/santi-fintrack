import type { Metadata } from "next";
import Link from "next/link";
import { Bell, ChevronRight, Settings, ShieldAlert } from "lucide-react";

export const metadata: Metadata = {
  title: "Configuraciones",
};

export default function ConfiguracionesPage() {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Settings className="h-5 w-5 text-muted" />
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Configuraciones
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href="/budgets"
          className="group rounded-2xl bg-surface border border-border p-6 hover:border-foreground/30 transition-all"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-warning-soft text-warning shrink-0">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Límites de gasto por budget
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Configurá el límite mensual o total y el porcentaje de alerta
                  (70%, 80% o 90%) directamente al crear o editar cada budget.
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                  <span>Ir a Budgets</span>
                  <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          </div>
        </Link>

        <section className="rounded-2xl bg-surface border border-border p-6">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-pill text-foreground shrink-0">
              <Bell className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Recordatorios
              </h2>
              <p className="mt-1 text-sm text-muted">
                Próximamente vas a poder configurar recordatorios periódicos
                para registrar ingresos, vencimientos y revisar tus budgets.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
