import { readMemberPhoto } from "@/server/photos";

// La foto de una persona del equipo. Es pública, como en la página de reservas, y el enlace lleva
// una versión (?v=) para que el navegador la guarde y la cambie solo cuando la foto cambia.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = await readMemberPhoto(id);
  if (!image) return new Response(null, { status: 404 });
  const versioned = new URL(request.url).searchParams.has("v");
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
