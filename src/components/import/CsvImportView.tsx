"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import {
  importTransactionsBatch,
  type ImportBatchResult,
} from "@/app/importar/actions";
import { useHeaderBack } from "@/components/HeaderActionContext";
import { WalletIcon } from "@/components/WalletIcon";
import {
  extractPreviewRows,
  parseCsvDocument,
  type CsvColumnMapping,
  type CsvImportKind,
  type ExistingMovementSignature,
  type ParsedCsvDocument,
  type PreviewImportRow,
} from "@/lib/csv-import";
import { formatCurrency, formatDate } from "@/lib/format";
import { normalizeKey } from "@/lib/transactions";
import type { Reserve, Wallet } from "@/lib/wallets";

interface CsvImportViewProps {
  wallets: Wallet[];
  reserves: Reserve[];
  existingSignatures: ExistingMovementSignature[];
  existingIncomeTags: string[];
  existingExpenseCategories: string[];
}

export function CsvImportView({
  wallets,
  reserves,
  existingSignatures,
  existingIncomeTags,
  existingExpenseCategories,
}: CsvImportViewProps) {
  useHeaderBack({ href: "/", label: "Inicio" });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isPending, startTransition] = useTransition();

  const [doc, setDoc] = useState<ParsedCsvDocument | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [rows, setRows] = useState<PreviewImportRow[]>([]);
  const [selectedWalletId, setSelectedWalletId] = useState(wallets[0]?.id ?? "");
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportBatchResult | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setResult(null);

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const parsed = parseCsvDocument(text, file.name);
      if (!parsed) {
        setParseError(
          "No pudimos leer columnas válidas en ese CSV. Probá exportarlo nuevamente."
        );
        return;
      }

      setDoc(parsed);
      setMapping(parsed.mapping);

      // Auto-select matching real wallet if name matches detected source
      const suggestedNorm = normalizeKey(parsed.suggestedPaymentMethod);
      const matchedWallet = wallets.find(
        (w) => normalizeKey(w.name) === suggestedNorm
      );
      if (matchedWallet) {
        setSelectedWalletId(matchedWallet.id);
      }

      const { rows: preview } = extractPreviewRows(
        parsed,
        parsed.mapping,
        existingSignatures,
        existingIncomeTags,
        existingExpenseCategories
      );
      setRows(preview);
    };
    reader.readAsText(file);
  }

  function updateRow(rowId: string, patch: Partial<PreviewImportRow>) {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r))
    );
  }

  const selectedRows = useMemo(
    () => rows.filter((r) => r.selected),
    [rows]
  );

  function handleImport() {
    if (!selectedWalletId || selectedRows.length === 0) return;
    setResult(null);

    startTransition(async () => {
      const res = await importTransactionsBatch(
        selectedRows.map((row) => ({
          kind: row.kind,
          direction: row.direction,
          name: row.rawDescription,
          label: row.label,
          amount: row.amount,
          currency: "ARS",
          date: row.date,
          wallet_id: selectedWalletId,
          reserve_id: row.reserveId || null,
          counterparty_wallet_id: row.counterpartyWalletId || null,
          note: row.note || null,
        }))
      );
      setResult(res);
      if (res.status === "success") {
        setRows((prev) => prev.filter((r) => !r.selected));
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Importar extracto CSV
        </h1>
        <p className="text-sm text-muted">
          Subí el CSV de Mercado Pago o tu banco, elegí la billetera real y
          clasificá cada fila como Ingreso, Gasto o Transferencia.
        </p>
      </div>

      {wallets.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-6 text-center space-y-3">
          <p className="text-sm font-medium text-foreground">
            Primero creá al menos una billetera en el Inicio para poder importar.
          </p>
          <Link
            href="/"
            className="inline-flex h-10 px-4 items-center rounded-xl bg-foreground text-background text-sm font-medium"
          >
            Ir al Inicio
          </Link>
        </div>
      ) : (
        <>
          {/* Paso 1: Elegir Billetera + subir archivo */}
          <section className="rounded-2xl bg-surface border border-border p-5 space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-foreground">
                1. Billetera del extracto
              </span>
              <div className="flex flex-wrap gap-2">
                {wallets.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWalletId(w.id)}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                      selectedWalletId === w.id
                        ? "bg-foreground text-background border-foreground"
                        : "bg-background text-foreground border-border hover:bg-pill"
                    }`}
                  >
                    <span
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] overflow-hidden text-[#FFFBF7]"
                      style={{ backgroundColor: w.color }}
                    >
                      <WalletIcon
                        kind={w.kind}
                        name={w.name}
                        className="h-3 w-3 shrink-0"
                      />
                    </span>
                    <span>{w.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-foreground">
                2. Archivo CSV
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed border-border bg-background/60 p-6 text-center hover:border-foreground/40 transition-colors cursor-pointer"
              >
                <Upload className="mx-auto h-6 w-6 text-muted" />
                <p className="mt-2 text-sm font-semibold text-foreground">
                  {doc
                    ? `Archivo cargado (${rows.length} filas detectadas) — tocar para cambiar`
                    : "Seleccionar archivo CSV"}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Compatible con Mercado Pago, Brubank, Ualá y bancos argentinos
                </p>
              </button>
            </div>

            {parseError ? (
              <div className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{parseError}</span>
              </div>
            ) : null}

            {result ? (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  result.status === "success"
                    ? "bg-income-soft border-income/25 text-income"
                    : "bg-brand-red-soft border-brand-red/20 text-brand-red"
                }`}
              >
                {result.status === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>{result.message}</span>
              </div>
            ) : null}
          </section>

          {/* Paso 2: Vista previa editable */}
          {doc && mapping && rows.length > 0 ? (
            <section className="rounded-2xl bg-surface border border-border overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-background/50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>
                    <strong className="text-foreground">{selectedRows.length}</strong>{" "}
                    de {rows.length} seleccionadas
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isPending || selectedRows.length === 0}
                  onClick={handleImport}
                  className="h-9 px-4 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-ink-soft disabled:opacity-50 cursor-pointer"
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  <span>Importar seleccionadas ({selectedRows.length})</span>
                </button>
              </div>

              <div className="divide-y divide-border/70">
                {rows.map((row) => (
                  <div key={row.rowId} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) =>
                            updateRow(row.rowId, { selected: e.target.checked })
                          }
                          className="mt-1 h-4 w-4 accent-brand-red rounded cursor-pointer"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground break-words">
                            {row.rawDescription}
                          </p>
                          <p className="text-[11px] text-muted">
                            {formatDate(row.date)}
                            {row.isPossibleDuplicate ? (
                              <span className="ml-2 text-warning font-semibold">
                                · Posible duplicado
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </label>

                      <span
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          row.kind === "income"
                            ? "text-income"
                            : row.kind === "expense"
                              ? "text-brand-red"
                              : "text-foreground"
                        }`}
                      >
                        {row.direction === "in" ? "+" : "−"}
                        {formatCurrency(row.amount)}
                      </span>
                    </div>

                    <div className="pl-6 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {/* Tipo */}
                      <select
                        value={row.kind}
                        onChange={(e) =>
                          updateRow(row.rowId, {
                            kind: e.target.value as CsvImportKind,
                          })
                        }
                        className="h-9 px-2.5 rounded-lg bg-background border border-border text-xs text-foreground"
                      >
                        <option value="expense">Gasto</option>
                        <option value="income">Ingreso</option>
                        <option value="transfer">Transferencia / Reserva</option>
                      </select>

                      {/* Etiqueta / Categoría o Billetera contraparte */}
                      {row.kind === "transfer" ? (
                        <select
                          value={row.counterpartyWalletId}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              counterpartyWalletId: e.target.value,
                            })
                          }
                          className="h-9 px-2.5 rounded-lg bg-background border border-border text-xs text-foreground"
                        >
                          <option value="">Misma billetera (Reserva)</option>
                          {wallets
                            .filter((w) => w.id !== selectedWalletId)
                            .map((w) => (
                              <option key={w.id} value={w.id}>
                                {row.direction === "out" ? "Hacia" : "Desde"} {w.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={row.label}
                          onChange={(e) =>
                            updateRow(row.rowId, { label: e.target.value })
                          }
                          placeholder={
                            row.kind === "income"
                              ? "Etiqueta (ej: Trabajo)"
                              : "Categoría (ej: Comida)"
                          }
                          className="h-9 px-2.5 rounded-lg bg-background border border-border text-xs text-foreground"
                        />
                      )}

                      {/* Reserva opcional */}
                      <select
                        value={row.reserveId}
                        onChange={(e) =>
                          updateRow(row.rowId, { reserveId: e.target.value })
                        }
                        className="h-9 px-2.5 rounded-lg bg-background border border-border text-xs text-foreground"
                      >
                        <option value="">Sin reserva (Disponible)</option>
                        {reserves.map((r) => (
                          <option key={r.id} value={r.id}>
                            Reserva: {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
