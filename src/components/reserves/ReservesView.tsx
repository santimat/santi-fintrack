"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  DollarSign,
  PieChart,
  Plus,
  Search,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  useHeaderAction,
  useHeaderBack,
} from "@/components/HeaderActionContext";
import { PageHeader } from "@/components/PageHeader";
import { WalletIcon } from "@/components/WalletIcon";
import { ReserveActionModal } from "@/components/reserves/ReserveActionModal";
import { ReserveFormModal } from "@/components/reserves/ReserveFormModal";
import { GlassButton, SegmentedControl } from "@/components/ui";
import { MobilePopover } from "@/components/ui/MobilePopover";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { DolarBlueQuote } from "@/lib/dolar";
import {
  formatCurrency,
  formatUsd,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import { summarizeTransactionsByCategory } from "@/lib/transactions";
import {
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet as WalletEntity,
} from "@/lib/wallets";

type ReserveFilterKey = "all" | "goal" | "limit" | "multi";

interface ReservesViewProps {
  wallets: WalletEntity[];
  reserves: Reserve[];
  transactions: Transaction[];
  currentMonthKey: string;
  dolarBlue: DolarBlueQuote | null;
}

function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const formatted = new Intl.DateTimeFormat("es-AR", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month, 1));
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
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
  const [quickReserveOpen, setQuickReserveOpen] = useState(false);
  const [quickReserveKey, setQuickReserveKey] = useState(0);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ReserveFilterKey>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 300);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const existingExpenseCategories = useMemo(
    () =>
      summarizeTransactionsByCategory(transactions, "expense").categories.map(
        (c) => c.category
      ),
    [transactions]
  );

  const alertedReserves = useMemo(
    () =>
      ledger.reserves.filter(
        (r) => r.limitStatus === "exceeded" || r.limitStatus === "warning"
      ),
    [ledger.reserves]
  );

  const completedThisMonthCount = useMemo(
    () =>
      ledger.reserves.filter(
        (r) =>
          Boolean(r.monthly_amount) &&
          r.monthlyProgress !== null &&
          r.monthlyProgress >= 100
      ).length,
    [ledger.reserves]
  );

  const filterCounts = useMemo(
    () => ({
      all: ledger.reserves.length,
      goal: ledger.reserves.filter((r) => Boolean(r.goal_amount)).length,
      limit: ledger.reserves.filter((r) => Boolean(r.spending_limit)).length,
      multi: ledger.reserves.filter(
        (r) =>
          r.totalUsd > 0 ||
          r.goal_currency === "USD" ||
          r.monthly_currency === "USD"
      ).length,
    }),
    [ledger.reserves]
  );

  const filteredReserves = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    return ledger.reserves.filter((r) => {
      if (activeFilter === "goal" && !r.goal_amount) return false;
      if (activeFilter === "limit" && !r.spending_limit) return false;
      if (
        activeFilter === "multi" &&
        !(
          r.totalUsd > 0 ||
          r.goal_currency === "USD" ||
          r.monthly_currency === "USD"
        )
      ) {
        return false;
      }
      if (!q) return true;
      const inName = r.name.toLowerCase().includes(q);
      const inNote = r.note?.toLowerCase().includes(q) ?? false;
      const inWallets = r.positions.some((p) =>
        p.walletName.toLowerCase().includes(q)
      );
      return inName || inNote || inWallets;
    });
  }, [ledger.reserves, activeFilter, debouncedSearchQuery]);

  const totalEquivUsd =
    dolarBlue && dolarBlue.venta > 0
      ? ledger.totalReservedUsd + ledger.totalReservedArs / dolarBlue.venta
      : null;
  const totalEquivArs =
    dolarBlue && dolarBlue.compra > 0
      ? ledger.totalReservedArs + ledger.totalReservedUsd * dolarBlue.compra
      : null;

  const monthLabel = formatMonthLabel(currentMonthKey);

  useEffect(() => {
    if (!fabMenuOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setFabMenuOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fabMenuOpen]);

  function openNewReserve() {
    setFabMenuOpen(false);
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  function openQuickReserve() {
    setFabMenuOpen(false);
    if (ledger.reserves.length === 0) {
      openNewReserve();
      return;
    }
    setQuickReserveKey((k) => k + 1);
    setQuickReserveOpen(true);
  }

  function handleHeaderPlusClick() {
    if (typeof window !== "undefined" && window.innerWidth < 960) {
      setFabMenuOpen((prev) => !prev);
      return;
    }
    openNewReserve();
  }

  useHeaderBack({ href: "/", label: "Inicio" });
  useHeaderAction({
    label: "Nueva reserva",
    onClick: handleHeaderPlusClick,
  });

  const summarySubtitle = `${ledger.reserves.length} ${
    ledger.reserves.length === 1 ? "reserva activa" : "reservas activas"
  } alojadas dentro de tus billeteras${monthLabel ? ` · ${monthLabel}` : ""}`;

  return (
    <div className="space-y-5">
      {/* Header (solo desktop; en mobile arranca directo con el resumen y el + abre el menú) */}
      <div className="hidden min-[960px]:block">
        <PageHeader
          title="Tus reservas"
          description={summarySubtitle}
          action={
            ledger.reserves.length > 0 ? (
              <GlassButton
                tone="glass"
                size="md"
                onClick={openQuickReserve}
                icon={<ArrowDownLeft className="h-4 w-4 text-income" />}
                label="Apartar dinero"
              />
            ) : undefined
          }
        />
      </div>

      {/* Consolidated Summary Glass Panel */}
      <section
        aria-label="Resumen de reservas"
        className="glass-panel rounded-[var(--radius-xl)] overflow-hidden"
      >
        <div className="grid grid-cols-1 sm:grid-cols-[1.25fr_1fr_1fr]">
          {/* Reservado ARS (Hero full-width en mobile) */}
          <div className="p-4 sm:px-[22px] sm:py-[18px] border-b sm:border-b-0 sm:border-r border-[var(--glass-divider)] flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Reservado ARS
              </span>
              <span className="inline-flex h-[26px] w-[26px] sm:h-[30px] sm:w-[30px] shrink-0 items-center justify-center rounded-[8px] sm:rounded-[10px] bg-income-soft text-income">
                <Wallet className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 sm:my-2.5 font-mono text-[28px] sm:text-[32px] font-bold tracking-[-0.04em] leading-[1.05] tabular-nums text-foreground">
              {formatCurrency(ledger.totalReservedArs)}
            </p>
            <p className="mt-1 sm:mt-0 text-[11px] sm:text-[12px] text-muted tabular-nums">
              Libre en billeteras:{" "}
              <strong
                className={`font-mono font-bold ${
                  ledger.totalAvailableArs < 0
                    ? "text-brand-red"
                    : "text-income"
                }`}
              >
                {formatCurrency(ledger.totalAvailableArs)}
              </strong>
            </p>
          </div>

          {/* Reservado USD */}
          <div className="px-4 py-3 sm:px-[22px] sm:py-[18px] border-b sm:border-b-0 sm:border-r border-[var(--glass-divider)] flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 min-w-0">
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <div className="min-w-0">
                <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Reservado USD
                </span>
                <p className="sm:hidden mt-0.5 text-[11px] text-muted tabular-nums truncate">
                  Libre:{" "}
                  <strong className="font-mono font-semibold text-foreground">
                    {formatUsd(ledger.totalAvailableUsd)}
                  </strong>
                </p>
              </div>
              <span className="hidden sm:inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[10px] bg-warning-soft text-warning">
                <DollarSign className="h-4 w-4" />
              </span>
            </div>
            <p className="sm:my-2.5 font-mono text-[18px] sm:text-[28px] font-bold tracking-[-0.03em] sm:tracking-[-0.035em] leading-[1.05] tabular-nums text-income text-right sm:text-left whitespace-nowrap sm:truncate shrink-0 sm:shrink">
              {formatUsd(ledger.totalReservedUsd)}
            </p>
            <p className="hidden sm:block text-[12px] text-muted tabular-nums">
              Libre:{" "}
              <strong className="font-mono font-semibold text-foreground">
                {formatUsd(ledger.totalAvailableUsd)}
              </strong>
            </p>
          </div>

          {/* Aporte mensual */}
          <div className="px-4 py-3 sm:px-[22px] sm:py-[18px] flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 min-w-0">
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <div className="min-w-0">
                <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Aporte mensual
                </span>
                <p className="sm:hidden mt-0.5 text-[11px] text-muted truncate">
                  {ledger.totalMonthlyReserveArs > 0 &&
                  ledger.totalMonthlyReserveUsd > 0
                    ? `+ ${formatUsd(ledger.totalMonthlyReserveUsd)} / mes`
                    : completedThisMonthCount > 0
                      ? `${ledger.reserves.length} reservas · ${completedThisMonthCount} al 100%`
                      : `${ledger.reserves.length} ${
                          ledger.reserves.length === 1
                            ? "reserva activa"
                            : "reservas activas"
                        }`}
                </p>
              </div>
              <span className="hidden sm:inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[10px] bg-pill text-foreground">
                <CalendarClock className="h-4 w-4" />
              </span>
            </div>
            <p className="sm:my-2.5 font-mono text-[18px] sm:text-[28px] font-bold tracking-[-0.03em] sm:tracking-[-0.035em] leading-[1.05] tabular-nums text-foreground text-right sm:text-left whitespace-nowrap sm:truncate shrink-0 sm:shrink">
              {ledger.totalMonthlyReserveArs > 0
                ? formatCurrency(ledger.totalMonthlyReserveArs)
                : ledger.totalMonthlyReserveUsd > 0
                  ? formatUsd(ledger.totalMonthlyReserveUsd)
                  : formatCurrency(0)}
            </p>
            <p className="hidden sm:block text-[12px] text-muted">
              {ledger.totalMonthlyReserveArs > 0 &&
              ledger.totalMonthlyReserveUsd > 0
                ? `+ ${formatUsd(ledger.totalMonthlyReserveUsd)} / mes`
                : completedThisMonthCount > 0
                  ? `${ledger.reserves.length} reservas · ${completedThisMonthCount} al 100%`
                  : `${ledger.reserves.length} ${
                      ledger.reserves.length === 1
                        ? "reserva activa"
                        : "reservas activas"
                    }`}
            </p>
          </div>
        </div>

        {dolarBlue && totalEquivUsd !== null && totalEquivArs !== null ? (
          <div className="px-4 sm:px-[22px] py-2 sm:py-2.5 border-t border-[var(--glass-divider)] bg-background/45 flex flex-wrap items-center justify-between gap-2 text-[10.5px] sm:text-[12px] text-muted">
            <span>
              Blue hoy:{" "}
              <strong className="font-mono font-bold text-foreground tabular-nums">
                {formatCurrency(dolarBlue.venta)}
              </strong>
            </span>
            <span className="tabular-nums">
              Total reservas ≈{" "}
              <strong className="font-mono font-bold text-income">
                {formatUsd(Math.round(totalEquivUsd * 100) / 100)}
              </strong>{" "}
              <span className="hidden sm:inline font-mono">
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
                className={`flex items-center justify-between gap-3 rounded-[18px] border px-4 py-3 text-[12px] sm:text-[13px] transition-all hover:-translate-y-px no-underline ${
                  isExceeded
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red shadow-[0_2px_8px_rgba(168,35,35,0.08)]"
                    : "bg-warning-soft border-warning/28 text-warning shadow-[0_2px_8px_rgba(184,110,20,0.07)]"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    <strong className="font-bold">{r.name}</strong>:{" "}
                    {isExceeded
                      ? `límite ${periodText} alcanzado`
                      : `cerca del límite ${periodText}`}{" "}
                    (
                    <span className="font-mono font-bold tabular-nums">
                      {pct}%
                    </span>
                    <span className="hidden sm:inline font-mono tabular-nums">
                      {" "}
                      · {formatCurrency(r.limitSpentArs)} /{" "}
                      {formatCurrency(r.spending_limit ?? 0)}
                    </span>
                    )
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            );
          })}
        </section>
      ) : null}

      {/* Filter & Search Bar */}
      {ledger.reserves.length > 0 ? (
        <section
          aria-label="Filtros de reservas"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-0.5"
        >
          <div className="max-w-full py-0.5">
            <SegmentedControl
              ariaLabel="Filtrar reservas"
              value={activeFilter}
              onChange={setActiveFilter}
              className="whitespace-nowrap"
              options={[
                {
                  value: "all",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <span>Todas</span>
                      <span className="font-mono text-[11px] opacity-70 tabular-nums">
                        {filterCounts.all}
                      </span>
                    </span>
                  ),
                },
                {
                  value: "goal",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <span>Con meta</span>
                      <span className="font-mono text-[11px] opacity-70 tabular-nums">
                        {filterCounts.goal}
                      </span>
                    </span>
                  ),
                },
                {
                  value: "limit",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <span>Con límite</span>
                      <span className="font-mono text-[11px] opacity-70 tabular-nums">
                        {filterCounts.limit}
                      </span>
                    </span>
                  ),
                },
                {
                  value: "multi",
                  label: "Multi-moneda",
                },
              ]}
            />
          </div>

          <div className="relative shrink-0 w-full sm:w-[208px]">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10 h-3.5 w-3.5 text-muted"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar reserva..."
              aria-label="Buscar reserva"
              className="w-full h-9 pl-8 pr-8 rounded-full border border-glass-border bg-glass-strong backdrop-blur-[16px] text-[12px] font-medium text-foreground placeholder:text-muted shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Lista de Reservas */}
      <section aria-label="Tus reservas" className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="text-[15px] font-bold text-foreground">
            Tus reservas
          </h2>
          {ledger.reserves.length > 0 ? (
            <span className="hidden sm:inline text-[12px] text-muted">
              Tocá una reserva para apartar, liberar o gastar
            </span>
          ) : null}
        </div>

        {ledger.reserves.length === 0 ? (
          <div className="glass-panel rounded-[var(--radius-xl)] p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pill text-foreground">
              <PieChart className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-foreground">
              Todavía no tenés reservas creadas
            </h3>
            <p className="mt-1.5 mx-auto max-w-sm text-[13px] text-muted">
              Creá una reserva (por ejemplo &ldquo;Vacaciones&rdquo; o
              &ldquo;Macbook&rdquo;) para apartar plata desde cualquiera de tus
              billeteras.
            </p>
            <GlassButton
              tone="primary"
              size="md"
              onClick={openNewReserve}
              icon={<Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />}
              label="Crear primera reserva"
              className="mt-5"
            />
          </div>
        ) : filteredReserves.length === 0 ? (
          <div className="glass-panel rounded-[var(--radius-lg)] p-6 text-center space-y-2.5">
            <p className="text-[13px] text-muted">
              No hay reservas que coincidan con el filtro actual.
            </p>
            <GlassButton
              tone="glass"
              size="sm"
              label="Ver todas"
              onClick={() => {
                setActiveFilter("all");
                setSearchQuery("");
              }}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 items-stretch">
            {filteredReserves.map((reserve) => {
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

              const badgeColorStyle =
                !hasLimitAlert && !monthDone ? { color: reserve.color } : undefined;
              const badgeClass = hasLimitAlert
                ? reserve.limitStatus === "exceeded"
                  ? "text-brand-red"
                  : "text-warning"
                : monthDone
                  ? "text-income"
                  : "";

              const stripColor = hasLimitAlert
                ? reserve.limitStatus === "exceeded"
                  ? "var(--brand-red)"
                  : "var(--warning)"
                : reserve.color;

              return (
                <Link
                  key={reserve.id}
                  href={`/reservas/${reserve.id}`}
                  prefetch={true}
                  className={`group rounded-[var(--radius-lg)] bg-glass backdrop-blur-[24px] backdrop-saturate-[160%] border overflow-hidden flex flex-col no-underline transition-[transform,translate,scale,box-shadow,background-color] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-glass-strong shadow-[var(--glass-shadow-md),0_0_0_1px_var(--glass-ring),inset_0_1.5px_0_var(--glass-inset)] hover:shadow-[var(--glass-shadow-lg),0_0_0_1px_var(--glass-ring-hover),inset_0_1.5px_0_var(--glass-inset-strong)] ${
                    hasLimitAlert
                      ? reserve.limitStatus === "exceeded"
                        ? "border-brand-red/35"
                        : "border-warning/38"
                      : "border-glass-border"
                  }`}
                >
                  <div
                    className="h-1 w-full"
                    style={{ backgroundColor: stripColor }}
                    aria-hidden="true"
                  />

                  <div className="p-4 sm:p-[18px] sm:pb-4 flex-1 flex flex-col justify-between gap-3 sm:gap-3.5">
                    {/* Card Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 sm:gap-[9px] min-w-0">
                        <span
                          className="h-2.5 w-2.5 sm:h-[11px] sm:w-[11px] rounded-full shrink-0"
                          style={{ backgroundColor: reserve.color }}
                        />
                        <h3 className="text-[14px] sm:text-[15px] font-bold text-foreground truncate">
                          {reserve.name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {hasLimitAlert ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-bold ${
                              reserve.limitStatus === "exceeded"
                                ? "bg-brand-red-soft text-brand-red"
                                : "bg-warning-soft text-warning"
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            <span>
                              <span className="hidden sm:inline">Alerta </span>
                              {Math.round(reserve.limitProgress ?? 0)}%
                            </span>
                          </span>
                        ) : monthDone ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-income-soft text-income text-[10.5px] sm:text-[11px] font-bold whitespace-nowrap">
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            <span className="sm:hidden">Aporte cumplido</span>
                            <span className="hidden sm:inline">
                              Aporte mensual cumplido
                            </span>
                          </span>
                        ) : null}
                        <ChevronRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                      </div>
                    </div>

                    {/* Saldo real acumulado (ARS + USD) + wallet chips */}
                    <div>
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <p className="font-mono text-[20px] sm:text-[24px] font-bold tracking-[-0.03em] tabular-nums text-foreground">
                          {reserve.totalArs > 0 || reserve.totalUsd === 0
                            ? formatCurrency(reserve.totalArs)
                            : formatUsd(reserve.totalUsd)}
                        </p>
                        {reserve.totalArs > 0 && reserve.totalUsd > 0 ? (
                          <p className="font-mono text-[12px] sm:text-[14px] font-bold text-income tabular-nums">
                            + {formatUsd(reserve.totalUsd)}
                          </p>
                        ) : null}
                      </div>

                      {reserve.positions.length > 0 ? (
                        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                          {reserve.positions.map((pos) => {
                            const walletColor =
                              ledger.walletsById.get(pos.walletId)?.color ??
                              "#5C534E";
                            return (
                              <span
                                key={pos.walletId}
                                className="inline-flex items-center gap-1.5 py-0.5 pl-1 pr-2 rounded-full bg-glass-strong border border-border/85 text-[11px] font-semibold text-foreground"
                              >
                                <span
                                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[#FFFBF7] shrink-0 overflow-hidden"
                                  style={{ backgroundColor: walletColor }}
                                >
                                  <WalletIcon
                                    kind={pos.walletKind}
                                    name={pos.walletName}
                                    className="h-2.5 w-2.5"
                                  />
                                </span>
                                <span className="truncate max-w-[130px]">
                                  {pos.walletName}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="mt-1.5 text-[11px] text-muted">
                          Sin fondos apartados aún
                        </p>
                      )}
                    </div>

                    {/* Progress section */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] sm:text-[11.5px] tabular-nums">
                        <span className="text-muted truncate">
                          {hasLimitAlert && reserve.spending_limit ? (
                            <>
                              Límite{" "}
                              {reserve.spending_limit_period === "monthly"
                                ? "mensual"
                                : "total"}
                              :{" "}
                              <strong className="font-mono text-foreground">
                                {formatCurrency(reserve.limitSpentArs)} /{" "}
                                {formatCurrency(reserve.spending_limit)}
                              </strong>
                            </>
                          ) : reserve.goal_amount ? (
                            <>
                              Meta:{" "}
                              <strong className="font-mono text-foreground">
                                {reserve.goal_currency === "USD"
                                  ? formatUsd(reserve.goal_amount)
                                  : formatCurrency(reserve.goal_amount)}
                              </strong>
                              {reserve.monthly_amount ? (
                                <span className="hidden sm:inline">
                                  {" "}
                                  · Aporte mensual:{" "}
                                  {reserve.monthly_currency === "USD"
                                    ? formatUsd(reserve.monthly_amount)
                                    : formatCurrency(reserve.monthly_amount)}
                                  /mes
                                </span>
                              ) : null}
                            </>
                          ) : reserve.monthly_amount ? (
                            <>
                              Aporte mensual:{" "}
                              <strong className="font-mono text-foreground">
                                {reserve.monthly_currency === "USD"
                                  ? formatUsd(reserve.monthly_amount)
                                  : formatCurrency(reserve.monthly_amount)}
                                /mes
                              </strong>
                            </>
                          ) : (
                            `${reserve.transactionsCount} ${
                              reserve.transactionsCount === 1
                                ? "transacción"
                                : "transacciones"
                            }`
                          )}
                        </span>
                        {badgeText ? (
                          <span
                            className={`font-mono font-bold shrink-0 ${badgeClass}`}
                            style={badgeColorStyle}
                          >
                            {badgeText}
                          </span>
                        ) : null}
                      </div>

                      {barPct !== null ? (
                        <div className="h-[5px] sm:h-[6px] w-full rounded-full bg-pill overflow-hidden">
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

      {/* Calm Contextual Footer Strip (ADR 0001) */}
      <section
        aria-label="Cómo funcionan las reservas"
        className="glass-panel rounded-[var(--radius-lg)] px-4 sm:px-[18px] py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <span className="inline-flex h-9 w-9 rounded-full bg-income-soft text-income items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] sm:text-[13px] font-semibold text-foreground leading-snug">
              Tus reservas viven dentro de tus billeteras (Saldo Total =
              Disponible + Reservado)
            </p>
            <p className="text-[11.5px] sm:text-[12px] text-muted mt-0.5 leading-snug">
              Si eliminás una reserva con saldo, sus fondos regresan
              automáticamente al Saldo Disponible de cada billetera.
            </p>
          </div>
        </div>

        <Link href="/billeteras" className="shrink-0 no-underline">
          <GlassButton
            tone="glass"
            size="sm"
            label="Ver billeteras"
            icon={<ChevronRight className="h-3.5 w-3.5" />}
            className="flex-row-reverse"
          />
        </Link>
      </section>

      <MobilePopover
        open={fabMenuOpen}
        onClose={() => setFabMenuOpen(false)}
        ariaLabel="Acciones de reservas"
        panelClassName="right-4 bottom-[calc(var(--pwa-nav-bottom-offset)+4.25rem)] w-[236px] rounded-[22px] p-2 flex flex-col gap-1"
      >
        <button
          type="button"
          role="menuitem"
          onClick={openNewReserve}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[15px] text-left text-foreground hover:bg-pill/65 active:scale-[0.99] transition-all cursor-pointer"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-pill text-foreground">
            <Plus className="h-4 w-4" strokeWidth={2.3} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13.5px] font-semibold leading-snug">
              Nueva reserva
            </span>
            <span className="block text-[11px] text-muted leading-tight">
              Crear un bolsillo nuevo
            </span>
          </span>
        </button>

        {ledger.reserves.length > 0 ? (
          <button
            type="button"
            role="menuitem"
            onClick={openQuickReserve}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[15px] text-left text-foreground hover:bg-pill/65 active:scale-[0.99] transition-all cursor-pointer"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-income-soft text-income">
              <ArrowDownLeft className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold leading-snug">
                Reservar dinero
              </span>
              <span className="block text-[11px] text-muted leading-tight">
                Apartar desde tus billeteras
              </span>
            </span>
          </button>
        ) : null}
      </MobilePopover>

      <ReserveFormModal
        key={modalKey}
        open={modalOpen}
        wallets={ledger.wallets}
        onClose={() => setModalOpen(false)}
      />

      {ledger.reserves.length > 0 ? (
        <ReserveActionModal
          key={`quick-reserve-${quickReserveKey}`}
          open={quickReserveOpen}
          mode="reserve"
          reserve={ledger.reserves[0]}
          reserves={ledger.reserves}
          wallets={ledger.wallets}
          positionsByKey={ledger.positionsByKey}
          existingExpenseCategories={existingExpenseCategories}
          defaultDate={getTodayArgentinaIsoDate()}
          dolarBlue={dolarBlue}
          onClose={() => setQuickReserveOpen(false)}
        />
      ) : null}
    </div>
  );
}
