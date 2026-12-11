"use client";

import { useRouter } from "next/navigation";

export default function NewDocumentButton() {
  const router = useRouter();

  function createDocument() {
    // Un identificador aleatorio y único: será el "nombre" del documento y parte del link.
    const id = crypto.randomUUID();
    router.push(`/doc/${id}`);
  }

  return (
    <button
      type="button"
      onClick={createDocument}
      className="rounded bg-black px-4 py-2 text-white hover:bg-gray-800"
    >
      Crear documento nuevo
    </button>
  );
}
