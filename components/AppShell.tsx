"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import {
  AdminIcon,
  BikeIcon,
  BookIcon,
  CloseIcon,
  DocumentIcon,
  FuelIcon,
  HistoryIcon,
  HomeIcon,
  InfoIcon,
  MenuIcon,
  ReserveIcon,
  SettingsIcon,
  ShieldIcon,
  SignOutIcon,
  StatsIcon,
  WalletIcon,
  WrenchIcon,
} from "@/components/Icons";
import ThemeToggle from "@/components/ThemeToggle";
import { clearFuelCache, FuelProvider, useFuel } from "@/lib/fuel-context";
import { useSession } from "@/lib/hooks";
import { haptic } from "@/lib/motion";
import { supabase } from "@/lib/supabase";
import { iconButtonClass, primaryButtonClass, reserveButtonClass, smallButtonClass } from "@/lib/ui";

// Every screen, grouped as in the menu.
const NAV_GROUPS = [
  {
    title: "Fuel",
    items: [
      { href: "/", label: "Home", icon: HomeIcon },
      { href: "/history", label: "History", icon: HistoryIcon },
      { href: "/stats", label: "Stats", icon: StatsIcon },
    ],
  },
  {
    title: "Vehicle",
    items: [
      { href: "/vehicles", label: "Vehicles", icon: BikeIcon },
      { href: "/service", label: "Service", icon: WrenchIcon },
      { href: "/documents", label: "Documents", icon: DocumentIcon },
      { href: "/expenses", label: "Expenses", icon: WalletIcon },
    ],
  },
  {
    title: "App",
    items: [
      { href: "/settings", label: "Settings", icon: SettingsIcon },
      { href: "/guide", label: "Guide", icon: BookIcon },
      { href: "/about", label: "About", icon: InfoIcon },
      { href: "/privacy", label: "Privacy", icon: ShieldIcon },
    ],
  },
];
// Shown in the App group only to admins (the server checks again on every request).
const ADMIN_ITEM = { href: "/admin", label: "Admin", icon: AdminIcon };
// Reading pages: small links under the desktop menu instead of full rows.
const READING_ROUTES = ["/guide", "/about", "/privacy"];
const NAV = [...NAV_GROUPS.flatMap((group) => group.items), ADMIN_ITEM];
// Bottom tabs on phones; every other screen is in the menu.
const TABS = NAV.filter((item) => ["/", "/history", "/stats", "/vehicles"].includes(item.href));
// Screens that show one vehicle at a time, so the top bar offers the vehicle switcher.
const VEHICLE_ROUTES = ["/", "/history", "/stats", "/service", "/expenses"];

const PUBLIC_ROUTES = ["/login", "/reset-password"];
// Readable when signed out (bare page); signed in they keep the menu.
const OPEN_ROUTES = ["/about", "/privacy"];
// Focused flows without navigation chrome.
const FOCUS_ROUTES = ["/onboarding", "/quick/reserve", "/fill"];
const NO_VEHICLE_ROUTES = ["/onboarding", "/settings", "/about", "/privacy", "/admin"];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex items-center gap-2 text-muted">
        <FuelIcon size={20} />
        <span className="text-sm font-medium">FuelTrack</span>
      </div>
    </div>
  );
}

function ActionBar({ className = "", buttonClass = "" }: { className?: string; buttonClass?: string }) {
  const { activeVehicle } = useFuel();
  const gauge = activeVehicle?.gauge;
  // The reserve button glows when you're close to (or on) reserve.
  const low = gauge?.status === "on-reserve" || (gauge?.kmToReserve != null && gauge.kmToReserve < 30);
  return (
    <div className={`grid grid-cols-2 gap-3 ${className}`}>
      <Link
        href="/quick/reserve"
        onClick={() => haptic()}
        className={`${reserveButtonClass} ${buttonClass} ${low ? "reserve-glow" : ""}`}
      >
        <ReserveIcon size={20} />
        On reserve
      </Link>
      <Link href="/fill" onClick={() => haptic()} className={`${primaryButtonClass} ${buttonClass}`}>
        <FuelIcon size={20} />
        Add fuel
      </Link>
    </div>
  );
}

