"use client";

import { RiLinkM } from "@remixicon/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export default function CopyLinkButton() {
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("¡Link copiado! Compartilo para editar en equipo.");
    } catch {
      // Puede fallar si el navegador bloquea el portapapeles.
      toast.error("No se pudo copiar el link. Copialo desde la barra de direcciones.");
    }
  }

  return (
    <Button onClick={copyLink}>
      <RiLinkM data-icon="inline-start" />
      Copiar link
    </Button>
  );
}
