import { normalizeKey as normalizeTagKey } from "@/lib/transactions";

export type CsvImportKind = "income" | "expense" | "transfer";

export type CsvAmountMode = "single" | "split";

export interface CsvColumnMapping {
  dateIndex: number;
  descriptionIndex: number;
  secondaryDescriptionIndex: number | null;
  amountMode: CsvAmountMode;
  amountIndex: number | null;
  creditIndex: number | null;
  debitIndex: number | null;
}

export interface ParsedCsvDocument {
  delimiter: string;
  headerRowIndex: number;
  headers: string[];
  rawRows: string[][];
  detectedSource: string | null;
  suggestedPaymentMethod: string;
  mapping: CsvColumnMapping;
}

export interface ExistingMovementSignature {
  kind: CsvImportKind;
  date: string;
  amount: number;
}

export interface PreviewImportRow {
  rowId: string;
  selected: boolean;
  kind: CsvImportKind;
  /** Signo original del extracto (+ entrada, - salida) para orientar transferencias */
  direction: "in" | "out";
  date: string;
  amount: number;
  rawDescription: string;
  label: string;
  note: string;
  reserveId: string;
  counterpartyWalletId: string;
  isPossibleDuplicate: boolean;
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * RFC-4180 compliant CSV parser supporting custom delimiters and quoted newlines.
 */
export function parseCsvMatrix(text: string, delimiter: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];

    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i += 1;
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows;
}

function countDelimiterOutsideQuotes(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && ch === delimiter) {
      count += 1;
    }
  }
  return count;
}

export function detectDelimiter(text: string): string {
  const sampleLines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 20);

  const candidates = [";", ",", "\t"] as const;
  let best: string = ";";
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines
      .map((line) => countDelimiterOutsideQuotes(line, delim))
      .filter((c) => c > 0);
    if (counts.length === 0) continue;

    // Prefer delimiter that appears consistently across multiple rows with >= 2 columns
    const maxCount = Math.max(...counts);
    const total = counts.reduce((acc, c) => acc + c, 0);
    const score = total + counts.length * 3 + maxCount;
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }

  return best;
}

const DATE_HEADER_PATTERNS = [
  "release_date",
  "fecha_de_creacion",
  "fecha_creacion",
  "fecha_operacion",
  "fecha_movimiento",
  "fecha_valor",
  "fecha",
  "date",
  "created_at",
  "dia",
];

const DESCRIPTION_HEADER_PATTERNS = [
  "transaction_type",
  "tipo_de_operacion",
  "tipo_operacion",
  "descripcion",
  "concepto",
  "detalle",
  "motivo",
  "operacion",
  "movimiento",
  "description",
  "tipo",
];

const SECONDARY_DESC_PATTERNS = [
  "contraparte",
  "destinatario",
  "origen",
  "comercio",
  "referencia",
  "reference_id",
  "beneficiario",
  "titular",
  "razon_social",
  "observaciones",
  "nota",
];

const SINGLE_AMOUNT_PATTERNS = [
  "transaction_net_amount",
  "valor_neto",
  "monto_neto",
  "importe_neto",
  "net_amount",
  "monto",
  "importe",
  "valor",
  "amount",
  "total",
];

const CREDIT_PATTERNS = [
  "credito",
  "creditos",
  "credit",
  "ingreso",
  "ingresos",
  "entrada",
  "haber",
  "deposito",
];

const DEBIT_PATTERNS = [
  "debito",
  "debitos",
  "debit",
  "egreso",
  "egresos",
  "gasto",
  "gastos",
  "salida",
  "debe",
];

function matchPatternScore(headerNorm: string, patterns: string[]): number {
  for (let i = 0; i < patterns.length; i++) {
    const pat = patterns[i];
    if (headerNorm === pat) return 100 - i;
    if (headerNorm.includes(pat)) return 50 - i;
  }
  return 0;
}

