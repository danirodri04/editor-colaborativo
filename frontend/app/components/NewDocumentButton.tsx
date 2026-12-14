"use client";

import { RiFileAddLine } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { createCompanyDocument } from "../lib/documents";
import { useAuth } from "./AuthProvider";

export default function NewDocumentButton() {
  const router = useRouter();
  const { state } = useAuth();
  const [creating, setCreating] = useState(false);

  async function createDocument() {
    if (state.status !== "loading" && state.mode === "empresa") {
      // Modo empresa: lo crea la API a nombre de la empresa (abrir un link nunca crea nada).
      setCreating(true);
      const name = await createCompanyDocument();
      setCreating(false);
      if (!name) {
        toast.error("No se pudo crear el documento. Probá de nuevo.");
        return;
      }
      router.push(`/doc/${name}`);
      return;
    }
    // Modo portfolio: un identificador aleatorio y único, que es el "nombre" del documento y
    // parte del link. Se registra al abrirlo.
    router.push(`/doc/${crypto.randomUUID()}`);
  }

  return (
    <Button size="lg" onClick={createDocument} disabled={creating}>
      <RiFileAddLine data-icon="inline-start" />
      {creating ? "Creando…" : "Crear documento nuevo"}
    </Button>
  );
}
