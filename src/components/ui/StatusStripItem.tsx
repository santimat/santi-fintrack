import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export type StatusStripTone = "neutral" | "warning" | "income" | "expense";

export interface StatusStripItemProps {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  title: string;
  subtitle: string;
  value: string;
  tone?: StatusStripTone;
  className?: string;
}

const ICON_TONE_CLASSES: Record<StatusStripTone, string> = {
  neutral: "bg-pill text-foreground",
  warning: "bg-warning-soft text-warning",
  income: "bg-income-soft text-income",
  expense: "bg-brand-red-soft text-brand-red",
};

const VALUE_TONE_CLASSES: Record<StatusStripTone, string> = {
  neutral: "text-foreground",
  warning: "text-warning",
  income: "text-income",
  expense: "text-brand-red",
};

export function StatusStripItem({
  href,
  onClick,
  icon,
  title,
  subtitle,
  value,
  tone = "neutral",
  className = "",
}: StatusStripItemProps) {
  const baseClasses = `group flex items-center justify-between gap-3 p-3 rounded-[var(--radius-lg)] bg-glass border border-glass-border backdrop-blur-[20px] backdrop-saturate-[160%] shadow-[var(--glass-shadow-md),0_0_0_1px_var(--glass-ring),inset_0_1.5px_0_var(--glass-inset)] text-foreground no-underline transition-[transform,translate,scale,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
    href || onClick
      ? "hover:-translate-y-0.5 hover:bg-glass-strong hover:shadow-[var(--glass-shadow-lg),0_0_0_1px_var(--glass-ring-hover),inset_0_1.5px_0_var(--glass-inset-strong)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
      : ""
  } ${className}`;

  const content = (
    <>
      <div className="flex items-center gap-[11px] min-w-0 flex-1">
        <span
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] ${ICON_TONE_CLASSES[tone]}`}
        >
          {icon}
        </span>
        <div className="flex flex-col gap-0.5 min-w-0 text-left">
          <span className="text-[13px] font-semibold text-foreground leading-[1.25] truncate">
            {title}
          </span>
          <span className="text-[11px] text-muted truncate">{subtitle}</span>
        </div>
      </div>

      <div className="flex items-center gap-[5px] shrink-0 pr-1">
        <span
          className={`text-[13px] ${
            /\d/.test(value)
              ? "font-mono font-bold tabular-nums"
              : "font-sans font-semibold tracking-[-0.01em]"
          } ${VALUE_TONE_CLASSES[tone]}`}
        >
          {value}
        </span>
        {href || onClick ? (
          <ChevronRight
            className="h-[15px] w-[15px] text-muted shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
            strokeWidth={2}
          />
        ) : null}
      </div>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={baseClasses}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`w-full ${baseClasses}`}>
        {content}
      </button>
    );
  }

  return <div className={baseClasses}>{content}</div>;
}
