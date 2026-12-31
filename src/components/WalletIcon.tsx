"use client";

import { useState } from "react";
import {
  Banknote,
  Landmark,
  Smartphone,
  Wallet as WalletIconLucide,
} from "lucide-react";
import type { WalletKind } from "@/lib/wallets";

export const CUSTOM_WALLET_ID = "custom";

export interface WalletBrandPreset {
  id: string;
  name: string;
  category: string;
  kind: WalletKind;
  /** Accent color suggested for the wallet card & badge */
  color: string;
  /** Background color for the app-icon tile inside pickers */
  tileBg: string;
  /** Foreground color for the brand mark inside the app-icon tile */
  tileFg: string;
  /** Optional ArgentinaDatos yield provider ID */
  yieldProvider?: string;
  /** Normalized search & match aliases */
  keywords: ReadonlyArray<string>;
}

export const POPULAR_WALLET_BRANDS: ReadonlyArray<WalletBrandPreset> = [
  {
    id: "mercado_pago",
    name: "Mercado Pago",
    category: "Billetera virtual",
    kind: "wallet",
    color: "#009EE3",
    tileBg: "#009EE3",
    tileFg: "#FFFFFF",
    yieldProvider: "mercado_pago",
    keywords: ["mercado pago", "mercadopago", "mp", "mercado fondo", "meli"],
  },
  {
    id: "uala",
    name: "Ualá",
    category: "Billetera virtual",
    kind: "wallet",
    color: "#2C4BFF",
    tileBg: "#2C4BFF",
    tileFg: "#FFFFFF",
    yieldProvider: "uala",
    keywords: ["uala", "uala plus", "uala bis"],
  },
  {
    id: "naranja_x",
    name: "Naranja X",
    category: "Billetera virtual",
    kind: "wallet",
    color: "#EA580C",
    tileBg: "#FF5A00",
    tileFg: "#FFFFFF",
    yieldProvider: "naranja_x",
    keywords: ["naranja x", "naranjax", "nx", "naranja"],
  },
  {
    id: "personal_pay",
    name: "Personal Pay",
    category: "Billetera virtual",
    kind: "wallet",
    color: "#0284C7",
    tileBg: "#00A0E3",
    tileFg: "#FFFFFF",
    keywords: ["personal pay", "personalpay", "ppay"],
  },
  {
    id: "brubank",
    name: "Brubank",
    category: "Banco digital",
    kind: "bank",
    color: "#6136B5",
    tileBg: "#6136B5",
    tileFg: "#FFFFFF",
    yieldProvider: "brubank",
    keywords: ["brubank", "bru bank", "bru"],
  },
  {
    id: "lemon",
    name: "Lemon Cash",
    category: "Billetera crypto / ARS",
    kind: "wallet",
    color: "#1E6B45",
    tileBg: "#121614",
    tileFg: "#8CFF00",
    keywords: ["lemon", "lemon cash", "lemoncash"],
  },
  {
    id: "belo",
    name: "Belo",
    category: "Billetera crypto / ARS",
    kind: "wallet",
    color: "#4F46E5",
    tileBg: "#4F46E5",
    tileFg: "#FFFFFF",
    yieldProvider: "belo",
    keywords: ["belo", "belo app"],
  },
  {
    id: "fiwind",
    name: "Fiwind",
    category: "Billetera crypto / ARS",
    kind: "wallet",
    color: "#1E40AF",
    tileBg: "#1E40AF",
    tileFg: "#FFFFFF",
    yieldProvider: "fiwind",
    keywords: ["fiwind"],
  },
  {
    id: "prex",
    name: "Prex",
    category: "Billetera virtual",
    kind: "wallet",
    color: "#0EA5E9",
    tileBg: "#0EA5E9",
    tileFg: "#FFFFFF",
    keywords: ["prex", "prex ar", "prex argentina"],
  },
  {
    id: "astropay",
    name: "AstroPay",
    category: "Billetera virtual",
    kind: "wallet",
    color: "#1E293B",
    tileBg: "#0F172A",
    tileFg: "#FFFFFF",
    keywords: ["astropay", "astro pay"],
  },
  {
    id: "modo",
    name: "MODO",
    category: "Billetera bancaria",
    kind: "wallet",
    color: "#009E68",
    tileBg: "#00B578",
    tileFg: "#FFFFFF",
    keywords: ["modo", "modo app"],
  },
  {
    id: "cocos",
    name: "Cocos",
    category: "Inversión / Billetera",
    kind: "wallet",
    color: "#6D28D9",
    tileBg: "#7C3AED",
    tileFg: "#FFFFFF",
    yieldProvider: "cocos",
    keywords: ["cocos", "cocos capital", "cocos ahorro"],
  },
  {
    id: "reba",
    name: "Reba",
    category: "Banco digital",
    kind: "bank",
    color: "#008B84",
    tileBg: "#00A19A",
    tileFg: "#FFFFFF",
    yieldProvider: "reba",
    keywords: ["reba", "rebanking"],
  },
  {
    id: "arq",
    name: "ARQ",
    category: "Billetera virtual",
    kind: "wallet",
    color: "#2E2A28",
    tileBg: "#2E2A28",
    tileFg: "#FFFFFF",
    keywords: ["arq"],
  },
  {
    id: "galicia",
    name: "Banco Galicia",
    category: "Banco",
    kind: "bank",
    color: "#D9560A",
    tileBg: "#E85D04",
    tileFg: "#FFFFFF",
    keywords: ["banco galicia", "galicia", "galicia mas"],
  },
  {
    id: "santander",
    name: "Santander",
    category: "Banco",
    kind: "bank",
    color: "#D90000",
    tileBg: "#EC0000",
    tileFg: "#FFFFFF",
    keywords: ["santander", "banco santander", "santander rio"],
  },
  {
    id: "bbva",
    name: "BBVA",
    category: "Banco",
    kind: "bank",
    color: "#004481",
    tileBg: "#004481",
    tileFg: "#FFFFFF",
    keywords: ["bbva", "banco bbva", "bbva frances", "frances", "banco frances"],
  },
  {
    id: "bna",
    name: "Banco Nación",
    category: "Banco",
    kind: "bank",
    color: "#0066B3",
    tileBg: "#0066B3",
    tileFg: "#FFFFFF",
    yieldProvider: "bna",
    keywords: ["banco nacion", "nacion", "bna", "bna+", "bna plus", "banco de la nacion"],
  },
  {
    id: "bapro",
    name: "Banco Provincia",
    category: "Banco",
    kind: "bank",
    color: "#008B45",
    tileBg: "#008B45",
    tileFg: "#FFFFFF",
    keywords: ["banco provincia", "bapro", "provincia", "cuenta dni", "cuentadni"],
  },
  {
    id: "macro",
    name: "Banco Macro",
    category: "Banco",
    kind: "bank",
    color: "#003B73",
    tileBg: "#003B73",
    tileFg: "#FFFFFF",
    keywords: ["banco macro", "macro"],
  },
  {
    id: "icbc",
    name: "ICBC",
    category: "Banco",
    kind: "bank",
    color: "#C4161C",
    tileBg: "#C4161C",
    tileFg: "#FFFFFF",
    keywords: ["icbc", "banco icbc"],
  },
  {
    id: "supervielle",
    name: "Supervielle",
    category: "Banco",
    kind: "bank",
    color: "#C91C22",
    tileBg: "#D61F26",
    tileFg: "#FFFFFF",
    yieldProvider: "supervielle",
    keywords: ["supervielle", "banco supervielle"],
  },
  {
    id: "efectivo",
    name: "Efectivo",
    category: "Dinero físico",
    kind: "cash",
    color: "#15803D",
    tileBg: "#15803D",
    tileFg: "#FFFFFF",
    keywords: ["efectivo", "cash", "billetes", "billetera fisica"],
  },
];

