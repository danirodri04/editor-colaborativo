// "Mis documentos" (paso 7.4): documentos de la empresa de la sesión, desde /api/org/documents.

export type DocumentSummary = {
  name: string;
  title: string | null;
  updatedAt: Date;
};

// El mismo formato que acepta la página /doc/[id]: así un link de la lista siempre abre.
const VALID_DOCUMENT_NAME = /^[a-zA-Z0-9-]{1,64}$/;

export function parseDocumentList(data: unknown): DocumentSummary[] {
  if (!Array.isArray(data)) return [];
  const documents: DocumentSummary[] = [];
  for (const item of data) {
    if (typeof item !== "object" || item === null) continue;
    const { name, title, updated_at: updatedAt } = item as Record<string, unknown>;
    if (typeof name !== "string" || !VALID_DOCUMENT_NAME.test(name)) continue;
    const date = typeof updatedAt === "string" ? new Date(updatedAt) : null;
    if (!date || Number.isNaN(date.getTime())) continue;
    documents.push({
      name,
      title: typeof title === "string" && title.trim() !== "" ? title : null,
      updatedAt: date,
    });
  }
  return documents;
}

export async function fetchCompanyDocuments(): Promise<DocumentSummary[] | null> {
  try {
    const response = await fetch("/api/org/documents", { cache: "no-store" });
    if (!response.ok) return null;
    return parseDocumentList(await response.json());
  } catch {
    return null;
  }
}

const DATE_FORMAT = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" });

export function formatUpdatedAt(date: Date): string {
  return DATE_FORMAT.format(date);
}
