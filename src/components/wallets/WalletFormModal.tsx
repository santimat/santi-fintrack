"use client";

import { useActionState, useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  FileText,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Wallet as WalletLucide,
} from "lucide-react";
import {
  createWallet,
  updateWallet,
  type WalletActionState,
} from "@/app/billeteras/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { ColorPicker } from "@/components/ColorPicker";
import { CurrencyInput } from "@/components/CurrencyInput";
import {
  CUSTOM_WALLET_ID,
  POPULAR_WALLET_BRANDS,
  WALLET_BRAND_BY_ID,
  WalletBrandMark,
  WalletBrandTile,
  WalletIcon,
  resolveWalletBrand,
  type WalletBrandPreset,
} from "@/components/WalletIcon";
import { GlassButton, GlassSelectRow } from "@/components/ui";
import { formatArsFromNumber } from "@/lib/format";
import {
  WALLET_KIND_OPTIONS,
  type Wallet,
  type WalletKind,
} from "@/lib/wallets";
import {
  YIELD_PROVIDERS,
  YIELD_PROVIDERS_BY_ID,
  type WalletYieldMode,
  type YieldProviderRate,
} from "@/lib/yields";

const INITIAL_STATE: WalletActionState = {
  status: "idle",
  message: null,
};

interface WalletFormModalProps {
  open: boolean;
  editingWallet?: Wallet | null;
  yieldRates?: Record<string, YieldProviderRate>;
  onClose: () => void;
}

