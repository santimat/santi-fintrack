"use client";

import { useActionState, useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  Calendar,
  Check,
  ChevronDown,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import {
  createSubscription,
  updateSubscription,
  type SubscriptionActionState,
} from "@/app/suscripciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DatePicker } from "@/components/DatePicker";
import {
  ServiceBrandLogo,
  SubscriptionLucideIcon,
} from "@/components/subscriptions/ServiceIcon";
import { WalletReserveSelectRows } from "@/components/subscriptions/WalletReserveSelectRows";
import { GlassButton } from "@/components/ui";
import { formatArsFromNumber } from "@/lib/format";
import {
  addDaysToIsoDate,
  CUSTOM_SERVICE_KEY,
  DEFAULT_CUSTOM_ICON_KEY,
  POPULAR_SERVICE_BY_KEY,
  POPULAR_SERVICES,
  QUICK_TRIAL_DURATION_DAYS,
  resolveSubscriptionVisual,
  SUBSCRIPTION_LUCIDE_ICONS,
  type Subscription,
} from "@/lib/subscriptions";
import {
  computeLedgerState,
  type Currency,
  type Reserve,
  type Transaction,
  type Wallet,
} from "@/lib/wallets";

const INITIAL_STATE: SubscriptionActionState = {
  status: "idle",
  message: null,
};

const FORM_REMINDER_DAYS = [1, 3, 5, 7] as const;

interface SubscriptionFormModalProps {
  open: boolean;
  todayIso: string;
  wallets: Wallet[];
  reserves: Reserve[];
  transactions?: Transaction[];
  currentMonthKey?: string;
  editingSubscription?: Subscription | null;
  onClose: () => void;
}

function GlassToggleSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40 rounded-xl"
    >
      <div className="min-w-0">
        <span className="block text-[12px] font-bold text-foreground">
          {label}
        </span>
        {description ? (
          <span className="block text-[11px] text-muted leading-snug">
            {description}
          </span>
        ) : null}
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
          checked
            ? "bg-income justify-end"
            : "bg-pill border border-border justify-start"
        }`}
      >
        <span className="h-[16px] w-[16px] rounded-full bg-surface shadow-[0_1px_3px_rgba(74,62,54,0.16)] transition-transform" />
      </span>
    </button>
  );
}

export function SubscriptionFormModal({
  open,
  todayIso,
  wallets,
  reserves,
  transactions = [],
  currentMonthKey = "",
  editingSubscription = null,
  onClose,
}: SubscriptionFormModalProps) {
  const formId = useId();
  const isEditing = Boolean(editingSubscription);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const selectableWallets = useMemo(
    () =>
      ledger.wallets.filter(
        (w) => !w.archived || w.id === editingSubscription?.wallet_id
      ),
    [ledger.wallets, editingSubscription?.wallet_id]
  );

  const initialVisual = useMemo(
    () =>
      editingSubscription
        ? resolveSubscriptionVisual(editingSubscription)
        : null,
    [editingSubscription]
  );

  const [state, formAction, isPending] = useActionState(
    isEditing ? updateSubscription : createSubscription,
    INITIAL_STATE
  );

  const [serviceKey, setServiceKey] = useState<string>(() => {
    if (!editingSubscription) return "chatgpt";
    if (initialVisual?.kind === "brand") return initialVisual.serviceKey;
    return CUSTOM_SERVICE_KEY;
  });
  const [customIcon, setCustomIcon] = useState<string>(() => {
    if (initialVisual?.kind === "lucide") return initialVisual.iconKey;
    return DEFAULT_CUSTOM_ICON_KEY;
  });
  const [name, setName] = useState(
    () => editingSubscription?.name ?? "ChatGPT Plus"
  );
  const [serviceMenuOpen, setServiceMenuOpen] = useState(false);
  const [serviceSearch, setServiceSearch] = useState("");
  const [iconSearch, setIconSearch] = useState("");
  const [showAllIcons, setShowAllIcons] = useState(false);

  const [amount, setAmount] = useState(
    editingSubscription ? formatArsFromNumber(editingSubscription.amount) : ""
  );
  const [currency, setCurrency] = useState<Currency>(
    editingSubscription?.currency ?? "USD"
  );
  const [billingDay, setBillingDay] = useState(
    editingSubscription?.billing_day
      ? String(editingSubscription.billing_day)
      : ""
  );
  const [billingReminderEnabled, setBillingReminderEnabled] = useState(
    editingSubscription?.billing_reminder_enabled ?? true
  );
  const [billingReminderDays, setBillingReminderDays] = useState(
    editingSubscription?.billing_reminder_days_before ?? 3
  );
  const [walletId, setWalletId] = useState(
    editingSubscription?.wallet_id ?? selectableWallets[0]?.id ?? ""
  );
  const [reserveId, setReserveId] = useState(
    editingSubscription?.reserve_id ?? ""
  );
  const [active, setActive] = useState(editingSubscription?.active ?? true);
  const [isTrial, setIsTrial] = useState(
    editingSubscription?.is_trial ?? false
  );
  const [trialStartedAt, setTrialStartedAt] = useState(
    editingSubscription?.trial_started_at ?? todayIso
  );
  const [trialEndsAt, setTrialEndsAt] = useState(
    editingSubscription?.trial_ends_at ?? addDaysToIsoDate(todayIso, 30)
  );
  const [trialReminderEnabled, setTrialReminderEnabled] = useState(
    editingSubscription?.trial_reminder_enabled ?? true
  );
  const [trialReminderDays, setTrialReminderDays] = useState(
    editingSubscription?.trial_reminder_days_before ?? 3
  );
  const [note, setNote] = useState(editingSubscription?.note ?? "");

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const isCustomService = serviceKey === CUSTOM_SERVICE_KEY;
  const selectedPreset = !isCustomService
    ? POPULAR_SERVICE_BY_KEY.get(serviceKey) ?? null
    : null;

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return POPULAR_SERVICES;
    return POPULAR_SERVICES.filter(
      (svc) =>
        svc.name.toLowerCase().includes(q) ||
        svc.category.toLowerCase().includes(q) ||
        svc.keywords.some((kw) => kw.includes(q))
    );
  }, [serviceSearch]);

  const filteredIcons = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    if (!q) {
      return showAllIcons
        ? SUBSCRIPTION_LUCIDE_ICONS
        : SUBSCRIPTION_LUCIDE_ICONS.slice(0, 12);
    }
    return SUBSCRIPTION_LUCIDE_ICONS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.key.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q))
    );
  }, [iconSearch, showAllIcons]);

  function handleSelectPreset(presetKey: string) {
    const preset = POPULAR_SERVICE_BY_KEY.get(presetKey);
    if (!preset) return;
    const previousPresetName = selectedPreset?.name ?? "";
    setServiceKey(preset.key);
    if (!isEditing || !name.trim() || name === previousPresetName) {
      setName(preset.name);
    }
    if (!isEditing) {
      setCurrency(preset.defaultCurrency);
    }
    setServiceSearch("");
    setServiceMenuOpen(false);
  }

  function handleSelectCustom() {
    const previousPresetName = selectedPreset?.name ?? "";
    setServiceKey(CUSTOM_SERVICE_KEY);
    if (!isEditing && name === previousPresetName) {
      setName("");
    }
    setServiceSearch("");
    setServiceMenuOpen(false);
  }

  const reminderChips = useMemo(() => {
    const activeDays = isTrial ? trialReminderDays : billingReminderDays;
    if (
      FORM_REMINDER_DAYS.includes(
        activeDays as (typeof FORM_REMINDER_DAYS)[number]
      )
    ) {
      return [...FORM_REMINDER_DAYS];
    }
    return [...FORM_REMINDER_DAYS, activeDays].sort((a, b) => a - b);
  }, [isTrial, trialReminderDays, billingReminderDays]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar suscripción" : "Nueva suscripción"}
      description={
        isCustomService
          ? "Personalizá el nombre y elegí un ícono genérico de Lucide."
          : "Registrá un servicio recurrente o una prueba gratis con alerta de vencimiento."
      }
      footer={
        <>
          {/* Footer Desktop */}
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
              icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
              label={
                isPending
                  ? "Guardando..."
                  : isEditing
                    ? "Guardar cambios"
                    : "Guardar suscripción"
              }
            />
          </div>

          {/* Footer Mobile */}
          <div className="flex sm:hidden flex-col gap-1.5">
            <GlassButton
              type="submit"
              form={formId}
              tone="primary"
              size="md"
              fullWidth
              loading={isPending}
              icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
              label={
                isPending
                  ? "Guardando..."
                  : isEditing
                    ? "Guardar cambios"
                    : "Guardar suscripción"
              }
              className="h-12 text-[14px]"
            />
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="w-full h-8 text-[12px] font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </>
      }
    >
      <form id={formId} action={formAction} className="space-y-3.5">
        {editingSubscription ? (
          <input type="hidden" name="id" value={editingSubscription.id} />
        ) : null}
        <input type="hidden" name="service_key" value={serviceKey} />
        <input
          type="hidden"
          name="icon"
          value={isCustomService ? customIcon : ""}
        />
        {!isCustomService ? (
          <input type="hidden" name="name" value={name} />
        ) : null}
        <input type="hidden" name="currency" value={currency} />
        <input type="hidden" name="wallet_id" value={walletId} />
        <input type="hidden" name="reserve_id" value={reserveId} />
        <input type="hidden" name="active" value={active ? "true" : "false"} />
        <input type="hidden" name="is_trial" value={isTrial ? "true" : "false"} />
        <input
          type="hidden"
          name="billing_reminder_enabled"
          value={
            !isTrial && billingReminderEnabled && billingDay ? "true" : "false"
          }
        />
        <input
          type="hidden"
          name="billing_reminder_days_before"
          value={String(billingReminderDays)}
        />
        <input
          type="hidden"
          name="trial_reminder_enabled"
          value={isTrial && trialReminderEnabled ? "true" : "false"}
        />
        <input
          type="hidden"
          name="trial_reminder_days_before"
          value={String(trialReminderDays)}
        />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs font-medium text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Selector de servicio popular + Otro servicio (Doop bvoEzexyL0) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <label
              htmlFor="sub-service-trigger"
              className="text-[12px] font-semibold text-foreground"
            >
              Servicio
            </label>
            <span className="hidden sm:inline text-[11px] text-muted">
              Populares con logo o «Otro» con ícono Lucide
            </span>
          </div>

          <button
            id="sub-service-trigger"
            type="button"
            onClick={() => setServiceMenuOpen((prev) => !prev)}
            aria-expanded={serviceMenuOpen}
            aria-haspopup="listbox"
            className={`w-full h-[46px] px-3 rounded-[13px] flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40 ${
              serviceMenuOpen
                ? "bg-surface border-[1.5px] border-foreground shadow-[0_4px_14px_rgba(20,18,17,0.08)]"
                : "bg-glass-strong border border-border/90 shadow-[0_2px_8px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] hover:border-foreground/40"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              {selectedPreset ? (
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-surface border border-border">
                  <ServiceBrandLogo
                    serviceKey={selectedPreset.key}
                    className="h-full w-full"
                  />
                </span>
              ) : (
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-foreground text-background">
                  <SubscriptionLucideIcon
                    iconKey={customIcon}
                    className="h-3.5 w-3.5"
                    strokeWidth={2.2}
                  />
                </span>
              )}
              <span className="flex flex-col leading-tight min-w-0">
                <span className="text-[13px] font-semibold text-foreground truncate">
                  {selectedPreset
                    ? selectedPreset.name
                    : "Otro servicio (personalizado)"}
                </span>
                <span className="hidden sm:block text-[10px] text-muted truncate">
                  {selectedPreset
                    ? "Servicio popular · Logo automático"
                    : "Nombre libre e ícono Lucide"}
                </span>
              </span>
            </span>

            <span className="flex items-center gap-1.5 shrink-0">
              {!serviceMenuOpen ? (
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-pill text-[10px] font-semibold text-muted">
                  Cambiar
                </span>
              ) : null}
              <ChevronDown
                className={`h-[15px] w-[15px] text-muted transition-transform duration-200 ${
                  serviceMenuOpen ? "rotate-180 text-foreground" : ""
                }`}
              />
            </span>
          </button>

          {serviceMenuOpen ? (
            <div
              role="listbox"
              aria-label="Elegir servicio"
              onTouchStart={(e) => e.stopPropagation()}
              className="animate-grow-up rounded-[var(--radius-md)] bg-surface border border-border shadow-[0_8px_20px_rgba(74,62,54,0.10),0_2px_6px_rgba(74,62,54,0.05)] overflow-hidden"
            >
              {/* Search */}
              <div className="px-3 py-2.5 border-b border-border bg-glass-subtle flex items-center gap-2">
                <Search className="h-3.5 w-3.5 text-muted shrink-0" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Buscar servicio popular..."
                  className="w-full bg-transparent text-[12px] text-foreground placeholder:text-muted focus:outline-none"
                />
              </div>

              {/* Popular list */}
              <div className="p-2 max-h-60 overflow-y-auto overscroll-y-contain space-y-0.5">
                <p className="px-2 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
                  Servicios populares
                </p>

                {filteredServices.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-muted text-center">
                    No encontramos ese servicio. Usá «Otro servicio» abajo.
                  </p>
                ) : (
                  filteredServices.map((svc) => {
                    const isSelected = !isCustomService && serviceKey === svc.key;
                    return (
                      <button
                        key={svc.key}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelectPreset(svc.key)}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[11px] text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-pill"
                            : "hover:bg-glass-subtle"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-background border border-border">
                            <ServiceBrandLogo
                              serviceKey={svc.key}
                              className="h-full w-full"
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold text-foreground truncate">
                              {svc.name}
                            </span>
                            <span className="block text-[11px] text-muted truncate">
                              {svc.category}
                            </span>
                          </span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] text-muted">
                            {svc.defaultCurrency}
                          </span>
                          {isSelected ? (
                            <Check
                              className="h-[15px] w-[15px] text-foreground"
                              strokeWidth={2.4}
                            />
                          ) : null}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer: Otro servicio */}
              <button
                type="button"
                onClick={handleSelectCustom}
                className={`w-full px-3 py-2.5 border-t border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                  isCustomService
                    ? "bg-pill"
                    : "bg-glass-subtle hover:bg-pill"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-foreground text-background">
                    <Plus className="h-4 w-4" strokeWidth={2.2} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold text-foreground truncate">
                      Otro servicio (personalizado)
                    </span>
                    <span className="block text-[11px] text-muted truncate">
                      Escribí el nombre y elegí un ícono
                    </span>
                  </span>
                </span>
                <Sparkles className="h-3.5 w-3.5 text-muted shrink-0" />
              </button>
            </div>
          ) : null}
        </div>

        {/* Bloque Otro servicio + Picker de íconos Lucide (Doop r7aE3tUmo6 / h__FvQMVZx) */}
        {isCustomService ? (
          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/85 p-3 sm:p-3.5 space-y-3 shadow-[inset_0_1px_0_var(--glass-inset)]">
            <div className="space-y-1.5">
              <label
                htmlFor="sub-name"
                className="block pl-0.5 text-[12px] font-semibold text-foreground"
              >
                Nombre del servicio
              </label>
              <div className="flex items-center gap-2 h-[42px] px-2.5 rounded-[13px] bg-surface border border-border/90 focus-within:border-brand-red focus-within:ring-2 focus-within:ring-brand-red/30 transition-all">
                <span className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[8px] bg-foreground text-background">
                  <SubscriptionLucideIcon
                    iconKey={customIcon}
                    className="h-3.5 w-3.5"
                  />
                </span>
                <input
                  id="sub-name"
                  name="name"
                  type="text"
                  required
                  autoComplete="off"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Gimnasio Megatlon, Fibertel, Prepaga..."
                  className="w-full min-w-0 bg-transparent text-[13px] font-semibold text-foreground placeholder:text-muted/70 placeholder:font-normal focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-[12px] font-semibold text-foreground">
                  Ícono
                </span>
                {!iconSearch.trim() ? (
                  <button
                    type="button"
                    onClick={() => setShowAllIcons((prev) => !prev)}
                    className="text-[11px] font-semibold text-muted hover:text-foreground cursor-pointer"
                  >
                    {showAllIcons ? "Ver menos" : "Ver más íconos"}
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-2 h-[34px] px-2.5 rounded-[10px] bg-surface border border-border/90 focus-within:border-foreground/40 transition-colors">
                <Search className="h-3.5 w-3.5 text-muted shrink-0" />
                <input
                  type="text"
                  value={iconSearch}
                  onChange={(e) => setIconSearch(e.target.value)}
                  placeholder="Buscar ícono (ej. gym, tv, nube, música, wifi)..."
                  className="w-full bg-transparent text-[11px] text-foreground placeholder:text-muted focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                {filteredIcons.map((item) => {
                  const selected = customIcon === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setCustomIcon(item.key)}
                      aria-label={item.label}
                      aria-pressed={selected}
                      title={item.label}
                      className={`h-10 sm:h-11 rounded-[11px] sm:rounded-[12px] border inline-flex items-center justify-center transition-all cursor-pointer ${
                        selected
                          ? "bg-foreground text-background border-foreground shadow-[0_6px_14px_rgba(20,18,17,0.22)] scale-[1.03]"
                          : "bg-surface text-ink-soft border-border shadow-[0_1px_4px_rgba(54,44,38,0.04)] hover:bg-pill"
                      }`}
                    >
                      <SubscriptionLucideIcon
                        iconKey={item.key}
                        className="h-4 w-4 sm:h-[18px] sm:w-[18px]"
                        strokeWidth={selected ? 2.1 : 1.9}
                      />
                    </button>
                  );
                })}
              </div>
              {filteredIcons.length === 0 ? (
                <p className="text-[11px] text-muted text-center py-1">
                  Sin coincidencias para «{iconSearch}».
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Toggle prueba gratis */}
        <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/85 px-3.5 py-2.5 shadow-[inset_0_1px_0_var(--glass-inset)] space-y-2.5">
          <GlassToggleSwitch
            checked={isTrial}
            onChange={setIsTrial}
            label="Es una prueba gratis"
            description="Activá esto si todavía no te cobran y querés alerta antes de vencer."
          />

          {isTrial ? (
            <div className="space-y-2.5 pt-2.5 border-t border-border/70">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TRIAL_DURATION_DAYS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() =>
                      setTrialEndsAt(addDaysToIsoDate(trialStartedAt, days))
                    }
                    className="h-6 px-2.5 rounded-full bg-pill text-[11px] font-semibold text-foreground hover:bg-border transition-colors cursor-pointer"
                  >
                    {days} días
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="sub-trial-start"
                    className="text-[11px] font-medium text-muted"
                  >
                    Inicio prueba
                  </label>
                  <DatePicker
                    id="sub-trial-start"
                    name="trial_started_at"
                    value={trialStartedAt}
                    onChange={setTrialStartedAt}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="sub-trial-end"
                    className="text-[11px] font-medium text-muted"
                  >
                    Fin prueba
                  </label>
                  <DatePicker
                    id="sub-trial-end"
                    name="trial_ends_at"
                    required
                    value={trialEndsAt}
                    onChange={setTrialEndsAt}
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Monto mensual + Día de cobro */}
        <div className="grid grid-cols-12 gap-2.5 sm:gap-3">
          <div className="col-span-7 sm:col-span-7 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sub-amount"
                className="pl-0.5 text-[12px] font-semibold text-foreground"
              >
                <span className="sm:hidden">Monto</span>
                <span className="hidden sm:inline">Monto mensual</span>
              </label>
              <div className="inline-flex items-center gap-0.5 rounded-full bg-pill p-0.5">
                {(["ARS", "USD"] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`h-[22px] px-2 rounded-full font-mono text-[10px] font-bold transition-colors cursor-pointer ${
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
              id="sub-amount"
              name="amount"
              prefix={currency === "USD" ? "US$" : "$"}
              required
              value={amount}
              onChange={setAmount}
            />
          </div>

          <div className="col-span-5 sm:col-span-5 space-y-1.5">
            <label
              htmlFor="sub-day"
              className="pl-0.5 text-[12px] font-semibold text-foreground h-[26px] flex items-center"
            >
              <span className="sm:hidden">Día cobro</span>
              <span className="hidden sm:inline">Día de cobro</span>
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10 h-3.5 w-3.5 text-muted" />
              <input
                id="sub-day"
                name="billing_day"
                type="number"
                min={1}
                max={31}
                value={billingDay}
                onChange={(e) => setBillingDay(e.target.value)}
                placeholder="Ej: 15"
                className="w-full h-11 pl-8 pr-3 rounded-[14px] bg-glass-subtle backdrop-blur-[16px] border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] font-mono text-[13px] font-semibold tabular-nums text-foreground placeholder:text-muted/70 placeholder:font-sans placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
              />
            </div>
          </div>
        </div>

        {/* Billetera habitual & Reserva asociada */}
        <WalletReserveSelectRows
          ledger={ledger}
          wallets={selectableWallets}
          reserves={reserves}
          currency={currency}
          walletId={walletId}
          onWalletChange={setWalletId}
          reserveId={reserveId}
          onReserveChange={setReserveId}
          walletLabel="Billetera habitual de pago"
          reserveLabel="Reserva asociada (opcional)"
          allowEmptyWallet
          emptyWalletLabel="Sin billetera asignada"
          walletIdAttr="sub-wallet"
          reserveIdAttr="sub-reserve"
        />

        {/* Recordatorio push */}
        <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/85 px-3.5 py-3 shadow-[inset_0_1px_0_var(--glass-inset)] space-y-2.5">
          <GlassToggleSwitch
            checked={isTrial ? trialReminderEnabled : billingReminderEnabled}
            onChange={(next) => {
              if (isTrial) setTrialReminderEnabled(next);
              else setBillingReminderEnabled(next);
            }}
            label={
              isTrial
                ? "Avisar antes de que venza"
                : "Recordatorio antes del cobro"
            }
            description={
              isTrial
                ? "Notificación push antes de que empiece a cobrar."
                : "Notificación push antes de la renovación mensual."
            }
          />

          {(isTrial ? trialReminderEnabled : billingReminderEnabled) ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                <Bell className="h-3.5 w-3.5" />
                <span>Avisar con anticipación:</span>
              </span>
              <div className="flex items-center gap-1.5">
                {reminderChips.map((d) => {
                  const activeDays = isTrial
                    ? trialReminderDays
                    : billingReminderDays;
                  const isSelected = activeDays === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        if (isTrial) setTrialReminderDays(d);
                        else setBillingReminderDays(d);
                      }}
                      className={`h-[26px] px-2.5 rounded-full font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-foreground text-background shadow-xs"
                          : "bg-pill text-muted hover:text-foreground"
                      }`}
                    >
                      <span className="sm:hidden">{d === 0 ? "Hoy" : `${d}d`}</span>
                      <span className="hidden sm:inline">
                        {d === 0 ? "Hoy" : d === 1 ? "1 día" : `${d} días`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {/* Estado activo (solo edición) */}
        {isEditing ? (
          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/85 px-3.5 py-2.5">
            <GlassToggleSwitch
              checked={active}
              onChange={setActive}
              label="Suscripción activa"
              description="Si la pausás, deja de sumar en el estimado mensual."
            />
          </div>
        ) : null}

        {/* Nota opcional */}
        <div className="space-y-1.5">
          <label
            htmlFor="sub-note"
            className="block pl-0.5 text-[12px] font-semibold text-foreground"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <input
            id="sub-note"
            name="note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Plan familiar, cuenta asociada..."
            className="w-full h-10 px-3.5 rounded-[13px] bg-glass-subtle border border-glass-border shadow-[0_2px_8px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] text-[13px] text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
          />
        </div>
      </form>
    </BottomSheet>
  );
}
