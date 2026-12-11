import { Server } from "@hocuspocus/server";
import { Database } from "@hocuspocus/extension-database";

const API_URL = process.env.API_URL;
const API_SECRET = process.env.API_SECRET;

if (!API_URL || !API_SECRET) {
  throw new Error("Faltan API_URL o API_SECRET. Revisá sync/.env (ver sync/.env.example).");
}

// Si la API no responde en este tiempo, el pedido se cancela con un error.
const REQUEST_TIMEOUT_MS = 5000;

function documentUrl(documentName) {
  // encodeURIComponent evita que caracteres como espacios o "?" rompan la URL.
  return `${API_URL}/documents/${encodeURIComponent(documentName)}`;
}

// Hocuspocus la llama al abrir un documento que no está en memoria.
async function loadDocument({ documentName }) {
  const response = await fetch(documentUrl(documentName), {
    headers: { "X-API-Secret": API_SECRET },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (response.status === 404) {
    return null; // Documento nuevo: arranca vacío.
  }
  if (!response.ok) {
    throw new Error(`No se pudo cargar "${documentName}": HTTP ${response.status}`);
  }

  return new Uint8Array(await response.arrayBuffer());
}

// Hocuspocus la llama después de cada cambio (con debounce: 2 s, máximo 10 s).
async function saveDocument({ documentName, state }) {
  const response = await fetch(documentUrl(documentName), {
    method: "PUT",
    headers: {
      "X-API-Secret": API_SECRET,
      "Content-Type": "application/octet-stream",
    },
    body: state,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`No se pudo guardar "${documentName}": HTTP ${response.status}`);
  }
}

const server = new Server({
  address: "127.0.0.1", // Solo conexiones desde esta misma computadora (se revisa en el deploy).
  port: 1234,
  extensions: [
    new Database({
      fetch: loadDocument,
      store: saveDocument,
    }),
  ],
});

server.listen();
