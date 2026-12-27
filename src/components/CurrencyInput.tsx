"use client";

import { formatArsInput, parseArsInput } from "@/lib/format";

interface CurrencyInputProps {
  id: string;
  name: string;
  value: string;
  onChange: (formattedValue: string) => void;
  prefix?: string;
  required?: boolean;
  placeholder?: string;
}

export function CurrencyInput({
  id,
  name,
  value,
  onChange,
  prefix = "$",
  required = false,
  placeholder = "0",
}: CurrencyInputProps) {
  const numericValue = parseArsInput(value);
  const isWidePrefix = prefix.length > 2;

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">
        {prefix}
      </span>
      <input type="hidden" name={name} value={numericValue} />
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        required={required}
        value={value}
        onChange={(e) => onChange(formatArsInput(e.target.value))}
        placeholder={placeholder}
        className={`w-full h-11 ${isWidePrefix ? "pl-12" : "pl-8"} pr-3.5 rounded-xl bg-background border border-border text-sm font-medium tabular-nums text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red`}
      />
    </div>
  );
}
