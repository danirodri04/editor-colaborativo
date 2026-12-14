// Dirección del servidor de sync para el navegador.
// - Completa ("ws://127.0.0.1:1234"): se usa tal cual (desarrollo local).
// - Relativa ("/sync"): el sync está detrás del mismo servidor que la página (Caddy, en Docker).
//   Se arma con el mismo host y wss:// si la página es https (ws:// si es http).
export function resolveSyncUrl(configured: string, page: { protocol: string; host: string }) {
  if (!configured.startsWith("/")) return configured;
  const scheme = page.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${page.host}${configured}`;
}
