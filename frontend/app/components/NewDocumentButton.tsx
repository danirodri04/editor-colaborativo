"use client";

import { RiFileAddLine } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { createDocument } from "../lib/documents";

export default function NewDocumentButton() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  async function handleClick() {
    setCreating(true);
    // El servidor crea el documento y elige su nombre (un UUID); después vamos a su link.
    const name = await createDocument();
    if (name) {
      router.push(`/doc/${name}`);
    } else {
      setCreating(false);
      toast.error("No se pudo crear el documento. Probá de nuevo en un momento.");
    }
  }

  return (
    <Button size="lg" onClick={handleClick} disabled={creating}>
      <RiFileAddLine data-icon="inline-start" />
      {creating ? "Creando…" : "Crear documento nuevo"}
    </Button>
  );
}
