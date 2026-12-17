import { appDb, withShop } from "./db";
import { ShopError, messageFromDatabase } from "./errors";
import type { ShopContext } from "./types";

// Foto de cada persona del equipo y logo de la barbería. El celular las reduce a un JPEG chico antes de
// subirlas; aquí se vuelve a comprobar, y la base también (no JPEG o más de 150 KB, no entra).

export const MAX_PHOTO_BYTES = 150_000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function checkJpeg(bytes: Uint8Array) {
  if (bytes.length < 100) throw new ShopError("Esa foto está vacía o dañada. Prueba con otra.");
  if (bytes.length > MAX_PHOTO_BYTES) throw new ShopError("La foto pesa demasiado. Prueba con otra.");
  if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) throw new ShopError("Eso no es una foto. Prueba con otra.");
}

function guard(error: unknown): never {
  if (error instanceof ShopError) throw error;
  const message = messageFromDatabase(error);
  if (message) throw new ShopError(message);
  throw error;
}

function memberUrl(id: string, version: string | number) {
  return `/foto/m/${id}?v=${version}`;
}

function logoUrl(shopId: string, version: string | number) {
  return `/foto/l/${shopId}?v=${version}`;
}

// Cada quien pone su foto, también el dueño. El dueño además puede ponerla o cambiarla a cualquiera de su equipo.
export async function saveMemberPhoto(ctx: ShopContext, bytes: Uint8Array, memberId: string = ctx.memberId) {
  if (!uuid.test(memberId)) throw new ShopError("Esa persona no existe.");
  if (memberId !== ctx.memberId && ctx.role !== "owner") throw new ShopError("Solo el dueño puede cambiar la foto de otra persona.");
  checkJpeg(bytes);
  try {
    await withShop(ctx, async (tx) => {
      const [member] = await tx`select 1 from shop_members where id = ${memberId}::uuid and shop_id = ${ctx.shopId}::uuid`;
      if (!member) throw new ShopError("Esa persona no existe.");
      await tx`
        insert into member_photos (member_id, shop_id, image)
        values (${memberId}::uuid, ${ctx.shopId}::uuid, ${Buffer.from(bytes)}::bytea)
        on conflict (member_id) do update set image = excluded.image, updated_at = now()
      `;
    });
  } catch (error) {
    guard(error);
  }
}

// Quita la propia, o la de otra persona si quien lo pide es el dueño.
export async function removeMemberPhoto(ctx: ShopContext, memberId: string = ctx.memberId) {
  if (!uuid.test(memberId)) throw new ShopError("Esa persona no existe.");
  if (memberId !== ctx.memberId && ctx.role !== "owner") throw new ShopError("Solo el dueño puede quitar la foto de otra persona.");
  await withShop(ctx, (tx) => tx`
    delete from member_photos where member_id = ${memberId}::uuid and shop_id = ${ctx.shopId}::uuid
  `);
}

function ownerOnly(ctx: ShopContext) {
  if (ctx.role !== "owner") throw new ShopError("Solo el dueño puede cambiar el logo.");
}

export async function saveShopLogo(ctx: ShopContext, bytes: Uint8Array) {
  ownerOnly(ctx);
  checkJpeg(bytes);
  try {
    await withShop(ctx, (tx) => tx`
      insert into shop_logos (shop_id, image) values (${ctx.shopId}::uuid, ${Buffer.from(bytes)}::bytea)
      on conflict (shop_id) do update set image = excluded.image, updated_at = now()
    `);
  } catch (error) {
    guard(error);
  }
}

export async function removeShopLogo(ctx: ShopContext) {
  ownerOnly(ctx);
  await withShop(ctx, (tx) => tx`delete from shop_logos where shop_id = ${ctx.shopId}::uuid`);
}

// Las direcciones de la foto de quien está conectado y del logo, para la barra de arriba y Mi cuenta.
export async function shellPhotos(ctx: ShopContext) {
  return withShop(ctx, async (tx) => {
    const [row] = await tx<{ photo: string | null; logo: string | null }[]>`
      select (select (extract(epoch from updated_at) * 1000)::bigint::text from member_photos where member_id = ${ctx.memberId}::uuid) as photo,
             (select (extract(epoch from updated_at) * 1000)::bigint::text from shop_logos where shop_id = ${ctx.shopId}::uuid) as logo
    `;
    return {
      photo: row?.photo ? memberUrl(ctx.memberId, row.photo) : null,
      logo: row?.logo ? logoUrl(ctx.shopId, row.logo) : null,
    };
  });
}

// Las fotos de todo el equipo, para la pantalla del dueño.
export async function teamPhotos(ctx: ShopContext) {
  if (ctx.role !== "owner") throw new ShopError("Solo el dueño puede ver el equipo.");
  const rows = await withShop(ctx, (tx) => tx<{ id: string; version: string }[]>`
    select member_id as id, (extract(epoch from updated_at) * 1000)::bigint::text as version
    from member_photos where shop_id = ${ctx.shopId}::uuid
  `);
  return new Map(rows.map((row) => [row.id, memberUrl(row.id, row.version)]));
}

// Lo que ve cualquiera en la página de reservas: el logo y las fotos de quien atiende.
export async function publicPhotos(shopId: string) {
  const rows = await appDb()<{ kind: "member" | "logo"; id: string; version: string }[]>`
    select kind, id, version::text from app_public_photo_versions(${shopId}::uuid)
  `;
  const members: Record<string, string> = {};
  let logo: string | null = null;
  for (const row of rows) {
    if (row.kind === "logo") logo = logoUrl(row.id, row.version);
    else members[row.id] = memberUrl(row.id, row.version);
  }
  return { members, logo };
}

export async function readMemberPhoto(id: string) {
  if (!uuid.test(id)) return null;
  const [row] = await appDb()<{ image: Buffer | null }[]>`select app_member_photo(${id}::uuid) as image`;
  return row?.image ?? null;
}

export async function readShopLogo(id: string) {
  if (!uuid.test(id)) return null;
  const [row] = await appDb()<{ image: Buffer | null }[]>`select app_shop_logo(${id}::uuid) as image`;
  return row?.image ?? null;
}
