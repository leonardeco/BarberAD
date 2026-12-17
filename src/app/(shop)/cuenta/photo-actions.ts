"use server";

import { revalidatePath } from "next/cache";
import { ShopError } from "@/server/errors";
import { removeMemberPhoto, removeShopLogo, saveMemberPhoto, saveShopLogo } from "@/server/photos";
import { getShopContext } from "@/server/session";

export type PhotoState = { ok: boolean; message: string } | null;

function refresh() {
  for (const path of ["/cuenta", "/equipo", "/hoy", "/agenda", "/mas"]) revalidatePath(path);
  revalidatePath("/r/[slug]", "page");
}

async function run(work: () => Promise<unknown>, ok: string): Promise<PhotoState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof ShopError) return { ok: false, message: error.message };
    throw error;
  }
  refresh();
  return { ok: true, message: ok };
}

async function readImage(formData: FormData) {
  const file = formData.get("photo");
  if (!(file instanceof File)) throw new ShopError("Elige una foto.");
  return new Uint8Array(await file.arrayBuffer());
}

export async function saveMemberPhotoAction(_prev: PhotoState, formData: FormData): Promise<PhotoState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(async () => saveMemberPhoto(ctx, await readImage(formData)), "Foto guardada.");
}

export async function removeMemberPhotoAction(_prev: PhotoState, _formData: FormData): Promise<PhotoState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(() => removeMemberPhoto(ctx), "Foto quitada.");
}

export async function saveLogoAction(_prev: PhotoState, formData: FormData): Promise<PhotoState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(async () => saveShopLogo(ctx, await readImage(formData)), "Logo guardado.");
}

export async function removeLogoAction(_prev: PhotoState, _formData: FormData): Promise<PhotoState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(() => removeShopLogo(ctx), "Logo quitado.");
}

// El dueño quita la foto de alguien de su equipo (desde Equipo).
export async function removeTeamPhotoAction(formData: FormData) {
  const ctx = await getShopContext();
  if (!ctx) return;
  try {
    await removeMemberPhoto(ctx, String(formData.get("memberId") ?? ""));
  } catch (error) {
    if (!(error instanceof ShopError)) throw error;
  }
  refresh();
}
