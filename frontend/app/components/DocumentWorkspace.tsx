"use client";

import { RiLockLine, RiLoginBoxLine, RiWifiOffLine } from "@remixicon/react";
import { useEffect, useState } from "react";

import { buttonVariants } from "@/components/ui/button";

import { displayNameFor, loginUrl } from "../lib/auth";
import {
  type ConnectionTracker,
  connectionStateOf,
  hasPendingChanges,
  initialConnection,
} from "../lib/connection";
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
  // El editor se conecta recién cuando sabemos quién es la persona. En modo empresa, sin sesión
  // no se conecta: no hay invitados (la API tampoco le daría el token).
  const needsLogin = state.status === "guest" && state.mode === "empresa";
  const canConnect = state.status !== "loading" && !needsLogin;
  const connectionState = connectionStateOf(connection);
  const pendingChanges = hasPendingChanges(connection);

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
        {canConnect && <ConnectionIndicator state={connectionState} />}
        <ConnectedUsers users={users} />
        <CopyLinkButton />
        <ThemeToggle />
        <UserMenu />
      </AppHeader>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 sm:p-6">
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
          {needsLogin && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
              <p className="text-muted-foreground">Iniciá sesión para abrir este documento.</p>
              <a
                href={loginUrl("empresa", `/doc/${documentName}`)}
                className={buttonVariants({ size: "lg" })}
              >
                <RiLoginBoxLine data-icon="inline-start" />
                Ingresar
              </a>
            </div>
          )}
          {canConnect && (
            <div className="min-h-0 flex-1 overflow-hidden rounded-xl border bg-card shadow-sm">
              <Editor
                documentName={documentName}
                displayName={displayName}
                onUsersChange={setUsers}
                onConnectionChange={setConnection}
              />
            </div>
          )}
        </div>
      </main>
    </>
  );
}
