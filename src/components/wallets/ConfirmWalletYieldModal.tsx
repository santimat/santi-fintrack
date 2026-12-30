"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { confirmWalletYieldDay } from "@/app/billeteras/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import {
  formatArsFromNumber,
  formatCurrency,
  formatDate,
  parseArsInput,
} from "@/lib/format";
import type { PendingWalletYieldDay } from "@/lib/yields";

interface ConfirmWalletYieldModalProps {
  item: PendingWalletYieldDay | null;
  onClose: () => void;
}

export function ConfirmWalletYieldModal({
  item,
  onClose,
}: ConfirmWalletYieldModalProps) {
  const [amount, setAmount] = useState(
    item ? formatArsFromNumber(item.estimatedAmountArs) : ""
  );
  const [note, setNote] = useState("");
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

    setError(null);
    startTransition(async () => {
      const res = await confirmWalletYieldDay({
        walletId: item.walletId,
        yieldDate: item.yieldDate,
        amount: parsedAmount,
        estimatedAmount: item.estimatedAmountArs,
        tnaApplied: item.tna,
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
          ? `Confirmar rendimiento · ${item.walletName}`
          : "Confirmar rendimiento"
      }
      description={
        item
          ? `Corresponde al ${formatDate(item.yieldDate)}. Se asentará como un ingreso en categoría Rendimientos.`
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

        {item ? (
          <div className="rounded-xl bg-background border border-border/80 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Billetera</span>
              <span className="font-semibold text-foreground inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.walletColor }}
                />
                <span>{item.walletName}</span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Fecha del rendimiento</span>
              <span className="font-semibold text-foreground">
                {formatDate(item.yieldDate)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Saldo base remunerado</span>
              <span className="font-semibold text-foreground tabular-nums">
                {formatCurrency(item.baseBalanceArs)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">TNA aplicada</span>
              <span className="font-semibold text-income tabular-nums">
                {item.tna.toFixed(2)}% · {item.providerLabel}
              </span>
            </div>
          </div>
        ) : null}

        <div className="flex items-start gap-2 rounded-xl bg-pill/70 px-3 py-2 text-[11px] text-muted">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-foreground/70" />
          <span>
            En FCIs como Mercado Pago el monto acreditado real puede variar unos
            pesos respecto de la estimación; podés ajustarlo acá antes de
            confirmar.
          </span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="confirm-yield-amount"
            className="block text-xs font-medium text-foreground"
          >
            Monto acreditado (ARS)
          </label>
          <CurrencyInput
            id="confirm-yield-amount"
            name="confirm_yield_amount"
            prefix="$"
            required
            value={amount}
            onChange={setAmount}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="confirm-yield-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="confirm-yield-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: Ajustado según acreditación en la app"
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
            disabled={isPending}
            className="flex-1 h-11 rounded-xl bg-income text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>{isPending ? "Asentando..." : "Confirmar rendimiento"}</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
