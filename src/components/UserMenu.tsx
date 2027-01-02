"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronsUpDown,
  Inbox,
  LogOut,
  MessageSquarePlus,
  Monitor,
  Moon,
  Settings,
  Sun,
  Upload,
} from "lucide-react";
import type { AuthUserProfile } from "@/app/auth/me/route";
import { FeedbackModal } from "@/components/feedback/FeedbackModal";
import { useTheme } from "@/components/ThemeProvider";
import {
  SegmentedControl,
  type SegmentedControlOption,
} from "@/components/ui/SegmentedControl";
import { isFeedbackAdmin } from "@/lib/feedback";
import type { ThemePreference } from "@/lib/theme";

const USER_MENU_THEME_OPTIONS: readonly SegmentedControlOption<ThemePreference>[] =
  [
    {
      value: "light",
      label: "Claro",
      icon: <Sun className="h-3 w-3 shrink-0" />,
    },
    {
      value: "dark",
      label: "Oscuro",
      icon: <Moon className="h-3 w-3 shrink-0" />,
    },
    {
      value: "system",
      label: "Sistema",
      icon: <Monitor className="h-3 w-3 shrink-0" />,
    },
  ];

interface UserMenuProps {
  user: AuthUserProfile | null;
  variant: "header" | "sidebar" | "rail";
  collapsed?: boolean;
}

function getInitials(user: AuthUserProfile | null): string {
  const source = (user?.name ?? user?.email ?? "F").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function UserAvatar({
  user,
  size = 36,
  glass = false,
}: {
  user: AuthUserProfile | null;
  size?: number;
  glass?: boolean;
}) {
  const initials = getInitials(user);

  if (user?.avatarUrl) {
    return (
      <Image
        src={user.avatarUrl}
        alt={user.name ?? user.email}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        className="rounded-full object-cover object-[center_20%] shrink-0 border-[1.5px] border-glass-border shadow-[0_2px_6px_rgba(74,62,54,0.08),0_0_0_1px_var(--glass-ring)]"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className={`rounded-full inline-flex items-center justify-center text-[12px] font-bold shrink-0 ${
        glass
          ? "bg-glass-strong text-foreground border border-glass-border shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)]"
          : "bg-foreground text-background border border-border"
      }`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function UserMenu({ user, variant, collapsed }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { preference, setPreference } = useTheme();

  const isAdmin = isFeedbackAdmin(user?.email);
  const isSidebarVariant = variant === "sidebar" || variant === "rail";
  const isCollapsed = collapsed ?? variant === "rail";

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const menuPositionClasses = isSidebarVariant
    ? isCollapsed
      ? "bottom-0 left-full ml-3 w-60"
      : "bottom-full left-0 right-0 mb-2"
    : "top-full right-0 mt-2 w-60";

  return (
    <div
      ref={containerRef}
      className={`relative ${isSidebarVariant ? "w-full" : "flex items-center"}`}
    >
      {isSidebarVariant ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={
            isCollapsed
              ? "Perfil de usuario: Configuración y Cerrar sesión"
              : "Abrir opciones de cuenta: Configuración y Cerrar sesión"
          }
          title={isCollapsed ? (user?.name ?? "Perfil de usuario") : undefined}
          className="group relative w-full h-[52px] flex items-center rounded-[var(--radius-md)] text-left overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-[var(--radius-md)] transition-opacity duration-200 ${
              isCollapsed
                ? "opacity-0 group-hover:opacity-100 bg-glass-subtle"
                : "opacity-100 glass-well"
            }`}
          />
          <span className="relative w-[52px] h-[52px] shrink-0 flex items-center justify-center">
            <UserAvatar user={user} size={38} glass={isCollapsed} />
          </span>
          <span
            aria-hidden={isCollapsed}
            className={`relative flex items-center gap-2 min-w-0 flex-1 pr-2.5 overflow-hidden whitespace-nowrap transition-opacity duration-200 ${
              isCollapsed ? "opacity-0 pointer-events-none" : "opacity-100"
            }`}
          >
            <span className="min-w-0 flex-1 block">
              <span className="block text-[13px] font-semibold text-foreground truncate leading-[1.25]">
                {user?.name ?? "Mi cuenta"}
              </span>
              <span className="block text-[11px] text-muted truncate leading-[1.25]">
                {user?.email ?? "Configuración · Cuenta"}
              </span>
            </span>
            <ChevronsUpDown className="h-[15px] w-[15px] text-muted shrink-0" />
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Menú de cuenta"
          className="flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red active:scale-95 transition-transform cursor-pointer"
        >
          <UserAvatar user={user} size={36} glass />
        </button>
      )}

      {open ? (
        <div
          role="menu"
          className={`animate-grow-up absolute z-50 ${menuPositionClasses} rounded-[var(--radius-lg)] glass-popover overflow-hidden`}
        >
          {user ? (
            <div className="px-3.5 py-3 border-b border-[var(--glass-divider)] bg-glass-subtle">
              {user.name ? (
                <p className="text-[13px] font-semibold text-foreground truncate">
                  {user.name}
                </p>
              ) : null}
              <p className="text-[11px] text-muted truncate">{user.email}</p>
            </div>
          ) : null}

          <div className="p-1.5 space-y-0.5">
            <Link
              href="/importar"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] font-medium text-foreground hover:bg-pill/70 transition-colors"
            >
              <Upload className="h-4 w-4 text-muted shrink-0" />
              <span>Importar CSV</span>
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setFeedbackOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] font-medium text-foreground hover:bg-pill/70 transition-colors cursor-pointer text-left"
            >
              <MessageSquarePlus className="h-4 w-4 text-muted shrink-0" />
              <span>Enviar feedback</span>
            </button>
            {isAdmin ? (
              <Link
                href="/feedback"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] font-medium text-foreground hover:bg-pill/70 transition-colors"
              >
                <Inbox className="h-4 w-4 text-muted shrink-0" />
                <span>Bandeja de feedback</span>
              </Link>
            ) : null}
            <Link
              href="/configuraciones"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] font-medium text-foreground hover:bg-pill/70 transition-colors"
            >
              <Settings className="h-4 w-4 text-muted shrink-0" />
              <span>Configuraciones</span>
            </Link>
          </div>

          <div className="px-2.5 py-2 border-t border-[var(--glass-divider)]">
            <p className="px-1 mb-1.5 text-[11px] font-medium text-muted">
              Tema
            </p>
            <SegmentedControl
              options={USER_MENU_THEME_OPTIONS}
              value={preference}
              onChange={setPreference}
              ariaLabel="Tema de la interfaz"
              size="xs"
              fullWidth
              className="[&_.segmented-btn]:px-1.5 [&_.segmented-btn]:h-6"
            />
          </div>

          <div className="p-1.5 border-t border-[var(--glass-divider)]">
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                role="menuitem"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] font-medium text-brand-red hover:bg-brand-red-soft transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Cerrar sesión</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
      />
    </div>
  );
}