export const WALLET_BRAND_BY_ID = new Map<string, WalletBrandPreset>(
  POPULAR_WALLET_BRANDS.map((brand) => [brand.id, brand])
);

function normalizeWalletText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const BRAND_MATCH_TERMS: ReadonlyArray<{
  term: string;
  brand: WalletBrandPreset;
}> = POPULAR_WALLET_BRANDS.flatMap((brand) => {
  const terms = new Set<string>([
    normalizeWalletText(brand.name),
    ...brand.keywords.map(normalizeWalletText),
  ]);
  return [...terms]
    .filter(Boolean)
    .map((term) => ({ term, brand }));
}).sort((a, b) => b.term.length - a.term.length);

export function resolveWalletBrand(
  name: string | null | undefined
): WalletBrandPreset | null {
  if (!name) return null;
  const normalized = normalizeWalletText(name);
  if (!normalized) return null;

  for (const entry of BRAND_MATCH_TERMS) {
    if (normalized === entry.term) return entry.brand;
  }

  for (const entry of BRAND_MATCH_TERMS) {
    const paddedHaystack = ` ${normalized} `;
    if (paddedHaystack.includes(` ${entry.term} `)) {
      return entry.brand;
    }
  }

  return null;
}

const WALLET_BRAND_LOGO_IDS = new Set<string>(
  POPULAR_WALLET_BRANDS.filter((brand) => brand.id !== "efectivo").map(
    (brand) => brand.id
  )
);

