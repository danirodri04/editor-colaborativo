import type { NextConfig } from "next";

// Dirección de la API (FastAPI). No es un secreto; en el deploy se cambia con la variable API_URL.
const apiUrl = process.env.API_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  // El navegador habla con la API a través de Next (mismo origen: sin CORS y con cookies propias).
  // Solo se expone /api/auth/*: el resto de la API (los documentos) no es accesible desde el navegador.
  async rewrites() {
    // Solo estas rutas de la API llegan desde el navegador (mismo origen, sin CORS).
    // /documents/* queda afuera: es interna (sync ↔ API, con X-API-Secret).
    return [
      { source: "/api/auth/:path*", destination: `${apiUrl}/auth/:path*` },
      { source: "/api/history/:path*", destination: `${apiUrl}/history/:path*` },
    ];
  },
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
