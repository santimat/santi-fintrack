"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Bug,
  Calendar,
  Check,
  Clock,
  Inbox,
  Lightbulb,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  deleteFeedbackItem,
  updateFeedbackStatus,
} from "@/app/feedback/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageHeader } from "@/components/PageHeader";
import { FilterPill } from "@/components/ui";
import {
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_META,
  FEEDBACK_TYPES,
  FEEDBACK_TYPE_META,
  type FeedbackItem,
  type FeedbackStatus,
  type FeedbackType,
} from "@/lib/feedback";

interface FeedbackAdminViewProps {
  initialItems: FeedbackItem[];
  loadError?: string | null;
}

type StatusFilter = "all" | FeedbackStatus;
type TypeFilter = "all" | FeedbackType;

const dateTimeFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatFeedbackDate(iso: string): string {
  if (!iso) return "Sin fecha";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return dateTimeFormatter.format(parsed);
}

function TypeIcon({
  type,
  className = "h-3.5 w-3.5",
}: {
  type: FeedbackType;
  className?: string;
}) {
  if (type === "bug") {
    return <Bug className={className} strokeWidth={2.2} />;
  }
  if (type === "improvement") {
    return <Sparkles className={className} strokeWidth={2.2} />;
  }
  return <Lightbulb className={className} strokeWidth={2.2} />;
}

function StatusIcon({
  status,
  className = "h-3 w-3",
}: {
  status: FeedbackStatus;
  className?: string;
}) {
  if (status === "done") {
    return <Check className={className} strokeWidth={2.6} />;
  }
  if (status === "in_progress") {
    return <Clock className={className} strokeWidth={2.4} />;
  }
  return <Inbox className={className} strokeWidth={2.2} />;
}

