"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { confirmScheduledIncomeOccurrence } from "@/app/ingresos-programados/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { WalletIcon } from "@/components/WalletIcon";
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
  const [isPending, startTransition] = useTransition();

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
      title={
        item
          ? `Confirmar cobro · ${item.scheduledIncome.name}`
          : "Confirmar cobro"
      }
      description={
        item
          ? `${item.periodLabel} · Estimado para el ${formatDate(item.expectedDate)}. Se asentará como un Ingreso real en el ledger.`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="confirm-si-amount"
              className="text-xs font-medium text-foreground"
            >
              Monto acreditado
            </label>
            <div className="inline-flex rounded-md bg-pill p-0.5 text-[10px] font-semibold">
              {(["ARS", "USD"] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    currency === cur
                      ? "bg-foreground text-background"
                      : "text-muted"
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
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="confirm-si-date"
            className="block text-xs font-medium text-foreground"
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

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-foreground">
            ¿A qué billetera ingresó?
          </span>
          {activeWallets.length === 0 ? (
            <p className="text-xs text-brand-red">
              Primero creá una billetera desde Inicio para poder asentar este ingreso.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {activeWallets.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWalletId(w.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
                    walletId === w.id
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <WalletIcon kind={w.kind} className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{w.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {reserves.length > 0 ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              Destino dentro de la billetera{" "}
              <span className="text-muted font-normal">(opcional)</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setReserveId("")}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                  reserveId === ""
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-foreground border-border hover:bg-pill"
                }`}
              >
                Saldo disponible
              </button>
              {reserves.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setReserveId(r.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                    reserveId === r.id
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground border-border hover:bg-pill"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  <span>{r.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="confirm-si-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="confirm-si-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: Acreditado con retroactivo"
            className="w-full h-10 px-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:border-foreground"
          />
        </div>

        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="flex-1 h-11 rounded-xl border border-border bg-background text-sm font-semibold text-foreground hover:bg-pill transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending || activeWallets.length === 0}
            className="flex-1 h-11 rounded-xl bg-brand-green text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>{isPending ? "Asentando..." : "Confirmar ingreso"}</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
