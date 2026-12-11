// Convierte todos los documentos guardados de CodeMirror a Tiptap (paso 5.8).
//
// Uso (desde sync/):
//   npm run convert            → solo muestra qué haría (no escribe nada)
//   npm run convert -- --apply → hace copia de seguridad y convierte
//
// Con --apply el servidor de sync tiene que estar APAGADO: si tuviera un documento abierto en
// memoria, al guardarlo pisaría la versión convertida.
import { mkdirSync, writeFileSync } from "node:fs";
import { Socket } from "node:net";
import * as Y from "yjs";

import { convertDocument, needsConversion } from "../convert.js";

const API_URL = process.env.API_URL;
const API_SECRET = process.env.API_SECRET;
const APPLY = process.argv.includes("--apply");
const SYNC_PORT = 1234;

if (!API_URL || !API_SECRET) {
  throw new Error("Faltan API_URL o API_SECRET. Correlo con `npm run convert` (lee sync/.env).");
}

const headers = { "X-API-Secret": API_SECRET };

function isSyncRunning() {
  return new Promise((resolve) => {
    const socket = new Socket();
    socket.setTimeout(1000);
    socket.once("connect", () => resolve(socket.destroy() ?? true));
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => resolve(socket.destroy() ?? false));
    socket.connect(SYNC_PORT, "127.0.0.1");
  });
}

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...headers, ...options.headers },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${options.method ?? "GET"} ${path}: HTTP ${response.status}`);
  return response;
}

if (APPLY && (await isSyncRunning())) {
  console.error("El servidor de sync está prendido (puerto 1234). Apagalo y volvé a intentar.");
  process.exit(1);
}

const names = await (await api("/documents")).json();
const backupDir = `backups/${new Date().toISOString().replaceAll(":", "-")}`;
let converted = 0;

for (const name of names) {
  const path = `/documents/${encodeURIComponent(name)}`;
  const original = new Uint8Array(await (await api(path)).arrayBuffer());
  const doc = new Y.Doc();
  Y.applyUpdate(doc, original);

  if (!needsConversion(doc)) {
    console.log(`= ${name}: no hace falta convertir`);
    continue;
  }
  if (!APPLY) {
    console.log(`~ ${name}: se convertiría`);
    continue;
  }

  // Copia de seguridad de los bytes originales antes de escribir nada.
  mkdirSync(backupDir, { recursive: true });
  writeFileSync(`${backupDir}/${encodeURIComponent(name)}.bin`, original);

  const blocks = convertDocument(doc);
  await api(path, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: Y.encodeStateAsUpdate(doc),
  });
  converted += 1;
  console.log(`✓ ${name}: convertido (${blocks} bloques)`);
}

console.log(
  APPLY
    ? `\nListo: ${converted} de ${names.length} convertidos. Copia de seguridad en sync/${backupDir}/`
    : `\nPrueba sin cambios (${names.length} documentos). Para aplicar: npm run convert -- --apply`,
);
