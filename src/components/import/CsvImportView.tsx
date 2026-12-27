"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Upload,
  X,
} from "lucide-react";
import {
  importMovementsBatch,
  type ImportBatchResult,
} from "@/app/importar/actions";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import type { BudgetWithBalances } from "@/lib/budgets";
import {
  extractPreviewRows,
  parseCsvDocument,
  type CsvAmountMode,
  type CsvColumnMapping,
  type CsvImportKind,
  type ExistingMovementSignature,
  type ParsedCsvDocument,
  type PreviewImportRow,
} from "@/lib/csv-import";
import { formatCurrency, formatDate } from "@/lib/format";
import { normalizeTagKey } from "@/lib/incomes";
import {
  mergePaymentMethodSuggestions,
  SUGGESTED_EXPENSE_PAYMENT_METHODS,
} from "@/lib/payment-methods";

type PreviewFilter = "all" | "income" | "expense" | "untagged" | "duplicates";

interface CsvImportViewProps {
  existingIncomeTags: string[];
  existingExpenseCategories: string[];
  existingPaymentMethods: string[];
  existingSignatures: ExistingMovementSignature[];
  budgets: BudgetWithBalances[];
}

async function readCsvFileWithEncodingFallback(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const utf8Text = new TextDecoder("utf-8").decode(buffer);
  if (utf8Text.includes("\uFFFD")) {
    return new TextDecoder("iso-8859-1").decode(buffer);
  }
  return utf8Text;
}

