"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { formatDate, getTodayIsoDate } from "@/lib/format";

const WEEKDAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"] as const;

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

const MONTHS_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

type PickerView = "days" | "months" | "years";

interface DatePickerProps {
  id: string;
  name: string;
  value: string;
  onChange: (isoDate: string) => void;
  required?: boolean;
}

function parseIsoParts(isoDate: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  };
}

function toIsoDate(year: number, month: number, day: number): string {
  const y = String(year);
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getYearBlockStart(year: number): number {
  return Math.floor(year / 12) * 12;
}

export function DatePicker({
  id,
  name,
  value,
  onChange,
  required = false,
}: DatePickerProps) {
  const dialogTitleId = useId();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<PickerView>("days");
  const [todayIso, setTodayIso] = useState("");
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(0);
  const [yearBlockStart, setYearBlockStart] = useState(2016);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  function toggleOpen() {
    if (!open) {
      const today = getTodayIsoDate();
      setTodayIso(today);
      const base = parseIsoParts(value) ?? parseIsoParts(today);
      if (base) {
        setViewYear(base.year);
        setViewMonth(base.month);
        setYearBlockStart(getYearBlockStart(base.year));
      }
      setView("days");
    }
    setOpen((prev) => !prev);
  }

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDay(day: number) {
    onChange(toIsoDate(viewYear, viewMonth, day));
    setOpen(false);
  }

  function selectMonth(monthIndex: number) {
    setViewMonth(monthIndex);
    setView("days");
  }

  function selectYear(year: number) {
    setViewYear(year);
    setView("months");
  }

  function openYearsView() {
    setYearBlockStart(getYearBlockStart(viewYear));
    setView("years");
  }

  function selectToday() {
    const today = getTodayIsoDate();
    setTodayIso(today);
    const parts = parseIsoParts(today);
    if (parts) {
      setViewYear(parts.year);
      setViewMonth(parts.month);
      setYearBlockStart(getYearBlockStart(parts.year));
    }
    onChange(today);
    setView("days");
    setOpen(false);
  }

  const todayParts = parseIsoParts(todayIso);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  // Lunes = 0, ..., Domingo = 6
  const firstDayOfWeek = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;

  const cells: Array<number | null> = [
    ...Array.from({ length: firstDayOfWeek }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const yearsGrid = Array.from({ length: 12 }, (_, i) => yearBlockStart + i);

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={value} required={required} />

      <button
        id={id}
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`w-full h-11 px-3.5 rounded-[14px] bg-glass-subtle backdrop-blur-[16px] border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-sm text-left flex items-center justify-between gap-2 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-red/40 ${
          open ? "border-brand-red" : "border-glass-border hover:border-border"
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Calendar className="h-4 w-4 text-muted shrink-0" />
          <span
            className={`truncate font-medium ${
              value ? "text-foreground" : "text-muted/70"
            }`}
          >
            {value ? formatDate(value) : "Seleccionar fecha"}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-muted shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              onClick={(e) => {
                e.stopPropagation();
                if (e.target === e.currentTarget) {
                  setOpen(false);
                }
              }}
              className="animate-backdrop-fade fixed inset-0 z-[80] flex items-center justify-center p-4 glass-scrim"
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={dialogTitleId}
                onClick={(e) => e.stopPropagation()}
                className="animate-grow-up glass-dialog w-full max-w-[348px] rounded-[var(--radius-xl)] p-4 sm:p-5 max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-y-contain"
              >
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-glass-subtle border border-border text-muted shrink-0">
                      <Calendar className="h-4 w-4" />
                    </span>
                    <h2
                      id={dialogTitleId}
                      className="text-[15px] font-bold tracking-[-0.015em] text-foreground truncate"
                    >
                      Seleccionar fecha
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Cerrar"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-glass-subtle text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer shrink-0"
                  >
                    <X className="h-[15px] w-[15px]" strokeWidth={2.2} />
                  </button>
                </div>

                {view === "days" ? (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <button
                        type="button"
                        onClick={prevMonth}
                        aria-label="Mes anterior"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setView("months")}
                        aria-label="Elegir mes"
                        className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl text-sm font-semibold text-foreground hover:bg-pill transition-colors cursor-pointer"
                      >
                        <span>
                          {MONTHS[viewMonth]} {viewYear}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted" />
                      </button>

                      <button
                        type="button"
                        onClick={nextMonth}
                        aria-label="Mes siguiente"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-7 gap-1 mb-1">
                      {WEEKDAYS.map((day) => (
                        <span
                          key={day}
                          className="h-8 flex items-center justify-center text-[11px] font-semibold text-muted"
                        >
                          {day}
                        </span>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {cells.map((day, idx) => {
                        if (day === null) {
                          return <span key={`empty-${idx}`} className="h-10" />;
                        }

                        const iso = toIsoDate(viewYear, viewMonth, day);
                        const isSelected = iso === value;
                        const isToday = iso === todayIso;

                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => selectDay(day)}
                            aria-pressed={isSelected}
                            aria-current={isToday ? "date" : undefined}
                            className={`relative h-10 min-w-9 w-full rounded-xl text-sm font-medium tabular-nums transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-red/40 ${
                              isSelected
                                ? "bg-foreground text-background font-semibold"
                                : isToday
                                  ? "bg-brand-red-soft text-brand-red font-semibold ring-1 ring-inset ring-brand-red/30 hover:bg-brand-red/20"
                                  : "text-foreground hover:bg-pill"
                            }`}
                          >
                            {day}
                            {isToday && isSelected ? (
                              <span
                                aria-hidden="true"
                                className="absolute bottom-1 left-1/2 -translate-x-1/2 h-1 w-1 rounded-full bg-brand-red"
                              />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : view === "months" ? (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <button
                        type="button"
                        onClick={() => setViewYear((y) => y - 1)}
                        aria-label="Año anterior"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={openYearsView}
                        aria-label="Elegir año"
                        className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl text-sm font-semibold tabular-nums text-foreground hover:bg-pill transition-colors cursor-pointer"
                      >
                        <span>{viewYear}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setViewYear((y) => y + 1)}
                        aria-label="Año siguiente"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {MONTHS_SHORT.map((monthLabel, index) => {
                        const isSelectedMonth = index === viewMonth;
                        const isCurrentMonth =
                          todayParts?.year === viewYear &&
                          todayParts?.month === index;

                        return (
                          <button
                            key={monthLabel}
                            type="button"
                            onClick={() => selectMonth(index)}
                            aria-pressed={isSelectedMonth}
                            className={`h-10 rounded-xl text-sm font-medium transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-red/40 ${
                              isSelectedMonth
                                ? "bg-foreground text-background font-semibold"
                                : isCurrentMonth
                                  ? "bg-brand-red-soft text-brand-red font-semibold ring-1 ring-inset ring-brand-red/30 hover:bg-brand-red/20"
                                  : "text-foreground hover:bg-pill"
                            }`}
                          >
                            {monthLabel}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <button
                        type="button"
                        onClick={() => setYearBlockStart((s) => s - 12)}
                        aria-label="Años anteriores"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setView("days")}
                        aria-label="Volver a días"
                        className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl text-sm font-semibold tabular-nums text-foreground hover:bg-pill transition-colors cursor-pointer"
                      >
                        <span>
                          {yearBlockStart} – {yearBlockStart + 11}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted rotate-180" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setYearBlockStart((s) => s + 12)}
                        aria-label="Años siguientes"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {yearsGrid.map((year) => {
                        const isSelectedYear = year === viewYear;
                        const isCurrentYear = todayParts?.year === year;

                        return (
                          <button
                            key={year}
                            type="button"
                            onClick={() => selectYear(year)}
                            aria-pressed={isSelectedYear}
                            className={`h-10 rounded-xl text-sm font-medium tabular-nums transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-red/40 ${
                              isSelectedYear
                                ? "bg-foreground text-background font-semibold"
                                : isCurrentYear
                                  ? "bg-brand-red-soft text-brand-red font-semibold ring-1 ring-inset ring-brand-red/30 hover:bg-brand-red/20"
                                  : "text-foreground hover:bg-pill"
                            }`}
                          >
                            {year}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Pie rápido */}
                <div className="mt-3.5 pt-3 border-t border-border/70 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={selectToday}
                    className="h-9 px-3 rounded-xl text-xs font-semibold text-brand-red bg-brand-red-soft hover:bg-brand-red/20 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-red/40"
                  >
                    Hoy
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="h-9 px-3 rounded-xl text-xs font-medium text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-red/40"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
