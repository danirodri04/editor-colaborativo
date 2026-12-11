import { notFound } from "next/navigation";
import { Suspense } from "react";

import AppHeader from "../../components/AppHeader";
import DocumentWorkspace from "../../components/DocumentWorkspace";

// Solo letras, números y guiones (como los de crypto.randomUUID), hasta 64 caracteres.
const VALID_DOCUMENT_ID = /^[a-zA-Z0-9-]{1,64}$/;

// La página es una "cáscara": mientras se conoce el id, muestra la barra y un aviso de carga.
export default function DocumentPage({ params }: PageProps<"/doc/[id]">) {
  return (
    <Suspense fallback={<LoadingDocument />}>
      <DocumentLoader params={params} />
    </Suspense>
  );
}

// Solo esta parte espera a conocer el id de la URL.
async function DocumentLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!VALID_DOCUMENT_ID.test(id)) {
    notFound();
  }

  return <DocumentWorkspace documentName={id} />;
}

function LoadingDocument() {
  return (
    <>
      <AppHeader />
      <main className="flex flex-1 items-center justify-center p-6">
        <p className="text-sm text-muted-foreground">Cargando documento...</p>
      </main>
    </>
  );
}