function scoreHeaderRow(cells: string[]): number {
  const nonEmpty = cells.filter((c) => c.trim().length > 0);
  if (nonEmpty.length < 2) return 0;

  let hasDate = false;
  let hasAmount = false;
  let hasDesc = false;
  let score = 0;

  for (const cell of cells) {
    const norm = normalizeHeader(cell);
    if (!norm) continue;

    // Ignore Mercado Pago top summary banner ("INITIAL_BALANCE;CREDITS;DEBITS;FINAL_BALANCE")
    if (norm === "initial_balance" || norm === "saldo_inicial") {
      score -= 80;
    }

    const dScore = matchPatternScore(norm, DATE_HEADER_PATTERNS);
    if (dScore > 0) {
      hasDate = true;
      score += dScore;
    }

    const aScore = Math.max(
      matchPatternScore(norm, SINGLE_AMOUNT_PATTERNS),
      matchPatternScore(norm, CREDIT_PATTERNS),
      matchPatternScore(norm, DEBIT_PATTERNS)
    );
    if (aScore > 0) {
      hasAmount = true;
      score += aScore;
    }

    const descScore = matchPatternScore(norm, DESCRIPTION_HEADER_PATTERNS);
    if (descScore > 0) {
      hasDesc = true;
      score += descScore;
    }
  }

  if (hasDate && hasAmount) score += 120;
  if (hasDate && hasAmount && hasDesc) score += 80;
  return score;
}

