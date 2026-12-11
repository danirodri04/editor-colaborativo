// "Guardar versión" (paso 5.6).
//
// El navegador manda un mensaje "stateless" (no es un cambio del documento) pidiendo guardar
// una versión. Se hace acá y no en la API directo porque el sync tiene las dos cosas que
// importan: el contenido actual del documento (en memoria, sin esperar al guardado) y quién
// es la persona (lo verificó con el token al conectarse). Así el contenido nunca viene del
// navegador. Solo usuarios con sesión: los invitados no pueden crear versiones.
import * as Y from "yjs";

export const MESSAGE_TYPE = "save-version";
export const RESULT_TYPE = "version-result";
const KINDS = new Set(["manual", "before_restore"]);
const REQUEST_ID = /^[A-Za-z0-9-]{1,64}$/;
// Como mucho un pedido cada 5 segundos por conexión (evita llenar el historial apretando).
export const MIN_INTERVAL_MS = 5000;

export function parseVersionRequest(payload) {
  let data;
  try {
    data = JSON.parse(payload);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || data.type !== MESSAGE_TYPE) return null;
  if (!KINDS.has(data.kind) || typeof data.requestId !== "string") return null;
  if (!REQUEST_ID.test(data.requestId)) return null;
  return { kind: data.kind, requestId: data.requestId };
}

// "user:7" → 7; invitado o cualquier otra cosa → null.
export function authorIdOf(identity) {
  const match = /^user:(\d+)$/.exec(identity?.subject ?? "");
  return match ? Number(match[1]) : null;
}

// Crea el manejador de onStateless. `saveVersion` es la función que llama a la API
// (se pasa de afuera para poder probar esto sin red).
export function createStatelessHandler({ saveVersion, now = () => Date.now() }) {
  const lastRequest = new WeakMap(); // conexión → hora del último pedido

  return async function onStateless({ connection, documentName, document, payload }) {
    const request = parseVersionRequest(payload);
    if (!request) return; // no es para nosotros (o está mal formado): se ignora

    const reply = (result) =>
      connection.sendStateless(
        JSON.stringify({ type: RESULT_TYPE, requestId: request.requestId, ...result }),
      );

    const authorId = authorIdOf(connection.context?.identity);
    if (authorId === null) return reply({ ok: false, error: "login-required" });

    const previous = lastRequest.get(connection);
    if (previous !== undefined && now() - previous < MIN_INTERVAL_MS) {
      return reply({ ok: false, error: "too-fast" });
    }
    lastRequest.set(connection, now());

    try {
      const version = await saveVersion({
        documentName,
        content: Y.encodeStateAsUpdate(document),
        kind: request.kind,
        authorId,
      });
      return reply({ ok: true, id: version.id });
    } catch (error) {
      console.warn(`No se pudo guardar la versión de "${documentName}": ${error.message}`);
      return reply({ ok: false, error: "save-failed" });
    }
  };
}
