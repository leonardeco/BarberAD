import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { endSessionAction } from "@/app/session-action";
import { PageTitle, cardClass, quietButtonClass } from "@/components/ui";
import { getShopContext } from "@/server/session";
import { shopProfile } from "@/server/shop";
import { shopSlug } from "@/server/agenda";
import { appUrl } from "@/server/mail";
import { CopyLink } from "@/components/copy-link";
import { shellPhotos } from "@/server/photos";
import { PhotoField } from "@/components/photo-field";
import { PasswordForm, ProfileForm } from "./forms";
import { removeLogoAction, removeMemberPhotoAction, saveLogoAction, saveMemberPhotoAction } from "./photo-actions";

export const metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const profile = ctx.role === "owner" ? await shopProfile(ctx) : null;
  const [slug, images] = await Promise.all([shopSlug(ctx), shellPhotos(ctx)]);

  return (
    <>
      <PageTitle title="Mi cuenta" detail={`${ctx.displayName} · ${ctx.role === "owner" ? "Dueño" : "Barbero"} en ${ctx.shopName}`} />
      {slug ? (
        <div className="mb-4">
          <CopyLink url={`${appUrl()}/r/${slug}`} />
        </div>
      ) : null}
      <div className="mb-4 grid gap-4 lg:grid-cols-2 lg:items-start">
        <PhotoField
          hint={ctx.role === "owner" ? "Se ve en tu perfil y en la página de reservas." : "Tus clientes te ven en la página de reservas."}
          name={ctx.displayName}
          remove={removeMemberPhotoAction}
          save={saveMemberPhotoAction}
          src={images.photo}
          title="Tu foto"
        />
        {ctx.role === "owner" ? (
          <PhotoField
            hint="Sale arriba en la app y en tu página de reservas. Mejor si es cuadrado."
            logo
            name={ctx.shopName}
            remove={removeLogoAction}
            save={saveLogoAction}
            src={images.logo}
            title="Logo de la barbería"
          />
        ) : null}
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {profile ? <ProfileForm profile={profile} /> : null}
        <PasswordForm />
      </div>
      {ctx.role === "barber" ? (
        <p className={`${cardClass} mt-4 p-4 text-sm text-[#CBD5E1]`}>
          Tu comisión es del {ctx.commissionPercent}%. Si no es la acordada, háblalo con el dueño.
        </p>
      ) : null}
      <form action={endSessionAction} className="mt-6">
        <button className={`${quietButtonClass} w-full`} type="submit">
          <LogOut aria-hidden="true" size={18} />
          Salir de BarberAD
        </button>
      </form>
    </>
  );
}