function renderKindIcon(kind: WalletKind | null | undefined, className: string) {
  switch (kind) {
    case "cash":
      return <Banknote className={className} />;
    case "bank":
      return <Landmark className={className} />;
    case "wallet":
      return <Smartphone className={className} />;
    default:
      return <WalletIconLucide className={className} />;
  }
}

export function WalletBrandMark({
  brandId,
  className = "h-4 w-4",
}: {
  brandId: string;
  className?: string;
}) {
  const [failedBrandId, setFailedBrandId] = useState<string | null>(null);

  if (brandId === "efectivo") {
    return <Banknote className={className} strokeWidth={2.1} />;
  }

  if (WALLET_BRAND_LOGO_IDS.has(brandId) && failedBrandId !== brandId) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={`/icons/wallets/${brandId}.webp`}
        alt=""
        width={96}
        height={96}
        loading="lazy"
        decoding="async"
        onError={() => setFailedBrandId(brandId)}
        className="h-full w-full object-cover rounded-[inherit]"
      />
    );
  }

  const fallbackKind = WALLET_BRAND_BY_ID.get(brandId)?.kind;
  return renderKindIcon(fallbackKind, className);
}

export function WalletBrandTile({
  brand,
  size = "sm",
  className = "",
}: {
  brand: WalletBrandPreset;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const sizeClasses =
    size === "xs"
      ? { box: "h-[26px] w-[26px] rounded-[8px]", mark: "h-[15px] w-[15px]" }
      : size === "md"
        ? { box: "h-9 w-9 rounded-[11px]", mark: "h-5 w-5" }
        : { box: "h-[30px] w-[30px] rounded-[9px]", mark: "h-[17px] w-[17px]" };

  const hasLogo = WALLET_BRAND_LOGO_IDS.has(brand.id);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden shadow-[0_2px_6px_rgba(54,44,38,0.14),inset_0_1px_0_rgba(255,255,255,0.22)] ${hasLogo ? "p-0" : ""} ${sizeClasses.box} ${className}`}
      style={{ backgroundColor: brand.tileBg, color: brand.tileFg }}
    >
      <WalletBrandMark
        brandId={brand.id}
        className={hasLogo ? "h-full w-full" : sizeClasses.mark}
      />
    </span>
  );
}

interface WalletIconProps {
  kind: WalletKind | null | undefined;
  name?: string;
  className?: string;
}

export function WalletIcon({
  kind,
  name,
  className = "h-4 w-4",
}: WalletIconProps) {
  const brand = resolveWalletBrand(name);
  if (brand) {
    return <WalletBrandMark brandId={brand.id} className={className} />;
  }

  return renderKindIcon(kind, className);
}
