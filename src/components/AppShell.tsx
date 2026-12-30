"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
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
const SIDEBAR_STORAGE_KEY = "fintrack-sidebar-collapsed";
const SIDEBAR_EVENT = "fintrack-sidebar-change";

function subscribeSidebarState(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getServerSidebarCollapsedSnapshot(): boolean {
  return false;
}

function AppShellInner({ children }: AppShellProps) {
  const pathname = usePathname();
  const headerAction = useCurrentHeaderAction();
  const headerBack = useCurrentHeaderBack();
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const sidebarCollapsed = useSyncExternalStore(
    subscribeSidebarState,
    getSidebarCollapsedSnapshot,
    getServerSidebarCollapsedSnapshot
  );

  const isStandalone = STANDALONE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  function toggleSidebar() {
    try {
      const next = !getSidebarCollapsedSnapshot();
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {
      // ignore storage errors
    }
  }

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
    <div className="pwa-app-shell flex flex-col min-[960px]:flex-row bg-background text-foreground">
      {/* Desktop Sidebar (>= 960px, collapsible) */}
      <aside
        aria-hidden={sidebarCollapsed}
        className={`hidden min-[960px]:flex min-[960px]:shrink-0 min-[960px]:flex-col min-[960px]:sticky min-[960px]:top-0 min-[960px]:h-dvh bg-surface transition-[width,border-color] duration-200 ease-out overflow-hidden ${
          sidebarCollapsed
            ? "min-[960px]:w-0 border-r-0 pointer-events-none"
            : "min-[960px]:w-64 border-r border-border"
        }`}
      >
        <div className="w-64 flex flex-col h-full">
          <div className="px-5 py-5 border-b border-border/70 flex items-start justify-between gap-2">
            <div>
              <Link
                href="/"
                tabIndex={sidebarCollapsed ? -1 : undefined}
                className="inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red rounded-md"
              >
                <AppLogo size="md" />
              </Link>
              <p className="mt-2 text-xs text-muted">Finanzas personales</p>
            </div>
            <button
              type="button"
              onClick={toggleSidebar}
              tabIndex={sidebarCollapsed ? -1 : undefined}
              aria-label="Contraer barra lateral"
              title="Contraer barra lateral"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill/80 hover:text-foreground transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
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
                  tabIndex={sidebarCollapsed ? -1 : undefined}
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
        </div>
      </aside>

      {/* Dedicated opaque top edge bar in standalone PWA mode so iOS 26 WebKit's
          fixed color-extension suppresses the Liquid Glass scroll-edge blur */}
      <div
        className="pwa-top-edge-bar min-[960px]:hidden fixed inset-x-0 top-0 z-[35] pointer-events-none bg-surface"
        aria-hidden="true"
      />

      {/* Mobile / Narrow Top Header (< 960px, 100% opaque to avoid iOS 26 Liquid Glass blur overlay) */}
      <header className="min-[960px]:hidden fixed inset-x-0 top-0 z-30 pt-[var(--pwa-top-inset)] bg-surface border-b border-border">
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
        className="min-[960px]:hidden h-[calc(var(--pwa-top-inset)+3.5rem)] shrink-0"
        aria-hidden="true"
      />

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Sticky Header (>= 960px) */}
        <header className="hidden min-[960px]:flex sticky top-0 z-30 h-14 items-center justify-between gap-4 px-8 bg-background/85 backdrop-blur-md border-b border-border/60">
          <div className="flex items-center gap-2 min-w-0">
            {sidebarCollapsed ? (
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Abrir barra lateral"
                title="Abrir barra lateral"
                className="inline-flex h-9 w-9 -ml-2 items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-pill/70 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            ) : null}
            {headerBack ? (
              <Link
                href={headerBack.href}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-sm font-medium text-muted hover:text-foreground hover:bg-pill/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red ${
                  sidebarCollapsed ? "" : "-ml-2"
                }`}
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span className="truncate">{headerBack.label}</span>
              </Link>
            ) : null}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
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
            {sidebarCollapsed ? <UserMenu user={user} variant="header" /> : null}
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <div className="mx-auto w-full max-w-5xl px-4 py-5 pb-24 min-[960px]:px-8 min-[960px]:py-7 min-[960px]:pb-10">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile / Narrow Floating Pill Navigation (< 960px, Apple-style) */}
      <div className="min-[960px]:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none flex justify-center px-2.5 min-[390px]:px-3 pb-[var(--pwa-nav-bottom-offset)]">
        <nav
          aria-label="Navegación inferior"
          className="pointer-events-auto w-full max-w-md rounded-full bg-surface/85 backdrop-blur-xl border border-border/90 shadow-[0_10px_32px_rgba(0,0,0,0.12)] ring-1 ring-black/5 p-1.5"
        >
          <div className="flex items-center justify-between gap-0.5">
            {NAV_ITEMS.map((item) => {
              const active = isRouteActive(pathname, item);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={item.label}
                  title={item.label}
                  className={`mobile-nav-item inline-flex h-11 items-center justify-center rounded-full active:scale-95 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red ${
                    active
                      ? "min-w-0 bg-foreground text-background shadow-xs px-3 min-[390px]:px-3.5"
                      : "shrink-0 min-w-9 min-[390px]:min-w-10 px-2 min-[390px]:px-2.5 text-muted hover:text-foreground hover:bg-pill/60"
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-colors motion-reduce:transition-none ${
                      active ? "text-brand-red" : ""
                    }`}
                    strokeWidth={active ? 2.25 : 1.9}
                  />
                  <span
                    aria-hidden={!active}
                    data-active={active ? "true" : "false"}
                    className="mobile-nav-label"
                  >
                    <span className="min-w-0 overflow-hidden whitespace-nowrap">
                      <span className="inline-block pl-1.5 text-xs font-semibold leading-none tracking-[-0.01em]">
                        {item.label}
                      </span>
                    </span>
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