function findBestColumnIndex(
  headers: string[],
  patterns: string[],
  exclude: Set<number> = new Set()
): number | null {
  let bestIdx: number | null = null;
  let bestScore = 0;

  for (let i = 0; i < headers.length; i++) {
    if (exclude.has(i)) continue;
    const norm = normalizeHeader(headers[i]);
    if (!norm) continue;
    const score = matchPatternScore(norm, patterns);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

function detectSourceAndPaymentMethod(
  fileName: string,
  headers: string[],
  rawText: string
): { source: string | null; paymentMethod: string } {
  const lowerName = fileName.toLowerCase();
  const normHeaders = headers.map(normalizeHeader);
  const lowerHead = rawText.slice(0, 800).toLowerCase();

  if (
    normHeaders.includes("release_date") ||
    normHeaders.includes("transaction_net_amount") ||
    lowerName.includes("mercado") ||
    lowerName.includes("account_statement") ||
    lowerHead.includes("mercado pago") ||
    lowerHead.includes("mercadopago")
  ) {
    return { source: "Mercado Pago", paymentMethod: "Mercado Pago" };
  }

  if (lowerName.includes("brubank") || lowerHead.includes("brubank")) {
    return { source: "Brubank", paymentMethod: "Brubank" };
  }
  if (lowerName.includes("uala") || lowerName.includes("ualá")) {
    return { source: "Ualá", paymentMethod: "Ualá" };
  }
  if (lowerName.includes("galicia") || lowerHead.includes("galicia")) {
    return { source: "Banco Galicia", paymentMethod: "Banco Galicia" };
  }
  if (lowerName.includes("santander") || lowerHead.includes("santander")) {
    return { source: "Santander", paymentMethod: "Santander" };
  }
  if (lowerName.includes("bbva") || lowerHead.includes("bbva")) {
    return { source: "BBVA", paymentMethod: "BBVA" };
  }
  if (lowerName.includes("naranja")) {
    return { source: "Naranja X", paymentMethod: "Naranja X" };
  }
  if (lowerName.includes("macro")) {
    return { source: "Banco Macro", paymentMethod: "Banco Macro" };
  }

  return { source: null, paymentMethod: "Transferencia / Banco" };
}

export function parseCsvDocument(
  text: string,
  fileName = ""
): ParsedCsvDocument | null {
  const delimiter = detectDelimiter(text);
  const matrix = parseCsvMatrix(text, delimiter);

  // Pick header row among first 20 non-empty rows
  let headerRowIndex = -1;
  let bestScore = -Infinity;

  const limit = Math.min(matrix.length, 25);
  for (let i = 0; i < limit; i++) {
    const row = matrix[i];
    if (!row || row.every((cell) => !cell.trim())) continue;
    const score = scoreHeaderRow(row);
    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = i;
    }
  }

  if (headerRowIndex === -1) {
    headerRowIndex = matrix.findIndex((row) =>
      row.some((cell) => cell.trim().length > 0)
    );
  }

  if (headerRowIndex === -1) return null;

  const headers = matrix[headerRowIndex].map((h, idx) =>
    h.trim() || `Columna ${idx + 1}`
  );
  const rawRows = matrix
    .slice(headerRowIndex + 1)
    .filter((row) => row.some((cell) => cell.trim().length > 0));

  if (headers.length < 2 || rawRows.length === 0) return null;

  const used = new Set<number>();
  const dateIndex = findBestColumnIndex(headers, DATE_HEADER_PATTERNS) ?? 0;
  used.add(dateIndex);

  const singleAmountIndex = findBestColumnIndex(
    headers,
    SINGLE_AMOUNT_PATTERNS,
    used
  );
  const creditIndex = findBestColumnIndex(headers, CREDIT_PATTERNS, used);
  const debitIndex = findBestColumnIndex(
    headers,
    DEBIT_PATTERNS,
    new Set([...used, ...(creditIndex !== null ? [creditIndex] : [])])
  );

  let amountMode: CsvAmountMode = "single";
  let amountIndex: number | null = singleAmountIndex;

  if (
    singleAmountIndex === null &&
    (creditIndex !== null || debitIndex !== null)
  ) {
    amountMode = "split";
  } else if (singleAmountIndex === null) {
    // Fallback: pick last column that looks numeric in first data rows
    for (let c = headers.length - 1; c >= 0; c--) {
      if (used.has(c)) continue;
      const sample = rawRows.slice(0, 5).map((r) => parseFlexibleAmount(r[c] ?? ""));
      if (sample.some((n) => n !== null)) {
        amountIndex = c;
        break;
      }
    }
  }

  if (amountMode === "single" && amountIndex !== null) used.add(amountIndex);
  if (amountMode === "split") {
    if (creditIndex !== null) used.add(creditIndex);
    if (debitIndex !== null) used.add(debitIndex);
  }

  const descriptionIndex =
    findBestColumnIndex(headers, DESCRIPTION_HEADER_PATTERNS, used) ??
    headers.findIndex((_, idx) => !used.has(idx));
  const safeDescriptionIndex = descriptionIndex >= 0 ? descriptionIndex : 0;
  used.add(safeDescriptionIndex);

  const secondaryDescriptionIndex = findBestColumnIndex(
    headers,
    SECONDARY_DESC_PATTERNS,
    used
  );

  const { source, paymentMethod } = detectSourceAndPaymentMethod(
    fileName,
    headers,
    text
  );

  return {
    delimiter,
    headerRowIndex,
    headers,
    rawRows,
    detectedSource: source,
    suggestedPaymentMethod: paymentMethod,
    mapping: {
      dateIndex,
      descriptionIndex: safeDescriptionIndex,
      secondaryDescriptionIndex,
      amountMode,
      amountIndex,
      creditIndex,
      debitIndex,
    },
  };
}

/**
 * Parses Argentine/US/ISO numeric formats into a signed float.
 * Examples: "-$ 15.200,50" -> -15200.5, "12500.00" -> 12500, "(1.200,00)" -> -1200
 */
export function parseFlexibleAmount(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;

  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  // Remove currency symbols and spaces
  s = s.replace(/AR\$|ARS|\$|USD|US\$/gi, "").replace(/\s+/g, "");
  if (!s) return null;

  if (s.startsWith("-") || s.startsWith("−")) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }

  // Keep only digits, dots, commas
  s = s.replace(/[^\d.,]/g, "");
  if (!s) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");

  let normalized: string;
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      // Argentine/European: 1.234,56
      normalized = s.replace(/\./g, "").replace(",", ".");
    } else {
      // US: 1,234.56
      normalized = s.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    const decimals = s.length - lastComma - 1;
    if (decimals === 3 && s.indexOf(",") === lastComma && s.length > 4) {
      // Ambiguous thousands separator like 12,000
      normalized = s.replace(/,/g, "");
    } else {
      // Argentine decimal like 1500,50
      normalized = s.replace(/,/g, ".");
    }
  } else if (lastDot !== -1) {
    const dotCount = (s.match(/\./g) ?? []).length;
    const decimals = s.length - lastDot - 1;
    if (dotCount > 1) {
      // Multiple dots -> thousands separators (e.g. 1.234.567)
      normalized = s.replace(/\./g, "");
    } else if (decimals === 3 && s.length >= 5) {
      // Likely Argentine thousands without decimals (e.g. 15.000)
      normalized = s.replace(/\./g, "");
    } else {
      // Standard decimal (e.g. 1500.50)
      normalized = s;
    }
  } else {
    normalized = s;
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  const signed = negative ? -Math.abs(num) : num;
  return Math.round(signed * 100) / 100;
}

