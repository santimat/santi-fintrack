import { cacheLife } from "next/cache";

export interface DolarQuote {
  casa: string;
  nombre: string;
  compra: number;
  venta: number;
  fechaActualizacion: string;
}

export interface DolarBlueQuote {
  compra: number;
  venta: number;
  fechaActualizacion: string;
}

const DOLAR_BLUE_URL = "https://dolarapi.com/v1/dolares/blue";
const ALL_DOLARES_URL = "https://dolarapi.com/v1/dolares";

function normalizeQuote(raw: {
  casa?: unknown;
  nombre?: unknown;
  compra?: unknown;
  venta?: unknown;
  fechaActualizacion?: unknown;
}): DolarQuote | null {
  const compra = Number(raw.compra);
  const venta = Number(raw.venta);
  if (!Number.isFinite(compra) || !Number.isFinite(venta) || venta <= 0) {
    return null;
  }

  return {
    casa: typeof raw.casa === "string" ? raw.casa : "blue",
    nombre: typeof raw.nombre === "string" ? raw.nombre : "Dólar",
    compra,
    venta,
    fechaActualizacion:
      typeof raw.fechaActualizacion === "string" ? raw.fechaActualizacion : "",
  };
}

export async function fetchDolarBlue(): Promise<DolarBlueQuote | null> {
  "use cache";
  cacheLife("minutes");

  try {
    const res = await fetch(DOLAR_BLUE_URL, {
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) return null;

    const raw = (await res.json()) as Record<string, unknown>;
    const normalized = normalizeQuote(raw);
    if (!normalized) return null;

    return {
      compra: normalized.compra,
      venta: normalized.venta,
      fechaActualizacion: normalized.fechaActualizacion,
    };
  } catch {
    return null;
  }
}

export async function fetchAllDolares(): Promise<DolarQuote[]> {
  "use cache";
  cacheLife("minutes");

  return fetchAllDolaresFresh();
}

export async function fetchBudgetDollarRates(): Promise<{
  dolarBlue: DolarBlueQuote | null;
  dolarTarjeta: DolarQuote | null;
}> {
  const all = await fetchAllDolares();
  const blue = all.find((q) => q.casa === "blue") ?? null;
  const tarjeta = all.find((q) => q.casa === "tarjeta") ?? null;

  return {
    dolarBlue: blue
      ? {
          compra: blue.compra,
          venta: blue.venta,
          fechaActualizacion: blue.fechaActualizacion,
        }
      : null,
    dolarTarjeta: tarjeta,
  };
}

export async function fetchAllDolaresFresh(): Promise<DolarQuote[]> {
  try {
    const res = await fetch(ALL_DOLARES_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });

    if (!res.ok) return [];

    const data = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(data)) return [];

    return data
      .map((item) => normalizeQuote(item))
      .filter((item): item is DolarQuote => item !== null);
  } catch {
    return [];
  }
}
