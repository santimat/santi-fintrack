"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, LayoutGrid, Plus, X } from "lucide-react";
import type { AuthUserProfile } from "@/app/auth/me/route";
import { AppLogo } from "@/components/AppLogo";
import { FeedbackModal } from "@/components/feedback/FeedbackModal";
import {
  HeaderActionProvider,
  useCurrentHeaderAction,
  useCurrentHeaderBack,
} from "@/components/HeaderActionContext";
import { UserMenu } from "@/components/UserMenu";
import { GlassButton, NavItem as NavItemLink } from "@/components/ui";
import { MobilePopover } from "@/components/ui/MobilePopover";
import {
  MOBILE_DOCK_ITEMS,
  MOBILE_MENU_ITEMS,
  NAV_ITEMS,
  type NavItem,
} from "@/lib/navigation";

interface AppShellProps {
  children: React.ReactNode;
}

function isRouteActive(pathname: string, item: Pick<NavItem, "href" | "extraPrefixes">): boolean {
  if (item.href === "/") {
    if (pathname === "/") return true;
    return (item.extraPrefixes ?? []).some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

const STANDALONE_PATHS = ["/acceso"];

const MENU_TONE_CLASSES = {
  income: "bg-income-soft text-income",
  expense: "bg-brand-red-soft text-brand-red",
  neutral: "bg-pill text-foreground",
  warning: "bg-warning-soft text-warning",
} as const;

function FeedbackPromptListener({
  isStandalone,
  onOpen,
}: {
  isStandalone: boolean;
  onOpen: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const wantsFeedbackFromUrl =
    !isStandalone && searchParams.get("feedback") === "1";

  useEffect(() => {
    if (!wantsFeedbackFromUrl) return;

    const timer = window.setTimeout(() => {
      onOpen();
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete("feedback");
      const cleanUrl = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
      router.replace(cleanUrl, { scroll: false });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [wantsFeedbackFromUrl, onOpen, router]);

  return null;
}

function AppShellInner({ children }: AppShellProps) {
  const pathname = usePathname();
  const headerAction = useCurrentHeaderAction();
  const headerBack = useCurrentHeaderBack();
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const handleOpenFeedbackModal = useCallback(() => {
    setFeedbackModalOpen(true);
  }, []);
  const sidebarCloseTimerRef = useRef<number | null>(null);

  const sidebarCollapsed = !sidebarExpanded;

  const isStandalone = STANDALONE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  const isMobileMenuRouteActive = MOBILE_MENU_ITEMS.some(
    (item) => !item.narrowOnly && isRouteActive(pathname, { href: item.href })
  );

  function openSidebar() {
    if (sidebarCloseTimerRef.current !== null) {
      window.clearTimeout(sidebarCloseTimerRef.current);
      sidebarCloseTimerRef.current = null;
    }
    setSidebarExpanded(true);
  }

  function scheduleCloseSidebar() {
    if (sidebarCloseTimerRef.current !== null) {
      window.clearTimeout(sidebarCloseTimerRef.current);
    }
    sidebarCloseTimerRef.current = window.setTimeout(() => {
      sidebarCloseTimerRef.current = null;
      setSidebarExpanded(false);
    }, 120);
  }

  useEffect(() => {
    return () => {
      if (sidebarCloseTimerRef.current !== null) {
        window.clearTimeout(sidebarCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileMenuOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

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
    if (
      isStandalone ||
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    function handleSwMessage(event: MessageEvent) {
      if (event.data?.type === "OPEN_FEEDBACK_MODAL") {
        setFeedbackModalOpen(true);
      }
    }

    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleSwMessage);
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
    <div className="pwa-app-shell ambient-canvas flex flex-col min-[960px]:flex-row text-foreground min-[960px]:gap-6 min-[960px]:p-6">
      {/* Desktop Floating Liquid Glass Sidebar (>= 960px: Collapsed Rail 76px, expands on hover to 244px as overlay) */}
      <div className="hidden min-[960px]:block min-[960px]:w-[76px] min-[960px]:shrink-0 min-[960px]:sticky min-[960px]:top-6 min-[960px]:h-[calc(100dvh-3rem)] z-30">
        <aside
          aria-label={
            sidebarCollapsed ? "Barra lateral colapsada" : "Barra lateral"
          }
          onMouseEnter={openSidebar}
          onMouseLeave={scheduleCloseSidebar}
          onFocus={openSidebar}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              scheduleCloseSidebar();
            }
          }}
          className={`flex flex-col justify-between h-full px-3 pt-4 pb-3.5 items-stretch rounded-[var(--radius-xl)] transition-[width,background-color,box-shadow] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarCollapsed
              ? "w-[76px] glass-panel"
              : "w-[244px] glass-strong shadow-[var(--glass-shadow-xl),0_0_0_1px_var(--glass-ring-hover),inset_0_1.5px_0_var(--glass-inset-strong)]"
          }`}
        >
          <div className="flex flex-col min-h-0 flex-1 w-full">
            {/* Logo */}
            <div className="w-full border-b border-[var(--glass-divider)] pb-4 pt-1">
              <Link
                href="/"
                aria-label={sidebarCollapsed ? "Ir al inicio" : undefined}
                className="flex items-center w-full rounded-md overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
              >
                <span className="w-[52px] shrink-0 flex items-center justify-center">
                  <AppLogo size="md" showText={false} />
                </span>
                <span
                  aria-hidden={sidebarCollapsed}
                  className={`flex flex-col min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-opacity duration-200 ${
                    sidebarCollapsed
                      ? "opacity-0 pointer-events-none"
                      : "opacity-100"
                  }`}
                >
                  <span className="text-[20px] font-extrabold tracking-[-0.03em] leading-none text-foreground">
                    FinTrack<span className="text-brand-red">.</span>
                  </span>
                  <span className="mt-1 text-[11px] leading-none text-muted tracking-[-0.01em]">
                    Finanzas personales
                  </span>
                </span>
              </Link>
            </div>

            {/* Primary Navigation */}
            <nav
              aria-label="Navegación principal"
              className="flex-1 flex flex-col overflow-y-auto no-scrollbar -mx-2 px-2 gap-1.5 py-3"
            >
              {NAV_ITEMS.map((item) => {
                const active = isRouteActive(pathname, item);
                const Icon = item.icon;

                return (
                  <NavItemLink
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    active={active}
                    badge={item.badge}
                    collapsed={sidebarCollapsed}
                    icon={
                      <Icon
                        className="h-[18px] w-[18px]"
                        strokeWidth={active ? 2.1 : 1.9}
                      />
                    }
                  />
                );
              })}
            </nav>
          </div>

          {/* Bottom User Menu */}
          <div className="w-full border-t border-[var(--glass-divider)] pt-3.5 flex flex-col">
            <UserMenu
              user={user}
              variant="sidebar"
              collapsed={sidebarCollapsed}
            />
          </div>
        </aside>
      </div>

      {/* Dedicated opaque top edge bar in standalone PWA mode so iOS 26 WebKit's
          fixed color-extension suppresses the Liquid Glass scroll-edge blur */}
      <div
        className="pwa-top-edge-bar min-[960px]:hidden fixed inset-x-0 top-0 z-[35] pointer-events-none bg-background"
        aria-hidden="true"
      />

      {/* Mobile / Narrow Floating Liquid Glass Top Pill (< 960px) */}
      <header className="min-[960px]:hidden fixed inset-x-0 top-0 z-30 pointer-events-none px-4 pt-[calc(var(--pwa-top-inset)+0.5rem)]">
        <div className="pointer-events-auto glass-strong rounded-full flex items-center justify-between gap-3 pl-4 pr-2.5 h-[54px]">
          {headerBack ? (
            <Link
              href={headerBack.href}
              className="flex items-center gap-1.5 -ml-1.5 px-2.5 py-1.5 rounded-full text-sm font-semibold text-foreground hover:bg-pill/80 active:scale-95 transition-all min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2.25} />
              <span className="truncate">{headerBack.label}</span>
            </Link>
          ) : (
            <Link
              href="/"
              className="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red rounded-md"
            >
              <AppLogo size="sm" />
            </Link>
          )}
          <div className="flex items-center shrink-0">
            <UserMenu user={user} variant="header" />
          </div>
        </div>
      </header>
      <div
        className="min-[960px]:hidden h-[calc(var(--pwa-top-inset)+4.125rem)] shrink-0"
        aria-hidden="true"
      />

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Context Action Bar (>= 960px, shown when back link or action is registered) */}
        {headerBack || headerAction ? (
          <div className="hidden min-[960px]:flex sticky top-4 z-20 items-center justify-between gap-4 pb-3 pt-1">
            <div className="flex items-center gap-2 min-w-0">
              {headerBack ? (
                <Link
                  href={headerBack.href}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-subtle text-[13px] font-medium text-muted hover:text-foreground hover:bg-glass-strong transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                  <span className="truncate">{headerBack.label}</span>
                </Link>
              ) : null}
            </div>

            {headerAction ? (
              <GlassButton
                tone="primary"
                size="md"
                onClick={headerAction.onClick}
                icon={<Plus className="h-4 w-4" strokeWidth={2.4} />}
                label={headerAction.label}
              />
            ) : null}
          </div>
        ) : null}

        <main className="flex-1 min-w-0">
          <div className="mx-auto w-full max-w-5xl px-4 py-4 pb-28 min-[960px]:px-1 min-[960px]:py-1 min-[960px]:pb-10">
            <Suspense fallback={null}>{children}</Suspense>
          </div>
        </main>
      </div>

      {/* Mobile Liquid Glass Upward Menu Popover (< 960px, Doop `YmTqVoWyiI`) */}
      <MobilePopover
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        ariaLabel="Más secciones"
        panelClassName="left-4 right-4 bottom-[calc(var(--pwa-nav-bottom-offset)+4.25rem)] rounded-[26px] p-2.5 flex flex-col gap-1"
      >
        <div className="px-2.5 pt-1 pb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
            Más secciones
          </span>
          <span className="text-[11px] text-muted">FinTrack.</span>
        </div>

        {MOBILE_MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, { href: item.href });

          return (
            <div
              key={item.href}
              className={item.narrowOnly ? "min-[375px]:hidden" : undefined}
            >
              {item.dividerBefore ? (
                <div className="h-px glass-divider mx-2.5 my-1" />
              ) : null}
              <Link
                href={item.href}
                role="menuitem"
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-[16px] no-underline transition-all duration-180 active:scale-[0.99] ${
                  active
                    ? "bg-foreground text-background shadow-xs"
                    : "text-foreground hover:bg-pill/65"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[12px] ${
                      active
                        ? "bg-background/15 text-brand-red"
                        : MENU_TONE_CLASSES[item.tone]
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold leading-snug truncate">
                      {item.label}
                    </div>
                    <div
                      className={`text-[11px] truncate ${
                        active ? "text-background/70" : "text-muted"
                      }`}
                    >
                      {item.description}
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          );
        })}
      </MobilePopover>

      {/* Mobile Floating Liquid Glass Bottom Dock + Detached + FAB (< 960px, Doop `ss_ICBElw4`) */}
      <div className="min-[960px]:hidden fixed inset-x-0 bottom-0 z-50 pointer-events-none flex items-center justify-center gap-2.5 px-4 pb-[var(--pwa-nav-bottom-offset)]">
        <nav
          aria-label="Navegación inferior"
          className="pointer-events-auto glass-strong w-[min(276px,calc(100vw-6.25rem))] shrink-0 rounded-full p-1.5 flex items-center justify-between gap-1"
        >
          {MOBILE_DOCK_ITEMS.map((item, idx) => {
            const active = isRouteActive(pathname, item) && !mobileMenuOpen;
            const Icon = item.icon;
            const hideOnVeryNarrow = idx >= 2;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                title={item.label}
                className={`mobile-nav-item inline-flex h-[42px] min-w-[40px] items-center justify-center rounded-full active:scale-95 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red ${
                  hideOnVeryNarrow ? "max-[374px]:hidden" : ""
                } ${
                  active
                    ? "bg-foreground text-background shadow-[0_3px_10px_rgba(74,62,54,0.12)] px-3.5"
                    : "px-2.5 text-muted hover:text-foreground hover:bg-pill/50"
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition-colors motion-reduce:transition-none ${
                    active ? "text-brand-red" : ""
                  }`}
                  strokeWidth={active ? 2.2 : 1.9}
                />
                <span
                  aria-hidden={!active}
                  data-active={active ? "true" : "false"}
                  className="mobile-nav-label"
                >
                  <span className="min-w-0 overflow-hidden whitespace-nowrap">
                    <span className="inline-block pl-1.5 text-[12px] font-semibold leading-none tracking-[-0.01em]">
                      {item.shortLabel}
                    </span>
                  </span>
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Cerrar menú" : "Más secciones"}
            className={`mobile-nav-item inline-flex h-[42px] min-w-[40px] items-center justify-center rounded-full cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red ${
              mobileMenuOpen
                ? "bg-pill text-foreground px-2.5"
                : isMobileMenuRouteActive
                  ? "bg-foreground text-background shadow-[0_3px_10px_rgba(74,62,54,0.12)] px-3"
                  : "px-2.5 text-muted hover:text-foreground hover:bg-pill/50"
            }`}
          >
            {mobileMenuOpen ? (
              <X className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
            ) : (
              <LayoutGrid
                className={`h-[18px] w-[18px] shrink-0 ${
                  isMobileMenuRouteActive ? "text-brand-red" : ""
                }`}
                strokeWidth={isMobileMenuRouteActive ? 2.2 : 2}
              />
            )}
          </button>
        </nav>

        {headerAction ? (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              headerAction.onClick();
            }}
            aria-label={headerAction.label}
            title={headerAction.label}
            className="pointer-events-auto h-[54px] w-[54px] rounded-full border border-white/22 bg-foreground text-background inline-flex items-center justify-center shrink-0 cursor-pointer shadow-[0_6px_16px_rgba(74,62,54,0.14),0_2px_6px_rgba(74,62,54,0.08),inset_0_1.5px_0_rgba(255,255,255,0.26)] dark:shadow-[0_6px_18px_rgba(12,10,9,0.42),0_2px_6px_rgba(12,10,9,0.24),inset_0_1.5px_0_rgba(255,255,255,0.2)] active:scale-95 transition-transform duration-180 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
          >
            <Plus className="h-[22px] w-[22px]" strokeWidth={2.4} />
          </button>
        ) : null}
      </div>

      <Suspense fallback={null}>
        <FeedbackPromptListener
          isStandalone={isStandalone}
          onOpen={handleOpenFeedbackModal}
        />
      </Suspense>

      <FeedbackModal
        open={feedbackModalOpen}
        onClose={() => setFeedbackModalOpen(false)}
      />
    </div>
  );
}

export function AppShell({ children }: AppShellProps) {
  return (
    <HeaderActionProvider>
      <Suspense
        fallback={
          <div className="pwa-app-shell ambient-canvas text-foreground">
            {children}
          </div>
        }
      >
        <AppShellInner>{children}</AppShellInner>
      </Suspense>
    </HeaderActionProvider>
  );
}