export function FeedbackAdminView({
  initialItems,
  loadError = null,
}: FeedbackAdminViewProps) {
  const [items, setItems] = useState<FeedbackItem[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<FeedbackItem | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const counts = useMemo(() => {
    const result = {
      all: items.length,
      pending: 0,
      in_progress: 0,
      done: 0,
    };
    for (const item of items) {
      result[item.status] += 1;
    }
    return result;
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (!query) return true;
      return (
        item.message.toLowerCase().includes(query) ||
        (item.userName ?? "").toLowerCase().includes(query) ||
        (item.userEmail ?? "").toLowerCase().includes(query) ||
        item.pagePath.toLowerCase().includes(query)
      );
    });
  }, [items, statusFilter, typeFilter, search]);

  async function handleStatusChange(
    item: FeedbackItem,
    nextStatus: FeedbackStatus
  ) {
    if (item.status === nextStatus || updatingKey !== null) return;

    setActionError(null);
    setUpdatingKey(`${item.id}:${nextStatus}`);

    try {
      const result = await updateFeedbackStatus(item.id, nextStatus);
      if (!result.ok) {
        setActionError(
          result.error ?? "No se pudo actualizar el estado del feedback."
        );
        return;
      }

      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                status: nextStatus,
                updatedAt: result.updatedAt ?? new Date().toISOString(),
              }
            : row
        )
      );
    } catch {
      setActionError("Ocurrió un error al actualizar el estado.");
    } finally {
      setUpdatingKey(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTarget || deleting) return;

    setActionError(null);
    setDeleting(true);

    try {
      const result = await deleteFeedbackItem(deletingTarget.id);
      if (!result.ok) {
        setActionError(result.error ?? "No se pudo eliminar el feedback.");
        return;
      }

      setItems((prev) => prev.filter((row) => row.id !== deletingTarget.id));
      setDeletingTarget(null);
    } catch {
      setActionError("Ocurrió un error al eliminar el feedback.");
    } finally {
      setDeleting(false);
    }
  }

  const hasActiveFilters =
    statusFilter !== "all" || typeFilter !== "all" || search.trim().length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bandeja de feedback"
        description="Sugerencias, mejoras y reportes enviados por usuarios de FinTrack."
      />

      {loadError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 px-4 py-3 rounded-[var(--radius-md)] bg-brand-red-soft border border-[rgba(168,35,35,0.22)] text-brand-red text-[13px] font-medium"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={2.2} />
          <span>{loadError}</span>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-[var(--radius-md)] bg-brand-red-soft border border-[rgba(168,35,35,0.22)] text-brand-red text-[13px] font-medium"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2.2} />
            <span className="truncate">{actionError}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Cerrar error"
            className="inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-brand-red/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Resumen por estado */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-panel rounded-[var(--radius-lg)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            Total
          </p>
          <p className="mt-1.5 text-[28px] font-bold tracking-[-0.03em] tabular-nums text-foreground leading-none">
            {counts.all}
          </p>
        </div>
        <div className="glass-panel rounded-[var(--radius-lg)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            Nuevos
          </p>
          <p className="mt-1.5 text-[28px] font-bold tracking-[-0.03em] tabular-nums text-foreground leading-none">
            {counts.pending}
          </p>
        </div>
        <div className="glass-panel rounded-[var(--radius-lg)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-warning">
            En progreso
          </p>
          <p className="mt-1.5 text-[28px] font-bold tracking-[-0.03em] tabular-nums text-warning leading-none">
            {counts.in_progress}
          </p>
        </div>
        <div className="glass-panel rounded-[var(--radius-lg)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-income">
            Agregados
          </p>
          <p className="mt-1.5 text-[28px] font-bold tracking-[-0.03em] tabular-nums text-income leading-none">
            {counts.done}
          </p>
        </div>
      </section>

      {/* Filtros y búsqueda */}
      <section className="glass-panel rounded-[var(--radius-xl)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterPill
              active={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
              label="Todos"
              count={counts.all}
            />
            {FEEDBACK_STATUSES.map((status) => (
              <FilterPill
                key={status}
                active={statusFilter === status}
                onClick={() => setStatusFilter(status)}
                label={FEEDBACK_STATUS_META[status].label}
                count={counts[status]}
              />
            ))}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar mensaje, usuario o ruta..."
              aria-label="Buscar feedback"
              className="w-full h-10 pl-10 pr-8 rounded-full bg-glass-subtle border border-glass-border shadow-[inset_0_1px_0_var(--glass-inset)] text-[13px] text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded-full text-muted hover:text-foreground hover:bg-pill transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--glass-divider)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-muted mr-1">
              Tipo:
            </span>
            <FilterPill
              active={typeFilter === "all"}
              onClick={() => setTypeFilter("all")}
              label="Todos"
              className="h-[30px] px-3 text-[11px]"
            />
            {FEEDBACK_TYPES.map((type) => (
              <FilterPill
                key={type}
                active={typeFilter === type}
                onClick={() => setTypeFilter(type)}
                icon={<TypeIcon type={type} className="h-3 w-3" />}
                label={FEEDBACK_TYPE_META[type].label}
                className="h-[30px] px-3 text-[11px]"
              />
            ))}
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setTypeFilter("all");
                setSearch("");
              }}
              className="text-[12px] font-semibold text-muted hover:text-foreground transition-colors cursor-pointer"
            >
              Limpiar filtros
            </button>
          ) : null}
        </div>
      </section>

      {/* Lista de feedback */}
      {filteredItems.length === 0 ? (
        <section className="glass-panel rounded-[var(--radius-xl)] px-6 py-12 flex flex-col items-center text-center gap-2.5">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[16px] bg-pill border border-border text-muted">
            <Inbox className="h-5 w-5" strokeWidth={2} />
          </span>
          <h2 className="text-[16px] font-bold text-foreground">
            {items.length === 0
              ? "Todavía no hay feedback"
              : "Sin resultados con esos filtros"}
          </h2>
          <p className="text-[13px] text-muted max-w-sm">
            {items.length === 0
              ? "Cuando los usuarios envíen ideas, mejoras o bugs desde el menú de cuenta, aparecerán acá."
              : "Probá cambiando el estado, el tipo o el texto de búsqueda."}
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-3.5">
          {filteredItems.map((item) => {
            const typeMeta = FEEDBACK_TYPE_META[item.type];
            const statusMeta = FEEDBACK_STATUS_META[item.status];
            const userLabel =
              item.userName && item.userEmail
                ? `${item.userName} · ${item.userEmail}`
                : item.userName ?? item.userEmail ?? "Usuario sin email";

            return (
              <article
                key={item.id}
                className="glass-panel rounded-[var(--radius-lg)] p-4 sm:p-5 flex flex-col gap-3.5"
              >
                {/* Header: Badges + Eliminar */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border text-[11px] font-semibold ${typeMeta.badgeClass}`}
                    >
                      <TypeIcon type={item.type} className="h-3 w-3 shrink-0" />
                      <span>{typeMeta.label}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                    >
                      <StatusIcon
                        status={item.status}
                        className="h-3 w-3 shrink-0"
                      />
                      <span>{statusMeta.label}</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeletingTarget(item)}
                    disabled={updatingKey !== null || deleting}
                    aria-label="Eliminar feedback"
                    title="Eliminar"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-transparent text-muted hover:text-brand-red hover:bg-brand-red-soft hover:border-[rgba(168,35,35,0.18)] transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>

                {/* Mensaje */}
                <p className="text-[14px] leading-relaxed text-foreground whitespace-pre-wrap break-words">
                  {item.message}
                </p>

                {/* Metadata + Controles de estado */}
                <div className="pt-3 border-t border-[var(--glass-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12px] text-muted min-w-0">
                    <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                      <User className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{userLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-glass-subtle border border-[var(--glass-divider)] font-mono text-[11px] text-foreground">
                      <MapPin className="h-3 w-3 shrink-0 text-muted" />
                      <span>{item.pagePath}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      <span>{formatFeedbackDate(item.createdAt)}</span>
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Cambiar estado"
                    className="inline-flex flex-wrap items-center gap-1.5 shrink-0"
                  >
                    {FEEDBACK_STATUSES.map((statusOption) => {
                      const isActive = item.status === statusOption;
                      const isLoading =
                        updatingKey === `${item.id}:${statusOption}`;
                      const meta = FEEDBACK_STATUS_META[statusOption];

                      return (
                        <button
                          key={statusOption}
                          type="button"
                          onClick={() => handleStatusChange(item, statusOption)}
                          disabled={isActive || updatingKey !== null}
                          aria-pressed={isActive}
                          className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-full border text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer disabled:cursor-default ${
                            isActive
                              ? meta.activeButtonClass
                              : "bg-glass-subtle border-glass-border text-muted hover:text-foreground hover:bg-pill disabled:opacity-55"
                          }`}
                        >
                          {isLoading ? (
                            <Loader2
                              className="h-3 w-3 animate-spin shrink-0"
                              aria-hidden="true"
                            />
                          ) : null}
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title="Eliminar feedback"
        description="¿Querés eliminar este mensaje de la bandeja? Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        variant="danger"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeletingTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        preview={
          deletingTarget ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-muted">
                <span>{FEEDBACK_TYPE_META[deletingTarget.type].label}</span>
                <span>·</span>
                <span className="truncate">
                  {deletingTarget.userName ??
                    deletingTarget.userEmail ??
                    "Usuario"}
                </span>
              </div>
              <p className="text-[12px] text-foreground line-clamp-3 whitespace-pre-wrap break-words">
                {deletingTarget.message}
              </p>
            </div>
          ) : null
        }
      />
    </div>
  );
}