export function CsvImportView({
  existingIncomeTags,
  existingExpenseCategories,
  existingPaymentMethods,
  existingSignatures,
  budgets,
}: CsvImportViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedDoc, setParsedDoc] = useState<ParsedCsvDocument | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [skippedCount, setSkippedCount] = useState(0);

  const [rows, setRows] = useState<PreviewImportRow[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("Mercado Pago");
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>("all");
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);

  const [bulkIncomeLabel, setBulkIncomeLabel] = useState("");
  const [bulkExpenseLabel, setBulkExpenseLabel] = useState("");

  const [submitResult, setSubmitResult] = useState<ImportBatchResult | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const paymentSuggestions = useMemo(
    () =>
      mergePaymentMethodSuggestions(
        SUGGESTED_EXPENSE_PAYMENT_METHODS,
        existingPaymentMethods
      ),
    [existingPaymentMethods]
  );

  function buildRowsFromDoc(doc: ParsedCsvDocument, nextMapping: CsvColumnMapping) {
    const extracted = extractPreviewRows(
      doc,
      nextMapping,
      existingSignatures,
      existingIncomeTags,
      existingExpenseCategories
    );
    setRows(extracted.rows);
    setSkippedCount(extracted.skippedCount);
  }

  async function handleFile(file: File) {
    setParseError(null);
    setSubmitResult(null);

    try {
      const text = await readCsvFileWithEncodingFallback(file);
      const doc = parseCsvDocument(text, file.name);
      if (!doc) {
        setParseError(
          "No pudimos leer columnas válidas en este archivo. Asegurate de subir un CSV con encabezados y al menos una fila de movimientos."
        );
        return;
      }

      setFileName(file.name);
      setParsedDoc(doc);
      setMapping(doc.mapping);
      setPaymentMethod(doc.suggestedPaymentMethod);
      setPreviewFilter("all");
      buildRowsFromDoc(doc, doc.mapping);

      // Open column mapper automatically if 0 rows extracted so user can fix mapping
      const check = extractPreviewRows(
        doc,
        doc.mapping,
        existingSignatures,
        existingIncomeTags,
        existingExpenseCategories
      );
      setMappingOpen(check.rows.length === 0);
    } catch {
      setParseError("No pudimos leer el archivo seleccionado. Probá de nuevo.");
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  }

  function updateMapping(patch: Partial<CsvColumnMapping>) {
    if (!parsedDoc || !mapping) return;
    const next: CsvColumnMapping = { ...mapping, ...patch };
    setMapping(next);
    buildRowsFromDoc(parsedDoc, next);
  }

  function resetAll() {
    setFileName(null);
    setParseError(null);
    setParsedDoc(null);
    setMapping(null);
    setMappingOpen(false);
    setRows([]);
    setSkippedCount(0);
    setSubmitResult(null);
    setPreviewFilter("all");
  }

  function updateRow(rowId: string, patch: Partial<PreviewImportRow>) {
    setRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row))
    );
  }

  function toggleRowKind(row: PreviewImportRow) {
    const nextKind: CsvImportKind =
      row.kind === "income" ? "expense" : "income";
    updateRow(row.rowId, {
      kind: nextKind,
      budgetId: nextKind === "income" ? "" : row.budgetId,
    });
  }

  function selectOnlyNew() {
    setRows((prev) =>
      prev.map((r) => ({ ...r, selected: !r.isPossibleDuplicate }))
    );
  }

  function selectAll(selected: boolean) {
    setRows((prev) => prev.map((r) => ({ ...r, selected })));
  }

  function applyBulkLabel(kind: CsvImportKind, value: string) {
    const clean = value.trim();
    if (!clean) return;
    setRows((prev) =>
      prev.map((r) =>
        r.selected && r.kind === kind && !r.label.trim()
          ? { ...r, label: clean }
          : r
      )
    );
    if (kind === "income") setBulkIncomeLabel("");
    else setBulkExpenseLabel("");
  }

  const stats = useMemo(() => {
    let selectedCount = 0;
    let selectedIncomes = 0;
    let selectedExpenses = 0;
    let selectedIncomeCount = 0;
    let selectedExpenseCount = 0;
    let missingLabelsCount = 0;
    let missingIncomeLabelsCount = 0;
    let missingExpenseLabelsCount = 0;
    let duplicatesCount = 0;
    let totalIncomesCount = 0;
    let totalExpensesCount = 0;

    for (const r of rows) {
      if (r.kind === "income") totalIncomesCount += 1;
      else totalExpensesCount += 1;
      if (r.isPossibleDuplicate) duplicatesCount += 1;

      if (r.selected) {
        selectedCount += 1;
        if (r.kind === "income") {
          selectedIncomes += r.amount;
          selectedIncomeCount += 1;
        } else {
          selectedExpenses += r.amount;
          selectedExpenseCount += 1;
        }
        if (!r.label.trim()) {
          missingLabelsCount += 1;
          if (r.kind === "income") missingIncomeLabelsCount += 1;
          else missingExpenseLabelsCount += 1;
        }
      }
    }

    return {
      selectedCount,
      selectedIncomes,
      selectedExpenses,
      selectedIncomeCount,
      selectedExpenseCount,
      missingLabelsCount,
      missingIncomeLabelsCount,
      missingExpenseLabelsCount,
      duplicatesCount,
      totalIncomesCount,
      totalExpensesCount,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (previewFilter === "income") return r.kind === "income";
      if (previewFilter === "expense") return r.kind === "expense";
      if (previewFilter === "untagged") return r.selected && !r.label.trim();
      if (previewFilter === "duplicates") return r.isPossibleDuplicate;
      return true;
    });
  }, [rows, previewFilter]);

  function handleConfirmImport() {
    const selectedRows = rows.filter((r) => r.selected);
    if (selectedRows.length === 0 || stats.missingLabelsCount > 0) return;

    setSubmitResult(null);
    startTransition(async () => {
      const result = await importMovementsBatch(
        selectedRows.map((r) => ({
          kind: r.kind,
          label: r.label.trim(),
          amount: r.amount,
          date: r.date,
          payment_method: paymentMethod.trim() || null,
          budget_id: r.kind === "expense" && r.budgetId ? r.budgetId : null,
          note: r.note.trim() || null,
        }))
      );
      setSubmitResult(result);
    });
  }

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="min-w-0">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver a Inicio</span>
        </Link>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Importar transferencias (CSV)
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-muted">
              Subí tu extracto de Mercado Pago o banco, revisá la vista previa y
              etiquetá cada ingreso o gasto antes de guardar.
            </p>
          </div>

          {parsedDoc && submitResult?.status !== "success" ? (
            <button
              type="button"
              onClick={resetAll}
              disabled={isPending}
              className="h-9 px-3 rounded-xl bg-pill text-xs font-semibold text-foreground hover:bg-border transition-colors cursor-pointer shrink-0"
            >
              Cambiar archivo
            </button>
          ) : null}
        </div>
      </div>

      {/* Resultado exitoso */}
      {submitResult?.status === "success" ? (
        <section className="rounded-2xl bg-surface border border-border p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-income-soft text-income">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              {submitResult.message}
            </h2>
            <p className="text-sm text-muted">
              {submitResult.importedIncomes > 0
                ? `${submitResult.importedIncomes} ${submitResult.importedIncomes === 1 ? "ingreso" : "ingresos"}`
                : null}
              {submitResult.importedIncomes > 0 &&
              submitResult.importedExpenses > 0
                ? " y "
                : null}
              {submitResult.importedExpenses > 0
                ? `${submitResult.importedExpenses} ${submitResult.importedExpenses === 1 ? "gasto" : "gastos"}`
                : null}{" "}
              agregados a tu historial.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Link
              href="/"
              className="h-10 px-5 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft transition-colors"
            >
              <span>Ver en Inicio</span>
            </Link>
            <button
              type="button"
              onClick={resetAll}
              className="h-10 px-4 rounded-xl bg-pill text-foreground text-sm font-medium hover:bg-border transition-colors cursor-pointer"
            >
              Importar otro CSV
            </button>
          </div>
        </section>
      ) : null}

      {/* Error de parseo o importación */}
      {parseError || submitResult?.status === "error" ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl bg-brand-red-soft border border-brand-red/25 px-4 py-3 text-xs sm:text-sm text-brand-red"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{parseError ?? submitResult?.message}</span>
        </div>
      ) : null}

      {/* Paso 1: Subir archivo CSV */}
      {!parsedDoc && submitResult?.status !== "success" ? (
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-colors ${
            dragActive
              ? "border-foreground bg-pill/60"
              : "border-border bg-surface hover:border-foreground/35"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,text/csv,application/vnd.ms-excel"
            onChange={handleFileInputChange}
            className="hidden"
          />

          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-pill text-foreground">
            <Upload className="h-6 w-6" />
          </div>

          <h2 className="mt-4 text-base sm:text-lg font-semibold text-foreground">
            Arrastrá tu archivo CSV acá
          </h2>
          <p className="mt-1 mx-auto max-w-md text-xs sm:text-sm text-muted">
            Detectamos automáticamente el separador (<code className="font-mono">;</code> o{" "}
            <code className="font-mono">,</code>), las fechas, montos en pesos y
            posibles duplicados ya cargados en FinTrack.
          </p>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft active:scale-[0.99] transition-all cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-brand-red" />
            <span>Elegir archivo CSV</span>
          </button>

          <div className="mt-6 pt-5 border-t border-border/70 flex flex-wrap items-center justify-center gap-2 text-[11px] text-muted">
            <span className="px-2.5 py-1 rounded-full bg-pill">
              Mercado Pago
            </span>
            <span className="px-2.5 py-1 rounded-full bg-pill">
              Extractos bancarios
            </span>
            <span className="px-2.5 py-1 rounded-full bg-pill">
              Transferencias (.csv)
            </span>
          </div>
        </section>
      ) : null}

      {/* Paso 2: Vista previa y etiquetado */}
      {parsedDoc && mapping && submitResult?.status !== "success" ? (
        <>
          {/* Datalists para autocompletado nativo en cada fila */}
          <datalist id="import-income-tags">
            {existingIncomeTags.map((tag) => (
              <option key={tag} value={tag} />
            ))}
          </datalist>
          <datalist id="import-expense-categories">
            {existingExpenseCategories.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>

          {/* Resumen de archivo + Medio de pago + Mapeo de columnas */}
          <section className="rounded-2xl bg-surface border border-border overflow-hidden">
            <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-background/40">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-pill text-foreground shrink-0">
                  <FileSpreadsheet className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {fileName}
                  </p>
                  <p className="text-xs text-muted">
                    {parsedDoc.detectedSource
                      ? `${parsedDoc.detectedSource} · `
                      : ""}
                    {rows.length}{" "}
                    {rows.length === 1 ? "movimiento" : "movimientos"}
                    {skippedCount > 0
                      ? ` · ${skippedCount} ${skippedCount === 1 ? "fila omitida" : "filas omitidas"}`
                      : ""}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMappingOpen((prev) => !prev)}
                aria-expanded={mappingOpen}
                className="h-9 px-3 rounded-xl bg-pill text-xs font-semibold text-foreground inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Ajustar columnas</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    mappingOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>

            {/* Mapeo manual de columnas (colapsable) */}
            {mappingOpen ? (
              <div className="p-4 sm:p-5 border-b border-border/80 bg-background/60 space-y-3">
                <p className="text-xs text-muted">
                  Si alguna columna no se detectó bien, elegí manualmente qué
                  columna corresponde a cada dato:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="map-date"
                      className="block text-[11px] font-medium text-muted"
                    >
                      Columna de fecha
                    </label>
                    <select
                      id="map-date"
                      value={mapping.dateIndex}
                      onChange={(e) =>
                        updateMapping({ dateIndex: Number(e.target.value) })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface border border-border text-xs font-medium text-foreground"
                    >
                      {parsedDoc.headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="map-desc"
                      className="block text-[11px] font-medium text-muted"
                    >
                      Columna de descripción
                    </label>
                    <select
                      id="map-desc"
                      value={mapping.descriptionIndex}
                      onChange={(e) =>
                        updateMapping({
                          descriptionIndex: Number(e.target.value),
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface border border-border text-xs font-medium text-foreground"
                    >
                      {parsedDoc.headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="map-desc2"
                      className="block text-[11px] font-medium text-muted"
                    >
                      Detalle / contraparte (opcional)
                    </label>
                    <select
                      id="map-desc2"
                      value={mapping.secondaryDescriptionIndex ?? -1}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateMapping({
                          secondaryDescriptionIndex: val >= 0 ? val : null,
                        });
                      }}
                      className="w-full h-10 px-3 rounded-xl bg-surface border border-border text-xs font-medium text-foreground"
                    >
                      <option value={-1}>Ninguna</option>
                      {parsedDoc.headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="map-amount-mode"
                      className="block text-[11px] font-medium text-muted"
                    >
                      Formato de montos
                    </label>
                    <select
                      id="map-amount-mode"
                      value={mapping.amountMode}
                      onChange={(e) =>
                        updateMapping({
                          amountMode: e.target.value as CsvAmountMode,
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface border border-border text-xs font-medium text-foreground"
                    >
                      <option value="single">
                        Una columna (+ ingreso / − gasto)
                      </option>
                      <option value="split">
                        Dos columnas (Crédito y Débito)
                      </option>
                    </select>
                  </div>

                  {mapping.amountMode === "single" ? (
                    <div className="space-y-1">
                      <label
                        htmlFor="map-amount"
                        className="block text-[11px] font-medium text-muted"
                      >
                        Columna de monto
                      </label>
                      <select
                        id="map-amount"
                        value={mapping.amountIndex ?? 0}
                        onChange={(e) =>
                          updateMapping({
                            amountIndex: Number(e.target.value),
                          })
                        }
                        className="w-full h-10 px-3 rounded-xl bg-surface border border-border text-xs font-medium text-foreground"
                      >
                        {parsedDoc.headers.map((h, i) => (
                          <option key={`${h}-${i}`} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1">
                        <label
                          htmlFor="map-credit"
                          className="block text-[11px] font-medium text-muted"
                        >
                          Columna de ingresos (Crédito)
                        </label>
                        <select
                          id="map-credit"
                          value={mapping.creditIndex ?? -1}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateMapping({
                              creditIndex: val >= 0 ? val : null,
                            });
                          }}
                          className="w-full h-10 px-3 rounded-xl bg-surface border border-border text-xs font-medium text-foreground"
                        >
                          <option value={-1}>Ninguna</option>
                          {parsedDoc.headers.map((h, i) => (
                            <option key={`${h}-${i}`} value={i}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="map-debit"
                          className="block text-[11px] font-medium text-muted"
                        >
                          Columna de gastos (Débito)
                        </label>
                        <select
                          id="map-debit"
                          value={mapping.debitIndex ?? -1}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateMapping({
                              debitIndex: val >= 0 ? val : null,
                            });
                          }}
                          className="w-full h-10 px-3 rounded-xl bg-surface border border-border text-xs font-medium text-foreground"
                        >
                          <option value={-1}>Ninguna</option>
                          {parsedDoc.headers.map((h, i) => (
                            <option key={`${h}-${i}`} value={i}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            {/* Medio de pago aplicado a esta importación */}
            <div className="p-4 sm:p-5 space-y-2.5">
              <label
                htmlFor="import-payment-method"
                className="block text-xs font-medium text-foreground"
              >
                Medio de pago / cuenta de este extracto
              </label>
              <div className="relative max-w-md">
                <PaymentMethodIcon
                  method={paymentMethod}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
                />
                <input
                  id="import-payment-method"
                  type="text"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  placeholder="Ej: Mercado Pago, Banco Galicia, Brubank..."
                  className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {paymentSuggestions.map((method) => {
                  const selected =
                    normalizeTagKey(method) === normalizeTagKey(paymentMethod);
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "bg-foreground text-background"
                          : "bg-pill text-foreground hover:bg-border"
                      }`}
                    >
                      <PaymentMethodIcon
                        method={method}
                        className="h-3 w-3 shrink-0"
                      />
                      <span>{method}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Filtros + selección masiva */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `Todos (${rows.length})` },
                  { id: "income", label: `Ingresos (${stats.totalIncomesCount})` },
                  { id: "expense", label: `Gastos (${stats.totalExpensesCount})` },
                  ...(stats.missingLabelsCount > 0
                    ? [
                        {
                          id: "untagged" as const,
                          label: `Sin etiquetar (${stats.missingLabelsCount})`,
                        },
                      ]
                    : []),
                  ...(stats.duplicatesCount > 0
                    ? [
                        {
                          id: "duplicates" as const,
                          label: `Duplicados (${stats.duplicatesCount})`,
                        },
                      ]
                    : []),
                ] as Array<{ id: PreviewFilter; label: string }>
              ).map((tab) => {
                const active = previewFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-foreground text-background shadow-xs"
                        : tab.id === "untagged"
                          ? "bg-warning-soft text-warning hover:opacity-90"
                          : "bg-pill text-muted hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs">
              {stats.duplicatesCount > 0 ? (
                <button
                  type="button"
                  onClick={selectOnlyNew}
                  className="font-medium text-muted hover:text-foreground cursor-pointer"
                >
                  Solo nuevos
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => selectAll(true)}
                className="font-medium text-muted hover:text-foreground cursor-pointer"
              >
                Todos
              </button>
              <span className="text-border">·</span>
              <button
                type="button"
                onClick={() => selectAll(false)}
                className="font-medium text-muted hover:text-foreground cursor-pointer"
              >
                Ninguno
              </button>
            </div>
          </div>

          {/* Etiquetado rápido en lote si faltan etiquetas */}
          {stats.missingLabelsCount > 0 ? (
            <section className="rounded-2xl bg-warning-soft/50 border border-warning/25 p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-warning">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Completá las etiquetas faltantes ({stats.missingLabelsCount})
                  — podés hacerlo fila por fila o aplicar una etiqueta rápida a
                  los vacíos:
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {stats.missingExpenseLabelsCount > 0 ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      list="import-expense-categories"
                      value={bulkExpenseLabel}
                      onChange={(e) => setBulkExpenseLabel(e.target.value)}
                      placeholder={`Gastos vacíos (${stats.missingExpenseLabelsCount})...`}
                      className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-surface border border-border text-xs text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/30"
                    />
                    <button
                      type="button"
                      onClick={() => applyBulkLabel("expense", bulkExpenseLabel)}
                      disabled={!bulkExpenseLabel.trim()}
                      className="h-9 px-3 rounded-xl bg-foreground text-background text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      Aplicar
                    </button>
                  </div>
                ) : null}

                {stats.missingIncomeLabelsCount > 0 ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      list="import-income-tags"
                      value={bulkIncomeLabel}
                      onChange={(e) => setBulkIncomeLabel(e.target.value)}
                      placeholder={`Ingresos vacíos (${stats.missingIncomeLabelsCount})...`}
                      className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-surface border border-border text-xs text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/30"
                    />
                    <button
                      type="button"
                      onClick={() => applyBulkLabel("income", bulkIncomeLabel)}
                      disabled={!bulkIncomeLabel.trim()}
                      className="h-9 px-3 rounded-xl bg-foreground text-background text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      Aplicar
                    </button>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* Lista de vista previa */}
          {rows.length === 0 ? (
            <div className="rounded-2xl bg-surface border border-border p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-foreground">
                No detectamos movimientos con el mapeo actual
              </p>
              <p className="text-xs text-muted max-w-md mx-auto">
                Usá &ldquo;Ajustar columnas&rdquo; arriba para elegir qué
                columna tiene la fecha y cuál tiene el monto en tu CSV.
              </p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="rounded-2xl bg-surface border border-border p-6 text-center space-y-2">
              <p className="text-sm font-medium text-foreground">
                No hay filas en este filtro.
              </p>
              <button
                type="button"
                onClick={() => setPreviewFilter("all")}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-pill text-xs font-semibold text-foreground hover:bg-border cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Ver todos</span>
              </button>
            </div>
          ) : (
            <section
              aria-label="Vista previa de movimientos"
              className="space-y-2.5"
            >
              {filteredRows.map((row) => {
                const isIncome = row.kind === "income";
                const missingLabel = row.selected && !row.label.trim();
                const quickChips = (
                  isIncome ? existingIncomeTags : existingExpenseCategories
                ).slice(0, 6);
                const showChips =
                  row.selected &&
                  quickChips.length > 0 &&
                  (focusedRowId === row.rowId || !row.label.trim());

                return (
                  <div
                    key={row.rowId}
                    className={`rounded-2xl bg-surface border p-3.5 sm:p-4 transition-all ${
                      missingLabel
                        ? "border-warning/60"
                        : row.selected
                          ? "border-border"
                          : "border-border/60 opacity-55"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Checkbox incluir */}
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={row.selected}
                        aria-label={`Incluir movimiento ${row.rawDescription}`}
                        onClick={() =>
                          updateRow(row.rowId, { selected: !row.selected })
                        }
                        className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          row.selected
                            ? "bg-foreground border-foreground text-background"
                            : "bg-background border-border hover:border-foreground/50"
                        }`}
                      >
                        {row.selected ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
                        ) : null}
                      </button>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        {/* Línea superior: Tipo, fecha, duplicado y monto */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleRowKind(row)}
                              title="Tocá para cambiar entre Ingreso y Gasto"
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer ${
                                isIncome
                                  ? "bg-income-soft text-income"
                                  : "bg-brand-red-soft text-brand-red"
                              }`}
                            >
                              {isIncome ? (
                                <ArrowDownLeft className="h-3 w-3" />
                              ) : (
                                <ArrowUpRight className="h-3 w-3" />
                              )}
                              <span>{isIncome ? "Ingreso" : "Gasto"}</span>
                            </button>

                            <span className="inline-flex items-center gap-1 text-xs text-muted">
                              <Calendar className="h-3 w-3" />
                              {formatDate(row.date)}
                            </span>

                            {row.isPossibleDuplicate ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft text-warning px-2 py-0.5 text-[11px] font-semibold">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                <span>Posible duplicado</span>
                              </span>
                            ) : null}
                          </div>

                          <span
                            className={`text-sm sm:text-base font-bold tabular-nums shrink-0 ${
                              isIncome ? "text-income" : "text-brand-red"
                            }`}
                          >
                            {isIncome ? "+" : "−"}
                            {formatCurrency(row.amount)}
                          </span>
                        </div>

                        {/* Descripción original del CSV */}
                        <p className="text-xs text-muted wrap-break-word">
                          {row.rawDescription}
                        </p>

                        {/* Controles de etiquetado (solo editables si está seleccionada) */}
                        {row.selected ? (
                          <div className="space-y-2 pt-0.5">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              {/* Etiqueta / Categoría */}
                              <div
                                className={`relative ${
                                  !isIncome && budgets.length > 0
                                    ? "sm:col-span-5"
                                    : "sm:col-span-6"
                                }`}
                              >
                                <Tag className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
                                <input
                                  type="text"
                                  list={
                                    isIncome
                                      ? "import-income-tags"
                                      : "import-expense-categories"
                                  }
                                  value={row.label}
                                  onFocus={() => setFocusedRowId(row.rowId)}
                                  onChange={(e) =>
                                    updateRow(row.rowId, {
                                      label: e.target.value,
                                    })
                                  }
                                  placeholder={
                                    isIncome
                                      ? "Etiqueta (ej: Trabajo, Transferencia)..."
                                      : "Categoría (ej: Comida, Supermercado)..."
                                  }
                                  className={`w-full h-9 pl-8 pr-3 rounded-xl bg-background border text-xs font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/35 ${
                                    missingLabel
                                      ? "border-warning"
                                      : "border-border"
                                  }`}
                                />
                              </div>

                              {/* Budget (solo gastos) */}
                              {!isIncome && budgets.length > 0 ? (
                                <div className="sm:col-span-3">
                                  <select
                                    value={row.budgetId}
                                    onChange={(e) =>
                                      updateRow(row.rowId, {
                                        budgetId: e.target.value,
                                      })
                                    }
                                    aria-label="Budget del gasto"
                                    className="w-full h-9 px-2.5 rounded-xl bg-background border border-border text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand-red/35"
                                  >
                                    <option value="">Sin budget</option>
                                    {budgets.map((b) => (
                                      <option key={b.id} value={b.id}>
                                        {b.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              ) : null}

                              {/* Nota */}
                              <div
                                className={`relative ${
                                  !isIncome && budgets.length > 0
                                    ? "sm:col-span-4"
                                    : "sm:col-span-6"
                                }`}
                              >
                                <FileText className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
                                <input
                                  type="text"
                                  value={row.note}
                                  onChange={(e) =>
                                    updateRow(row.rowId, {
                                      note: e.target.value,
                                    })
                                  }
                                  placeholder="Nota opcional..."
                                  className="w-full h-9 pl-8 pr-3 rounded-xl bg-background border border-border text-xs text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/35"
                                />
                              </div>
                            </div>

                            {/* Chips rápidos de tus etiquetas/categorías */}
                            {showChips ? (
                              <div className="flex flex-wrap gap-1">
                                {quickChips.map((chip) => {
                                  const selected =
                                    normalizeTagKey(chip) ===
                                    normalizeTagKey(row.label);
                                  return (
                                    <button
                                      key={chip}
                                      type="button"
                                      onClick={() =>
                                        updateRow(row.rowId, { label: chip })
                                      }
                                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                                        selected
                                          ? "bg-foreground text-background"
                                          : "bg-pill text-foreground hover:bg-border"
                                      }`}
                                    >
                                      {chip}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Barra fija inferior de confirmación */}
          {rows.length > 0 ? (
            <div className="sticky bottom-20 md:bottom-4 z-20 rounded-2xl bg-surface/95 backdrop-blur-md border border-border shadow-[0_10px_30px_rgba(0,0,0,0.1)] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-semibold text-foreground">
                  {stats.selectedCount}{" "}
                  {stats.selectedCount === 1
                    ? "movimiento seleccionado"
                    : "movimientos seleccionados"}
                </p>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs tabular-nums">
                  {stats.selectedIncomeCount > 0 ? (
                    <span className="font-semibold text-income">
                      +{formatCurrency(stats.selectedIncomes)} (
                      {stats.selectedIncomeCount})
                    </span>
                  ) : null}
                  {stats.selectedExpenseCount > 0 ? (
                    <span className="font-semibold text-brand-red">
                      −{formatCurrency(stats.selectedExpenses)} (
                      {stats.selectedExpenseCount})
                    </span>
                  ) : null}
                  {stats.missingLabelsCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setPreviewFilter("untagged")}
                      className="font-semibold text-warning hover:underline cursor-pointer"
                    >
                      · Faltan {stats.missingLabelsCount}{" "}
                      {stats.missingLabelsCount === 1
                        ? "etiqueta"
                        : "etiquetas"}
                    </button>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={
                  isPending ||
                  stats.selectedCount === 0 ||
                  stats.missingLabelsCount > 0
                }
                className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-ink-soft active:scale-[0.99] transition-all disabled:opacity-45 cursor-pointer shrink-0"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Importando...</span>
                  </>
                ) : (
                  <span>
                    Importar {stats.selectedCount}{" "}
                    {stats.selectedCount === 1 ? "movimiento" : "movimientos"}
                  </span>
                )}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
