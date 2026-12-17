"use client";

import { startTransition, useActionState, useState, type ChangeEvent } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Avatar } from "./avatar";
import { Notice, cardClass, quietButtonClass } from "./ui";

type PhotoState = { ok: boolean; message: string } | null;
type PhotoAction = (prev: PhotoState, formData: FormData) => Promise<PhotoState>;

const LIMIT = 140_000;

function toBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("sin imagen"))), "image/jpeg", quality);
  });
}

// Reduce la foto en el celular: a un cuadrado de 320 px (foto de perfil, recortada al centro) o de 400 px
// con fondo blanco (logo, completo). Así sube rápido y pesa unos 30 KB.
async function shrink(file: File, logo: boolean) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await createImageBitmap(file);
  }
  const size = logo ? 400 : 320;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("sin lienzo");
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, size, size);
  if (logo) {
    const scale = Math.min(size / bitmap.width, size / bitmap.height);
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    context.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height);
  } else {
    const side = Math.min(bitmap.width, bitmap.height);
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  }
  bitmap.close();
  let blob = await toBlob(canvas, 0.85);
  if (blob.size > LIMIT) blob = await toBlob(canvas, 0.6);
  return blob;
}

export function PhotoField({
  title,
  hint,
  name,
  src,
  logo = false,
  memberId,
  save,
  remove,
}: {
  title: string;
  hint: string;
  name: string;
  src: string | null;
  logo?: boolean;
  // Cuando el dueño cambia la foto de otra persona del equipo.
  memberId?: string;
  save: PhotoAction;
  remove: PhotoAction;
}) {
  const [saved, saveAction, saving] = useActionState(save, null);
  const [removed, removeAction, removing] = useActionState(remove, null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const shown = preview ?? src;
  const message = problem || (removed && !saved ? removed.message : saved?.message || removed?.message);
  const ok = !problem && (saved?.ok ?? removed?.ok ?? false);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setProblem("");
    try {
      const blob = await shrink(file, logo);
      setPreview(URL.createObjectURL(blob));
      const data = new FormData();
      data.append("photo", blob, "foto.jpg");
      if (memberId) data.append("memberId", memberId);
      startTransition(() => saveAction(data));
    } catch {
      setProblem("No pudimos leer esa imagen. Prueba con otra.");
    }
  }

  return (
    <section className={`${cardClass} flex flex-col gap-4 p-4`}>
      <h2 className="font-semibold">{title}</h2>
      <div className="flex items-center gap-4">
        <Avatar name={name} size={80} square={logo} src={shown} />
        <p className="text-sm text-[#CBD5E1]">{hint}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className={`${quietButtonClass} cursor-pointer ${saving ? "opacity-50" : ""}`}>
          <ImagePlus aria-hidden="true" size={18} />
          {shown ? "Cambiar" : "Elegir"}
          <input accept="image/*" aria-label={`Elegir ${title.toLowerCase()}`} className="hidden" disabled={saving} onChange={choose} type="file" />
        </label>
        <form action={removeAction} onSubmit={() => setPreview(null)}>
          {memberId ? <input name="memberId" type="hidden" value={memberId} /> : null}
          <button className={`${quietButtonClass} w-full`} disabled={!shown || removing} type="submit">
            <Trash2 aria-hidden="true" size={18} />
            Quitar
          </button>
        </form>
      </div>
      {saving ? <p className="text-sm text-[#94A3B8]">Subiendo…</p> : null}
      {message ? <Notice tone={ok ? "ok" : "error"}>{message}</Notice> : null}
    </section>
  );
}
