"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import type { AuthUserProfile } from "@/app/auth/me/route";
import { AppLogo } from "@/components/AppLogo";
import {
  HeaderActionProvider,
  useCurrentHeaderAction,
  useCurrentHeaderBack,
} from "@/components/HeaderActionContext";
import { UserMenu } from "@/components/UserMenu";
import { NAV_ITEMS, type NavItem } from "@/lib/navigation";

interface AppShellProps {
  children: React.ReactNode;
}

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.href === "/") {
    if (pathname === "/") return true;
    return (item.extraPrefixes ?? []).some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

const STANDALONE_PATHS = ["/acceso"];

function AppShellInner({ children }: AppShellProps) {
  const pathname = usePathname();
  const headerAction = useCurrentHeaderAction();
  const headerBack = useCurrentHeaderBack();
  const [user, setUser] = useState<AuthUserProfile | null>(null);

  const isStandalone = STANDALONE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  useEffect(() => {
    if (isStandalone) return;
    let active = true;

    fetch("/auth/me", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { user?: AuthUserProfile | null } | null) => {
        if (active && payload) {
          setUser(payload.user ?? null);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isStandalone]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isStandaloneDisplay =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;

    if (!isStandaloneDisplay) return;

    let resetTimer: number | undefined;

    function handleFocusOut(event: FocusEvent) {
      const target = event.target as HTMLElement | null;
      if (
        !target ||
        !["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
      ) {
        return;
      }

      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (
          active &&
          ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)
        ) {
          return;
        }
        // Work around iOS standalone WebKit leaving fixed bottom elements
        // shifted upward after dismissing the virtual keyboard.
        window.scrollTo(window.scrollX, window.scrollY);
      }, 120);
    }

    window.addEventListener("focusout", handleFocusOut, true);
    return () => {
      window.clearTimeout(resetTimer);
      window.removeEventListener("focusout", handleFocusOut, true);
    };
  }, []);

  if (isStandalone) {
    return <>{children}</>;
  }

  return (
    <div className="pwa-app-shell flex flex-col md:flex-row bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:sticky md:top-0 md:h-dvh bg-surface border-r border-border">
        <div className="px-6 py-6 border-b border-border/70">
          <Link
            href="/"
            className="inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red rounded-md"
          >
            <AppLogo size="md" />
          </Link>
          <p className="mt-2 text-xs text-muted">Finanzas personales</p>
        </div>

        <nav
          aria-label="Navegación principal"
          className="flex-1 px-3 py-5 flex flex-col gap-1 overflow-y-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active = isRouteActive(pathname, item);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-foreground text-background shadow-xs"
                    : "text-muted hover:bg-pill/70 hover:text-foreground"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active
                      ? "text-brand-red"
                      : "text-muted group-hover:text-foreground"
                  }`}
                  strokeWidth={active ? 2.25 : 1.9}
                />
                <span className="truncate">{item.label}</span>
                {active && (
                  <span
                    className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-red"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="px-3 py-3 border-t border-border/70">
          <UserMenu user={user} variant="sidebar" />
        </div>
      </aside>

      {/* Dedicated opaque top edge bar in standalone PWA mode so iOS 26 WebKit's
          fixed color-extension suppresses the Liquid Glass scroll-edge blur */}
      <div
        className="pwa-top-edge-bar md:hidden fixed inset-x-0 top-0 z-[35] pointer-events-none bg-surface"
        aria-hidden="true"
      />

      {/* Mobile Top Header (fixed, 100% opaque to avoid iOS 26 Liquid Glass blur overlay) */}
      <header className="md:hidden fixed inset-x-0 top-0 z-30 pt-[var(--pwa-top-inset)] bg-surface border-b border-border">
        <div className="flex items-center justify-between gap-2 px-4 h-14">
          {headerBack ? (
            <Link
              href={headerBack.href}
              className="inline-flex items-center gap-1.5 -ml-2 px-2 py-1.5 rounded-xl text-sm font-semibold text-foreground hover:bg-pill/80 active:scale-95 transition-all min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2.25} />
              <span className="truncate">{headerBack.label}</span>
            </Link>
          ) : (
            <Link
              href="/"
              className="inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red rounded-md"
            >
              <AppLogo size="sm" />
            </Link>
          )}
          <div className="flex items-center gap-2.5 shrink-0">
            {headerAction ? (
              <button
                type="button"
                onClick={headerAction.onClick}
                aria-label={headerAction.label}
                title={headerAction.label}
                className="h-9 w-9 rounded-full bg-foreground text-background inline-flex items-center justify-center hover:bg-ink-soft active:scale-95 transition-all cursor-pointer shadow-xs"
              >
                <Plus className="h-5 w-5" strokeWidth={2.25} />
              </button>
            ) : null}
            <UserMenu user={user} variant="header" />
          </div>
        </div>
      </header>
      <div
        className="md:hidden h-[calc(var(--pwa-top-inset)+3.5rem)] shrink-0"
        aria-hidden="true"
      />

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Sticky Header (visible when current page has a back link or primary + action) */}
        {headerBack || headerAction ? (
          <header className="hidden md:flex sticky top-0 z-30 h-14 items-center justify-between gap-4 px-8 bg-background/85 backdrop-blur-md border-b border-border/60">
            <div className="min-w-0">
              {headerBack ? (
                <Link
                  href={headerBack.href}
                  className="inline-flex items-center gap-1.5 -ml-2 px-2.5 py-1.5 rounded-xl text-sm font-medium text-muted hover:text-foreground hover:bg-pill/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                  <span className="truncate">{headerBack.label}</span>
                </Link>
              ) : null}
            </div>
            {headerAction ? (
              <button
                type="button"
                onClick={headerAction.onClick}
                aria-label={headerAction.label}
                title={headerAction.label}
                className="h-9 w-9 rounded-full bg-foreground text-background inline-flex items-center justify-center hover:bg-ink-soft active:scale-95 transition-all cursor-pointer shadow-xs shrink-0"
              >
                <Plus className="h-5 w-5" strokeWidth={2.25} />
              </button>
            ) : null}
          </header>
        ) : null}

        <main className="flex-1 min-w-0">
          <div className="mx-auto w-full max-w-5xl px-4 py-5 pb-24 md:px-8 md:py-7 md:pb-10">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Pill Navigation (Apple-style) */}
      <div className="md:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none flex justify-center px-3 pb-[var(--pwa-nav-bottom-offset)]">
        <nav
          aria-label="Navegación inferior"
          className="pointer-events-auto w-full max-w-md rounded-full bg-surface/85 backdrop-blur-xl border border-border/90 shadow-[0_10px_32px_rgba(0,0,0,0.12)] ring-1 ring-black/5 p-1.5"
        >
          <div className="grid grid-cols-5 gap-0.5">
            {NAV_ITEMS.map((item) => {
              const active = isRouteActive(pathname, item);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2 px-2 rounded-full text-[11px] font-medium transition-all duration-200 active:scale-95 ${
                    active
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted hover:text-foreground hover:bg-pill/60"
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] transition-colors ${
                      active ? "text-brand-red" : ""
                    }`}
                    strokeWidth={active ? 2.25 : 1.9}
                  />
                  <span className="leading-none truncate max-w-full">
                    {item.shortLabel}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

export function AppShell({ children }: AppShellProps) {
  return (
    <HeaderActionProvider>
      <Suspense
        fallback={
          <div className="pwa-app-shell bg-background text-foreground">
            {children}
          </div>
        }
      >
        <AppShellInner>{children}</AppShellInner>
      </Suspense>
    </HeaderActionProvider>
  );
}
