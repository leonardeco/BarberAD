"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Package, Crown, ShieldCheck, BarChart3, BellRing, CalendarClock, HandCoins, CalendarDays, Clock, Contact, LogOut, Menu, Plus, Receipt, Scissors, Users } from "lucide-react";
import { endSessionAction } from "@/app/session-action";
import { Avatar } from "./avatar";
import { Logo, LogoMark } from "./logo";
import { ThemeToggle } from "./theme-toggle";

type NavLink = { href: string; label: string; icon: typeof CalendarDays; ownerOnly: boolean; mobile: "owner" | "barber" | "both" | "none" };

const links: NavLink[] = [
  { href: "/hoy", label: "Hoy", icon: CalendarDays, ownerOnly: false, mobile: "both" },
  { href: "/agenda", label: "Agenda", icon: CalendarClock, ownerOnly: false, mobile: "both" },
  { href: "/cobrar", label: "Cobrar", icon: Plus, ownerOnly: false, mobile: "both" },
  { href: "/avisos", label: "Avisos", icon: BellRing, ownerOnly: false, mobile: "barber" },
  { href: "/clientes", label: "Clientes", icon: Contact, ownerOnly: false, mobile: "barber" },
  { href: "/reportes", label: "Reportes", icon: BarChart3, ownerOnly: true, mobile: "owner" },
  { href: "/liquidar", label: "Liquidar", icon: HandCoins, ownerOnly: true, mobile: "none" },
  { href: "/gastos", label: "Gastos y vales", icon: Receipt, ownerOnly: true, mobile: "none" },
  { href: "/servicios", label: "Servicios", icon: Scissors, ownerOnly: true, mobile: "none" },
  { href: "/inventario", label: "Inventario", icon: Package, ownerOnly: true, mobile: "none" },
  { href: "/equipo", label: "Equipo", icon: Users, ownerOnly: true, mobile: "none" },
  { href: "/horarios", label: "Horarios", icon: Clock, ownerOnly: true, mobile: "none" },
  { href: "/plan", label: "Plan", icon: Crown, ownerOnly: true, mobile: "none" },
  { href: "/mas", label: "Más", icon: Menu, ownerOnly: true, mobile: "owner" },
];

type Item = (typeof links)[number];

export function Shell({
  admin = false,
  shopName,
  personName,
  photoUrl = null,
  logoUrl = null,
  role,
  children,
}: {
  admin?: boolean;
  shopName: string;
  personName: string;
  photoUrl?: string | null;
  logoUrl?: string | null;
  role: "owner" | "barber";
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  // Para el barbero, "Hoy" es su panel con filtro de día, semana y mes.
  const rename = (item: NavLink) => (role === "barber" && item.href === "/hoy" ? { ...item, label: "Mi panel" } : item);
  const items = links.filter((item) => (role === "owner" || !item.ownerOnly) && item.href !== "/mas").map(rename);
  if (admin) items.push({ href: "/admin", label: "Administrador", icon: ShieldCheck, ownerOnly: false, mobile: "none" });
  const mobileItems = links.filter((item) => item.mobile === "both" || item.mobile === role).map(rename);
  const roleLabel = role === "owner" ? "Dueño" : "Barbero";
  // Las pantallas de la barra de abajo no necesitan "Atrás"; las demás sí.
  const showBack = !mobileItems.some((item) => item.href === pathname);

  // Instalada en el celular, la app no tiene la flecha del navegador.
  function goBack() {
    if (window.history.length > 1) router.back();
    else router.push(role === "owner" ? "/mas" : "/hoy");
  }

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col overflow-y-auto border-r border-line bg-surface px-4 py-6 lg:flex">
        <div className="px-3">
          <Logo size={36} />
        </div>
        <div className="mt-6 flex items-center gap-3 rounded-xl bg-base/60 px-3 py-3">
          {logoUrl ? <Avatar name={shopName} size={40} square src={logoUrl} /> : null}
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-fg-3">Barbería</p>
            <p className="mt-0.5 truncate font-semibold">{shopName}</p>
          </div>
        </div>
        <nav aria-label="Principal" className="mt-6 flex flex-col gap-1">
          {items.map((item) => (
            <SideLink key={item.href} item={item} active={pathname === item.href} />
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-line pt-4">
          <Link
            className={`flex h-14 items-center gap-3 rounded-xl px-3 ${
              pathname === "/cuenta" ? "bg-hover" : "hover:bg-hover"
            }`}
            href="/cuenta"
          >
            <Avatar name={personName} src={photoUrl} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{personName}</span>
              <span className="block text-xs text-fg-3">{roleLabel} · Mi cuenta</span>
            </span>
          </Link>
          <ThemeToggle withLabel />
          <form action={endSessionAction}>
            <button
              className="flex h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm text-fg-2 hover:bg-hover"
              type="submit"
            >
              <LogOut aria-hidden="true" size={18} strokeWidth={1.75} />
              Salir
            </button>
          </form>
        </div>
      </aside>

      <header className="sticky top-0 z-10 border-b border-line-soft bg-base/90 backdrop-blur lg:hidden">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {showBack ? (
              <button
                aria-label="Atrás"
                className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line text-fg hover:border-line-strong"
                onClick={goBack}
                type="button"
              >
                <ArrowLeft aria-hidden="true" size={22} />
              </button>
            ) : logoUrl ? (
              <Avatar name={shopName} size={40} square src={logoUrl} />
            ) : (
              <LogoMark size={32} />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{shopName}</p>
              <p className="truncate text-xs text-fg-3">{personName}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Link aria-label="Mi cuenta" className="inline-flex h-12 w-12 items-center justify-center" href="/cuenta">
              <Avatar name={personName} src={photoUrl} />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-6 lg:max-w-4xl lg:px-8 lg:pb-12 lg:pt-10">{children}</main>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-10 flex items-end border-t border-line bg-base/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden"
      >
        {mobileItems.map((item) => (
          <BottomLink key={item.href} item={item} active={pathname === item.href} />
        ))}
      </nav>
    </div>
  );
}

function SideLink({ item, active }: { item: Item; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      aria-current={active ? "page" : undefined}
      href={item.href}
      className={`flex h-12 items-center gap-3 rounded-xl px-3 text-sm transition ${
        active ? "bg-primary font-semibold text-on-primary" : "text-fg-2 hover:bg-hover hover:text-fg"
      }`}
    >
      <Icon aria-hidden="true" size={20} strokeWidth={1.75} />
      {item.label}
    </Link>
  );
}

function BottomLink({ item, active }: { item: Item; active: boolean }) {
  const Icon = item.icon;
  if (item.href === "/cobrar") {
    return (
      <Link
        aria-current={active ? "page" : undefined}
        href={item.href}
        className="flex flex-1 flex-col items-center gap-1 text-xs font-semibold text-fg"
      >
        <span className="-mt-7 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-lg shadow-black/40 ring-4 ring-base">
          <Icon aria-hidden="true" size={26} strokeWidth={2.25} />
        </span>
        {item.label}
      </Link>
    );
  }
  return (
    <Link
      aria-current={active ? "page" : undefined}
      href={item.href}
      className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 text-xs ${
        active ? "font-semibold text-link" : "text-fg-2"
      }`}
    >
      <Icon aria-hidden="true" size={22} strokeWidth={active ? 2.25 : 1.75} />
      {item.label}
    </Link>
  );
}
