"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ArrowUpDown,
  ChevronDown,
  PieChart,
  Plus,
  Search,
  TrendingUp,
  Wallet as WalletLucide,
} from "lucide-react";
import {
  useHeaderAction,
  useHeaderBack,
} from "@/components/HeaderActionContext";
import { WalletIcon } from "@/components/WalletIcon";
import {
  TransactionFormModal,
  type TransactionFormPrefill,
} from "@/components/transactions/TransactionFormModal";
import {
  FilterPill,
  GlassButton,
  StatusStripItem,
  WalletCard,
} from "@/components/ui";
import { ConfirmWalletYieldModal } from "@/components/wallets/ConfirmWalletYieldModal";
import { WalletFormModal } from "@/components/wallets/WalletFormModal";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
} from "@/lib/format";
import {
  getMonthLabel,
  summarizeTransactionsByCategory,
} from "@/lib/transactions";
import {
  WALLET_KIND_OPTIONS,
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet,
  type WalletKind,
  type WalletYieldDay,
} from "@/lib/wallets";
import {
  collectPendingWalletYieldDays,
  computeWalletMonthlyYield,
  type PendingWalletYieldDay,
  type WalletYieldSummary,
  type YieldProviderRate,
} from "@/lib/yields";

type WalletFilter = "all" | "wallet" | "bank" | "cash" | "yield" | "archived";
type WalletSort = "balance_desc" | "balance_asc" | "name_asc" | "yield_desc";

const SORT_LABELS: Record<WalletSort, string> = {
  balance_desc: "Mayor saldo",
  balance_asc: "Menor saldo",
  name_asc: "Nombre A-Z",
  yield_desc: "Mayor TNA",
};

const KIND_LABELS = new Map<WalletKind, string>(
  WALLET_KIND_OPTIONS.map((opt) => [opt.value, opt.label])
);

interface WalletsViewProps {
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  yieldRates: Record<string, YieldProviderRate>;
  walletYieldDays: WalletYieldDay[];
  currentMonthKey: string;
  todayIso: string;
}

