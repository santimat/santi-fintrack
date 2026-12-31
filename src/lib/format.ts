const currencyFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const usdNumberFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatCurrency(amount: number): string {
  return currencyFormatter.format(amount);
}

export function formatUsd(amount: number): string {
  return `US$ ${usdNumberFormatter.format(amount)}`;
}

/**
 * Formatea una fecha YYYY-MM-DD sin corrimiento de zona horaria UTC.
 */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return dateFormatter.format(new Date(year, month - 1, day));
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Devuelve la fecha YYYY-MM-DD actual en horario de Argentina (ej: "2026-12-28").
 */
export function getTodayArgentinaIsoDate(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Devuelve la clave YYYY-MM actual en horario de Argentina (ej: "2026-12").
 */
export function getCurrentArgentinaMonthKey(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  return year && month ? `${year}-${month}` : "";
}

/**
 * Convierte un número (ej: 12500.5) al formato de edición argentino ("12.500,5").
 */
export function formatArsFromNumber(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "";
  const fixed = Number.isInteger(amount)
    ? String(amount)
    : amount.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return formatArsInput(fixed.replace(".", ","));
}

/**
 * Formatea un monto en vivo con formato argentino:
 * miles con punto (.) y hasta 2 decimales con coma (,).
 * Ej: "1000" -> "1.000", "12500,5" -> "12.500,5"
 */
export function formatArsInput(raw: string): string {
  const cleaned = raw.replace(/[^\d,]/g, "");
  if (!cleaned) return "";

  const commaIndex = cleaned.indexOf(",");
  const hasComma = commaIndex !== -1;

  let intPart = hasComma ? cleaned.slice(0, commaIndex) : cleaned;
  const decPart = hasComma
    ? cleaned
        .slice(commaIndex + 1)
        .replace(/,/g, "")
        .slice(0, 2)
    : "";

  if (intPart.length > 1) {
    intPart = intPart.replace(/^0+/, "") || "0";
  } else if (!intPart && hasComma) {
    intPart = "0";
  }

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return hasComma ? `${formattedInt},${decPart}` : formattedInt;
}

/**
 * Formatea un monto en vivo preservando la posición exacta del cursor (caret)
 * para evitar saltos visuales al insertar o quitar separadores de miles.
 */
export function formatArsInputWithCaret(
  raw: string,
  caret: number | null
): { value: string; caret: number | null } {
  const value = formatArsInput(raw);
  if (caret === null) return { value, caret: null };

  const beforeCaret = raw.slice(0, caret);
  let meaningfulBefore = 0;
  let seenComma = false;
  for (let i = 0; i < beforeCaret.length; i++) {
    const ch = beforeCaret[i];
    if (ch >= "0" && ch <= "9") {
      meaningfulBefore++;
    } else if (ch === "," && !seenComma) {
      seenComma = true;
      meaningfulBefore++;
    }
  }

  if (meaningfulBefore === 0) {
    return { value, caret: 0 };
  }

  let seen = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if ((ch >= "0" && ch <= "9") || ch === ",") {
      seen++;
      if (seen === meaningfulBefore) {
        return { value, caret: i + 1 };
      }
    }
  }

  return { value, caret: value.length };
}

/**
 * Valida si una inserción de texto en un input de monto ARS es válida antes
 * de que el navegador la pinte (evita el flash de caracteres rechazados).
 */
export function isValidArsBeforeInput(
  currentValue: string,
  selectionStart: number | null,
  selectionEnd: number | null,
  insertedData: string
): boolean {
  if (!insertedData) return true;
  if (!/^[\d,]+$/.test(insertedData)) return false;

  const start = selectionStart ?? currentValue.length;
  const end = selectionEnd ?? start;
  const candidate =
    currentValue.slice(0, start) + insertedData + currentValue.slice(end);

  const commas = candidate.match(/,/g);
  if (commas && commas.length > 1) return false;

  const commaIdx = candidate.indexOf(",");
  if (commaIdx !== -1) {
    const decimals = candidate.slice(commaIdx + 1).replace(/\./g, "");
    if (decimals.length > 2) return false;
  }

  return true;
}

/**
 * Convierte un monto formateado en formato argentino ("1.250,50")
 * a string numérico estándar ("1250.50") para enviar al servidor.
 */
export function parseArsInput(formatted: string): string {
  if (!formatted) return "";
  const normalized = formatted.replace(/\./g, "").replace(",", ".");
  return normalized.endsWith(".") ? normalized.slice(0, -1) : normalized;
}
