import assert from "node:assert/strict";
import test from "node:test";

process.env.PG_DATABASE = "barberad_test";

// Un JPEG mínimo para las pruebas: empieza con FF D8 FF y rellena hasta el tamaño pedido.
function jpeg(size = 400, fill = 1) {
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
}

test("fotos y logo: cada quien la suya, el dueño el logo, y lo público solo de gente activa", async () => {
  const { ensureLocalPostgres } = await import("./local-postgres.ts");
  const { adminUrl } = await import("./database-url.ts");
  const { migrate } = await import("./migrate.ts");
  await ensureLocalPostgres();
  await migrate("barberad_test", { fresh: true });

  const auth = await import("./auth.ts");
  const shop = await import("./shop.ts");
  const photos = await import("./photos.ts");
  const { appDb } = await import("./db.ts");
  const postgres = (await import("postgres")).default;
  const admin = postgres(adminUrl("barberad_test"), { max: 1, onnotice: () => undefined });

  try {
    const owner = await auth.createOwnerAccount({ email: "d@f.local", password: "clave-segura", ownerName: "Ana", shopName: "Navaja" });
    const other = await auth.createOwnerAccount({ email: "o@f.local", password: "clave-segura", ownerName: "Otro", shopName: "Otra" });
    await auth.addBarberAccount(owner, { email: "c@f.local", password: "clave-segura", displayName: "Camilo", commissionPercent: 50 });
    const [row] = await appDb()<{ id: string }[]>`select user_id as id from app_find_user_by_email('c@f.local')`;
    const camilo = (await auth.contextForUser(row.id))!;

    assert.deepEqual(await photos.shellPhotos(camilo), { photo: null, logo: null }, "al empezar no hay nada");

    // Cada quien sube su foto, también el dueño.
    await photos.saveMemberPhoto(camilo, jpeg(500, 7));
    await photos.saveMemberPhoto(owner, jpeg(600, 8));
    const mine = await photos.shellPhotos(camilo);
    assert.match(mine.photo!, new RegExp(`^/foto/m/${camilo.memberId}\\?v=\\d+$`));
    assert.equal((await photos.readMemberPhoto(camilo.memberId))!.length, 500);
    assert.equal((await photos.readMemberPhoto(owner.memberId))![10], 8);

    // Cambiarla deja una versión nueva.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await photos.saveMemberPhoto(camilo, jpeg(700, 9));
    assert.notEqual((await photos.shellPhotos(camilo)).photo, mine.photo);
    assert.equal((await photos.readMemberPhoto(camilo.memberId))!.length, 700);

    // Lo que no es una foto, o pesa demasiado, no entra.
    await assert.rejects(() => photos.saveMemberPhoto(camilo, new Uint8Array(500).fill(1)), /no es una foto/);
    await assert.rejects(() => photos.saveMemberPhoto(camilo, jpeg(50)), /vacía o dañada/);
    await assert.rejects(() => photos.saveMemberPhoto(camilo, jpeg(photos.MAX_PHOTO_BYTES + 1)), /pesa demasiado/);
    await assert.rejects(
      () => admin`insert into member_photos (member_id, shop_id, image) values (${camilo.memberId}::uuid, ${camilo.shopId}::uuid, ${Buffer.from(new Uint8Array(500).fill(1))}::bytea) on conflict (member_id) do update set image = excluded.image`,
      /check/i,
      "la base también rechaza lo que no es JPEG",
    );

    // El barbero no puede subir la foto de otro ni quitarla; el dueño sí puede quitarla.
    await assert.rejects(
      () => appDb().begin(async (tx) => {
        await tx`select set_config('app.shop_id', ${camilo.shopId}, true), set_config('app.member_id', ${camilo.memberId}, true), set_config('app.role', 'barber', true)`;
        await tx`insert into member_photos (member_id, shop_id, image) values (${owner.memberId}::uuid, ${camilo.shopId}::uuid, ${Buffer.from(jpeg())}::bytea)
                 on conflict (member_id) do update set image = excluded.image`;
      }),
      /row-level security/i,
      "la base no deja escribir la foto de otro",
    );
    await assert.rejects(() => photos.saveMemberPhoto(camilo, jpeg(), owner.memberId), /Solo el dueño/, "ni subir la de otro");
    await assert.rejects(() => photos.removeMemberPhoto(camilo, owner.memberId), /Solo el dueño/);
    await assert.rejects(() => photos.removeMemberPhoto(camilo, "no-es-un-id"), /no existe/);
    assert.ok(await photos.readMemberPhoto(owner.memberId), "la del dueño sigue ahí");
    await photos.removeMemberPhoto(owner, camilo.memberId);
    assert.equal(await photos.readMemberPhoto(camilo.memberId), null, "el dueño quitó la de Camilo");
    assert.equal((await photos.shellPhotos(camilo)).photo, null);

    // Otra barbería no ve ni toca las fotos de esta.
    assert.equal((await photos.teamPhotos(other)).size, 0);
    await photos.removeMemberPhoto(other, owner.memberId);
    assert.ok(await photos.readMemberPhoto(owner.memberId), "otra barbería no puede quitarla");
    await assert.rejects(() => photos.teamPhotos(camilo), /Solo el dueño/);
    const team = await photos.teamPhotos(owner);
    assert.deepEqual([...team.keys()], [owner.memberId]);

    // El logo es del dueño.
    await assert.rejects(() => photos.saveShopLogo(camilo, jpeg()), /Solo el dueño/);
    await assert.rejects(() => photos.removeShopLogo(camilo), /Solo el dueño/);
    await photos.saveShopLogo(owner, jpeg(800, 5));
    assert.match((await photos.shellPhotos(camilo)).logo!, new RegExp(`^/foto/l/${owner.shopId}\\?v=\\d+$`), "todos los de la barbería ven el logo");
    assert.equal((await photos.readShopLogo(owner.shopId))!.length, 800);
    assert.equal(await photos.readShopLogo(other.shopId), null);

    // Lo público: solo gente activa, y el logo.
    await photos.saveMemberPhoto(camilo, jpeg(500, 3));
    let pub = await photos.publicPhotos(owner.shopId);
    assert.deepEqual(Object.keys(pub.members).sort(), [camilo.memberId, owner.memberId].sort());
    assert.ok(pub.logo);
    assert.deepEqual(await photos.publicPhotos(other.shopId), { members: {}, logo: null });
    await shop.deactivateMember(owner, camilo.memberId);
    pub = await photos.publicPhotos(owner.shopId);
    assert.deepEqual(Object.keys(pub.members), [owner.memberId], "un barbero desactivado ya no sale");
    assert.equal(await photos.readMemberPhoto(camilo.memberId), null);
    assert.equal(await photos.readMemberPhoto("no-es-un-id"), null);

    await photos.removeShopLogo(owner);
    assert.equal(await photos.readShopLogo(owner.shopId), null);
  } finally {
    await admin.end();
  }
});
