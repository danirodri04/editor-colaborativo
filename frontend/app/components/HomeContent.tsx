"use client";

import { RiLoginBoxLine } from "@remixicon/react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

import { useAuth } from "./AuthProvider";
import CompanyDocuments from "./CompanyDocuments";
import NewDocumentButton from "./NewDocumentButton";

// Contenido de la página de inicio según el modo (etapa 7).
// - portfolio: la presentación de siempre, con "Crear documento nuevo" (también para invitados).
// - empresa: sin sesión, solo la invitación a ingresar (no hay invitados); con sesión, la lista
//   "Mis documentos" de la empresa (paso 7.4).
export default function HomeContent() {
  const { state } = useAuth();

  if (state.status === "loading") return null;

  if (state.mode === "empresa" && state.status === "user") {
    return <CompanyDocuments organization={state.user.organization} />;
  }

  if (state.mode === "empresa" && state.status === "guest") {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
        <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Documentos de tu empresa
        </h1>
        <p className="max-w-xl text-muted-foreground">
          Ingresá con el usuario que te dio el administrador de tu empresa.
        </p>
        <Link href="/login" className={buttonVariants({ size: "lg" })}>
          <RiLoginBoxLine data-icon="inline-start" />
          Ingresar
        </Link>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <span className="rounded-full border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">
        Tiempo real · Guardado automático
      </span>
      <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
        Escribí en equipo, <span className="text-primary">al mismo tiempo</span>
      </h1>
      <p className="max-w-xl text-muted-foreground">
        Creá un documento, compartí el link y mirá los cambios y los cursores de los demás al
        instante.
      </p>
      <NewDocumentButton />
    </main>
  );
}
