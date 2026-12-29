"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Loader2, X } from "lucide-react";
import {
  createPersonalDebt,
  updatePersonalDebt,
  type PersonalDebtActionState,
} from "@/app/deudas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { SelectField } from "@/components/SelectField";
import {
  formatArsFromNumber,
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

  const parsedTotal = Number(parseArsInput(totalAmount));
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
      description="Las deudas personales se registran fuera del Saldo Total de tus Billeteras hasta que asentás cada pago."
    >
      <form action={formAction} onSubmit={handleSubmit} className="space-y-4">
        {editingDebt ? (
          <input type="hidden" name="id" value={editingDebt.id} />
        ) : null}
        <input type="hidden" name="direction" value={direction} />
        <input type="hidden" name="currency" value={currency} />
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
          <div className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorToShow}</span>
          </div>
        ) : null}

        {/* Dirección */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-foreground">
            Tipo de deuda
          </span>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-pill p-1">
            <button
              type="button"
              onClick={() => setDirection("receivable")}
              className={`h-10 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isReceivable
                  ? "bg-income text-white"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <ArrowDownLeft className="h-3.5 w-3.5" />
              <span>A cobrar (me deben)</span>
            </button>
            <button
              type="button"
              onClick={() => setDirection("payable")}
              className={`h-10 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                !isReceivable
                  ? "bg-brand-red text-white"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              <span>A pagar (debo)</span>
            </button>
          </div>
        </div>

        {/* Persona con autocompletado */}
        <div className="space-y-1.5">
          <label
            htmlFor="pd-person"
            className="block text-xs font-medium text-foreground"
          >
            Persona
          </label>
          <input
            id="pd-person"
            name="person_name"
            type="text"
            list="pd-person-suggestions"
            required
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            placeholder="Ej: Martín, Sofía, Papá"
            className="w-full h-10 px-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:border-foreground"
          />
          {existingPersonNames.length > 0 ? (
            <>
              <datalist id="pd-person-suggestions">
                {existingPersonNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              {visibleSuggestions.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {visibleSuggestions.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setPersonName(name)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                        personName.trim().toLocaleLowerCase("es-AR") ===
                        name.toLocaleLowerCase("es-AR")
                          ? "bg-foreground text-background border-foreground"
                          : "bg-background text-muted border-border hover:text-foreground hover:bg-pill"
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {/* Concepto */}
        <div className="space-y-1.5">
          <label
            htmlFor="pd-title"
            className="block text-xs font-medium text-foreground"
          >
            Concepto / Título
          </label>
          <input
            id="pd-title"
            name="title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej: Cena del viernes, Préstamo alquiler"
            className="w-full h-10 px-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:border-foreground"
          />
        </div>

        {/* Monto total + moneda */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="pd-total-amount"
              className="text-xs font-medium text-foreground"
            >
              Monto total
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
            id="pd-total-amount"
            name="total_amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={totalAmount}
            onChange={(val) => {
              setClientError(null);
              setTotalAmount(val);
            }}
          />
          {isEditing && alreadyPaidAmount > 0 ? (
            <p
              className={`text-[11px] ${
                belowAlreadyPaid ? "text-brand-red font-medium" : "text-muted"
              }`}
            >
              Ya pagado:{" "}
              <span className="font-semibold tabular-nums">
                {formatMoney(alreadyPaidAmount, currency)}
              </span>
              . El monto total no puede quedar por debajo de este importe.
            </p>
          ) : null}
        </div>

        {/* Fechas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="pd-origin-date"
              className="block text-xs font-medium text-foreground"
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
            <div className="flex items-center justify-between">
              <label
                htmlFor="pd-due-date"
                className="text-xs font-medium text-foreground"
              >
                Fecha límite{" "}
                <span className="text-muted font-normal">(opcional)</span>
              </label>
              {dueDate ? (
                <button
                  type="button"
                  onClick={() => setDueDate("")}
                  className="text-[11px] text-muted hover:text-foreground inline-flex items-center gap-0.5 cursor-pointer"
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
          <div className="rounded-xl border border-border bg-background/60 p-3 space-y-3">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="space-y-0.5">
                <span className="block text-xs font-semibold text-foreground">
                  Registrar movimiento inicial en billetera
                </span>
                <span className="block text-[11px] text-muted">
                  {isReceivable
                    ? "Si activás esta opción se asentará un Gasto por el dinero prestado."
                    : "Si activás esta opción se asentará un Ingreso por el dinero recibido."}
                </span>
              </div>
              <input
                type="checkbox"
                checked={recordInitialTx}
                onChange={(e) => {
                  setRecordInitialTx(e.target.checked);
                  setClientError(null);
                }}
                className="h-4 w-4 mt-0.5 accent-foreground cursor-pointer shrink-0"
              />
            </label>

            {recordInitialTx ? (
              <div className="space-y-3 pt-2 border-t border-border/70">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pd-initial-wallet"
                    className="block text-xs font-medium text-foreground"
                  >
                    {isReceivable
                      ? "¿De qué billetera salió el dinero?"
                      : "¿A qué billetera ingresó el dinero?"}
                  </label>
                  {activeWallets.length === 0 ? (
                    <p className="text-xs text-brand-red">
                      Primero creá una billetera desde Inicio para registrar el
                      movimiento inicial.
                    </p>
                  ) : (
                    <SelectField
                      id="pd-initial-wallet"
                      value={initialWalletId}
                      onChange={setInitialWalletId}
                      ariaLabel="Billetera del movimiento inicial"
                      options={activeWallets.map((w) => ({
                        value: w.id,
                        label: w.name,
                        color: w.color,
                        walletKind: w.kind,
                      }))}
                    />
                  )}
                </div>

                {reserves.length > 0 ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pd-initial-reserve"
                      className="block text-xs font-medium text-foreground"
                    >
                      Reserva{" "}
                      <span className="text-muted font-normal">(opcional)</span>
                    </label>
                    <SelectField
                      id="pd-initial-reserve"
                      value={initialReserveId}
                      onChange={setInitialReserveId}
                      ariaLabel="Reserva del movimiento inicial"
                      options={[
                        { value: "", label: "Saldo disponible" },
                        ...reserves.map((r) => ({
                          value: r.id,
                          label: r.name,
                          color: r.color,
                        })),
                      ]}
                    />
                  </div>
                ) : null}

                <p className="text-[11px] text-muted">
                  Se registrará como{" "}
                  <strong className="text-foreground">
                    {isReceivable ? "Gasto" : "Ingreso"}
                  </strong>{" "}
                  en la fecha de origen.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Nota */}
        <div className="space-y-1.5">
          <label
            htmlFor="pd-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="pd-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: Acordamos dividirlo en dos pagos"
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
            disabled={
              isPending ||
              belowAlreadyPaid ||
              (!isEditing && recordInitialTx && activeWallets.length === 0)
            }
            className="flex-1 h-11 rounded-xl bg-foreground text-background text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>
              {isPending
                ? "Guardando..."
                : isEditing
                  ? "Guardar cambios"
                  : "Crear deuda"}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
