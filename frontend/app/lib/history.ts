// Historial de versiones en el navegador (paso 5.6).
//
// - Leer: la lista y el contenido de cada versión vienen de la API (`/api/history/...`).
// - Guardar: se le pide al sync (mensaje "stateless"), que guarda el contenido actual del
//   documento con el autor del token. El navegador nunca manda el contenido de una versión.
import type { JSONContent } from "@tiptap/core";
import { yXmlFragmentToProsemirrorJSON } from "@tiptap/y-tiptap";
import * as Y from "yjs";

export type VersionKind = "auto" | "manual" | "before_restore";

export type VersionSummary = {
  id: number;
  kind: VersionKind;
  createdAt: Date;
  author: { login: string; name: string | null } | null;
};

export const KIND_LABELS: Record<VersionKind, string> = {
  auto: "Automática",
  manual: "Guardada a mano",
  before_restore: "Antes de restaurar",
};

const KINDS = new Set<string>(Object.keys(KIND_LABELS));
const LOGIN = /^[A-Za-z0-9-]{1,39}$/;

// La respuesta de la API se valida antes de usarla (como /auth/me).
export function parseVersionList(data: unknown): VersionSummary[] | null {
  if (!Array.isArray(data)) return null;
  const versions: VersionSummary[] = [];
  for (const item of data) {
    if (typeof item !== "object" || item === null) return null;
    const { id, kind, created_at: createdAt, author } = item as Record<string, unknown>;
    if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) return null;
    if (typeof kind !== "string" || !KINDS.has(kind)) return null;
    const date = typeof createdAt === "string" ? new Date(createdAt) : null;
    if (!date || Number.isNaN(date.getTime())) return null;
    let parsedAuthor: VersionSummary["author"] = null;
    if (author !== null) {
      const { login, name } = (author ?? {}) as Record<string, unknown>;
      if (typeof login !== "string" || !LOGIN.test(login)) return null;
      parsedAuthor = { login, name: typeof name === "string" ? name.slice(0, 80) : null };
    }
    versions.push({ id, kind: kind as VersionKind, createdAt: date, author: parsedAuthor });
  }
  return versions;
}

const historyUrl = (documentName: string) =>
  `/api/history/${encodeURIComponent(documentName)}`;

export async function fetchVersions(documentName: string): Promise<VersionSummary[]> {
  const response = await fetch(historyUrl(documentName), { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const versions = parseVersionList(await response.json());
  if (!versions) throw new Error("Respuesta inválida");
  return versions;
}

export async function fetchVersionContent(
  documentName: string,
  versionId: number,
): Promise<JSONContent> {
  const response = await fetch(`${historyUrl(documentName)}/${versionId}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return versionBytesToContent(new Uint8Array(await response.arrayBuffer()));
}

// Bytes de Yjs → contenido de Tiptap (JSON de ProseMirror), del mismo campo que usa el editor.
export function versionBytesToContent(bytes: Uint8Array): JSONContent {
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, bytes);
    return yXmlFragmentToProsemirrorJSON(doc.getXmlFragment("default")) as JSONContent;
  } finally {
    doc.destroy();
  }
}

export function formatVersionDate(date: Date): string {
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(
    date,
  );
}

// --- Guardar una versión (pedido al sync) ---

export type SaveResult = { ok: true; id: number } | { ok: false; error: string };

export const SAVE_ERRORS: Record<string, string> = {
  "login-required": "Iniciá sesión para guardar versiones.",
  "too-fast": "Esperá unos segundos antes de guardar otra versión.",
  "save-failed": "El servidor no pudo guardar la versión. Probá de nuevo.",
  timeout: "El servidor no respondió. Revisá la conexión y probá de nuevo.",
};

export function saveErrorMessage(error: string): string {
  return SAVE_ERRORS[error] ?? SAVE_ERRORS["save-failed"];
}

// Lo mínimo que se usa del HocuspocusProvider (así se puede probar con uno falso).
export type StatelessChannel = {
  sendStateless: (payload: string) => void;
  on: (event: "stateless", fn: (data: { payload: string }) => void) => unknown;
  off: (event: "stateless", fn: (data: { payload: string }) => void) => unknown;
};

export function parseSaveResult(payload: string, requestId: string): SaveResult | null {
  let data: unknown;
  try {
    data = JSON.parse(payload);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const message = data as Record<string, unknown>;
  if (message.type !== "version-result" || message.requestId !== requestId) return null;
  if (message.ok === true && typeof message.id === "number") return { ok: true, id: message.id };
  return { ok: false, error: typeof message.error === "string" ? message.error : "save-failed" };
}

export function requestVersionSave(
  channel: StatelessChannel,
  kind: "manual" | "before_restore",
  { timeoutMs = 10_000, requestId = crypto.randomUUID() } = {},
): Promise<SaveResult> {
  return new Promise((resolve) => {
    const finish = (result: SaveResult) => {
      clearTimeout(timer);
      channel.off("stateless", onStateless);
      resolve(result);
    };
    // Cada pedido tiene su id: se ignoran las respuestas que no son para este pedido.
    const onStateless = ({ payload }: { payload: string }) => {
      const result = parseSaveResult(payload, requestId);
      if (result) finish(result);
    };
    const timer = setTimeout(() => finish({ ok: false, error: "timeout" }), timeoutMs);
    channel.on("stateless", onStateless);
    channel.sendStateless(JSON.stringify({ type: "save-version", kind, requestId }));
  });
}