/**
 * Parses common Argentine & ISO date strings into YYYY-MM-DD.
 */
export function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY (with optional time)
  const dmyMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return null;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

const EXPENSE_KEYWORD_SUGGESTIONS: Array<{ keywords: string[]; label: string }> = [
  { keywords: ["supermercado", "carrefour", "coto", "jumbo", "disco", "dia ", "vea", "changomas", "walmart"], label: "Supermercado" },
  { keywords: ["pedidosya", "pedidos ya", "rappi", "mcdonald", "burger", "mostaza", "cafe", "restaurante", "panaderia", "heladeria", "comida"], label: "Comida" },
  { keywords: ["uber", "cabify", "didi", "sube", "peaje", "ypf", "shell", "axion", "nafta", "combustible"], label: "Transporte" },
  { keywords: ["farmacia", "farmacity", "osde", "swiss medical", "medico", "salud"], label: "Salud" },
  { keywords: ["edenor", "edesur", "metrogas", "aysa", "personal", "movistar", "claro", "fibertel", "flow", "telecentro", "internet", "luz", "gas"], label: "Servicios" },
  { keywords: ["netflix", "spotify", "youtube", "disney", "hbo", "max", "prime", "chatgpt", "openai", "icloud", "apple", "google"], label: "Suscripciones" },
  { keywords: ["mercado libre", "mercadolibre"], label: "Compras" },
  { keywords: ["alquiler", "expensas"], label: "Vivienda" },
];

const INCOME_KEYWORD_SUGGESTIONS: Array<{ keywords: string[]; label: string }> = [
  { keywords: ["rendimiento", "rendimientos", "interes", "intereses"], label: "Rendimientos" },
  { keywords: ["sueldo", "salario", "haberes", "nomina"], label: "Trabajo" },
  { keywords: ["reintegro", "devolucion", "cashback"], label: "Reintegro" },
  { keywords: ["transferencia", "cobro", "venta"], label: "Transferencia" },
];

export function suggestLabelFromDescription(
  description: string,
  kind: CsvImportKind,
  existingLabels: string[]
): string {
  if (kind === "transfer") return "";
  const normDesc = description
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  // 1. Check if any of the user's existing labels appears directly in the description
  for (const existing of existingLabels) {
    const normExisting = normalizeTagKey(existing)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (normExisting.length >= 3 && normDesc.includes(normExisting)) {
      return existing;
    }
  }

  // 2. Check common Argentine merchant / transfer keywords
  const rules =
    kind === "income" ? INCOME_KEYWORD_SUGGESTIONS : EXPENSE_KEYWORD_SUGGESTIONS;
  for (const rule of rules) {
    if (rule.keywords.some((kw) => normDesc.includes(kw))) {
      // Reuse exact casing of user's existing label if it matches
      const matchExisting = existingLabels.find(
        (el) => normalizeTagKey(el) === normalizeTagKey(rule.label)
      );
      return matchExisting ?? rule.label;
    }
  }

  return "";
}

function looksLikeInternalTransfer(description: string): boolean {
  const norm = description
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return (
    norm.includes("reserva") ||
    norm.includes("cuenta propia") ||
    norm.includes("extraccion") ||
    norm.includes("retiro de dinero")
  );
}

