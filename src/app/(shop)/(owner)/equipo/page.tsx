import { redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { PageTitle, cardClass } from "@/components/ui";
import { teamPhotos } from "@/server/photos";
import { pendingPayouts } from "@/server/reports";
import { formatCop } from "@/server/money";
import { memberEmails } from "@/server/auth";
import { getShopContext } from "@/server/session";
import { listMembers } from "@/server/shop";
import { BarberForm } from "./barber-form";
import { DeleteMember } from "./delete-member";
import { MemberEditor } from "./member-editor";
import { ReactivateMember } from "./member-tools";

export const metadata = { title: "Equipo" };

export default async function TeamPage() {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const [members, emails, photos, payouts] = await Promise.all([listMembers(ctx), memberEmails(ctx), teamPhotos(ctx), pendingPayouts(ctx)]);
  // Lo que se le debe a cada barbero: comisión y propinas, menos los vales que se le descontarían.
  const owed = new Map(
    payouts.map((row) => {
      const total = row.commission + row.tips;
      return [row.memberId, row.cuts + row.products > 0 ? total - Math.min(row.advances, total) : 0] as const;
    }),
  );
  return (
    <>
      <PageTitle title="Equipo" detail="Cada barbero entra con su correo y solo ve sus cortes y su comisión." />
      <BarberForm />
      <section className="mt-8">
        <h2 className="text-lg font-semibold">En la barbería</h2>
        <ul className="mt-3 flex flex-col gap-2">
          {members.map((member) => (
            <li key={member.id} className={`${cardClass} relative p-4`}>
              <div className={`flex items-center gap-3 ${member.role === "barber" ? "pr-12" : ""} ${member.active ? "" : "opacity-60"}`}>
                <Avatar name={member.display_name} size={44} src={photos.get(member.id)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{member.display_name}</p>
                  <p className="truncate text-sm text-[#94A3B8]">
                    {member.role === "owner" ? "Dueño" : "Barbero"} · {member.commission_percent}%
                    {member.active ? "" : " · inactivo"}
                    {emails.get(member.id) ? ` · ${emails.get(member.id)}` : ""}
                  </p>
                </div>
              </div>
              {member.role === "barber" ? <DeleteMember
                  active={member.active}
                  memberId={member.id}
                  name={member.display_name}
                  owed={owed.get(member.id) ? formatCop(owed.get(member.id)!) : ""}
                /> : null}
              {member.role === "barber" && member.active ? (
                <MemberEditor
                  member={{
                    id: member.id,
                    name: member.display_name,
                    email: emails.get(member.id) ?? "",
                    commissionPercent: member.commission_percent,
                    photoUrl: photos.get(member.id) ?? null,
                    owed: owed.get(member.id) ? formatCop(owed.get(member.id)!) : "",
                  }}
                />
              ) : null}
              {member.role === "barber" && !member.active ? <ReactivateMember memberId={member.id} /> : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