function NavLinks({ pathname, onNavigate, compact = false }: { pathname: string; onNavigate?: () => void; compact?: boolean }) {
  const { me } = useFuel();
  const groups = NAV_GROUPS.map((group) => ({
    title: group.title,
    items: [
      ...group.items.filter((item) => !compact || !READING_ROUTES.includes(item.href)),
      ...(group.title === "App" && me?.isAdmin ? [ADMIN_ITEM] : []),
    ],
  }));
  return (
    <nav className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-[0.06em] text-muted">{group.title}</p>
          <div className="flex flex-col gap-0.5">
            {group.items.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={isActive(pathname, href) ? "page" : undefined}
                className={`flex items-center gap-3 rounded-full px-3 text-[15px] font-medium transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${compact ? "min-h-10" : "min-h-11"} ${
                  isActive(pathname, href) ? "bg-primary-soft font-semibold text-on-primary-soft" : "text-subtle hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                <Icon size={20} />
                {label}
              </Link>
            ))}
          </div>
        </div>
      ))}
      {compact ? (
        <div className="flex gap-4 px-3 text-[13px] font-medium text-muted">
          {NAV.filter((item) => READING_ROUTES.includes(item.href)).map(({ href, label }) => (
            <Link key={href} href={href} aria-current={isActive(pathname, href) ? "page" : undefined} className="py-1 hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground">
              {label}
            </Link>
          ))}
        </div>
      ) : null}
    </nav>
  );
}

async function signOut(router: ReturnType<typeof useRouter>) {
  clearFuelCache();
  await supabase.auth.signOut();
  router.replace("/login");
}

// Slide-out menu on phones with every screen, theme and sign out.
function Drawer({ open, onClose, pathname }: { open: boolean; onClose: () => void; pathname: string }) {
  const router = useRouter();
  const { me } = useFuel();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div className={`fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div
        className={`absolute inset-0 bg-scrim transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        inert={!open}
        className={`absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col overflow-y-auto bg-surface px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-[max(env(safe-area-inset-top),1rem)] rounded-r-3xl shadow-float transition-transform duration-300 ease-out ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-3">
          <span className="flex items-center gap-2 font-display text-xl font-bold tracking-[-0.01em] text-foreground">
            <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-primary text-primary-foreground">
              <FuelIcon size={18} />
            </span>
            FuelTrack
          </span>
          <button type="button" onClick={onClose} aria-label="Close menu" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-subtle hover:bg-surface-muted">
            <CloseIcon size={20} />
          </button>
        </div>
        <p className="mt-1 truncate px-3 text-sm text-muted">{me?.name ?? me?.email ?? ""}</p>
        <div className="mt-6">
          <NavLinks pathname={pathname} onNavigate={onClose} />
        </div>
        <div className="mt-auto flex items-center justify-between border-t border-border px-3 pt-4">
          <button type="button" onClick={() => void signOut(router)} className="flex min-h-11 items-center gap-3 text-[15px] font-medium text-subtle">
            <SignOutIcon size={20} /> Sign out
          </button>
          <ThemeToggle />
        </div>
      </aside>
    </div>
  );
}

// Phone top bar: menu button, screen title, vehicle switcher.
function TopBar({ pathname, onMenu }: { pathname: string; onMenu: () => void }) {
  const { vehicles, activeVehicle, setActiveVehicleId } = useFuel();
  const title = pathname === "/" ? "FuelTrack" : (NAV.find((item) => isActive(pathname, item.href))?.label ?? "FuelTrack");
  const showSwitcher = vehicles.length > 1 && VEHICLE_ROUTES.includes(pathname);

  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center gap-1 bg-background/95 pl-1.5 pr-3 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
      <button type="button" onClick={onMenu} aria-label="Open menu" className="flex h-11 w-11 items-center justify-center rounded-full text-subtle hover:bg-surface-muted">
        <MenuIcon size={20} />
      </button>
      <span className="min-w-0 flex-1 truncate font-display text-xl font-bold tracking-[-0.01em] text-foreground">{title}</span>
      {showSwitcher ? (
        <select
          aria-label="Vehicle"
          value={activeVehicle?.id ?? ""}
          onChange={(event) => setActiveVehicleId(event.target.value)}
          className="h-11 max-w-[186px] truncate rounded-full border border-border bg-surface pl-4 pr-3 text-sm font-semibold text-foreground shadow-card"
        >
          {vehicles.map((vehicle) => (
            <option key={vehicle.id} value={vehicle.id}>{vehicle.name}</option>
          ))}
        </select>
      ) : null}
    </header>
  );
}

function Chrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { loaded, vehicles, me } = useFuel();
  const focus = FOCUS_ROUTES.some((route) => pathname.startsWith(route));
  const needsOnboarding = loaded && vehicles.length === 0 && !NO_VEHICLE_ROUTES.includes(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    if (needsOnboarding) router.replace("/onboarding");
  }, [needsOnboarding, router]);

  if (focus) {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border bg-surface px-4 pt-5 lg:flex">
        <Link href="/" className="flex items-center gap-2 px-3 font-display text-xl font-bold tracking-[-0.01em] text-foreground">
          <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-primary text-primary-foreground">
            <FuelIcon size={18} />
          </span>
          FuelTrack
        </Link>
        <ActionBar className="mt-5 grid-cols-1! gap-2!" buttonClass={smallButtonClass} />
        {/* Only the menu scrolls, so the buttons and the account row stay on screen in short windows. */}
        <div className="-mx-4 mt-3 min-h-0 flex-1 overflow-y-auto px-4 py-2 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]">
          <NavLinks pathname={pathname} compact />
        </div>
        <div className="-mx-4 flex items-center gap-1 border-t border-border py-2.5 pl-7 pr-3">
          <div className="min-w-0 flex-1">
            {me?.name ? <p className="truncate text-sm font-semibold text-foreground">{me.name}</p> : null}
            <p className="truncate text-xs text-muted" title={me?.email ?? undefined}>{me?.email ?? ""}</p>
          </div>
          <ThemeToggle />
          <button type="button" onClick={() => void signOut(router)} aria-label="Sign out" title="Sign out" className={iconButtonClass}>
            <SignOutIcon size={20} />
          </button>
        </div>
      </aside>

      <TopBar pathname={pathname} onMenu={() => setMenuOpen(true)} />
      <Drawer open={menuOpen} onClose={closeMenu} pathname={pathname} />

      {/* overflow-x-clip: the slide-in must never make the page wider than the screen (phones zoom out to fit). */}
      <main className="min-w-0 flex-1 overflow-x-clip pb-44 lg:pb-12">
        {/* Keyed by screen so each new screen slides in. */}
        <div key={pathname} className="page-slide">{children}</div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 rounded-t-3xl border-t border-card-border bg-surface shadow-docked lg:hidden">
        <ActionBar className="px-4 pt-3" />
        <nav aria-label="Main" className="box-content grid h-16 grid-cols-4 px-1 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5">
          {TABS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(pathname, href) ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 text-xs transition-colors ${
                isActive(pathname, href) ? "font-bold text-foreground" : "font-medium text-muted"
              }`}
            >
              <span className={`relative flex h-8 w-[60px] items-center justify-center ${isActive(pathname, href) ? "text-on-primary-soft" : ""}`}>
                {/* Active pill grows in behind the icon */}
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full bg-primary-soft transition-transform duration-300 ease-out ${
                    isActive(pathname, href) ? "scale-100" : "scale-0"
                  }`}
                />
                <Icon size={20} className="relative" />
              </span>
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, loading, userId } = useSession();
  const isPublic = PUBLIC_ROUTES.includes(pathname);
  const isOpen = OPEN_ROUTES.includes(pathname);

  useEffect(() => {
    if (!loading && !session && !isPublic && !isOpen) router.replace("/login");
  }, [loading, session, isPublic, isOpen, router]);

  if (isPublic || (isOpen && !loading && !session)) return <>{children}</>;
  if (loading || !session) return <Splash />;

  return (
    <FuelProvider userId={userId}>
      <Chrome>{children}</Chrome>
    </FuelProvider>
  );
}
