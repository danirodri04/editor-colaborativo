"use client";

import { HocuspocusProvider } from "@hocuspocus/provider";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import * as Y from "yjs";

import { fetchWsToken } from "../lib/auth";
import {
  AUTH_RETRY_DELAYS_MS,
  type ConnectionEvent,
  type ConnectionTracker,
  initialConnection,
  trackConnection,
} from "../lib/connection";
import {
  type CollaboratorUser,
  type ConnectedUser,
  findFreeColorIfTaken,
  getLocalUser,
  listConnectedUsers,
  readAwarenessEntries,
  withTransparency,
} from "../lib/user";
import DocumentEditor from "./DocumentEditor";

type Awareness = NonNullable<HocuspocusProvider["awareness"]>;

import { resolveSyncUrl } from "../lib/sync-url";

// Dirección del servidor de sync; se cambia con NEXT_PUBLIC_SYNC_URL. En Docker es "/sync"
// (relativa): el navegador la completa con su propio origen (wss://servidor/sync).
const SYNC_URL = process.env.NEXT_PUBLIC_SYNC_URL ?? "ws://127.0.0.1:1234";

// Lo que necesita el editor de texto: el documento compartido, la conexión y quién soy.
export type CollaborationSession = {
  documentName: string;
  ydoc: Y.Doc;
  provider: HocuspocusProvider;
  // Función (no valor): el nombre y el color pueden cambiar después de conectar
  // (inicio de sesión, color repetido) y el editor tiene que usar siempre el actual.
  getUser: () => CollaboratorUser;
};

type EditorProps = {
  documentName: string;
  // Nombre de GitHub si hay sesión; null = invitado (se usa el nombre de animal).
  displayName?: string | null;
  onUsersChange?: (users: ConnectedUser[]) => void;
  onConnectionChange?: (connection: ConnectionTracker) => void;
};

// Maneja la conexión con el servidor de sync (Hocuspocus): documento, estado de la conexión,
// identidad y lista de conectados. El texto lo dibuja DocumentEditor (Tiptap).
export default function Editor({
  documentName,
  displayName = null,
  onUsersChange,
  onConnectionChange,
}: EditorProps) {
  const [session, setSession] = useState<CollaborationSession | null>(null);
  // Refs: el efecto de conexión y el que cambia el nombre comparten la conexión y mi identidad.
  const awarenessRef = useRef<Awareness | null>(null);
  const identityRef = useRef<CollaboratorUser | null>(null);

  // useEffectEvent: permite usar la versión más nueva de estas funciones desde el efecto
  // sin que el efecto se vuelva a ejecutar (y reconecte) cada vez que cambian.
  const reportUsers = useEffectEvent((users: ConnectedUser[]) => onUsersChange?.(users));
  const readDisplayName = useEffectEvent(() => displayName);
  const reportConnection = useEffectEvent((connection: ConnectionTracker) =>
    onConnectionChange?.(connection),
  );

  useEffect(() => {
    // Estado de la conexión: cada evento del provider actualiza el "tracker" y avisa afuera.
    let connection = initialConnection;
    function updateConnection(event: ConnectionEvent) {
      connection = trackConnection(connection, event);
      reportConnection(connection);
    }
    reportConnection(connection);

    // Reintentos si el sync rechaza el token (paso 5.5).
    let authRetries = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    function retryAuthentication() {
      const delay = AUTH_RETRY_DELAYS_MS[authRetries];
      if (delay === undefined) return; // ya se reintentó lo suficiente
      authRetries += 1;
      retryTimer = setTimeout(() => void provider.authenticate(), delay);
    }

    const ydoc = new Y.Doc();
    const provider = new HocuspocusProvider({
      url: resolveSyncUrl(SYNC_URL, window.location),
      name: documentName,
      document: ydoc,
      // Se llama en cada conexión y reconexión: siempre un token nuevo (dura 1 minuto).
      token: () => fetchWsToken(documentName),
      onAuthenticated: () => {
        authRetries = 0;
        updateConnection({ type: "authenticated" });
      },
      onAuthenticationFailed: () => {
        updateConnection({ type: "denied" });
        retryAuthentication();
      },
      onStatus: ({ status }) => {
        if (status === "connected") authRetries = 0; // conexión nueva: reintentos nuevos
        updateConnection({ type: "status", status });
      },
      onSynced: () => updateConnection({ type: "synced" }),
      onUnsyncedChanges: ({ number }) => updateConnection({ type: "unsynced", count: number }),
    });
    const awareness = provider.awareness;
    const local = getLocalUser();
    const identity = { ...local, name: readDisplayName() ?? local.name };
    identityRef.current = identity;
    awarenessRef.current = awareness ?? null;

    // Se ejecuta cada vez que alguien entra, sale o cambia su nombre/color.
    function handleAwarenessChange() {
      if (!awareness) return;
      const entries = readAwarenessEntries(awareness.getStates());

      const freeColor = findFreeColorIfTaken(entries, awareness.clientID);
      if (freeColor) {
        // Mi color ya lo usa otra persona: tomo uno libre (solo para esta sesión).
        // Esto vuelve a disparar el evento, y ahí se actualiza la lista.
        identityRef.current = {
          ...(identityRef.current ?? identity),
          color: freeColor,
          colorLight: withTransparency(freeColor),
        };
        awareness.setLocalStateField("user", identityRef.current);
        return;
      }

      reportUsers(listConnectedUsers(entries, awareness.clientID));
    }

    if (awareness) {
      // Nombre y color de este navegador: los demás los ven en el cursor y en la barra.
      awareness.setLocalStateField("user", identity);
      awareness.on("change", handleAwarenessChange);
      handleAwarenessChange();
    }

    // El editor de texto se crea recién cuando existen el documento y la conexión.
    setSession({ documentName, ydoc, provider, getUser: () => identityRef.current ?? identity });

    return () => {
      clearTimeout(retryTimer);
      awareness?.off("change", handleAwarenessChange);
      awarenessRef.current = null;
      setSession(null);
      provider.destroy();
      ydoc.destroy();
    };
  }, [documentName]);

  // Si el nombre cambia (inicio o cierre de sesión), lo actualizo sin reconectar:
  // los demás lo ven al instante en mi cursor y en la lista de conectados.
  useEffect(() => {
    const awareness = awarenessRef.current;
    const identity = identityRef.current;
    if (!awareness || !identity) return;
    const name = displayName ?? getLocalUser().name;
    if (name === identity.name) return;
    identityRef.current = { ...identity, name };
    awareness.setLocalStateField("user", identityRef.current);
  }, [displayName]);

  if (!session) return <div className="h-full w-full" />;
  return <DocumentEditor key={documentName} session={session} />;
}
