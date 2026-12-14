"use client";

import { RiFileTextLine } from "@remixicon/react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { type DocumentSummary, fetchCompanyDocuments, formatUpdatedAt } from "../lib/documents";
import NewDocumentButton from "./NewDocumentButton";

// "Mis documentos" (paso 7.4): los documentos de la empresa, del más reciente al más viejo.
// La API arma la lista con la empresa de la sesión: el navegador no elige de qué empresa.
export default function CompanyDocuments({ organization }: { organization: string | null }) {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchCompanyDocuments().then((list) => {
      if (cancelled) return;
      setFailed(list === null);
      setDocuments(list ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Mis documentos</h1>
          {organization && <p className="text-sm text-muted-foreground">{organization}</p>}
        </div>
        <NewDocumentButton />
      </div>

      {failed && (
        <p role="alert" className="text-sm text-destructive">
          No se pudo cargar la lista de documentos. Recargá la página.
        </p>
      )}
      {documents === null && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {documents?.length === 0 && !failed && (
        <p className="text-sm text-muted-foreground">
          Todavía no hay documentos. Creá el primero con el botón de arriba.
        </p>
      )}
      {documents && documents.length > 0 && (
        // Una lista de links: cada documento es un link común, accesible con teclado y lector.
        <ul className="divide-y rounded-xl border" aria-label="Documentos de la empresa">
          {documents.map((doc) => (
            <li key={doc.name}>
              <Link
                href={`/doc/${doc.name}`}
                className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 focus-visible:bg-muted/50"
              >
                <RiFileTextLine className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{doc.title ?? "Sin título"}</span>
                  <span className="block text-xs text-muted-foreground">
                    Modificado el{" "}
                    <time dateTime={doc.updatedAt.toISOString()}>
                      {formatUpdatedAt(doc.updatedAt)}
                    </time>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