export function WalletFormModal({
  open,
  editingWallet = null,
  yieldRates = {},
  onClose,
}: WalletFormModalProps) {
  const isEditing = Boolean(editingWallet);
  const formId = useId();
  const [state, formAction, isPending] = useActionState(
    isEditing ? updateWallet : createWallet,
    INITIAL_STATE
  );

  const initialBrand = useMemo(
    () => (editingWallet ? resolveWalletBrand(editingWallet.name) : null),
    [editingWallet]
  );

  const [selectedBrandId, setSelectedBrandId] = useState<string>(
    () => initialBrand?.id ?? CUSTOM_WALLET_ID
  );
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [brandSearch, setBrandSearch] = useState("");

  const [name, setName] = useState(editingWallet?.name ?? "");
  const [kind, setKind] = useState<WalletKind>(editingWallet?.kind ?? "wallet");
  const [color, setColor] = useState(editingWallet?.color ?? "#009EE3");
  const [initialArs, setInitialArs] = useState(
    editingWallet && editingWallet.initial_balance_ars > 0
      ? formatArsFromNumber(editingWallet.initial_balance_ars)
      : ""
  );
  const [initialUsd, setInitialUsd] = useState(
    editingWallet && editingWallet.initial_balance_usd > 0
      ? formatArsFromNumber(editingWallet.initial_balance_usd)
      : ""
  );
  const [note, setNote] = useState(editingWallet?.note ?? "");
  const [yieldMode, setYieldMode] = useState<WalletYieldMode>(
    editingWallet?.yield_mode ?? "none"
  );
  const [yieldProvider, setYieldProvider] = useState(
    editingWallet?.yield_provider ?? "mercado_pago"
  );
  const [yieldTna, setYieldTna] = useState(
    editingWallet?.yield_tna ? String(editingWallet.yield_tna) : ""
  );
  const [yieldCreditReserves, setYieldCreditReserves] = useState<boolean>(
    editingWallet ? Boolean(editingWallet.yield_credit_reserves) : true
  );
  const [providerMenuOpen, setProviderMenuOpen] = useState(false);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
    }
  }, [state, onClose]);

  const isCustomSelected = selectedBrandId === CUSTOM_WALLET_ID;
  const selectedPreset = !isCustomSelected
    ? WALLET_BRAND_BY_ID.get(selectedBrandId) ?? null
    : null;
  const nameMatchedBrand = useMemo(() => resolveWalletBrand(name), [name]);

  const filteredBrands = useMemo(() => {
    const q = brandSearch
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!q) return POPULAR_WALLET_BRANDS;
    return POPULAR_WALLET_BRANDS.filter((brand) => {
      const normalizedName = brand.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      const normalizedCategory = brand.category
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return (
        normalizedName.includes(q) ||
        normalizedCategory.includes(q) ||
        brand.keywords.some((kw) => kw.includes(q))
      );
    });
  }, [brandSearch]);

  function handleSelectPreset(preset: WalletBrandPreset) {
    setSelectedBrandId(preset.id);
    setName(preset.name);
    setKind(preset.kind);
    setColor(preset.color);
    if (preset.yieldProvider && YIELD_PROVIDERS_BY_ID.has(preset.yieldProvider)) {
      setYieldMode("synced");
      setYieldProvider(preset.yieldProvider);
      if (preset.yieldProvider === "mercado_pago") {
        setYieldCreditReserves(true);
      }
    } else {
      setYieldMode("none");
    }
    setBrandSearch("");
    setBrandMenuOpen(false);
  }

  function handleSelectCustom() {
    const prevPresetName = selectedPreset?.name ?? "";
    setSelectedBrandId(CUSTOM_WALLET_ID);
    if (!isEditing && name === prevPresetName) {
      setName("");
    }
    setBrandSearch("");
    setBrandMenuOpen(false);
  }

  const activeProviderDef = YIELD_PROVIDERS_BY_ID.get(yieldProvider);
  const activeProviderRate = yieldRates[yieldProvider];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={isEditing ? "Editar billetera" : "Nueva billetera"}
      description="Cada billetera representa un lugar real donde guardás dinero (en ARS, USD o ambos)."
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
                  : "Crear billetera"
            }
          />
        </div>
      }
    >
      <form id={formId} action={formAction} className="space-y-3.5">
        {editingWallet ? (
          <input type="hidden" name="id" value={editingWallet.id} />
        ) : null}
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="color" value={color} />
        <input type="hidden" name="yield_mode" value={yieldMode} />
        <input
          type="hidden"
          name="yield_provider"
          value={yieldMode === "synced" ? yieldProvider : ""}
        />
        <input
          type="hidden"
          name="yield_credit_reserves"
          value={yieldMode !== "none" && yieldCreditReserves ? "true" : "false"}
        />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[13px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red font-medium"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        {/* Selector desplegable estilo SubscriptionFormModal */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <label
              htmlFor="wallet-brand-trigger"
              className="text-xs font-semibold text-foreground"
            >
              Billetera / Banco
            </label>
            <span className="hidden sm:inline text-[11px] text-muted">
              Populares con ícono o «Personalizada»
            </span>
          </div>

          <button
            id="wallet-brand-trigger"
            type="button"
            onClick={() => setBrandMenuOpen((prev) => !prev)}
            aria-expanded={brandMenuOpen}
            aria-haspopup="listbox"
            className={`w-full h-[46px] px-3 rounded-[13px] flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40 ${
              brandMenuOpen
                ? "bg-surface border-[1.5px] border-foreground shadow-[0_4px_14px_rgba(20,18,17,0.08)]"
                : "bg-glass-strong border border-border/90 shadow-[0_2px_8px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] hover:border-foreground/40"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              {selectedPreset ? (
                <WalletBrandTile brand={selectedPreset} size="xs" />
              ) : nameMatchedBrand ? (
                <WalletBrandTile brand={nameMatchedBrand} size="xs" />
              ) : (
                <span className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[8px] bg-foreground text-background">
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.3} />
                </span>
              )}
              <span className="flex flex-col leading-tight min-w-0">
                <span className="text-[13px] font-semibold text-foreground truncate">
                  {selectedPreset ? selectedPreset.name : "Personalizada"}
                </span>
                <span className="hidden sm:block text-[10px] text-muted truncate">
                  {selectedPreset
                    ? `${selectedPreset.category} · Autocompleta tipo y color`
                    : "Escribí libremente el nombre de tu cuenta"}
                </span>
              </span>
            </span>

            <span className="flex items-center gap-1.5 shrink-0">
              {!brandMenuOpen ? (
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-pill text-[10px] font-semibold text-muted">
                  Cambiar
                </span>
              ) : null}
              <ChevronDown
                className={`h-[15px] w-[15px] text-muted transition-transform duration-200 ${
                  brandMenuOpen ? "rotate-180 text-foreground" : ""
                }`}
              />
            </span>
          </button>

          {brandMenuOpen ? (
            <div
              role="listbox"
              aria-label="Elegir billetera o banco"
              onTouchStart={(e) => e.stopPropagation()}
              className="animate-grow-up rounded-[var(--radius-md)] bg-surface border border-border shadow-[0_8px_20px_rgba(74,62,54,0.10),0_2px_6px_rgba(74,62,54,0.05)] overflow-hidden"
            >
              {/* Search */}
              <div className="px-3 py-2.5 border-b border-border bg-glass-subtle flex items-center gap-2">
                <Search className="h-3.5 w-3.5 text-muted shrink-0" />
                <input
                  type="text"
                  value={brandSearch}
                  onChange={(e) => setBrandSearch(e.target.value)}
                  placeholder="Buscar billetera o banco..."
                  className="w-full bg-transparent text-[12px] text-foreground placeholder:text-muted focus:outline-none"
                />
              </div>

              <div className="p-2 max-h-64 overflow-y-auto overscroll-y-contain space-y-0.5">
                {/* Primera opción: Personalizada */}
                <button
                  type="button"
                  role="option"
                  aria-selected={isCustomSelected}
                  onClick={handleSelectCustom}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[11px] text-left transition-colors cursor-pointer mb-1 border-b border-border/60 ${
                    isCustomSelected ? "bg-pill" : "hover:bg-glass-subtle"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-foreground text-background">
                      <Plus className="h-4 w-4" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-bold text-foreground truncate">
                        Personalizada
                      </span>
                      <span className="block text-[11px] text-muted truncate">
                        Escribí el nombre libremente
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {isCustomSelected ? (
                      <Check
                        className="h-[15px] w-[15px] text-foreground"
                        strokeWidth={2.4}
                      />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-muted" />
                    )}
                  </span>
                </button>

                <p className="px-2 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
                  Billeteras y bancos populares
                </p>

                {filteredBrands.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-muted text-center">
                    No encontramos esa entidad. Usá «Personalizada» arriba.
                  </p>
                ) : (
                  filteredBrands.map((brand) => {
                    const isSelected = selectedBrandId === brand.id;
                    const rate = brand.yieldProvider
                      ? yieldRates[brand.yieldProvider]
                      : undefined;
                    return (
                      <button
                        key={brand.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelectPreset(brand)}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[11px] text-left transition-colors cursor-pointer ${
                          isSelected ? "bg-pill" : "hover:bg-glass-subtle"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <WalletBrandTile brand={brand} size="sm" />
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold text-foreground truncate">
                              {brand.name}
                            </span>
                            <span className="block text-[11px] text-muted truncate">
                              {brand.category}
                            </span>
                          </span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          {rate ? (
                            <span className="font-mono text-[10.5px] font-semibold text-income tabular-nums">
                              {rate.tna.toFixed(1).replace(".", ",")}% TNA
                            </span>
                          ) : null}
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/10 shrink-0"
                            style={{ backgroundColor: brand.color }}
                            aria-hidden="true"
                          />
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
            </div>
          ) : null}
        </div>

        {/* Nombre */}
        <div className="space-y-1.5">
          <label
            htmlFor="wallet-name"
            className="block text-xs font-semibold text-foreground pl-0.5"
          >
            Nombre
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center text-muted">
              {nameMatchedBrand ? (
                <span
                  className="inline-flex h-[18px] w-[18px] items-center justify-center overflow-hidden rounded-[5px]"
                  style={{
                    backgroundColor: nameMatchedBrand.tileBg,
                    color: nameMatchedBrand.tileFg,
                  }}
                >
                  <WalletBrandMark
                    brandId={nameMatchedBrand.id}
                    className={
                      nameMatchedBrand.id === "efectivo"
                        ? "h-3 w-3"
                        : "h-full w-full"
                    }
                  />
                </span>
              ) : (
                <WalletLucide className="h-[15px] w-[15px]" />
              )}
            </span>
            <input
              id="wallet-name"
              name="name"
              type="text"
              required
              autoComplete="off"
              value={name}
              onChange={(e) => {
                const nextName = e.target.value;
                setName(nextName);
                const matched = resolveWalletBrand(nextName);
                setSelectedBrandId(matched?.id ?? CUSTOM_WALLET_ID);
              }}
              placeholder="Ej: Mercado Pago, Efectivo, Banco Galicia..."
              className="w-full h-10 pl-9 pr-3 rounded-[13px] bg-glass-strong border border-border/90 text-[13px] font-medium text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red"
            />
          </div>
        </div>

        {/* Tipo (2x2) */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-foreground pl-0.5">
            Tipo de billetera
          </span>
          <div className="grid grid-cols-2 gap-2">
            {WALLET_KIND_OPTIONS.map((opt) => {
              const selected = kind === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setKind(opt.value)}
                  className={`h-10 px-3 rounded-[13px] text-[12px] font-semibold inline-flex items-center gap-2 border transition-all cursor-pointer ${
                    selected
                      ? "bg-foreground text-background border-foreground shadow-[0_2px_8px_rgba(74,62,54,0.10),inset_0_1px_0_rgba(255,255,255,0.18)]"
                      : "bg-glass-strong text-foreground border-border/90 shadow-[0_2px_8px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] hover:bg-surface"
                  }`}
                >
                  <WalletIcon kind={opt.value} className="h-[15px] w-[15px] shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Color identificador (regla color-picker-libre) */}
        <ColorPicker value={color} onChange={setColor} label="Color identificador" />

        {/* Saldos iniciales ARS / USD */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label
              htmlFor="wallet-init-ars"
              className="block text-xs font-semibold text-foreground pl-0.5"
            >
              Saldo inicial ARS{" "}
              <span className="text-muted font-normal">(opcional)</span>
            </label>
            <CurrencyInput
              id="wallet-init-ars"
              name="initial_balance_ars"
              prefix="$"
              value={initialArs}
              onChange={setInitialArs}
              placeholder="0"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="wallet-init-usd"
              className="block text-xs font-semibold text-foreground pl-0.5"
            >
              Saldo inicial USD{" "}
              <span className="text-muted font-normal">(opcional)</span>
            </label>
            <CurrencyInput
              id="wallet-init-usd"
              name="initial_balance_usd"
              prefix="US$"
              value={initialUsd}
              onChange={setInitialUsd}
              placeholder="0"
            />
          </div>
        </div>

        {/* Rendimiento anual (TNA) */}
        <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/80 p-3.5 shadow-[0_4px_14px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] space-y-2.5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-income-soft text-income">
              <TrendingUp className="h-3.5 w-3.5" strokeWidth={2.2} />
            </span>
            <div>
              <p className="text-[12px] font-bold text-foreground leading-tight">
                Rendimiento anual (TNA)
              </p>
              <p className="text-[11px] text-muted leading-tight mt-0.5">
                Estima rendimientos diarios sobre el Saldo Total en ARS.
              </p>
            </div>
          </div>

          <div
            role="tablist"
            className="grid grid-cols-3 gap-0.5 p-[3px] rounded-full bg-pill shadow-[inset_0_1px_2px_rgba(54,44,38,0.08)]"
          >
            {(
              [
                { value: "none", label: "Sin TNA" },
                { value: "synced", label: "Sincronizado" },
                { value: "manual", label: "Manual" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={yieldMode === opt.value}
                onClick={() => {
                  setYieldMode(opt.value);
                  setProviderMenuOpen(false);
                }}
                className={`h-[30px] rounded-full text-[12px] font-semibold transition-all cursor-pointer ${
                  yieldMode === opt.value
                    ? "bg-foreground text-background shadow-[0_2px_6px_rgba(74,62,54,0.10)]"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {yieldMode === "synced" ? (
            <div className="space-y-1.5">
              <GlassSelectRow
                id="wallet-yield-provider-trigger"
                label="Billetera / Fondo (ArgentinaDatos)"
                value={activeProviderDef?.label ?? "Elegir proveedor"}
                meta={
                  activeProviderRate
                    ? `${activeProviderRate.tna.toFixed(2).replace(".", ",")}% TNA`
                    : undefined
                }
                accent="income"
                expanded={providerMenuOpen}
                onClick={() => setProviderMenuOpen((prev) => !prev)}
                icon={<TrendingUp className="h-4 w-4" strokeWidth={2.2} />}
              />

              {providerMenuOpen ? (
                <div
                  role="listbox"
                  aria-label="Proveedores de rendimiento"
                  className="max-h-48 overflow-y-auto rounded-[14px] bg-glass-strong border border-glass-border p-1.5 space-y-0.5 shadow-[var(--glass-shadow-md),0_0_0_1px_var(--glass-ring)]"
                >
                  {YIELD_PROVIDERS.map((p) => {
                    const rate = yieldRates[p.id];
                    const isSelected = p.id === yieldProvider;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setYieldProvider(p.id);
                          if (p.id === "mercado_pago") {
                            setYieldCreditReserves(true);
                          }
                          setProviderMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-left text-[12px] transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-foreground text-background font-semibold"
                            : "text-foreground hover:bg-pill"
                        }`}
                      >
                        <span className="truncate">{p.label}</span>
                        {rate ? (
                          <span
                            className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                              isSelected ? "text-background/85" : "text-income"
                            }`}
                          >
                            {rate.tna.toFixed(2).replace(".", ",")}% TNA
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {activeProviderRate ? (
                <p className="text-[11px] text-muted pl-0.5">
                  TNA actual:{" "}
                  <strong className="font-mono text-income tabular-nums">
                    {activeProviderRate.tna.toFixed(2).replace(".", ",")}%
                  </strong>
                  {activeProviderRate.capArs
                    ? ` · Tope remunerado: $${activeProviderRate.capArs.toLocaleString("es-AR")}`
                    : ""}
                </p>
              ) : (
                <p className="text-[11px] text-muted pl-0.5">
                  La tasa se sincroniza automáticamente cuando la API de
                  ArgentinaDatos está disponible.
                </p>
              )}
            </div>
          ) : null}

          {yieldMode === "manual" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="wallet-yield-tna"
                className="block text-[11px] font-medium text-muted pl-0.5"
              >
                Tasa Nominal Anual (% TNA)
              </label>
              <div className="relative">
                <input
                  id="wallet-yield-tna"
                  name="yield_tna"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="1000"
                  required
                  value={yieldTna}
                  onChange={(e) => setYieldTna(e.target.value)}
                  placeholder="Ej: 28.5"
                  className="w-full h-10 pl-3 pr-8 rounded-[13px] bg-glass-strong border border-border/90 font-mono text-[13px] font-semibold tabular-nums text-foreground placeholder:text-muted/60 focus:outline-none focus:ring-2 focus:ring-income/35 focus:border-income"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">
                  %
                </span>
              </div>
            </div>
          ) : null}

          {yieldMode !== "none" ? (
            <div className="pt-2 border-t border-border/60">
              <button
                type="button"
                role="switch"
                aria-checked={yieldCreditReserves}
                onClick={() => setYieldCreditReserves((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 rounded-[13px] bg-glass-strong border border-glass-border px-3 py-2.5 text-left shadow-[0_2px_8px_rgba(54,44,38,0.04),inset_0_1px_0_var(--glass-inset)] hover:bg-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-income/40"
              >
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold text-foreground leading-tight">
                    Acreditar rendimiento en cada reserva
                  </span>
                  <span className="block text-[11px] text-muted leading-snug mt-0.5">
                    Cada reserva en ARS de esta billetera recibe su rendimiento propio (como en Mercado Pago).
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full border p-[2px] transition-colors duration-200 ${
                    yieldCreditReserves
                      ? "bg-income border-[rgba(20,76,48,0.28)] shadow-[inset_0_1px_2px_rgba(20,76,48,0.25)]"
                      : "bg-pill border-border/90 shadow-[inset_0_1px_2px_rgba(54,44,38,0.12)]"
                  }`}
                >
                  <span
                    className={`h-[18px] w-[18px] rounded-full bg-surface shadow-[0_1px_3px_rgba(54,44,38,0.22)] transition-transform duration-200 ${
                      yieldCreditReserves ? "translate-x-[18px]" : "translate-x-0"
                    }`}
                  />
                </span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Nota opcional */}
        <div className="space-y-1">
          <label
            htmlFor="wallet-note"
            className="block text-xs font-semibold text-foreground pl-0.5"
          >
            Nota <span className="text-muted font-normal">(opcional)</span>
          </label>
          <div className="relative">
            <FileText className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-[15px] w-[15px] text-muted" />
            <input
              id="wallet-note"
              name="note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Alias, cuenta sueldo, caja de ahorro..."
              className="w-full h-10 pl-9 pr-3 rounded-[13px] bg-glass-strong border border-border/90 text-[13px] text-foreground placeholder:text-muted/65 shadow-[0_3px_10px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)] focus:outline-none focus:ring-2 focus:ring-brand-red/35 focus:border-brand-red"
            />
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
