"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeft,
  Calendar,
  FileText,
  Pencil,
  Plus,
  Tag,
  Trash2,
} from "lucide-react";
import { deleteIncome } from "@/app/ingresos/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import { IncomeFormModal } from "@/components/incomes/IncomeFormModal";
import { RenameTagModal } from "@/components/incomes/RenameTagModal";
import { formatCurrency, formatDate, getTodayIsoDate } from "@/lib/format";
import {
  getMonthLabel,
  groupIncomesByMonth,
  sumIncomesForMonth,
  type Income,
} from "@/lib/incomes";

interface IncomeTagDetailViewProps {
  tagName: string;
  incomes: Income[];
  existingTags: string[];
  existingPaymentMethods: string[];
  currentMonthKey: string;
}

export function IncomeTagDetailView({
  tagName,
  incomes,
  existingTags,
  existingPaymentMethods,
  currentMonthKey,
}: IncomeTagDetailViewProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKey, setModalKey] = useState(0);
  const [defaultDate, setDefaultDate] = useState("");
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameKey, setRenameKey] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [incomeToDelete, setIncomeToDelete] = useState<Income | null>(null);
  const [isPending, startTransition] = useTransition();

  const totalAmount = useMemo(
    () => incomes.reduce((acc, item) => acc + Number(item.amount), 0),
    [incomes]
  );

  const currentMonthSummary = useMemo(
    () => sumIncomesForMonth(incomes, currentMonthKey),
    [incomes, currentMonthKey]
  );
  const currentMonthLabel = useMemo(
    () => getMonthLabel(currentMonthKey),
    [currentMonthKey]
  );

  const monthGroups = useMemo(() => groupIncomesByMonth(incomes), [incomes]);

  function openNewModal() {
    setEditingIncome(null);
    setDefaultDate(getTodayIsoDate());
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  function openEditModal(income: Income) {
    setEditingIncome(income);
    setDefaultDate(income.income_date);
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  function openRenameModal() {
    setRenameKey((k) => k + 1);
    setRenameOpen(true);
  }

  useHeaderAction({
    label: `Registrar ingreso en ${tagName}`,
    onClick: openNewModal,
  });

  function requestDelete(income: Income) {
    setIncomeToDelete(income);
    setConfirmOpen(true);
  }

  function confirmDelete() {
    if (!incomeToDelete) return;
    const targetId = incomeToDelete.id;
    startTransition(async () => {
      await deleteIncome(targetId);
      setConfirmOpen(false);
    });
  }

  function handleRenamed(newTag: string) {
    setRenameOpen(false);
    if (newTag !== tagName) {
      router.replace(`/ingresos/${encodeURIComponent(newTag)}`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver a Inicio</span>
        </Link>

        <div className="mt-1.5 flex items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
            {tagName}
          </h1>
          <button
            type="button"
            onClick={openRenameModal}
            aria-label="Renombrar etiqueta"
            title="Renombrar etiqueta"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors shrink-0 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Resumen de la etiqueta: Total acumulado + Mes actual */}
      <section className="rounded-2xl bg-surface border border-border overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-border/80">
          <div className="p-3.5 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                Total acumulado
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-income-soft text-income">
                <ArrowDownLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-3xl font-bold tracking-tight tabular-nums text-income truncate">
              {formatCurrency(totalAmount)}
            </p>
            {incomes[0] ? (
              <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-muted truncate">
                Último: {formatDate(incomes[0].income_date)}
              </p>
            ) : null}
          </div>

          <div className="p-3.5 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                <span className="sm:hidden">Este mes</span>
                <span className="hidden sm:inline">
                  Este mes · {currentMonthLabel}
                </span>
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-pill text-foreground">
                <Calendar className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-3xl font-bold tracking-tight tabular-nums text-foreground truncate">
              {formatCurrency(currentMonthSummary.total)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-muted truncate">
              {currentMonthSummary.count === 0
                ? "Sin movimientos"
                : `${currentMonthSummary.count} ${currentMonthSummary.count === 1 ? "ingreso" : "ingresos"} este mes`}
            </p>
          </div>
        </div>
      </section>

      {/* Historial de movimientos de la etiqueta */}
      <section aria-label={`Movimientos de ${tagName}`} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Historial de movimientos
          </h2>
          <span className="text-xs text-muted">
            {incomes.length}{" "}
            {incomes.length === 1 ? "registro" : "registros"}
          </span>
        </div>

        {incomes.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-income-soft text-income">
              <Tag className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              Sin movimientos en &ldquo;{tagName}&rdquo;
            </h3>
            <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
              Registrá un nuevo ingreso para esta etiqueta indicando monto,
              fecha y nota opcional.
            </p>
            <button
              type="button"
              onClick={openNewModal}
              className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
              <span>Registrar ingreso en {tagName}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {monthGroups.map((group) => (
              <div key={group.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {group.label}
                  </h3>
                  <span className="text-xs font-semibold tabular-nums text-income">
                    +{formatCurrency(group.total)}
                  </span>
                </div>

                <div className="rounded-2xl bg-surface border border-border divide-y divide-border/80 overflow-hidden">
                  {group.items.map((income) => (
                    <div
                      key={income.id}
                      className={`p-4 sm:px-5 flex justify-between gap-3 hover:bg-background/50 transition-colors ${
                        income.name || income.note
                          ? "items-start sm:items-center"
                          : "items-center"
                      }`}
                    >
                      <div
                        className={`min-w-0 flex-1 ${income.name || income.note ? "space-y-1" : ""}`}
                      >
                        {income.name ? (
                          <p className="text-sm font-semibold text-foreground truncate">
                            {income.name}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              income.name
                                ? "text-xs text-muted"
                                : "text-sm font-medium text-foreground"
                            }`}
                          >
                            <Calendar className="h-3.5 w-3.5 text-muted" />
                            {formatDate(income.income_date)}
                          </span>

                          {income.payment_method ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-pill px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                              <PaymentMethodIcon
                                method={income.payment_method}
                                className="h-3 w-3 text-muted shrink-0"
                              />
                              <span>{income.payment_method}</span>
                            </span>
                          ) : null}
                        </div>

                        {income.note ? (
                          <p className="flex items-start gap-1.5 text-xs text-muted pt-0.5">
                            <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-70" />
                            <span className="wrap-break-word">
                              {income.note}
                            </span>
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-sm sm:text-base font-bold tabular-nums text-income mr-1">
                          +{formatCurrency(Number(income.amount))}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditModal(income)}
                          aria-label="Editar ingreso"
                          title="Editar"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(income)}
                          aria-label="Eliminar ingreso"
                          title="Eliminar"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-brand-red-soft hover:text-brand-red transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <IncomeFormModal
        key={`income-modal-${modalKey}`}
        open={modalOpen}
        defaultDate={defaultDate}
        lockedTag={tagName}
        existingTags={existingTags}
        existingPaymentMethods={existingPaymentMethods}
        editingIncome={editingIncome}
        onClose={() => setModalOpen(false)}
      />

      <RenameTagModal
        key={`rename-modal-${renameKey}`}
        open={renameOpen}
        currentTag={tagName}
        onRenamed={handleRenamed}
        onClose={() => setRenameOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="Eliminar ingreso"
        description={
          incomeToDelete
            ? `¿Seguro que querés eliminar el ingreso${
                incomeToDelete.name ? ` "${incomeToDelete.name}"` : ""
              } de ${formatCurrency(Number(incomeToDelete.amount))} del ${formatDate(incomeToDelete.income_date)}? Esta acción no se puede deshacer.`
            : "¿Seguro que querés eliminar este ingreso?"
        }
        confirmLabel="Eliminar"
        loading={isPending}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
