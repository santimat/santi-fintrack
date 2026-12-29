"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, Bell, Loader2 } from "lucide-react";
import {
  createScheduledIncome,
  updateScheduledIncome,
  type ScheduledIncomeActionState,
} from "@/app/ingresos-programados/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { WalletIcon } from "@/components/WalletIcon";
import { formatArsFromNumber } from "@/lib/format";
import {
  FREQUENCY_PRESETS,
  getFrequencyPresetId,
  type FrequencyPresetId,
  type ScheduledIncome,
  type ScheduledIncomeFrequencyUnit,
} from "@/lib/scheduled-incomes";
import type { Currency, Reserve, Wallet } from "@/lib/wallets";

const INITIAL_STATE: ScheduledIncomeActionState = {
  status: "idle",
  message: null,
};

const SUGGESTED_TAGS = ["Beca", "Sueldo", "Honorarios", "Alquiler", "Mesada"];

interface ScheduledIncomeFormModalProps {
  open: boolean;
  todayIso: string;
  wallets: Wallet[];
  reserves: Reserve[];
  existingIncomeTags?: string[];
  editingIncome?: ScheduledIncome | null;
  onClose: () => void;
}

export function ScheduledIncomeFormModal({
  open,
  todayIso,
  wallets,
  reserves,
  existingIncomeTags = [],
  editingIncome = null,
  onClose,
}: ScheduledIncomeFormModalProps) {
  const isEditing = Boolean(editingIncome);
  const activeWallets = wallets.filter(
    (w) => !w.archived || w.id === editingIncome?.wallet_id
  );

  const [state, formAction, isPending] = useActionState(
    isEditing ? updateScheduledIncome : createScheduledIncome,
    INITIAL_STATE
  );

  const initialPreset: FrequencyPresetId = editingIncome
    ? getFrequencyPresetId(
        editingIncome.frequency_unit,
        editingIncome.frequency_interval
      )
    : "monthly";

  const [name, setName] = useState(editingIncome?.name ?? "");
  const [category, setCategory] = useState(editingIncome?.category ?? "");
  const [amount, setAmount] = useState(
    editingIncome ? formatArsFromNumber(editingIncome.amount) : ""
  );
  const [currency, setCurrency] = useState<Currency>(
    editingIncome?.currency ?? "ARS"
  );
  const [startDate, setStartDate] = useState(
    editingIncome?.start_date ?? todayIso
  );
  const [preset, setPreset] = useState<FrequencyPresetId>(initialPreset);
  const [customUnit, setCustomUnit] = useState<"day" | "month">(
    editingIncome?.frequency_unit === "day" ? "day" : "month"
  );
  const [customInterval, setCustomInterval] = useState(
    editingIncome ? String(editingIncome.frequency_interval) : "2"
  );
  const [totalOccurrences, setTotalOccurrences] = useState(
    editingIncome?.total_occurrences && editingIncome.frequency_unit !== "once"
      ? String(editingIncome.total_occurrences)
      : ""
  );
  const [walletId, setWalletId] = useState(
    editingIncome?.wallet_id ?? activeWallets[0]?.id ?? ""
  );
  const [reserveId, setReserveId] = useState(editingIncome?.reserve_id ?? "");
  const [active, setActive] = useState(editingIncome?.active ?? true);
  const [reminderEnabled, setReminderEnabled] = useState(
    editingIncome?.reminder_enabled ?? false
  );
  const [note, setNote] = useState(editingIncome?.note ?? "");

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const selectedPreset = FREQUENCY_PRESETS.find((p) => p.id === preset);
  const resolvedUnit: ScheduledIncomeFrequencyUnit =
    preset === "custom" ? customUnit : (selectedPreset?.unit ?? "month");
  const resolvedInterval: number =
    preset === "custom"
      ? Math.max(1, Number(customInterval) || 1)
      : (selectedPreset?.interval ?? 1);

  const tagSuggestions = Array.from(
    new Set([...SUGGESTED_TAGS, ...existingIncomeTags].filter(Boolean))
  ).slice(0, 8);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={
        isEditing ? "Editar ingreso programado" : "Nuevo ingreso programado"
      }
      description="Registrá becas, sueldos u otros ingresos esperados. No suma a tus saldos hasta que confirmes cada cobro."
    >
      <form action={formAction} className="space-y-4">
        {editingIncome ? (
          <input type="hidden" name="id" value={editingIncome.id} />
        ) : null}
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="wallet_id" value={walletId} />
        <input type="hidden" name="reserve_id" value={reserveId} />
        <input type="hidden" name="frequency_unit" value={resolvedUnit} />
        <input
          type="hidden"
          name="frequency_interval"
          value={String(resolvedInterval)}
        />
        <input type="hidden" name="active" value={active ? "true" : "false"} />
        <input
          type="hidden"
          name="reminder_enabled"
          value={reminderEnabled ? "true" : "false"}
        />

        {state.status === "error" && state.message ? (
          <div className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {isEditing ? (
          <p className="text-[11px] text-muted rounded-xl bg-pill/70 px-3 py-2">
            Los cambios aplican solo a cobros pendientes y futuros. Los ingresos
            ya confirmados en tu historial no se modifican.
          </p>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="si-name"
            className="block text-xs font-medium text-foreground"
          >
            Nombre
          </label>
          <input
            id="si-name"
            name="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Beca Progresar, Sueldo, Beca investigación"
            className="w-full h-10 px-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:border-foreground"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="si-category"
            className="block text-xs font-medium text-foreground"
          >
            Etiqueta / Categoría{" "}
            <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="si-category"
            name="category"
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Ej: Beca, Sueldo"
            className="w-full h-10 px-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:border-foreground"
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {tagSuggestions.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setCategory(tag)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  category.trim().toLowerCase() === tag.toLowerCase()
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-muted border-border hover:text-foreground hover:bg-pill"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="si-amount"
              className="text-xs font-medium text-foreground"
            >
              Monto estimado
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
            id="si-amount"
            name="amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={amount}
            onChange={setAmount}
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-foreground">
            Frecuencia de cobro
          </span>
          <div className="flex flex-wrap gap-1.5">
            {FREQUENCY_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreset(item.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  preset === item.id
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-foreground border-border hover:bg-pill"
                }`}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>

          {preset === "custom" ? (
            <div className="grid grid-cols-2 gap-2 pt-1.5">
              <div className="space-y-1">
                <label
                  htmlFor="si-custom-interval"
                  className="block text-[11px] font-medium text-muted"
                >
                  Cada cuánto
                </label>
                <input
                  id="si-custom-interval"
                  type="number"
                  min={1}
                  max={customUnit === "month" ? 24 : 365}
                  value={customInterval}
                  onChange={(e) => setCustomInterval(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-background border border-border text-sm text-foreground tabular-nums focus:outline-none focus:border-foreground"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-muted">
                  Unidad
                </span>
                <div className="grid grid-cols-2 gap-1 h-9 p-0.5 rounded-xl bg-pill">
                  {(
                    [
                      { value: "month", label: "Meses" },
                      { value: "day", label: "Días" },
                    ] as const
                  ).map((u) => (
                    <button
                      key={u.value}
                      type="button"
                      onClick={() => setCustomUnit(u.value)}
                      className={`rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        customUnit === u.value
                          ? "bg-foreground text-background"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="si-start-date"
              className="block text-xs font-medium text-foreground"
            >
              {resolvedUnit === "once"
                ? "Fecha estimada de cobro"
                : "Fecha del primer cobro estimado"}
            </label>
            <DatePicker
              id="si-start-date"
              name="start_date"
              required
              value={startDate}
              onChange={setStartDate}
            />
          </div>

          {resolvedUnit !== "once" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="si-total-occ"
                className="block text-xs font-medium text-foreground"
              >
                Cantidad de cobros{" "}
                <span className="text-muted font-normal">(opcional)</span>
              </label>
              <input
                id="si-total-occ"
                name="total_occurrences"
                type="number"
                min={1}
                max={240}
                value={totalOccurrences}
                onChange={(e) => setTotalOccurrences(e.target.value)}
                placeholder="Vacío = indefinido"
                className="w-full h-10 px-3 rounded-xl bg-background border border-border text-sm text-foreground tabular-nums placeholder:text-muted/60 focus:outline-none focus:border-foreground"
              />
            </div>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-foreground">
            Billetera destino por defecto{" "}
            <span className="text-muted font-normal">(opcional)</span>
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setWalletId("")}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
                walletId === ""
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-muted border-border hover:bg-pill"
              }`}
            >
              <span className="truncate">Elegir al confirmar</span>
            </button>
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
        </div>

        {reserves.length > 0 ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              Reserva destino por defecto{" "}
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

        <div className="rounded-xl border border-border bg-background/60 p-3 space-y-2.5">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="flex items-center gap-2 text-xs font-medium text-foreground">
              <Bell className="h-3.5 w-3.5 text-muted shrink-0" />
              <span>Avisarme por notificación el día estimado de cobro</span>
            </span>
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="h-4 w-4 accent-foreground cursor-pointer"
            />
          </label>

          {isEditing ? (
            <label className="flex items-center justify-between gap-3 pt-2 border-t border-border/70 cursor-pointer">
              <span className="text-xs font-medium text-foreground">
                Ingreso programado activo
              </span>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 accent-foreground cursor-pointer"
              />
            </label>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="si-note"
            className="block text-xs font-medium text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="si-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: Acredita entre el 10 y el 15"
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
            className="flex-1 h-11 rounded-xl bg-foreground text-background text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>
              {isPending
                ? "Guardando..."
                : isEditing
                  ? "Guardar cambios"
                  : "Crear ingreso"}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
