import { cacheLife } from "next/cache";
import { diffIsoDatesInDays } from "@/lib/installments";
import { YIELD_PROVIDERS, type YieldProviderRate } from "@/lib/yields";

const OTROS_URL = "https://api.argentinadatos.com/v1/finanzas/fci/otros/ultimo";
const FCI_ULTIMO_URL =
  "https://api.argentinadatos.com/v1/finanzas/fci/mercadoDinero/ultimo";
const FCI_PENULTIMO_URL =
  "https://api.argentinadatos.com/v1/finanzas/fci/mercadoDinero/penultimo";
const FCI_HISTORY_BASE_URL =
  "https://api.argentinadatos.com/v1/finanzas/fci/mercadoDinero";

const FCI_30D_OFFSETS = [-30, -31, -29, -32] as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function addDaysIso(iso: string, days: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days)
  );
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function fetchJsonSafe(
  url: string,
  timeoutMs = 4500
): Promise<Array<Record<string, unknown>>> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    return Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
  } catch {
    return [];
  }
}

function indexByFundName(
  rows: Array<Record<string, unknown>>
): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const name = typeof row.fondo === "string" ? row.fondo.trim() : "";
    if (name) map.set(name, row);
  }
  return map;
}

function computeAnnualizedTnaFromVcp(
  vcpUltimo: number,
  fechaUltimo: string,
  vcpBase: number,
  fechaBase: string,
  minDaysDiff = 1
): number | null {
  if (
    !Number.isFinite(vcpUltimo) ||
    !Number.isFinite(vcpBase) ||
    vcpUltimo <= 0 ||
    vcpBase <= 0 ||
    !fechaUltimo ||
    !fechaBase
  ) {
    return null;
  }

  const daysDiff = diffIsoDatesInDays(fechaBase, fechaUltimo);
  if (daysDiff < minDaysDiff) return null;

  const periodReturn = vcpUltimo / vcpBase - 1;
  if (periodReturn <= 0) return null;

  const tnaPct = round2((periodReturn / daysDiff) * 365 * 100);
  if (!Number.isFinite(tnaPct) || tnaPct <= 0) return null;
  return tnaPct;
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

  const fciUltimoByFund = indexByFundName(fciUltimoRows);
  const fciPenultimoByFund = indexByFundName(fciPenultimoRows);

  // Recolectar fechas únicas de los FCI configurados para pedir snapshots ~30 días atrás en paralelo
  const candidateHistoryDates = new Set<string>();
  for (const provider of YIELD_PROVIDERS) {
    if (provider.source !== "fci") continue;
    const ultimo = fciUltimoByFund.get(provider.fundName);
    const fechaUltimo =
      typeof ultimo?.fecha === "string" ? ultimo.fecha.slice(0, 10) : "";
    if (!fechaUltimo) continue;
    for (const offset of FCI_30D_OFFSETS) {
      const targetIso = addDaysIso(fechaUltimo, offset);
      if (targetIso) candidateHistoryDates.add(targetIso);
    }
  }

  const historySnapshotsByDate = new Map<
    string,
    Map<string, Record<string, unknown>>
  >();

  if (candidateHistoryDates.size > 0) {
    const entries = await Promise.all(
      Array.from(candidateHistoryDates).map(async (iso) => {
        const [y, m, d] = iso.split("-");
        const rows = await fetchJsonSafe(
          `${FCI_HISTORY_BASE_URL}/${y}/${m}/${d}`,
          3500
        );
        return [iso, indexByFundName(rows)] as const;
      })
    );
    for (const [iso, byFund] of entries) {
      if (byFund.size > 0) {
        historySnapshotsByDate.set(iso, byFund);
      }
    }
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
        referenceTna30d: null,
        source: "otros",
      };
      continue;
    }

    const ultimo = fciUltimoByFund.get(provider.fundName);
    if (!ultimo) continue;

    const vcpUltimo = Number(ultimo.vcp);
    const fechaUltimo =
      typeof ultimo.fecha === "string" ? ultimo.fecha.slice(0, 10) : "";
    if (!Number.isFinite(vcpUltimo) || vcpUltimo <= 0 || !fechaUltimo) {
      continue;
    }

    // 1. Calcular TNA real del último VCP publicado (ultimo vs penultimo)
    let dailyTna: number | null = null;
    const penultimo = fciPenultimoByFund.get(provider.fundName);
    if (penultimo) {
      const vcpPenultimo = Number(penultimo.vcp);
      const fechaPenultimo =
        typeof penultimo.fecha === "string"
          ? penultimo.fecha.slice(0, 10)
          : "";
      dailyTna = computeAnnualizedTnaFromVcp(
        vcpUltimo,
        fechaUltimo,
        vcpPenultimo,
        fechaPenultimo,
        1
      );
    }

    // 2. Calcular TNA anualizada de referencia sobre ventana de ~30 días
    let referenceTna30d: number | null = null;
    for (const offset of FCI_30D_OFFSETS) {
      const targetIso = addDaysIso(fechaUltimo, offset);
      if (!targetIso) continue;
      const snapshot = historySnapshotsByDate.get(targetIso);
      const histRow = snapshot?.get(provider.fundName);
      if (!histRow) continue;

      const vcpHist = Number(histRow.vcp);
      const fechaHist =
        typeof histRow.fecha === "string"
          ? histRow.fecha.slice(0, 10)
          : targetIso;

      const candidateTna = computeAnnualizedTnaFromVcp(
        vcpUltimo,
        fechaUltimo,
        vcpHist,
        fechaHist,
        15
      );
      if (candidateTna !== null) {
        referenceTna30d = candidateTna;
        break;
      }
    }

    // 3. Usar VCP diario como tasa principal; fallback a TNA 30d solo si falla penultimo
    const tnaPct = dailyTna ?? referenceTna30d;
    if (tnaPct === null) continue;

    result[provider.id] = {
      providerId: provider.id,
      label: provider.label,
      tna: tnaPct,
      capArs: null,
      updatedAt: fechaUltimo,
      note:
        dailyTna !== null
          ? "FCI Money Market (VCP diario CAFCI)"
          : referenceTna30d !== null
            ? "FCI Money Market (TNA 30d CAFCI)"
            : "FCI Money Market (CAFCI)",
      referenceTna30d,
      source: "fci",
    };
  }

  return result;
}
