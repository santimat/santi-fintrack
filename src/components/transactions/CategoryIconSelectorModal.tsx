"use client";

import { useId, useState, useTransition } from "react";
import {
  AlertCircle,
  Bus,
  Check,
  Coffee,
  Dumbbell,
  Gamepad2,
  GraduationCap,
  Heart,
  Home,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Utensils,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { createTransactionCategory } from "@/app/transacciones/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { ColorPicker } from "@/components/ColorPicker";
import { GlassButton } from "@/components/ui";
import { BUDGET_TAG_COLORS, normalizeHexColor } from "@/lib/constants";
import {
  CATEGORY_ICON_NAMES,
  type CategoryIconName,
  type TransactionCategory,
} from "@/lib/transactions";

const CATEGORY_ICON_COMPONENTS: Record<CategoryIconName, LucideIcon> = {
  "shopping-cart": ShoppingCart,
  utensils: Utensils,
  coffee: Coffee,
  bus: Bus,
  zap: Zap,
  home: Home,
  dumbbell: Dumbbell,
  heart: Heart,
  "shopping-bag": ShoppingBag,
  "graduation-cap": GraduationCap,
  plane: Plane,
  "gamepad-2": Gamepad2,
};

const CATEGORY_ICON_LABELS: Record<CategoryIconName, string> = {
  "shopping-cart": "Supermercado",
  utensils: "Comida",
  coffee: "Café",
  bus: "Transporte",
  zap: "Servicios",
  home: "Hogar",
  dumbbell: "Gimnasio",
  heart: "Salud",
  "shopping-bag": "Compras",
  "graduation-cap": "Educación",
  plane: "Viajes",
  "gamepad-2": "Ocio",
};

export function CategoryIconGlyph({
  icon,
  className = "h-4 w-4",
  strokeWidth = 2,
}: {
  icon: CategoryIconName;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon = CATEGORY_ICON_COMPONENTS[icon] ?? ShoppingCart;
  return <Icon className={className} strokeWidth={strokeWidth} />;
}

export function inferCategoryIcon(name: string): CategoryIconName | null {
  const lower = name.trim().toLocaleLowerCase("es-AR");
  if (!lower) return null;
  if (/(super|mercado|coto|dia|carrefour|almac|aliment)/.test(lower)) {
    return "shopping-cart";
  }
  if (/(comida|restaur|cena|almuerz|salida|delivery|pizza|sushi)/.test(lower)) {
    return "utensils";
  }
  if (/(caf[eé]|desayun|meriend|starbucks)/.test(lower)) return "coffee";
  if (/(transporte|sube|bondi|colectiv|uber|cabify|nafta|auto|tren|subte)/.test(lower)) {
    return "bus";
  }
  if (/(servicio|luz|gas|agua|internet|wifi|celular|energia|energía)/.test(lower)) {
    return "zap";
  }
  if (/(alquiler|expensa|hogar|casa|depto|mueble)/.test(lower)) return "home";
  if (/(gimnasio|gym|deporte|entren|crossfit)/.test(lower)) return "dumbbell";
  if (/(salud|farmacia|m[eé]dic|obra social|prepaga)/.test(lower)) return "heart";
  if (/(compra|ropa|shopping|zapatilla|indument)/.test(lower)) {
    return "shopping-bag";
  }
  if (/(facu|univer|curso|educaci|libro|colegio|estudi)/.test(lower)) {
    return "graduation-cap";
  }
  if (/(viaje|vuelo|vacacion|hotel|turism)/.test(lower)) return "plane";
  if (/(juego|steam|ocio|cine|spotify|netflix|entreten)/.test(lower)) {
    return "gamepad-2";
  }
  return null;
}

function getContrastTextColor(hex: string): string {
  const clean = normalizeHexColor(hex, "#234E6B").replace("#", "");
  const num = Number.parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65 ? "#141211" : "#FFFBF7";
}

interface CategoryIconSelectorModalProps {
  open: boolean;
  kind: "expense" | "income";
  initialName?: string;
  onClose: () => void;
  onCreated: (category: TransactionCategory, persisted: boolean) => void;
}

export function CategoryIconSelectorModal({
  open,
  kind,
  initialName = "",
  onClose,
  onCreated,
}: CategoryIconSelectorModalProps) {
  const formId = useId();
  const [name, setName] = useState(initialName);
  const [icon, setIcon] = useState<CategoryIconName>("dumbbell");
  const [color, setColor] = useState<string>(BUDGET_TAG_COLORS[3].hex);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const normalizedColor = normalizeHexColor(color, BUDGET_TAG_COLORS[3].hex);
  const contrastText = getContrastTextColor(normalizedColor);
  const previewLabel = name.trim() || "Gimnasio";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Ingresá un nombre para la categoría.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await createTransactionCategory({
        kind,
        name: cleanName,
        icon,
        color: normalizedColor,
      });

      if (res.status === "error" || !res.category) {
        setError(res.message ?? "No se pudo crear la categoría.");
        return;
      }

      onCreated(res.category, res.persisted);
      setName("");
      onClose();
    });
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title={kind === "income" ? "Nueva etiqueta" : "Nueva categoría"}
      description="Elegí nombre, ícono y color de acento"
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
            tone="primary"
            size="md"
            type="submit"
            form={formId}
            loading={isPending}
            icon={<Check className="h-4 w-4" strokeWidth={2.4} />}
            label={isPending ? "Guardando..." : "Agregar categoría"}
          />
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Vista previa */}
        <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-glass-border shadow-[inset_0_1px_0_var(--glass-inset)] px-3.5 py-2.5 flex items-center justify-between gap-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
            Vista previa
          </span>
          <span
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[13px] font-semibold shadow-[0_2px_8px_rgba(74,62,54,0.10),inset_0_1px_0_rgba(255,255,255,0.22)] transition-colors"
            style={{ backgroundColor: normalizedColor, color: contrastText }}
          >
            <CategoryIconGlyph icon={icon} className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span className="truncate max-w-[180px]">{previewLabel}</span>
          </span>
        </div>

        {/* Nombre */}
        <div className="space-y-1.5">
          <label
            htmlFor="new-cat-name"
            className="block text-xs font-semibold text-foreground"
          >
            Nombre
          </label>
          <input
            id="new-cat-name"
            type="text"
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={kind === "income" ? "Ej: Honorarios" : "Ej: Gimnasio"}
            className="w-full h-11 px-3.5 rounded-[14px] bg-glass-strong border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-sm font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
          />
        </div>

        {/* Ícono */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-foreground">
            Ícono
          </span>
          <div className="rounded-[var(--radius-lg)] bg-glass-subtle border border-glass-border p-3 shadow-[inset_0_1px_0_var(--glass-inset)] grid grid-cols-6 gap-2">
            {CATEGORY_ICON_NAMES.map((iconName) => {
              const selected = icon === iconName;
              return (
                <button
                  key={iconName}
                  type="button"
                  onClick={() => setIcon(iconName)}
                  aria-label={CATEGORY_ICON_LABELS[iconName]}
                  aria-pressed={selected}
                  title={CATEGORY_ICON_LABELS[iconName]}
                  className={`aspect-square rounded-[12px] inline-flex items-center justify-center border transition-all duration-180 cursor-pointer active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/50 ${
                    selected
                      ? "bg-foreground text-background border-transparent shadow-[0_3px_8px_rgba(74,62,54,0.12)]"
                      : "bg-glass-strong border-glass-border text-muted hover:text-foreground hover:bg-surface shadow-[0_2px_6px_rgba(54,44,38,0.05),inset_0_1px_0_var(--glass-inset)]"
                  }`}
                >
                  <CategoryIconGlyph icon={iconName} className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Color libre (ColorPicker global) */}
        <ColorPicker value={color} onChange={setColor} label="Color" />
      </form>
    </BottomSheet>
  );
}
