"use client";

import { RiFileUnknowLine, RiLockLine, RiWifiOffLine } from "@remixicon/react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { buttonVariants } from "@/components/ui/button";

import { displayNameFor } from "../lib/auth";
import {
  type ConnectionTracker,
  connectionStateOf,
  hasPendingChanges,
  initialConnection,
} from "../lib/connection";
import { checkDocument, type DocumentCheck } from "../lib/documents";
import type { ConnectedUser } from "../lib/user";
import AppHeader from "./AppHeader";
import { useAuth } from "./AuthProvider";
import ConnectedUsers from "./ConnectedUsers";
import ConnectionIndicator from "./ConnectionIndicator";
import CopyLinkButton from "./CopyLinkButton";
import Editor from "./Editor";
import ThemeToggle from "./ThemeToggle";
import UserMenu from "./UserMenu";

type DocumentWorkspaceProps = {
  documentName: string;
};

// Une la barra superior con el editor: el editor avisa quién está conectado y cómo está la
// conexión, y la barra lo muestra.
export default function DocumentWorkspace({ documentName }: DocumentWorkspaceProps) {
  const [users, setUsers] = useState<ConnectedUser[]>([]);
  const [connection, setConnection] = useState<ConnectionTracker>(initialConnection);
  const { state } = useAuth();
  const displayName = state.status === "user" ? displayNameFor(state.user) : null;
  const connectionState = connectionStateOf(connection);
  const pendingChanges = hasPendingChanges(connection);
  // Antes de conectarse al sync se pregunta si el documento existe: un link viejo o mal copiado
  // muestra "No encontramos este documento" y no crea uno vacío.
  const [check, setCheck] = useState<DocumentCheck | "checking">("checking");

  useEffect(() => {
    let cancelled = false;
    checkDocument(documentName).then((result) => {
      if (!cancelled) setCheck(result);
    });
    return () => {
      cancelled = true;
    };
  }, [documentName]);

  // Si hay cambios que el servidor todavía no confirmó, el navegador pregunta antes de cerrar
  // o recargar. El listener se agrega solo mientras hace falta: tenerlo siempre puesto impide
  // que el navegador guarde la página en su caché de atrás/adelante (bfcache).
  useEffect(() => {
    if (!pendingChanges) return;
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = ""; // para navegadores viejos
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [pendingChanges]);

  return (
    <>
      <AppHeader>
        {check === "ok" && (
          <>
            <ConnectionIndicator state={connectionState} />
            <ConnectedUsers users={users} />
            <CopyLinkButton />
          </>
        )}
        <ThemeToggle />
        <UserMenu />
      </AppHeader>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 sm:p-6">
        {check === "checking" && (
          // Estado intermedio: no se anuncia (sería ruido para los lectores de pantalla).
          <p className="m-auto text-sm text-muted-foreground">Cargando documento...</p>
        )}
        {(check === "missing" || check === "error") && <DocumentProblem check={check} />}
        {check === "ok" && (
          <div className="flex h-[calc(100dvh-7rem)] flex-col gap-3">
            {connectionState === "offline" && (
              // role="alert": un corte de conexión puede hacer perder trabajo, así que se anuncia
              // enseguida a los lectores de pantalla.
              <div
                role="alert"
                className="flex shrink-0 items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground"
              >
                {/* El rojo va en el icono y el borde; el texto en el color principal (contraste AA). */}
                <RiWifiOffLine className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <p>
                  Sin conexión: tus cambios se van a enviar cuando vuelva la conexión. No cierres la
                  pestaña
                </p>
              </div>
            )}
            {connectionState === "denied" && (
              // Igual que sin conexión: los cambios no se están guardando, hay que avisar ya.
              <div
                role="alert"
                className="flex shrink-0 items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground"
              >
                <RiLockLine className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <p>
                  Sin permiso: no se pudo verificar tu acceso a este documento y tus cambios no se
                  están guardando. Se vuelve a intentar solo; si sigue, recargá la página.
                </p>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-hidden rounded-xl border bg-card shadow-sm">
              <Editor
                documentName={documentName}
                displayName={displayName}
                onUsersChange={setUsers}
                onConnectionChange={setConnection}
              />
            </div>
          </div>
        )}
      </main>
    </>
  );
}

const PROBLEMS = {
  missing: {
    title: "No encontramos este documento",
    detail: "Puede que el link esté mal copiado o que el documento se haya borrado.",
  },
  error: {
    title: "No se pudo abrir el documento",
    detail: "Revisá la conexión y recargá la página.",
  },
};

// Lo que se ve en lugar del editor cuando el documento no se puede abrir. role="status": el
// resultado se anuncia sin interrumpir (urgencia "standard" según la guía de accesibilidad).
function DocumentProblem({ check }: { check: "missing" | "error" }) {
  const problem = PROBLEMS[check];
  return (
    <div role="status" className="m-auto flex flex-col items-center gap-3 text-center">
      <RiFileUnknowLine className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-xl font-semibold">{problem.title}</h1>
      <p className="max-w-md text-sm text-muted-foreground">{problem.detail}</p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        Ir al inicio
      </Link>
    </div>
  );
}