export function WalletsView({
  wallets,
  reserves,
  transactions,
  yieldRates,
  walletYieldDays,
  currentMonthKey,
  todayIso,
}: WalletsViewProps) {
  const [filter, setFilter] = useState<WalletFilter>("all");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [sortBy, setSortBy] = useState<WalletSort>("balance_desc");
  const [sortOpen, setSortOpen] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createKey, setCreateKey] = useState(0);

  const [txOpen, setTxOpen] = useState(false);
  const [txKey, setTxKey] = useState(0);
  const [txPrefill, setTxPrefill] = useState<TransactionFormPrefill>({});
  const [defaultDate, setDefaultDate] = useState(todayIso);

  const [confirmingYieldDay, setConfirmingYieldDay] =
    useState<PendingWalletYieldDay | null>(null);
  const [confirmYieldKey, setConfirmYieldKey] = useState(0);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const yieldByWalletId = useMemo(() => {
    const map = new Map<string, WalletYieldSummary>();
    for (const wallet of ledger.wallets) {
      if (wallet.archived) continue;
      const summary = computeWalletMonthlyYield(
        wallet,
        transactions,
        yieldRates,
        todayIso,
        walletYieldDays,
        reserves
      );
      if (summary) {
        map.set(wallet.id, summary);
      }
    }
    return map;
  }, [ledger.wallets, transactions, yieldRates, todayIso, walletYieldDays, reserves]);

  const pendingYieldDays = useMemo(
    () =>
      collectPendingWalletYieldDays(
        ledger.activeWallets,
        transactions,
        walletYieldDays,
        yieldRates,
        todayIso,
        reserves
      ),
    [ledger.activeWallets, transactions, walletYieldDays, yieldRates, todayIso, reserves]
  );

  const yieldAggregate = useMemo(() => {
    let projectedMonthlyArs = 0;
    let tnaSum = 0;
    let tnaCount = 0;
    let activeYieldWallets = 0;

    for (const wallet of ledger.activeWallets) {
      const summary = yieldByWalletId.get(wallet.id);
      if (!summary) continue;
      activeYieldWallets += 1;
      projectedMonthlyArs += summary.projectedFullMonthArs;
      if (summary.tna !== null) {
        tnaSum += summary.tna;
        tnaCount += 1;
      }
    }

    return {
      projectedMonthlyArs: Math.round(projectedMonthlyArs),
      avgTna: tnaCount > 0 ? tnaSum / tnaCount : 0,
      activeYieldWallets,
    };
  }, [ledger.activeWallets, yieldByWalletId]);

  const existingIncomeTags = useMemo(
    () =>
      summarizeTransactionsByCategory(transactions, "income").categories.map(
        (c) => c.category
      ),
    [transactions]
  );
  const existingExpenseCategories = useMemo(
    () =>
      summarizeTransactionsByCategory(transactions, "expense").categories.map(
        (c) => c.category
      ),
    [transactions]
  );

  const activeWalletsWithReserves = useMemo(
    () =>
      ledger.activeWallets.filter(
        (w) => w.reservedArs > 0.005 || w.reservedUsd > 0.005
      ).length,
    [ledger.activeWallets]
  );

  const hasAnyUsd =
    Math.abs(ledger.totalBalanceUsd) >= 0.01 ||
    ledger.activeWallets.some((w) => w.hasUsdActivity);

  const totalArsForRatio = Math.max(0, ledger.totalAvailableArs) + Math.max(0, ledger.totalReservedArs);
  const freePct =
    totalArsForRatio > 0
      ? Math.round((Math.max(0, ledger.totalAvailableArs) / totalArsForRatio) * 100)
      : 100;
  const reservedPct = totalArsForRatio > 0 ? Math.max(0, 100 - freePct) : 0;

  const filteredWallets = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const base =
      filter === "archived" ? ledger.archivedWallets : ledger.activeWallets;

    const matched = base.filter((w) => {
      if (filter === "wallet" && w.kind !== "wallet") return false;
      if (filter === "bank" && w.kind !== "bank") return false;
      if (filter === "cash" && w.kind !== "cash") return false;
      if (filter === "yield" && !yieldByWalletId.has(w.id)) return false;
      if (q) {
        const hay = `${w.name} ${w.note ?? ""} ${KIND_LABELS.get(w.kind) ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      if (sortBy === "balance_asc") {
        return a.totalArs - b.totalArs || a.totalUsd - b.totalUsd;
      }
      if (sortBy === "name_asc") {
        return a.name.localeCompare(b.name, "es-AR");
      }
      if (sortBy === "yield_desc") {
        const aTna = yieldByWalletId.get(a.id)?.tna ?? -1;
        const bTna = yieldByWalletId.get(b.id)?.tna ?? -1;
        if (bTna !== aTna) return bTna - aTna;
        return b.totalArs - a.totalArs;
      }
      return (
        b.totalArs - a.totalArs ||
        b.totalUsd - a.totalUsd ||
        a.name.localeCompare(b.name, "es-AR")
      );
    });

    return sorted;
  }, [
    filter,
    debouncedSearch,
    sortBy,
    ledger.activeWallets,
    ledger.archivedWallets,
    yieldByWalletId,
  ]);

  function openCreateWallet() {
    setCreateKey((k) => k + 1);
    setCreateOpen(true);
  }

  function openQuickTx(prefill: TransactionFormPrefill) {
    setTxPrefill(prefill);
    setDefaultDate(getTodayIsoDate());
    setTxKey((k) => k + 1);
    setTxOpen(true);
  }

  useHeaderBack({ href: "/", label: "Inicio" });
  useHeaderAction({
    label: "Nueva billetera",
    onClick: openCreateWallet,
  });

  const activeCount = ledger.activeWallets.length;
  const activeCountLabel =
    activeCount === 1 ? "1 cuenta activa" : `${activeCount} cuentas activas`;
  const monthLabel = getMonthLabel(currentMonthKey);

  const nextPendingYield = pendingYieldDays[0] ?? null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Encabezado */}
      <header className="animate-glass-reveal flex items-end justify-between gap-4 px-0.5">
        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-[26px] font-bold tracking-[-0.025em] leading-[1.15] text-foreground truncate">
            Tus billeteras
          </h1>
          <p className="mt-1 text-[11px] sm:text-[13px] text-muted truncate">
            {activeCountLabel}
            <span className="hidden sm:inline">
              {" "}
              · Saldo consolidado y rendimientos · {monthLabel}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <GlassButton
            tone="glass"
            size="md"
            onClick={() =>
              openQuickTx({
                type: "transfer",
                fromWalletId: ledger.activeWallets[0]?.id ?? "",
                toWalletId:
                  ledger.activeWallets[1]?.id ??
                  ledger.activeWallets[0]?.id ??
                  "",
                toReserveId: ledger.reserves[0]?.id ?? "",
              })
            }
            icon={<ArrowLeftRight className="h-[15px] w-[15px]" strokeWidth={2.1} />}
            label="Transferir / Reservar"
            className="hidden sm:inline-flex"
          />
          <GlassButton
            tone="primary"
            size="sm"
            onClick={openCreateWallet}
            icon={<Plus className="h-[13px] w-[13px]" strokeWidth={2.5} />}
            label="Nueva"
            className="sm:hidden"
          />
        </div>
      </header>

      {/* Panel de Resumen Consolidado Liquid Glass */}
      <section
        aria-label="Resumen consolidado"
        className="animate-glass-reveal glass-panel rounded-[var(--radius-xl)] p-3.5 sm:p-3"
      >
        {/* Layout Desktop (>= md): 4 columnas */}
        <div className="hidden md:grid md:grid-cols-[1.45fr_1fr_1fr_1fr] gap-3 items-stretch">
          {/* Saldo Total Hero */}
          <div className="flex flex-col justify-between p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Saldo total
              </span>
              {hasAnyUsd ? (
                <span className="inline-flex items-center px-2.5 py-[3px] rounded-full bg-income-soft text-income font-mono text-[11px] font-bold tabular-nums whitespace-nowrap">
                  + {formatUsd(ledger.totalBalanceUsd)}
                </span>
              ) : null}
            </div>

            <div className="my-3">
              <div className="font-mono text-[32px] lg:text-[34px] font-bold tracking-[-0.04em] leading-[1.05] tabular-nums text-foreground">
                {formatCurrency(ledger.totalBalanceArs)}
              </div>
            </div>

            <div>
              <div className="h-[6px] rounded-full bg-pill overflow-hidden flex gap-0.5">
                <div
                  className="h-full bg-foreground rounded-full transition-all duration-500"
                  style={{ width: `${freePct}%` }}
                />
                {reservedPct > 0 ? (
                  <div
                    className="h-full bg-income rounded-full transition-all duration-500"
                    style={{ width: `${reservedPct}%` }}
                  />
                ) : null}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-muted tabular-nums">
                <span>
                  Libre{" "}
                  <strong className="font-mono text-foreground font-semibold">
                    {freePct}%
                  </strong>
                </span>
                <span>
                  Reservado{" "}
                  <strong className="font-mono text-income font-semibold">
                    {reservedPct}%
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Libre para gastar */}
          <div className="glass-well rounded-[var(--radius-md)] p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                Libre para gastar
              </span>
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pill text-foreground">
                <WalletLucide className="h-3.5 w-3.5" strokeWidth={2.1} />
              </span>
            </div>
            <div className="my-3">
              <div className="font-mono text-[21px] font-bold tracking-[-0.03em] tabular-nums text-foreground">
                {formatCurrency(ledger.totalAvailableArs)}
              </div>
              {hasAnyUsd ? (
                <div className="mt-0.5 font-mono text-[11px] font-semibold text-income tabular-nums">
                  + {formatUsd(ledger.totalAvailableUsd)}
                </div>
              ) : null}
            </div>
            <div className="text-[11px] text-muted">
              Disponible en {activeCount}{" "}
              {activeCount === 1 ? "cuenta" : "cuentas"}
            </div>
          </div>

          {/* Reservado */}
          <div className="glass-well rounded-[var(--radius-md)] p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                Reservado
              </span>
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-income-soft text-income">
                <PieChart className="h-3.5 w-3.5" strokeWidth={2.1} />
              </span>
            </div>
            <div className="my-3">
              <div className="font-mono text-[21px] font-bold tracking-[-0.03em] tabular-nums text-income">
                {formatCurrency(ledger.totalReservedArs)}
              </div>
              {hasAnyUsd ? (
                <div className="mt-0.5 font-mono text-[11px] font-semibold text-income tabular-nums">
                  + {formatUsd(ledger.totalReservedUsd)}
                </div>
              ) : null}
            </div>
            <div className="text-[11px] text-muted">
              En {activeWalletsWithReserves}{" "}
              {activeWalletsWithReserves === 1 ? "billetera" : "billeteras"}
            </div>
          </div>

          {/* Rendimiento / mes */}
          <div className="glass-well rounded-[var(--radius-md)] p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                Rendimiento / mes
              </span>
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-income-soft text-income">
                <TrendingUp className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
            </div>
            <div className="my-3">
              <div className="font-mono text-[21px] font-bold tracking-[-0.03em] tabular-nums text-income">
                {yieldAggregate.activeYieldWallets > 0
                  ? `~${formatCurrency(yieldAggregate.projectedMonthlyArs)}`
                  : "$0"}
              </div>
              <div className="mt-0.5 font-mono text-[11px] font-semibold text-muted tabular-nums">
                {yieldAggregate.avgTna > 0
                  ? `~${yieldAggregate.avgTna.toFixed(1).replace(".", ",")}% TNA prom.`
                  : "Sin TNA configurada"}
              </div>
            </div>
            <div className="text-[11px] text-muted">
              {yieldAggregate.activeYieldWallets}{" "}
              {yieldAggregate.activeYieldWallets === 1
                ? "cuenta remunerada"
                : "cuentas remuneradas"}
            </div>
          </div>
        </div>

        {/* Layout Mobile (< md): compacto igual a Doop J3rToQAC2i */}
        <div className="md:hidden flex flex-col gap-3">
          <div className="px-0.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                Saldo total
              </span>
              {hasAnyUsd ? (
                <span className="px-2.5 py-[3px] rounded-full bg-income-soft text-income font-mono text-[11px] font-bold tabular-nums">
                  + {formatUsd(ledger.totalBalanceUsd)}
                </span>
              ) : null}
            </div>
            <div className="mt-1.5 font-mono text-[30px] font-bold tracking-[-0.04em] leading-[1.05] tabular-nums text-foreground">
              {formatCurrency(ledger.totalBalanceArs)}
            </div>
            <div className="mt-2.5 h-[5px] rounded-full bg-pill overflow-hidden flex gap-0.5">
              <div
                className="h-full bg-foreground rounded-full"
                style={{ width: `${freePct}%` }}
              />
              {reservedPct > 0 ? (
                <div
                  className="h-full bg-income rounded-full"
                  style={{ width: `${reservedPct}%` }}
                />
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="glass-well rounded-[14px] px-3.5 py-2.5 sm:px-3 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-1 min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.05em] text-muted">
                Libre
              </div>
              <div className="text-right sm:text-left shrink-0 sm:shrink min-w-0">
                <div className="font-mono text-[17px] sm:text-[16px] font-bold tracking-[-0.03em] tabular-nums text-foreground whitespace-nowrap sm:truncate">
                  {formatCurrency(ledger.totalAvailableArs)}
                </div>
                {hasAnyUsd ? (
                  <div className="mt-0.5 font-mono text-[10px] font-semibold text-income tabular-nums">
                    + {formatUsd(ledger.totalAvailableUsd)}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="glass-well rounded-[14px] px-3.5 py-2.5 sm:px-3 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-1 min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.05em] text-muted">
                Reservado
              </div>
              <div className="text-right sm:text-left shrink-0 sm:shrink min-w-0">
                <div className="font-mono text-[17px] sm:text-[16px] font-bold tracking-[-0.03em] tabular-nums text-income whitespace-nowrap sm:truncate">
                  {formatCurrency(ledger.totalReservedArs)}
                </div>
                {hasAnyUsd ? (
                  <div className="mt-0.5 font-mono text-[10px] font-semibold text-income tabular-nums">
                    + {formatUsd(ledger.totalReservedUsd)}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {yieldAggregate.activeYieldWallets > 0 ? (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[12px] bg-income-soft text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-income">
                <TrendingUp className="h-[13px] w-[13px]" strokeWidth={2.2} />
                <span>Rendimiento est.</span>
              </span>
              <span className="font-mono font-bold text-foreground tabular-nums">
                ~{formatCurrency(yieldAggregate.projectedMonthlyArs)}/mes
              </span>
            </div>
          ) : null}
        </div>
      </section>

      {/* Strip de rendimientos pendientes */}
      {nextPendingYield ? (
        <StatusStripItem
          tone="income"
          icon={<TrendingUp className="h-[17px] w-[17px]" strokeWidth={2.2} />}
          title={
            pendingYieldDays.length === 1
              ? `Rendimiento pendiente · ${nextPendingYield.walletName}`
              : `${pendingYieldDays.length} rendimientos pendientes de confirmar`
          }
          subtitle={`Próximo: ${nextPendingYield.walletName} (${formatDate(nextPendingYield.yieldDate)})`}
          value={`+${formatCurrency(nextPendingYield.estimatedAmountArs)}`}
          onClick={() => {
            setConfirmingYieldDay(nextPendingYield);
            setConfirmYieldKey((k) => k + 1);
          }}
        />
      ) : null}

      {/* Barra de filtros, búsqueda y orden */}
      <section
        aria-label="Filtros de billeteras"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-0.5"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar -my-2 py-2 -mx-2 px-2">
          <FilterPill
            active={filter === "all"}
            label="Todas"
            count={activeCount}
            onClick={() => setFilter("all")}
          />
          <FilterPill
            active={filter === "wallet"}
            label="Virtuales"
            onClick={() => setFilter("wallet")}
          />
          <FilterPill
            active={filter === "bank"}
            label="Bancarias"
            onClick={() => setFilter("bank")}
          />
          <FilterPill
            active={filter === "cash"}
            label="Efectivo"
            onClick={() => setFilter("cash")}
          />
          <FilterPill
            active={filter === "yield"}
            label="Con TNA"
            icon={<TrendingUp className="h-[13px] w-[13px]" strokeWidth={2.2} />}
            onClick={() => setFilter("yield")}
          />
          {ledger.archivedWallets.length > 0 ? (
            <FilterPill
              active={filter === "archived"}
              label="Archivadas"
              count={ledger.archivedWallets.length}
              onClick={() => setFilter("archived")}
            />
          ) : null}
        </div>

        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar billetera..."
              aria-label="Buscar billetera"
              className="h-9 w-[196px] pl-[34px] pr-3 rounded-full border border-glass-border bg-glass-strong text-[12px] font-medium text-foreground placeholder:text-muted shadow-[0_4px_12px_rgba(54,44,38,0.07),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/40"
            />
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setSortOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              className="h-9 px-3 rounded-full border border-glass-border bg-glass-strong text-foreground text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-[0_4px_12px_rgba(54,44,38,0.07),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] hover:bg-surface whitespace-nowrap"
            >
              <ArrowUpDown className="h-[13px] w-[13px] text-muted" strokeWidth={2.1} />
              <span>{SORT_LABELS[sortBy]}</span>
              <ChevronDown className="h-[13px] w-[13px] text-muted" strokeWidth={2.1} />
            </button>

            {sortOpen ? (
              <div
                role="listbox"
                className="absolute right-0 mt-1.5 w-40 rounded-[16px] glass-popover p-1.5 z-20 flex flex-col gap-0.5"
              >
                {(Object.keys(SORT_LABELS) as WalletSort[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    role="option"
                    aria-selected={sortBy === opt}
                    onClick={() => {
                      setSortBy(opt);
                      setSortOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[10px] text-[12px] font-medium transition-colors cursor-pointer ${
                      sortBy === opt
                        ? "bg-foreground text-background font-semibold"
                        : "text-foreground hover:bg-pill"
                    }`}
                  >
                    {SORT_LABELS[opt]}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Grid de Billeteras */}
      {filteredWallets.length === 0 ? (
        <section className="glass-card p-8 text-center flex flex-col items-center gap-3">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-pill text-muted">
            <WalletLucide className="h-5 w-5" />
          </span>
          <div className="space-y-1 max-w-sm">
            <h2 className="text-[15px] font-bold text-foreground">
              {wallets.length === 0
                ? "Todavía no creaste billeteras"
                : "No hay billeteras con ese filtro"}
            </h2>
            <p className="text-[12px] text-muted leading-relaxed">
              {wallets.length === 0
                ? "Agregá tus cuentas bancarias, billeteras virtuales o efectivo para seguir tus saldos y reservas en tiempo real."
                : "Probá con otra categoría o limpiá la búsqueda para ver todas tus cuentas."}
            </p>
          </div>
          {wallets.length === 0 ? (
            <GlassButton
              tone="primary"
              size="md"
              onClick={openCreateWallet}
              icon={<Plus className="h-4 w-4" strokeWidth={2.4} />}
              label="Crear primera billetera"
            />
          ) : (
            <GlassButton
              tone="glass"
              size="sm"
              onClick={() => {
                setFilter("all");
                setSearch("");
              }}
              label="Ver todas"
            />
          )}
        </section>
      ) : (
        <section
          aria-label="Listado de billeteras"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 items-stretch"
        >
          {filteredWallets.map((wallet) => {
            const isUsdOnly = !wallet.hasArsActivity && wallet.hasUsdActivity;
            const yieldInfo = yieldByWalletId.get(wallet.id);
            const hasRate = Boolean(yieldInfo && yieldInfo.tna !== null);
            const refTna30d =
              wallet.yield_mode === "synced" && wallet.yield_provider
                ? yieldRates[wallet.yield_provider]?.referenceTna30d ?? null
                : null;
            const kindLabel = KIND_LABELS.get(wallet.kind) ?? "Billetera";

            return (
              <WalletCard
                key={wallet.id}
                href={`/billeteras/${wallet.id}`}
                name={wallet.name}
                kind={
                  wallet.archived
                    ? `${kindLabel} · Archivada`
                    : isUsdOnly
                      ? `${kindLabel} · USD`
                      : kindLabel
                }
                icon={<WalletIcon kind={wallet.kind} name={wallet.name} className="h-[18px] w-[18px]" />}
                accentColor={wallet.color}
                balance={
                  isUsdOnly
                    ? formatUsd(wallet.availableUsd)
                    : formatCurrency(wallet.availableArs)
                }
                subbalance={
                  isUsdOnly
                    ? "Solo dólares"
                    : wallet.hasUsdActivity
                      ? `+ ${formatUsd(wallet.availableUsd)}`
                      : undefined
                }
                available={
                  isUsdOnly
                    ? formatUsd(wallet.totalUsd)
                    : formatCurrency(wallet.totalArs)
                }
                reserved={
                  isUsdOnly
                    ? formatUsd(wallet.reservedUsd)
                    : formatCurrency(wallet.reservedArs)
                }
                showYield={hasRate}
                yieldRate={
                  hasRate && yieldInfo && yieldInfo.tna !== null
                    ? `${yieldInfo.tna.toFixed(1).replace(".", ",")}% TNA${refTna30d && refTna30d > 0 ? ` · 30d ${refTna30d.toFixed(1).replace(".", ",")}%` : ""}`
                    : undefined
                }
                yieldProjection={
                  hasRate && yieldInfo
                    ? `~${formatCurrency(yieldInfo.projectedFullMonthArs)}/mes`
                    : undefined
                }
                onReserve={
                  wallet.archived
                    ? undefined
                    : () =>
                        openQuickTx({
                          type: "transfer",
                          fromWalletId: wallet.id,
                          toWalletId: wallet.id,
                          toReserveId: ledger.reserves[0]?.id ?? "",
                        })
                }
                onSpend={
                  wallet.archived
                    ? undefined
                    : () =>
                        openQuickTx({
                          type: "expense",
                          fromWalletId: wallet.id,
                        })
                }
              />
            );
          })}
        </section>
      )}

      {/* Modales */}
      <WalletFormModal
        key={`create-${createKey}`}
        open={createOpen}
        yieldRates={yieldRates}
        onClose={() => setCreateOpen(false)}
      />

      <TransactionFormModal
        key={`tx-${txKey}`}
        open={txOpen}
        defaultDate={defaultDate}
        wallets={ledger.wallets}
        reserves={ledger.reserves}
        positionsByKey={ledger.positionsByKey}
        existingIncomeTags={existingIncomeTags}
        existingExpenseCategories={existingExpenseCategories}
        prefill={txPrefill}
        onClose={() => setTxOpen(false)}
      />

      <ConfirmWalletYieldModal
        key={`confirm-yield-${confirmYieldKey}`}
        item={confirmingYieldDay}
        onClose={() => setConfirmingYieldDay(null)}
      />
    </div>
  );
}