function buildSignatureKey(kind: CsvImportKind, date: string, amount: number): string {
  return `${kind}|${date}|${amount.toFixed(2)}`;
}

export function extractPreviewRows(
  doc: ParsedCsvDocument,
  mapping: CsvColumnMapping,
  existingSignatures: ExistingMovementSignature[],
  existingIncomeTags: string[],
  existingExpenseCategories: string[]
): { rows: PreviewImportRow[]; skippedCount: number } {
  const dupPool = new Map<string, number>();
  for (const sig of existingSignatures) {
    const key = buildSignatureKey(sig.kind, sig.date, Math.abs(sig.amount));
    dupPool.set(key, (dupPool.get(key) ?? 0) + 1);
  }

  const rows: PreviewImportRow[] = [];
  let skippedCount = 0;

  doc.rawRows.forEach((rawRow, idx) => {
    const rawDate = rawRow[mapping.dateIndex] ?? "";
    const parsedDate = parseFlexibleDate(rawDate);
    if (!parsedDate) {
      skippedCount += 1;
      return;
    }

    let kind: CsvImportKind;
    let amount = 0;

    if (mapping.amountMode === "split") {
      const credit =
        mapping.creditIndex !== null
          ? parseFlexibleAmount(rawRow[mapping.creditIndex] ?? "")
          : null;
      const debit =
        mapping.debitIndex !== null
          ? parseFlexibleAmount(rawRow[mapping.debitIndex] ?? "")
          : null;

      if (credit !== null && Math.abs(credit) > 0) {
        kind = "income";
        amount = Math.abs(credit);
      } else if (debit !== null && Math.abs(debit) > 0) {
        kind = "expense";
        amount = Math.abs(debit);
      } else {
        skippedCount += 1;
        return;
      }
    } else {
      if (mapping.amountIndex === null) {
        skippedCount += 1;
        return;
      }
      const signed = parseFlexibleAmount(rawRow[mapping.amountIndex] ?? "");
      if (signed === null || signed === 0) {
        skippedCount += 1;
        return;
      }
      kind = signed > 0 ? "income" : "expense";
      amount = Math.abs(signed);
    }

    const primaryDesc = (rawRow[mapping.descriptionIndex] ?? "").trim();
    const secondaryDesc =
      mapping.secondaryDescriptionIndex !== null &&
      mapping.secondaryDescriptionIndex !== mapping.descriptionIndex
        ? (rawRow[mapping.secondaryDescriptionIndex] ?? "").trim()
        : "";

    const combinedDesc =
      primaryDesc && secondaryDesc && !primaryDesc.includes(secondaryDesc)
        ? `${primaryDesc} · ${secondaryDesc}`
        : primaryDesc || secondaryDesc || "Movimiento importado";

    const direction: "in" | "out" = kind === "income" ? "in" : "out";
    const effectiveKind: CsvImportKind = looksLikeInternalTransfer(combinedDesc)
      ? "transfer"
      : kind;

    const sigKey = buildSignatureKey(effectiveKind, parsedDate, amount);
    const remainingMatches = dupPool.get(sigKey) ?? 0;
    const isPossibleDuplicate = remainingMatches > 0;
    if (isPossibleDuplicate) {
      dupPool.set(sigKey, remainingMatches - 1);
    }

    const suggestedLabel = suggestLabelFromDescription(
      combinedDesc,
      effectiveKind,
      effectiveKind === "income" ? existingIncomeTags : existingExpenseCategories
    );

    rows.push({
      rowId: `csv-row-${idx}`,
      selected: !isPossibleDuplicate,
      kind: effectiveKind,
      direction,
      date: parsedDate,
      amount,
      rawDescription: combinedDesc,
      label: suggestedLabel,
      note: combinedDesc,
      reserveId: "",
      counterpartyWalletId: "",
      isPossibleDuplicate,
    });
  });

  // Sort newest first
  rows.sort((a, b) => b.date.localeCompare(a.date));

  return { rows, skippedCount };
}
