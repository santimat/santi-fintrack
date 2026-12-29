"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CalendarClock, ChevronUp, LogOut, Settings, Upload } from "lucide-react";
import type { AuthUserProfile } from "@/app/auth/me/route";

interface UserMenuProps {
  user: AuthUserProfile | null;
  variant: "header" | "sidebar";
}

function UserAvatar({
  user,
  size = 36,
}: {
  user: AuthUserProfile | null;
  size?: number;
}) {
  const initial = (user?.name ?? user?.email ?? "F").slice(0, 1).toUpperCase();

  if (user?.avatarUrl) {
    return (
      <Image
        src={user.avatarUrl}
        alt={user.name ?? user.email}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        className="rounded-full object-cover shrink-0 border border-border"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className="rounded-full bg-foreground text-background inline-flex items-center justify-center text-xs font-semibold shrink-0 border border-border"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

export function UserMenu({ user, variant }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const menuPositionClasses =
    variant === "sidebar"
      ? "bottom-full left-0 right-0 mb-2"
      : "top-full right-0 mt-2 w-60";

  return (
    <div ref={containerRef} className="relative">
      {variant === "sidebar" ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition-colors hover:bg-pill/70 cursor-pointer"
        >
          <UserAvatar user={user} size={36} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground truncate">
              {user?.name ?? "Mi cuenta"}
            </p>
            <p className="text-xs text-muted truncate">
              {user?.email ?? "Cuenta conectada"}
            </p>
          </div>
          <ChevronUp
            className={`h-4 w-4 text-muted shrink-0 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Menú de cuenta"
          className="inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red active:scale-95 transition-transform cursor-pointer"
        >
          <UserAvatar user={user} size={36} />
        </button>
      )}

      {open ? (
        <div
          role="menu"
          className={`absolute z-50 ${menuPositionClasses} rounded-2xl bg-surface border border-border shadow-[0_14px_40px_rgba(0,0,0,0.12)] overflow-hidden`}
        >
          {user ? (
            <div className="px-3.5 py-3 border-b border-border/80 bg-background/60">
              {user.name ? (
                <p className="text-sm font-semibold text-foreground truncate">
                  {user.name}
                </p>
              ) : null}
              <p className="text-xs text-muted truncate">{user.email}</p>
            </div>
          ) : null}

          <div className="p-1.5 space-y-0.5">
            <Link
              href="/ingresos-programados"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-foreground hover:bg-pill/70 transition-colors"
            >
              <CalendarClock className="h-4 w-4 text-muted shrink-0" />
              <span>Ingresos programados</span>
            </Link>
            <Link
              href="/importar"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-foreground hover:bg-pill/70 transition-colors"
            >
              <Upload className="h-4 w-4 text-muted shrink-0" />
              <span>Importar CSV</span>
            </Link>
            <Link
              href="/configuraciones"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-foreground hover:bg-pill/70 transition-colors"
            >
              <Settings className="h-4 w-4 text-muted shrink-0" />
              <span>Configuraciones</span>
            </Link>
          </div>

          <div className="p-1.5 border-t border-border/80">
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                role="menuitem"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-brand-red hover:bg-brand-red-soft transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Cerrar sesión</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
