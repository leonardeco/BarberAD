import Link from "next/link";
import { redirect } from "next/navigation";
import { Crown, ShieldCheck, BarChart3, BellRing, ChevronRight, HandCoins, Clock, Contact, Package, Receipt, Scissors, UserRound, Users } from "lucide-react";
import { PageTitle, cardClass } from "@/components/ui";
import { shopSlug } from "@/server/agenda";
import { appUrl } from "@/server/mail";
import { adminState } from "@/server/admin";
import { getShopContext } from "@/server/session";
import { CopyLink } from "@/components/copy-link";

export const metadata = { title: "Más" };

const items = [
  { href: "/avisos", label: "Avisos por WhatsApp", detail: "Recordatorios y mensajes por enviar", icon: BellRing },
  { href: "/reportes", label: "Reportes", detail: "Cortes y ganancias por día, semana y mes", icon: BarChart3 },
  { href: "/liquidar", label: "Liquidar comisiones", detail: "Lo que le debes a cada barbero", icon: HandCoins },
  { href: "/gastos", label: "Gastos y vales", detail: "Arriendo, recibos y adelantos al equipo", icon: Receipt },
  { href: "/clientes", label: "Clientes", detail: "Historial, notas y WhatsApp", icon: Contact },
  { href: "/servicios", label: "Servicios", detail: "Tu carta y sus precios", icon: Scissors },
  { href: "/inventario", label: "Inventario", detail: "Productos, existencias y lo que se acaba", icon: Package },
  { href: "/equipo", label: "Equipo", detail: "Barberos y comisiones", icon: Users },
  { href: "/horarios", label: "Horarios", detail: "Quién atiende y cuándo", icon: Clock },
  { href: "/plan", label: "Tu plan", detail: "Gratis o Pro, y lo que llevas usado", icon: Crown },
  { href: "/cuenta", label: "Mi cuenta", detail: "Datos de la barbería y contraseña", icon: UserRound },
];

export default async function MorePage() {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const slug = await shopSlug(ctx);
  const admin = (await adminState(ctx)) !== "no";
  return (
    <>
      <PageTitle title="Más" />
      {slug ? <CopyLink url={`${appUrl()}/r/${slug}`} /> : null}
      <ul className="mt-6 flex flex-col gap-2">
        {(admin ? [{ href: "/admin", label: "Administrador", detail: "Todas las barberías y sus indicadores", icon: ShieldCheck }, ...items] : items).map(({ href, label, detail, icon: Icon }) => (
          <li key={href}>
            <Link className={`${cardClass} flex min-h-16 items-center gap-3 px-4`} href={href}>
              <Icon aria-hidden="true" className="text-[#D97706]" size={20} />
              <span className="flex-1">
                <span className="block font-medium">{label}</span>
                <span className="block text-sm text-[#94A3B8]">{detail}</span>
              </span>
              <ChevronRight aria-hidden="true" className="text-[#94A3B8]" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
