import { Server } from "@hocuspocus/server";
import { Database } from "@hocuspocus/extension-database";

import { signingKey, verifyWsToken } from "./auth.js";
import { documentTitle } from "./title.js";
import { createStatelessHandler } from "./versions.js";

const API_URL = process.env.API_URL;
const API_SECRET = process.env.API_SECRET;

if (!API_URL || !API_SECRET) {
  throw new Error("Faltan API_URL o API_SECRET. Revisá sync/.env (ver sync/.env.example).");
}

// Clave para verificar los tokens de conexión (derivada de API_SECRET, igual que en la API).
const TOKEN_KEY = signingKey(API_SECRET);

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
// Además de los bytes, manda el título (primera línea con texto) para "Mis documentos" (7.4).
// Va codificado con encodeURIComponent porque los encabezados HTTP solo admiten ASCII.
async function saveDocument({ documentName, state, document }) {
  const response = await fetch(documentUrl(documentName), {
    method: "PUT",
    headers: {
      "X-API-Secret": API_SECRET,
      "Content-Type": "application/octet-stream",
      "X-Document-Title": encodeURIComponent(documentTitle(document)),
    },
    body: state,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`No se pudo guardar "${documentName}": HTTP ${response.status}`);
  }
}

// Guarda una versión manual o "antes de restaurar" en la API (paso 5.6).
async function saveVersion({ documentName, content, kind, authorId }) {
  const params = new URLSearchParams({ kind, author_id: String(authorId) });
  const response = await fetch(`${documentUrl(documentName)}/versions?${params}`, {
    method: "POST",
    headers: {
      "X-API-Secret": API_SECRET,
      "Content-Type": "application/octet-stream",
    },
    body: content,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// Hocuspocus la llama al abrir cada conexión a un documento. Si lanza un error, rechaza la
// conexión (el navegador recibe "sin permiso"). Lo que devuelve queda como contexto.
async function authenticate({ token, documentName }) {
  try {
    const identity = await verifyWsToken(token, { documentName, key: TOKEN_KEY });
    return { identity };
  } catch (error) {
    // Se registra el motivo, nunca el token.
    console.warn(`Conexión rechazada a "${documentName}": ${error.code ?? error.message}`);
    throw new Error("Sin permiso");
  }
}

const server = new Server({
  // Por defecto, solo conexiones desde esta misma computadora. En Docker se usa SYNC_HOST=0.0.0.0
  // dentro de la red interna de los contenedores (de afuera solo se entra por Caddy).
  address: process.env.SYNC_HOST ?? "127.0.0.1",
  port: 1234,
  onAuthenticate: authenticate,
  onStateless: createStatelessHandler({ saveVersion }),
  extensions: [
    new Database({
      fetch: loadDocument,
      store: saveDocument,
    }),
  ],
});

server.listen();
