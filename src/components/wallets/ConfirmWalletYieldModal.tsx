"use client";

import { useId, useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, FileText, Info } from "lucide-react";
import { confirmWalletYieldDay } from "@/app/billeteras/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { GlassButton } from "@/components/ui";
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
  const formId = useId();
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
      footer={
        <>
          <div className="hidden sm:flex items-center justify-end gap-2.5">
            <GlassButton
              tone="glass"
              size="md"
              onClick={onClose}
              disabled={isPending}
              label="Cancelar"
            />
            <GlassButton
              type="submit"
              form={formId}
              tone="primary"
              size="md"
              loading={isPending}
              icon={<CheckCircle2 className="h-[15px] w-[15px]" strokeWidth={2.2} />}
              label={isPending ? "Asentando..." : "Confirmar rendimiento"}
              className="bg-income hover:bg-income/90 text-white"
            />
          </div>

          <div className="flex sm:hidden flex-col gap-1.5">
            <GlassButton
              type="submit"
              form={formId}
              tone="primary"
              size="md"
              fullWidth
              loading={isPending}
              icon={<CheckCircle2 className="h-[15px] w-[15px]" strokeWidth={2.2} />}
              label={isPending ? "Asentando..." : "Confirmar rendimiento"}
              className="h-11 bg-income hover:bg-income/90 text-white"
            />
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="w-full h-8 text-xs font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3.5">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red font-medium"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {item ? (
          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 p-3.5 space-y-2 text-xs shadow-[inset_0_1px_0_var(--glass-inset)]">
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
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {formatCurrency(item.baseBalanceArs)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/70">
              <span className="text-muted">TNA aplicada</span>
              <span className="font-mono font-semibold text-income tabular-nums">
                {item.tna.toFixed(2).replace(".", ",")}% · {item.providerLabel}
              </span>
            </div>
          </div>
        ) : null}

        <div className="flex items-start gap-2 rounded-[13px] bg-income-soft/75 border border-[rgba(30,107,69,0.16)] px-3 py-2 text-[11px] leading-snug text-income">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>
            En FCIs como Mercado Pago el monto acreditado real puede variar unos
            pesos respecto de la estimación; podés ajustarlo antes de confirmar.
          </span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="confirm-yield-amount"
            className="block text-xs font-semibold text-foreground pl-0.5"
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
            className="block text-xs font-semibold text-foreground pl-0.5"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <FileText className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="confirm-yield-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Ajustado según acreditación en la app"
              className="w-full h-10 pl-9 pr-3 rounded-[13px] bg-glass-strong border border-border/90 text-[13px] text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-income/35 focus:border-income"
            />
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
