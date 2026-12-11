import { notFound } from "next/navigation";
import { Suspense } from "react";

import Editor from "../../components/Editor";

// Solo letras, números y guiones (como los de crypto.randomUUID), hasta 64 caracteres.
const VALID_DOCUMENT_ID = /^[a-zA-Z0-9-]{1,64}$/;

// La "cáscara" de la página no depende del id: Next.js la puede mostrar al instante.
export default function DocumentPage({ params }: PageProps<"/doc/[id]">) {
  return (
    <main className="flex min-h-screen flex-col items-center gap-6 p-8">
      <h1 className="text-3xl font-semibold">Editor colaborativo</h1>
      <p className="text-sm text-gray-600">
        Compartí el link de esta página para editar el documento en equipo.
      </p>
      <Suspense fallback={<p className="text-sm text-gray-500">Cargando documento...</p>}>
        <DocumentEditor params={params} />
      </Suspense>
    </main>
  );
}

// Solo esta parte espera a conocer el id de la URL.
async function DocumentEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!VALID_DOCUMENT_ID.test(id)) {
    notFound();
  }

  return <Editor documentName={id} />;
}
