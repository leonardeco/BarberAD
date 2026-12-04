import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    // La caja se quitó: quien la tenga guardada llega a los reportes.
    return [{ source: "/caja", destination: "/reportes", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // El enlace de recuperación lleva el token en la ruta: que no viaje como referrer.
        source: "/recuperar/:token",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        // Igual para el enlace con el que el cliente ve o cancela su cita.
        source: "/c/:token",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ];
  },
};

export default nextConfig;
