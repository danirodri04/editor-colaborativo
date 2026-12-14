"use client";

import { RiFileAddLine } from "@remixicon/react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

export default function NewDocumentButton() {
  const router = useRouter();

  function createDocument() {
    // Un identificador aleatorio y único: será el "nombre" del documento y parte del link.
    const id = crypto.randomUUID();
    router.push(`/doc/${id}`);
  }

  return (
    <Button size="lg" onClick={createDocument}>
      <RiFileAddLine data-icon="inline-start" />
      Crear documento nuevo
    </Button>
  );
}
