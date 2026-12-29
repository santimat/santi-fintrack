import { cacheLife } from "next/cache";
import { diffIsoDatesInDays } from "@/lib/installments";
import { YIELD_PROVIDERS, type YieldProviderRate } from "@/lib/yields";

const OTROS_URL = "https://api.argentinadatos.com/v1/finanzas/fci/otros/ultimo";
const FCI_ULTIMO_URL =
  "https://api.argentinadatos.com/v1/finanzas/fci/mercadoDinero/ultimo";
const FCI_PENULTIMO_URL =
  "https://api.argentinadatos.com/v1/finanzas/fci/mercadoDinero/penultimo";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function fetchJsonSafe(
  url: string
): Promise<Array<Record<string, unknown>>> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    return Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
  } catch {
    return [];
  }
}

export async function fetchWalletYieldRates(): Promise<
  Record<string, YieldProviderRate>
> {
  "use cache";
  cacheLife("hours");

  const [otrosRows, fciUltimoRows, fciPenultimoRows] = await Promise.all([
    fetchJsonSafe(OTROS_URL),
    fetchJsonSafe(FCI_ULTIMO_URL),
    fetchJsonSafe(FCI_PENULTIMO_URL),
  ]);

  const otrosByFund = new Map<string, Record<string, unknown>>();
  for (const row of otrosRows) {
    const name =
      typeof row.fondo === "string" ? row.fondo.trim().toUpperCase() : "";
    if (name) otrosByFund.set(name, row);
  }

  const fciUltimoByFund = new Map<string, Record<string, unknown>>();
  for (const row of fciUltimoRows) {
    const name = typeof row.fondo === "string" ? row.fondo.trim() : "";
    if (name) fciUltimoByFund.set(name, row);
  }

  const fciPenultimoByFund = new Map<string, Record<string, unknown>>();
  for (const row of fciPenultimoRows) {
    const name = typeof row.fondo === "string" ? row.fondo.trim() : "";
    if (name) fciPenultimoByFund.set(name, row);
  }

  const result: Record<string, YieldProviderRate> = {};

  for (const provider of YIELD_PROVIDERS) {
    if (provider.source === "otros") {
      const row = otrosByFund.get(provider.fundName.toUpperCase());
      if (!row) continue;
      const rawTna = Number(row.tna);
      if (!Number.isFinite(rawTna) || rawTna <= 0) continue;
      const tnaPct = rawTna <= 5 ? round2(rawTna * 100) : round2(rawTna);
      const rawTope = Number(row.tope);
      const capArs =
        Number.isFinite(rawTope) && rawTope > 0 ? round2(rawTope) : null;
      const fecha =
        typeof row.fecha === "string" && /^\d{4}-\d{2}-\d{2}/.test(row.fecha)
          ? row.fecha.slice(0, 10)
          : null;
      const note =
        typeof row.condicionesCorto === "string" && row.condicionesCorto.trim()
          ? row.condicionesCorto.trim()
          : null;

      result[provider.id] = {
        providerId: provider.id,
        label: provider.label,
        tna: tnaPct,
        capArs,
        updatedAt: fecha,
        note,
      };
      continue;
    }

    const ultimo = fciUltimoByFund.get(provider.fundName);
    const penultimo = fciPenultimoByFund.get(provider.fundName);
    if (!ultimo || !penultimo) continue;

    const vcpUltimo = Number(ultimo.vcp);
    const vcpPenultimo = Number(penultimo.vcp);
    const fechaUltimo =
      typeof ultimo.fecha === "string" ? ultimo.fecha.slice(0, 10) : "";
    const fechaPenultimo =
      typeof penultimo.fecha === "string" ? penultimo.fecha.slice(0, 10) : "";

    if (
      !Number.isFinite(vcpUltimo) ||
      !Number.isFinite(vcpPenultimo) ||
      vcpUltimo <= 0 ||
      vcpPenultimo <= 0 ||
      !fechaUltimo ||
      !fechaPenultimo
    ) {
      continue;
    }

    const daysDiff = diffIsoDatesInDays(fechaPenultimo, fechaUltimo);
    if (daysDiff <= 0) continue;

    const periodReturn = vcpUltimo / vcpPenultimo - 1;
    if (periodReturn <= 0) continue;

    const tnaPct = round2((periodReturn / daysDiff) * 365 * 100);
    if (!Number.isFinite(tnaPct) || tnaPct <= 0) continue;

    result[provider.id] = {
      providerId: provider.id,
      label: provider.label,
      tna: tnaPct,
      capArs: null,
      updatedAt: fechaUltimo,
      note: "FCI Money Market (CAFCI)",
    };
  }

  return result;
}
