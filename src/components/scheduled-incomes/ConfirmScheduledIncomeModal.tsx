"use client";

import { useId, useState, useTransition } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FileText,
  Landmark,
  Loader2,
  Wallet as WalletLucide,
} from "lucide-react";
import { confirmScheduledIncomeOccurrence } from "@/app/ingresos-programados/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { WalletIcon } from "@/components/WalletIcon";
import { GlassButton } from "@/components/ui/GlassButton";
import { GlassSelectRow } from "@/components/ui/GlassSelectRow";
import {
  formatArsFromNumber,
  formatDate,
  parseArsInput,
} from "@/lib/format";
import type { ScheduledIncomeDueItem } from "@/lib/scheduled-incomes";
import type { Currency, Reserve, Wallet } from "@/lib/wallets";

interface ConfirmScheduledIncomeModalProps {
  item: ScheduledIncomeDueItem | null;
  todayIso: string;
  wallets: Wallet[];
  reserves: Reserve[];
  onClose: () => void;
}

export function ConfirmScheduledIncomeModal({
  item,
  todayIso,
  wallets,
  reserves,
  onClose,
}: ConfirmScheduledIncomeModalProps) {
  const formId = useId();
  const activeWallets = wallets.filter(
    (w) => !w.archived || w.id === item?.scheduledIncome.wallet_id
  );

  const [amount, setAmount] = useState(
    item ? formatArsFromNumber(item.scheduledIncome.amount) : ""
  );
  const [currency, setCurrency] = useState<Currency>(
    item?.scheduledIncome.currency ?? "ARS"
  );
  const [walletId, setWalletId] = useState(
    item?.scheduledIncome.wallet_id ?? activeWallets[0]?.id ?? ""
  );
  const [reserveId, setReserveId] = useState(
    item?.scheduledIncome.reserve_id ?? ""
  );
  const [confirmedDate, setConfirmedDate] = useState(todayIso);
  const [note, setNote] = useState(item?.scheduledIncome.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [openSelector, setOpenSelector] = useState<"wallet" | "reserve" | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const selectedWallet = activeWallets.find((w) => w.id === walletId) ?? null;
  const selectedReserve = reserves.find((r) => r.id === reserveId) ?? null;

  const statusBadge = item
    ? item.daysUntilExpected > 0
      ? {
          label: "Cobro anticipado",
          classes: "bg-income-soft text-income",
        }
      : item.daysUntilExpected === 0
        ? {
            label: "Estimado hoy",
            classes: "bg-warning-soft text-warning",
          }
        : {
            label: `Atrasado ${Math.abs(item.daysUntilExpected)} ${
              Math.abs(item.daysUntilExpected) === 1 ? "día" : "días"
            }`,
            classes: "bg-warning-soft text-warning",
          }
    : null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!item) return;

    const parsedAmount = Number(parseArsInput(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Ingresá un monto válido mayor a 0.");
      return;
    }
    if (!walletId) {
      setError("Elegí en qué billetera ingresó el dinero.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await confirmScheduledIncomeOccurrence({
        scheduledIncomeId: item.scheduledIncome.id,
        occurrenceIndex: item.occurrenceIndex,
        expectedDate: item.expectedDate,
        name: item.scheduledIncome.name,
        category: item.scheduledIncome.category,
        amount: parsedAmount,
        currency,
        walletId,
        reserveId: reserveId || null,
        confirmedDate,
        note: note.trim() || null,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      onClose();
    });
  }

  return (
    <BottomSheet
      open={Boolean(item)}
      onClose={onClose}
      disabled={isPending}
      title="Confirmar cobro"
      description={
        item
          ? `${item.scheduledIncome.name} · ${item.periodLabel} (${formatDate(
              item.expectedDate
            )}). Se asentará como un Ingreso real en el ledger.`
          : undefined
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <GlassButton
            tone="glass"
            size="md"
            onClick={onClose}
            disabled={isPending}
            label="Cancelar"
            className="flex-1 sm:flex-initial"
          />
          <button
            type="submit"
            form={formId}
            disabled={isPending || activeWallets.length === 0}
            className="flex-1 sm:flex-initial h-10 px-[18px] rounded-full bg-income text-on-accent text-[13px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_3px_10px_rgba(30,107,69,0.18),inset_0_1px_0_rgba(255,255,255,0.24)] hover:opacity-92 hover:-translate-y-px active:scale-[0.97] transition-all cursor-pointer disabled:opacity-55 disabled:pointer-events-none"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.3} />
            )}
            <span>{isPending ? "Asentando..." : "Confirmar ingreso"}</span>
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3.5">
        {statusBadge ? (
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusBadge.classes}`}
            >
              {statusBadge.label}
            </span>
            {item?.scheduledIncome.category ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-pill text-muted text-[11px] font-semibold">
                {item.scheduledIncome.category}
              </span>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start gap-2 rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Monto acreditado (Hero Well) */}
        <div className="rounded-[14px] bg-glass-subtle border border-border/80 shadow-[0_4px_14px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="confirm-si-amount"
              className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted"
            >
              Monto acreditado
            </label>
            <div className="inline-flex rounded-full bg-pill p-[3px] gap-0.5">
              {(["ARS", "USD"] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`h-6 px-2.5 rounded-full font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                    currency === cur
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
          <CurrencyInput
            id="confirm-si-amount"
            name="confirm_amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={amount}
            onChange={setAmount}
          />
          <p className="text-[11px] text-muted">
            Podés editar el importe si te acreditaron un monto distinto al
            estimado.
          </p>
        </div>

        {/* Fecha real de cobro */}
        <div className="space-y-1.5">
          <label
            htmlFor="confirm-si-date"
            className="block text-[12px] font-semibold text-foreground pl-0.5"
          >
            Fecha real de cobro
          </label>
          <DatePicker
            id="confirm-si-date"
            name="confirm_date"
            required
            value={confirmedDate}
            onChange={setConfirmedDate}
          />
        </div>

        {/* Billetera & Reserva destino */}
        <div className="space-y-2">
          {activeWallets.length === 0 ? (
            <p className="text-xs text-brand-red rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5">
              Primero creá una billetera desde Inicio para poder asentar este
              ingreso.
            </p>
          ) : (
            <GlassSelectRow
              id="confirm-si-wallet"
              label="¿A qué billetera ingresó?"
              value={selectedWallet ? selectedWallet.name : "Elegir billetera"}
              icon={
                selectedWallet ? (
                  <WalletIcon
                    kind={selectedWallet.kind}
                    name={selectedWallet.name}
                    className="h-4 w-4 shrink-0"
                  />
                ) : (
                  <Landmark className="h-4 w-4" strokeWidth={2} />
                )
              }
              accent="blue"
              accentColor={selectedWallet?.color || undefined}
              expanded={openSelector === "wallet"}
              onClick={() =>
                setOpenSelector((prev) => (prev === "wallet" ? null : "wallet"))
              }
            />
          )}

          {openSelector === "wallet" && activeWallets.length > 0 ? (
            <div
              role="listbox"
              aria-label="Seleccionar billetera"
              className="animate-grow-up rounded-[14px] bg-glass-strong border border-glass-border p-1.5 space-y-0.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)]"
            >
              {activeWallets.map((w) => {
                const isSelected = walletId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setWalletId(w.id);
                      setOpenSelector(null);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[12px] font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-foreground text-background"
                        : "text-foreground hover:bg-pill"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                          isSelected ? "ring-1 ring-background/30" : ""
                        }`}
                        style={{
                          backgroundColor: w.color || "var(--tag-blue)",
                          color: "#FFFBF7",
                        }}
                      >
                        <WalletIcon
                          kind={w.kind}
                          name={w.name}
                          className="h-3 w-3 shrink-0"
                        />
                      </span>
                      <span className="truncate">{w.name}</span>
                    </span>
                    {isSelected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          {reserves.length > 0 ? (
            <>
              <GlassSelectRow
                id="confirm-si-reserve"
                label="Destino dentro de la billetera (opc.)"
                value={selectedReserve ? selectedReserve.name : "Saldo disponible"}
                icon={<WalletLucide className="h-4 w-4" strokeWidth={2} />}
                accent="neutral"
                accentColor={selectedReserve?.color || undefined}
                expanded={openSelector === "reserve"}
                onClick={() =>
                  setOpenSelector((prev) =>
                    prev === "reserve" ? null : "reserve"
                  )
                }
              />

              {openSelector === "reserve" ? (
                <div
                  role="listbox"
                  aria-label="Seleccionar reserva"
                  className="animate-grow-up rounded-[14px] bg-glass-strong border border-glass-border p-1.5 space-y-0.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)]"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={reserveId === ""}
                    onClick={() => {
                      setReserveId("");
                      setOpenSelector(null);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[12px] font-semibold transition-colors cursor-pointer ${
                      reserveId === ""
                        ? "bg-foreground text-background"
                        : "text-foreground hover:bg-pill"
                    }`}
                  >
                    <span>Saldo disponible</span>
                    {reserveId === "" ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                  {reserves.map((r) => {
                    const isSelected = reserveId === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setReserveId(r.id);
                          setOpenSelector(null);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[12px] font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-foreground text-background"
                            : "text-foreground hover:bg-pill"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: r.color || "var(--income)" }}
                          />
                          <span className="truncate">{r.name}</span>
                        </span>
                        {isSelected ? (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {/* Nota */}
        <div className="space-y-1.5">
          <label
            htmlFor="confirm-si-note"
            className="block text-[12px] font-semibold text-foreground pl-0.5"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <FileText
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-[15px] w-[15px] text-muted"
              strokeWidth={2}
            />
            <input
              id="confirm-si-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Acreditado con retroactivo"
              className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-border/90 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red transition-all"
            />
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
