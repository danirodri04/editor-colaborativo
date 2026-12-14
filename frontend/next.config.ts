import type { NextConfig } from "next";

// Dirección de la API (FastAPI). No es un secreto; en el deploy se cambia con la variable API_URL.
const apiUrl = process.env.API_URL ?? "http://127.0.0.1:8000";
// Dirección del servidor de sync (WebSocket). La usa el navegador; la CSP tiene que permitirla.
const syncUrl = process.env.NEXT_PUBLIC_SYNC_URL ?? "ws://127.0.0.1:1234";
const isDev = process.env.NODE_ENV === "development";
// Dirección pública del sitio (en Docker, https://servidor). Localmente es http.
const siteUrl = process.env.SITE_URL ?? "http://localhost:3000";
const isHttps = siteUrl.startsWith("https://");
// Si la dirección del sync es relativa ("/sync", detrás de Caddy), la CSP necesita la completa:
// mismo servidor, con wss:// si el sitio es https.
const syncUrlForCsp = syncUrl.startsWith("/")
  ? `${siteUrl.replace(/^http/, "ws")}${syncUrl}`
  : syncUrl;

// Content Security Policy (paso 5.7), según la guía de CSP de Next ("Without Nonces"): los
// nonces obligan a generar cada página en cada pedido y no funcionan con el armazón estático
// que usamos (cacheComponents). Qué permite cada línea:
// - script-src: solo scripts de este sitio. 'unsafe-inline' hace falta para los scripts en
//   línea que agrega Next al hidratar. 'unsafe-eval' SOLO en desarrollo (React lo usa para
//   mostrar errores); en producción no está.
// - img-src: avatares de GitHub. connect-src: la API (mismo origen) y el sync.
// - frame-ancestors 'none': nadie puede meter el sitio en un iframe (clickjacking).
// - upgrade-insecure-requests solo con https: en http convertiría ws:// en wss:// y rompería
//   la conexión con el sync.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https://avatars.githubusercontent.com",
  "font-src 'self'",
  `connect-src 'self' ${syncUrlForCsp}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // El navegador no "adivina" el tipo de un archivo (evita que un texto se ejecute como script).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // A otros sitios solo se manda el origen, nunca la ruta (los links tienen el id del documento).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Para navegadores viejos que no entienden frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  // El sitio no usa cámara, micrófono ni ubicación: se bloquean.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // En Docker (NEXT_OUTPUT=standalone) Next arma una carpeta con solo lo necesario para correr
  // en producción (server.js + las dependencias usadas). Localmente no se usa.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  // El navegador habla con la API a través de Next (mismo origen: sin CORS y con cookies propias).
  async rewrites() {
    // Solo estas rutas de la API llegan desde el navegador (mismo origen, sin CORS).
    // /documents/* queda afuera: es interna (sync ↔ API, con X-API-Secret).
    return [
      { source: "/api/auth/:path*", destination: `${apiUrl}/auth/:path*` },
      { source: "/api/history/:path*", destination: `${apiUrl}/history/:path*` },
      { source: "/api/org/:path*", destination: `${apiUrl}/org/:path*` },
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
