"use client";

import { useActionState, useEffect, useId, useState } from "react";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  FileText,
  Pencil,
  User,
  Wallet as WalletIconLucide,
  X,
} from "lucide-react";
import {
  createPersonalDebt,
  updatePersonalDebt,
  type PersonalDebtActionState,
} from "@/app/deudas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { DatePicker } from "@/components/DatePicker";
import { GlassOptionPicker } from "@/components/deudas/GlassOptionPicker";
import { GlassButton } from "@/components/ui/GlassButton";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import type {
  PersonalDebt,
  PersonalDebtDirection,
} from "@/lib/personal-debts";
import type { Currency, Reserve, Wallet } from "@/lib/wallets";

const INITIAL_STATE: PersonalDebtActionState = {
  status: "idle",
  message: null,
};

interface PersonalDebtFormModalProps {
  open: boolean;
  todayIso: string;
  wallets: Wallet[];
  reserves: Reserve[];
  existingPersonNames: string[];
  editingDebt?: PersonalDebt | null;
  alreadyPaidAmount?: number;
  onClose: () => void;
}

function formatMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

export function PersonalDebtFormModal({
  open,
  todayIso,
  wallets,
  reserves,
  existingPersonNames,
  editingDebt = null,
  alreadyPaidAmount = 0,
  onClose,
}: PersonalDebtFormModalProps) {
  const formId = useId();
  const isEditing = Boolean(editingDebt);
  const activeWallets = wallets.filter((w) => !w.archived);

  const [state, formAction, isPending] = useActionState(
    isEditing ? updatePersonalDebt : createPersonalDebt,
    INITIAL_STATE
  );

  const [direction, setDirection] = useState<PersonalDebtDirection>(
    editingDebt?.direction ?? "receivable"
  );
  const [personName, setPersonName] = useState(editingDebt?.person_name ?? "");
  const [title, setTitle] = useState(editingDebt?.title ?? "");
  const [totalAmount, setTotalAmount] = useState(
    editingDebt ? formatArsFromNumber(editingDebt.total_amount) : ""
  );
  const [currency, setCurrency] = useState<Currency>(
    editingDebt?.currency ?? "ARS"
  );
  const [originDate, setOriginDate] = useState(
    editingDebt?.origin_date ?? todayIso
  );
  const [dueDate, setDueDate] = useState(editingDebt?.due_date ?? "");
  const [note, setNote] = useState(editingDebt?.note ?? "");

  const [recordInitialTx, setRecordInitialTx] = useState(false);
  const [initialWalletId, setInitialWalletId] = useState(
    activeWallets[0]?.id ?? ""
  );
  const [initialReserveId, setInitialReserveId] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const parsedTotalRaw = parseArsInput(totalAmount);
  const parsedTotal = Number(parsedTotalRaw);
  const belowAlreadyPaid =
    isEditing &&
    alreadyPaidAmount > 0 &&
    Number.isFinite(parsedTotal) &&
    parsedTotal < alreadyPaidAmount;

  const trimmedPerson = personName.trim().toLocaleLowerCase("es-AR");
  const visibleSuggestions = existingPersonNames
    .filter((name) => {
      if (!trimmedPerson) return true;
      return name.toLocaleLowerCase("es-AR").includes(trimmedPerson);
    })
    .slice(0, 6);

  const isReceivable = direction === "receivable";
  const errorToShow =
    clientError ?? (state.status === "error" ? state.message : null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    setClientError(null);

    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      event.preventDefault();
      setClientError("Ingresá un monto total válido mayor a 0.");
      return;
    }

    if (belowAlreadyPaid) {
      event.preventDefault();
      setClientError(
        `El monto total no puede ser menor a lo ya pagado (${formatMoney(alreadyPaidAmount, currency)}).`
      );
      return;
    }

    if (!isEditing && recordInitialTx && !initialWalletId) {
      event.preventDefault();
      setClientError("Elegí la billetera para el movimiento inicial.");
      return;
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar deuda personal" : "Nueva deuda personal"}
      description="Se registra fuera del Saldo Total de tus billeteras hasta que asentás cada pago."
      footer={
        <div className="flex items-center justify-end gap-2.5">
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
            icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
            label={
              isPending
                ? "Guardando..."
                : isEditing
                  ? "Guardar cambios"
                  : "Crear deuda"
            }
            disabled={
              isPending ||
              belowAlreadyPaid ||
              (!isEditing && recordInitialTx && activeWallets.length === 0)
            }
          />
        </div>
      }
    >
      <form id={formId} action={formAction} onSubmit={handleSubmit} className="space-y-3">
        {editingDebt ? (
          <input type="hidden" name="id" value={editingDebt.id} />
        ) : null}
        <input type="hidden" name="direction" value={direction} />
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="total_amount" value={parsedTotalRaw} />
        <input
          type="hidden"
          name="record_initial_transaction"
          value={!isEditing && recordInitialTx ? "true" : "false"}
        />
        <input
          type="hidden"
          name="initial_wallet_id"
          value={!isEditing && recordInitialTx ? initialWalletId : ""}
        />
        <input
          type="hidden"
          name="initial_reserve_id"
          value={!isEditing && recordInitialTx ? initialReserveId : ""}
        />

        {errorToShow ? (
          <div className="flex items-start gap-2 rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs font-medium text-brand-red">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorToShow}</span>
          </div>
        ) : null}

        {/* Direction Switcher */}
        <div
          role="tablist"
          aria-label="Tipo de deuda"
          className="grid grid-cols-2 gap-1.5 rounded-full bg-pill p-1 shadow-[inset_0_1px_2px_rgba(54,44,38,0.08)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isReceivable}
            onClick={() => setDirection("receivable")}
            className={`h-9 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              isReceivable
                ? "bg-income text-on-accent shadow-[0_5px_14px_rgba(30,107,69,0.25),inset_0_1px_0_rgba(255,255,255,0.22)]"
                : "text-muted hover:text-foreground"
            }`}
          >
            <ArrowDownLeft className="h-3.5 w-3.5" strokeWidth={2.4} />
            <span>A cobrar (me deben)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isReceivable}
            onClick={() => setDirection("payable")}
            className={`h-9 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              !isReceivable
                ? "bg-brand-red text-on-accent shadow-[0_5px_14px_rgba(168,35,35,0.25),inset_0_1px_0_rgba(255,255,255,0.22)]"
                : "text-muted hover:text-foreground"
            }`}
          >
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.4} />
            <span>A pagar (debo)</span>
          </button>
        </div>

        {/* Focal Amount + Currency Well */}
        <div className="rounded-[14px] glass-subtle border border-border/80 px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="pd-total-amount"
              className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted"
            >
              Monto total
            </label>
            <div className="inline-flex rounded-full bg-pill p-[3px] gap-0.5">
              {(["ARS", "USD"] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`h-6 px-2.5 rounded-full font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                    currency === cur
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span
              className={`font-mono text-[22px] font-bold shrink-0 ${
                isReceivable ? "text-income" : "text-brand-red"
              }`}
            >
              {currency === "USD" ? "US$" : "$"}
            </span>
            <input
              id="pd-total-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              value={totalAmount}
              onChange={(e) => {
                setClientError(null);
                setTotalAmount(formatArsInput(e.target.value));
              }}
              placeholder="0"
              className={`w-full bg-transparent font-mono text-[30px] sm:text-[32px] font-bold tracking-[-0.04em] leading-none tabular-nums text-foreground placeholder:text-muted/35 focus:outline-none ${
                isReceivable ? "caret-income" : "caret-brand-red"
              }`}
            />
          </div>

          {isEditing && alreadyPaidAmount > 0 ? (
            <p
              className={`text-[11px] ${
                belowAlreadyPaid ? "text-brand-red font-medium" : "text-muted"
              }`}
            >
              Ya pagado:{" "}
              <span className="font-mono font-semibold tabular-nums">
                {formatMoney(alreadyPaidAmount, currency)}
              </span>
              . El monto total no puede quedar por debajo de este importe.
            </p>
          ) : null}
        </div>

        {/* Persona + Autocomplete Suggestions */}
        <div className="space-y-1.5">
          <label
            htmlFor="pd-person"
            className="block text-xs font-semibold text-foreground pl-0.5"
          >
            Persona
          </label>
          <div className="relative">
            <User
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
              strokeWidth={2}
            />
            <input
              id="pd-person"
              name="person_name"
              type="text"
              list="pd-person-suggestions"
              required
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="Ej: Martín, Sofía, Papá"
              className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-border/85 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
          {existingPersonNames.length > 0 ? (
            <>
              <datalist id="pd-person-suggestions">
                {existingPersonNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              {visibleSuggestions.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {visibleSuggestions.map((name) => {
                    const active =
                      personName.trim().toLocaleLowerCase("es-AR") ===
                      name.toLocaleLowerCase("es-AR");
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setPersonName(name)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? "bg-foreground text-background border-foreground"
                            : "bg-glass-strong text-muted border-border/85 hover:text-foreground"
                        }`}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {/* Concepto */}
        <div className="space-y-1.5">
          <label
            htmlFor="pd-title"
            className="block text-xs font-semibold text-foreground pl-0.5"
          >
            Concepto / Título
          </label>
          <div className="relative">
            <Pencil
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
              strokeWidth={2}
            />
            <input
              id="pd-title"
              name="title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Cena del viernes, Préstamo alquiler"
              className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-border/85 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Fechas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <label
              htmlFor="pd-origin-date"
              className="block text-xs font-semibold text-foreground pl-0.5"
            >
              Fecha de origen
            </label>
            <DatePicker
              id="pd-origin-date"
              name="origin_date"
              required
              value={originDate}
              onChange={setOriginDate}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <label
                htmlFor="pd-due-date"
                className="text-xs font-semibold text-foreground"
              >
                Fecha límite{" "}
                <span className="text-muted font-normal">(opcional)</span>
              </label>
              {dueDate ? (
                <button
                  type="button"
                  onClick={() => setDueDate("")}
                  className="text-[11px] font-medium text-muted hover:text-foreground inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  <span>Quitar</span>
                </button>
              ) : null}
            </div>
            <DatePicker
              id="pd-due-date"
              name="due_date"
              value={dueDate}
              onChange={setDueDate}
            />
          </div>
        </div>

        {/* Toggle movimiento inicial en billetera (solo al crear) */}
        {!isEditing ? (
          <div className="rounded-[14px] glass-subtle border border-border/80 p-3 space-y-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={recordInitialTx}
              onClick={() => {
                setRecordInitialTx((prev) => !prev);
                setClientError(null);
              }}
              className="w-full flex items-start justify-between gap-3 text-left cursor-pointer"
            >
              <div className="space-y-0.5">
                <span className="block text-xs font-bold text-foreground">
                  Registrar movimiento inicial en billetera
                </span>
                <span className="block text-[11px] text-muted leading-snug">
                  {isReceivable
                    ? "Se asentará un Gasto por el dinero prestado en la fecha de origen."
                    : "Se asentará un Ingreso por el dinero recibido en la fecha de origen."}
                </span>
              </div>
              <span
                aria-hidden="true"
                className={`mt-0.5 w-10 h-[22px] rounded-full p-[2px] flex items-center shrink-0 transition-colors duration-200 ${
                  recordInitialTx
                    ? isReceivable
                      ? "bg-income justify-end"
                      : "bg-brand-red justify-end"
                    : "bg-pill justify-start border border-border"
                }`}
              >
                <span className="w-[18px] h-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(74,62,54,0.16)]" />
              </span>
            </button>

            {recordInitialTx ? (
              <div className="pt-2.5 border-t border-border/65 space-y-2">
                {activeWallets.length === 0 ? (
                  <p className="text-xs text-brand-red">
                    Primero creá una billetera desde Inicio para registrar el
                    movimiento inicial.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <GlassOptionPicker
                      id="pd-initial-wallet"
                      label={
                        isReceivable ? "Salió de billetera" : "Ingresó en"
                      }
                      value={initialWalletId}
                      onChange={setInitialWalletId}
                      accent={isReceivable ? "blue" : "income"}
                      options={activeWallets.map((w) => ({
                        value: w.id,
                        label: w.name,
                        color: w.color,
                        walletKind: w.kind,
                      }))}
                    />

                    {reserves.length > 0 ? (
                      <GlassOptionPicker
                        id="pd-initial-reserve"
                        label="Reserva (opc.)"
                        value={initialReserveId}
                        onChange={setInitialReserveId}
                        accent="neutral"
                        icon={
                          <WalletIconLucide
                            className="h-[15px] w-[15px]"
                            strokeWidth={2}
                          />
                        }
                        options={[
                          {
                            value: "",
                            label: "Saldo disponible",
                            muted: true,
                          },
                          ...reserves.map((r) => ({
                            value: r.id,
                            label: r.name,
                            color: r.color,
                          })),
                        ]}
                      />
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Nota */}
        <div className="space-y-1.5">
          <label
            htmlFor="pd-note"
            className="block text-xs font-semibold text-foreground pl-0.5"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <FileText
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
              strokeWidth={2}
            />
            <input
              id="pd-note"
              name="note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Acordamos dividirlo en dos pagos"
              className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-border/85 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

      </form>
    </BottomSheet>
  );
}
