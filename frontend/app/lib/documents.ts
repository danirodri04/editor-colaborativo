// Documentos: crearlos y saber si existen, hablando con la API a través del rewrite /api/doc.
// Abrir un link nunca crea un documento: se crean solo con "Crear documento nuevo".

// Solo letras, números y guiones (como un UUID), hasta 64 caracteres. Igual que en la API.
export const VALID_DOCUMENT_NAME = /^[a-zA-Z0-9-]{1,64}$/;

export type DocumentCheck = "ok" | "missing" | "error";

// ¿Existe el documento? La página lo pregunta antes de conectarse al sync.
export async function checkDocument(name: string): Promise<DocumentCheck> {
  try {
    const response = await fetch(`/api/doc/${encodeURIComponent(name)}`, { cache: "no-store" });
    if (response.ok) return "ok";
    if (response.status === 404) return "missing";
    return "error";
  } catch {
    return "error";
  }
}

// Crea un documento nuevo: el nombre lo elige el servidor. Devuelve el nombre, o null si falló.
export async function createDocument(): Promise<string | null> {
  try {
    const response = await fetch("/api/doc", { method: "POST" });
    if (!response.ok) return null;
    const { name } = (await response.json()) as { name?: unknown };
    return typeof name === "string" && VALID_DOCUMENT_NAME.test(name) ? name : null;
  } catch {
    return null;
  }
}
