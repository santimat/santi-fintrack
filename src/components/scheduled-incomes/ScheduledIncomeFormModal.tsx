"use client";

import { useActionState, useEffect, useId, useState } from "react";
import {
  AlertCircle,
  Bell,
  Check,
  FileText,
  Landmark,
  Pencil,
  Wallet as WalletLucide,
} from "lucide-react";
import {
  createScheduledIncome,
  updateScheduledIncome,
  type ScheduledIncomeActionState,
} from "@/app/ingresos-programados/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import { WalletIcon } from "@/components/WalletIcon";
import { FilterPill } from "@/components/ui/FilterPill";
import { GlassButton } from "@/components/ui/GlassButton";
import { GlassSelectRow } from "@/components/ui/GlassSelectRow";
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
  const formId = useId();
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
  const [openSelector, setOpenSelector] = useState<"wallet" | "reserve" | null>(
    null
  );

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

  const selectedWallet = activeWallets.find((w) => w.id === walletId) ?? null;
  const selectedReserve = reserves.find((r) => r.id === reserveId) ?? null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={
        isEditing ? "Editar ingreso programado" : "Nuevo ingreso programado"
      }
      description="Registrá becas, sueldos u otros ingresos esperados. No suma a tus saldos hasta que confirmes cada cobro."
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
                  : "Crear ingreso"
            }
            className="flex-1 sm:flex-initial"
          />
        </div>
      }
    >
      <form id={formId} action={formAction} className="space-y-3.5">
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
          <div className="flex items-start gap-2 rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {isEditing ? (
          <p className="text-[11px] text-muted rounded-[14px] bg-glass-subtle border border-border/75 px-3 py-2 leading-snug">
            Los cambios aplican solo a cobros pendientes y futuros. Los ingresos
            ya confirmados en tu historial no se modifican.
          </p>
        ) : null}

        {/* Nombre */}
        <div className="space-y-1.5">
          <label
            htmlFor="si-name"
            className="block text-[12px] font-semibold text-foreground pl-0.5"
          >
            Nombre
          </label>
          <div className="relative">
            <Pencil
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
              strokeWidth={2}
            />
            <input
              id="si-name"
              name="name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Beca Progresar, Sueldo"
              className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-border/90 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red transition-all"
            />
          </div>
        </div>

        {/* Etiqueta / Categoría */}
        <div className="space-y-1.5">
          <label
            htmlFor="si-category"
            className="block text-[12px] font-semibold text-foreground pl-0.5"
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
            className="w-full h-9 px-3 rounded-[12px] bg-glass-strong border border-border/90 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red transition-all"
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {tagSuggestions.map((tag) => {
              const isSelected =
                category.trim().toLowerCase() === tag.toLowerCase();
              return (
                <FilterPill
                  key={tag}
                  active={isSelected}
                  label={tag}
                  onClick={() => setCategory(isSelected ? "" : tag)}
                  className="!h-[30px] !px-3"
                />
              );
            })}
          </div>
        </div>

        {/* Monto estimado (Hero Well) */}
        <div className="rounded-[14px] bg-glass-subtle border border-border/80 shadow-[0_4px_14px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="si-amount"
              className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted"
            >
              Monto estimado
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
            id="si-amount"
            name="amount"
            prefix={currency === "USD" ? "US$" : "$"}
            required
            value={amount}
            onChange={setAmount}
          />
        </div>

        {/* Frecuencia de cobro */}
        <div className="space-y-1.5">
          <span className="block text-[12px] font-semibold text-foreground pl-0.5">
            Frecuencia de cobro
          </span>
          <div className="flex flex-wrap gap-1.5">
            {FREQUENCY_PRESETS.map((item) => {
              const isSelected = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={`h-[30px] px-2.5 rounded-[var(--radius-sm)] text-[12px] border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-foreground text-background border-foreground font-semibold shadow-[0_2px_6px_rgba(74,62,54,0.10)]"
                      : "bg-glass-strong text-foreground border-border/90 font-medium hover:bg-pill"
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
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
                  className="w-full h-9 px-3 rounded-[12px] bg-glass-strong border border-border/90 text-[13px] font-mono font-semibold text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-muted">
                  Unidad
                </span>
                <div className="grid grid-cols-2 gap-1 h-9 p-[3px] rounded-[12px] bg-pill">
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
                      className={`rounded-[9px] text-[12px] font-semibold cursor-pointer transition-colors ${
                        customUnit === u.value
                          ? "bg-foreground text-background shadow-xs"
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

        {/* Fecha primer cobro + Cantidad de cobros */}
        <div
          className={`grid grid-cols-1 gap-2.5 ${
            resolvedUnit !== "once" ? "sm:grid-cols-[1.15fr_1fr]" : ""
          }`}
        >
          <div className="space-y-1.5">
            <label
              htmlFor="si-start-date"
              className="block text-[12px] font-semibold text-foreground pl-0.5"
            >
              {resolvedUnit === "once"
                ? "Fecha estimada de cobro"
                : "Fecha primer cobro"}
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
                className="block text-[12px] font-semibold text-foreground pl-0.5"
              >
                Cantidad de cobros{" "}
                <span className="text-muted font-normal">(opc.)</span>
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
                className="w-full h-11 px-3 rounded-[14px] bg-glass-subtle border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-[13px] font-medium text-foreground tabular-nums placeholder:text-muted/65 focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red"
              />
            </div>
          ) : null}
        </div>

        {/* Billetera & Reserva destino */}
        <div className="space-y-2">
          <div
            className={`grid grid-cols-1 gap-2.5 ${
              reserves.length > 0 ? "sm:grid-cols-2" : ""
            }`}
          >
            <GlassSelectRow
              id="si-wallet"
              label="Billetera destino"
              value={selectedWallet ? selectedWallet.name : "Elegir al confirmar"}
              icon={
                selectedWallet ? (
                  <WalletIcon
                    kind={selectedWallet.kind}
                    name={selectedWallet.name}
                    className="h-[15px] w-[15px] shrink-0"
                  />
                ) : (
                  <Landmark className="h-[15px] w-[15px]" strokeWidth={2} />
                )
              }
              accent={selectedWallet ? "red" : "neutral"}
              accentColor={selectedWallet?.color || undefined}
              expanded={openSelector === "wallet"}
              onClick={() =>
                setOpenSelector((prev) => (prev === "wallet" ? null : "wallet"))
              }
            />

            {reserves.length > 0 ? (
              <GlassSelectRow
                id="si-reserve"
                label="Reserva destino"
                value={selectedReserve ? selectedReserve.name : "Saldo disponible"}
                icon={<WalletLucide className="h-[15px] w-[15px]" strokeWidth={2} />}
                accent="neutral"
                accentColor={selectedReserve?.color || undefined}
                expanded={openSelector === "reserve"}
                onClick={() =>
                  setOpenSelector((prev) =>
                    prev === "reserve" ? null : "reserve"
                  )
                }
              />
            ) : null}
          </div>

          {openSelector === "wallet" ? (
            <div
              role="listbox"
              aria-label="Seleccionar billetera destino"
              className="animate-grow-up rounded-[14px] bg-glass-strong border border-glass-border p-1.5 space-y-0.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)]"
            >
              <button
                type="button"
                role="option"
                aria-selected={walletId === ""}
                onClick={() => {
                  setWalletId("");
                  setOpenSelector(null);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[12px] font-medium transition-colors cursor-pointer ${
                  walletId === ""
                    ? "bg-foreground text-background"
                    : "text-muted hover:bg-pill hover:text-foreground"
                }`}
              >
                <span>Elegir al confirmar</span>
                {walletId === "" ? <Check className="h-3.5 w-3.5" /> : null}
              </button>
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

          {openSelector === "reserve" && reserves.length > 0 ? (
            <div
              role="listbox"
              aria-label="Seleccionar reserva destino"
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
                    {isSelected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Toggles well */}
        <div className="rounded-[14px] bg-glass-subtle border border-border/80 shadow-[0_4px_14px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] px-3.5 py-2.5 space-y-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={reminderEnabled}
            onClick={() => setReminderEnabled((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 cursor-pointer text-left"
          >
            <span className="flex items-center gap-2 text-[12px] font-medium text-foreground min-w-0">
              <Bell
                className={`h-[15px] w-[15px] shrink-0 transition-colors ${
                  reminderEnabled ? "text-income" : "text-muted"
                }`}
                strokeWidth={2.1}
              />
              <span className="leading-snug">
                Avisarme por notificación el día estimado de cobro
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                reminderEnabled
                  ? "bg-income justify-end"
                  : "bg-pill border border-border justify-start"
              }`}
            >
              <span className="h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(74,62,54,0.14)]" />
            </span>
          </button>

          {isEditing ? (
            <button
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => setActive((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 pt-2.5 border-t border-[var(--glass-divider)] cursor-pointer text-left"
            >
              <span className="text-[12px] font-medium text-foreground">
                Ingreso programado activo
              </span>
              <span
                aria-hidden="true"
                className={`inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                  active
                    ? "bg-income justify-end"
                    : "bg-pill border border-border justify-start"
                }`}
              >
                <span className="h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(74,62,54,0.14)]" />
              </span>
            </button>
          ) : null}
        </div>

        {/* Nota */}
        <div className="space-y-1.5">
          <label
            htmlFor="si-note"
            className="block text-[12px] font-semibold text-foreground pl-0.5"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <FileText
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
              strokeWidth={2}
            />
            <input
              id="si-note"
              name="note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Acredita entre el 10 y el 15"
              className="w-full h-10 pl-9 pr-3 rounded-[12px] bg-glass-strong border border-border/90 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red transition-all"
            />
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
