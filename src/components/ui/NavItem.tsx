"use client";

import type { ReactNode } from "react";
import Link from "next/link";

export interface NavItemProps {
  href: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  badge?: string | number;
  collapsed?: boolean;
  onClick?: () => void;
  tabIndex?: number;
  title?: string;
  className?: string;
}

export function NavItem({
  href,
  label,
  icon,
  active = false,
  badge,
  collapsed = false,
  onClick,
  tabIndex,
  title,
  className = "",
}: NavItemProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      tabIndex={tabIndex}
      title={title ?? (collapsed ? label : undefined)}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? "page" : undefined}
      data-active={active ? "true" : "false"}
      className={`group flex items-center h-11 w-full rounded-[var(--radius-md)] border border-transparent text-[14px] no-underline overflow-hidden transition-[background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red ${
        active
          ? "bg-foreground text-background font-semibold shadow-[0_3px_10px_rgba(74,62,54,0.11),inset_0_1px_0_rgba(255,255,255,0.18)]"
          : "text-muted font-medium hover:bg-glass-subtle hover:text-foreground"
      } ${className}`}
    >
      <span
        className={`inline-flex h-11 w-[52px] items-center justify-center shrink-0 transition-colors duration-200 ${
          active
            ? "text-brand-red"
            : "text-muted group-hover:text-foreground"
        }`}
      >
        <span className="inline-flex h-[18px] w-[18px] items-center justify-center">
          {icon}
        </span>
      </span>

      <span
        aria-hidden={collapsed}
        className={`flex items-center gap-2 min-w-0 flex-1 pr-3 overflow-hidden whitespace-nowrap transition-opacity duration-200 ${
          collapsed ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        <span className="flex-1 min-w-0 truncate">{label}</span>
        {badge !== undefined && badge !== "" ? (
          <span
            className={`font-mono text-[11px] font-semibold tabular-nums px-[7px] py-0.5 rounded-full leading-tight shrink-0 ${
              active
                ? "bg-background/16 text-background"
                : "bg-pill text-foreground"
            }`}
          >
            {badge}
          </span>
        ) : null}
        {active ? (
          <span
            className="h-1.5 w-1.5 rounded-full bg-brand-red shrink-0"
            aria-hidden="true"
          />
        ) : null}
      </span>
    </Link>
  );
}
