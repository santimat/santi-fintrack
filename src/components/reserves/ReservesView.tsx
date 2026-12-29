"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  DollarSign,
  PieChart,
  Plus,
  Wallet,
} from "lucide-react";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { ReserveFormModal } from "@/components/reserves/ReserveFormModal";
import type { DolarBlueQuote } from "@/lib/dolar";
import { formatCurrency, formatUsd } from "@/lib/format";
import {
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet as WalletEntity,
} from "@/lib/wallets";

interface ReservesViewProps {
  wallets: WalletEntity[];
  reserves: Reserve[];
  transactions: Transaction[];
  currentMonthKey: string;
  dolarBlue: DolarBlueQuote | null;
}

export function ReservesView({
  wallets,
  reserves,
  transactions,
  currentMonthKey,
  dolarBlue,
}: ReservesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKey, setModalKey] = useState(0);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const alertedReserves = useMemo(
    () =>
      ledger.reserves.filter(
        (r) => r.limitStatus === "exceeded" || r.limitStatus === "warning"
      ),
    [ledger.reserves]
  );

  const totalEquivUsd =
    dolarBlue && dolarBlue.venta > 0
      ? ledger.totalReservedUsd + ledger.totalReservedArs / dolarBlue.venta
      : null;
  const totalEquivArs =
    dolarBlue && dolarBlue.compra > 0
      ? ledger.totalReservedArs + ledger.totalReservedUsd * dolarBlue.compra
      : null;

  function openNewReserve() {
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  useHeaderAction({
    label: "Nueva reserva",
    onClick: openNewReserve,
  });

  return (
    <div className="space-y-6">
      {/* Card resumen superior */}
      <section
        aria-label="Resumen de reservas"
        className="rounded-2xl bg-surface border border-border overflow-hidden"
      >
        <div className="grid grid-cols-2 sm:grid-cols-3">
          {/* Reservado ARS (Hero full-width en mobile) */}
          <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 border-b sm:border-b-0 sm:border-r border-border/80 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-muted">
                Reservado ARS
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-income-soft text-income">
                <Wallet className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl md:text-3xl font-bold tracking-tight tabular-nums leading-tight text-foreground">
              {formatCurrency(ledger.totalReservedArs)}
            </p>
            <p className="mt-1.5 text-[11px] sm:text-xs text-muted tabular-nums">
              Libre en billeteras:{" "}
              <span
                className={
                  ledger.totalAvailableArs < 0
                    ? "text-brand-red font-medium"
                    : "text-income font-medium"
                }
              >
                {formatCurrency(ledger.totalAvailableArs)}
              </span>
            </p>
          </div>

          {/* Reservado USD */}
          <div className="p-3.5 sm:p-5 border-r border-border/80 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-muted">
                Reservado USD
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-warning-soft text-warning">
                <DollarSign className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums leading-tight text-income">
              {formatUsd(ledger.totalReservedUsd)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-muted tabular-nums">
              Libre: {formatUsd(ledger.totalAvailableUsd)}
            </p>
          </div>

          {/* Plan mensual */}
          <div className="p-3.5 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-muted">
                Plan mensual
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-pill text-foreground">
                <CalendarClock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums leading-tight text-foreground">
              {ledger.totalMonthlyReserveArs > 0
                ? formatCurrency(ledger.totalMonthlyReserveArs)
                : ledger.totalMonthlyReserveUsd > 0
                  ? formatUsd(ledger.totalMonthlyReserveUsd)
                  : formatCurrency(0)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-muted">
              {ledger.totalMonthlyReserveArs > 0 && ledger.totalMonthlyReserveUsd > 0
                ? `+ ${formatUsd(ledger.totalMonthlyReserveUsd)} / mes`
                : `${ledger.reserves.length} ${ledger.reserves.length === 1 ? "reserva" : "reservas"}`}
            </p>
          </div>
        </div>

        {dolarBlue && totalEquivUsd !== null && totalEquivArs !== null ? (
          <div className="px-4 sm:px-5 py-2.5 border-t border-border/80 bg-background/50 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className="text-muted">
              Blue hoy:{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {formatCurrency(dolarBlue.venta)}
              </span>
            </span>
            <span className="text-muted tabular-nums">
              Total reservas ≈{" "}
              <span className="font-semibold text-income">
                {formatUsd(Math.round(totalEquivUsd * 100) / 100)}
              </span>{" "}
              <span className="hidden sm:inline">
                ({formatCurrency(Math.round(totalEquivArs))})
              </span>
            </span>
          </div>
        ) : null}
      </section>

      {/* Alertas de límite de gasto */}
      {alertedReserves.length > 0 ? (
        <section aria-label="Alertas de límite de gasto" className="space-y-2">
          {alertedReserves.map((r) => {
            const isExceeded = r.limitStatus === "exceeded";
            const pct = Math.round(r.limitProgress ?? 0);
            const periodText =
              r.spending_limit_period === "monthly" ? "mensual" : "total";
            return (
              <Link
                key={`alert-${r.id}`}
                href={`/reservas/${r.id}`}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm transition-opacity hover:opacity-90 ${
                  isExceeded
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                    : "bg-warning-soft border-warning/25 text-warning"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    <span className="font-semibold">{r.name}</span>:{" "}
                    {isExceeded
                      ? `límite ${periodText} alcanzado (${pct}% · ${formatCurrency(r.limitSpentArs)} / ${formatCurrency(r.spending_limit ?? 0)})`
                      : `cerca del límite ${periodText} (${pct}% · ${formatCurrency(r.limitSpentArs)} / ${formatCurrency(r.spending_limit ?? 0)})`}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            );
          })}
        </section>
      ) : null}

      {/* Lista de Reservas */}
      <section aria-label="Tus reservas" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Tus reservas
          </h2>
          {ledger.reserves.length > 0 ? (
            <span className="text-xs text-muted">
              Tocá una reserva para apartar, liberar o gastar
            </span>
          ) : null}
        </div>

        {ledger.reserves.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pill text-foreground">
              <PieChart className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              Todavía no tenés reservas creadas
            </h3>
            <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
              Creá una reserva (por ejemplo &ldquo;Vacaciones&rdquo; o
              &ldquo;Macbook&rdquo;) para apartar plata desde cualquiera de tus
              billeteras.
            </p>
            <button
              type="button"
              onClick={openNewReserve}
              className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
              <span>Crear primera reserva</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ledger.reserves.map((reserve) => {
              const monthDone =
                Boolean(reserve.monthly_amount) &&
                reserve.monthlyProgress !== null &&
                reserve.monthlyProgress >= 100;

              const hasLimitAlert =
                reserve.limitStatus === "exceeded" ||
                reserve.limitStatus === "warning";

              const barPct = hasLimitAlert
                ? reserve.limitProgress
                : reserve.goal_amount && reserve.goalProgress !== null
                  ? reserve.goalProgress
                  : reserve.spending_limit && reserve.limitProgress !== null
                    ? reserve.limitProgress
                    : reserve.monthly_amount && reserve.monthlyProgress !== null
                      ? reserve.monthlyProgress
                      : null;

              const barColor = hasLimitAlert
                ? reserve.limitStatus === "exceeded"
                  ? "var(--brand-red)"
                  : "var(--warning)"
                : reserve.color;

              const badgeText = hasLimitAlert
                ? `Límite ${Math.round(reserve.limitProgress ?? 0)}%`
                : reserve.goal_amount && reserve.goalProgress !== null
                  ? `Meta ${Math.round(reserve.goalProgress)}%`
                  : reserve.monthly_amount && reserve.monthlyProgress !== null
                    ? `Mes ${Math.round(reserve.monthlyProgress)}%`
                    : null;

              const badgeClass = hasLimitAlert
                ? reserve.limitStatus === "exceeded"
                  ? "text-brand-red"
                  : "text-warning"
                : monthDone
                  ? "text-income"
                  : "text-muted";

              const walletNames = reserve.positions.map((p) => p.walletName);

              return (
                <Link
                  key={reserve.id}
                  href={`/reservas/${reserve.id}`}
                  prefetch={true}
                  className="group rounded-2xl bg-surface border border-border overflow-hidden hover:border-foreground/30 transition-all cursor-pointer flex flex-col"
                >
                  <div
                    className="h-1 w-full"
                    style={{ backgroundColor: reserve.color }}
                    aria-hidden="true"
                  />

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: reserve.color }}
                        />
                        <h3 className="text-sm font-semibold text-foreground truncate">
                          {reserve.name}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {monthDone ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-income" />
                        ) : null}
                        <ChevronRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                      </div>
                    </div>

                    {/* Saldo real acumulado (ARS + USD) */}
                    <div>
                      <p className="text-xl font-bold tracking-tight tabular-nums text-foreground truncate">
                        {reserve.totalArs > 0 || reserve.totalUsd === 0
                          ? formatCurrency(reserve.totalArs)
                          : formatUsd(reserve.totalUsd)}
                      </p>
                      {reserve.totalArs > 0 && reserve.totalUsd > 0 ? (
                        <p className="text-xs font-semibold text-income tabular-nums mt-0.5">
                          + {formatUsd(reserve.totalUsd)}
                        </p>
                      ) : null}

                      {walletNames.length > 0 ? (
                        <p className="mt-1 text-[11px] text-muted truncate">
                          En: {walletNames.join(" · ")}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-muted">
                          Sin fondos apartados aún
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                        <span className="text-muted truncate">
                          {reserve.monthly_amount
                            ? `Plan: ${
                                reserve.monthly_currency === "USD"
                                  ? formatUsd(reserve.monthly_amount)
                                  : formatCurrency(reserve.monthly_amount)
                              }/mes`
                            : reserve.goal_amount
                              ? `Meta: ${
                                  reserve.goal_currency === "USD"
                                    ? formatUsd(reserve.goal_amount)
                                    : formatCurrency(reserve.goal_amount)
                                }`
                              : `${reserve.transactionsCount} ${
                                  reserve.transactionsCount === 1
                                    ? "transacción"
                                    : "transacciones"
                                }`}
                        </span>
                        {badgeText ? (
                          <span className={`font-semibold shrink-0 ${badgeClass}`}>
                            {badgeText}
                          </span>
                        ) : null}
                      </div>

                      {barPct !== null ? (
                        <div className="h-1.5 w-full rounded-full bg-pill overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.min(100, Math.max(barPct, 3))}%`,
                              backgroundColor: barColor,
                            }}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <ReserveFormModal
        key={modalKey}
        open={modalOpen}
        wallets={ledger.wallets}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
