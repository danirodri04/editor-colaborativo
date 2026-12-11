// Estado real de la conexión con el servidor de sincronización (paso 5.9).
// Funciones puras: reciben los eventos del HocuspocusProvider y calculan qué mostrar.
// Se prueban sin navegador ni servidor.

export type SocketStatus = "connecting" | "connected" | "disconnected";

// Lo que vamos sabiendo a partir de los eventos del provider.
export type ConnectionTracker = {
  socket: SocketStatus; // evento onStatus
  synced: boolean; // onSynced: terminó el "saludo" inicial con el servidor
  unsyncedChanges: number; // onUnsyncedChanges: cambios que el servidor todavía no confirmó
  // Se cortó y todavía no volvió (para no mostrar "Conectando…" en cada reintento).
  wentOffline: boolean;
  // El sync rechazó el token (paso 5.5): conectado, pero sin permiso para este documento.
  denied: boolean;
};

export type ConnectionEvent =
  | { type: "status"; status: SocketStatus }
  | { type: "synced" }
  | { type: "unsynced"; count: number }
  | { type: "denied" } // onAuthenticationFailed
  | { type: "authenticated" }; // onAuthenticated

export const initialConnection: ConnectionTracker = {
  socket: "connecting",
  synced: false,
  unsyncedChanges: 0,
  wentOffline: false,
  denied: false,
};

export function trackConnection(
  tracker: ConnectionTracker,
  event: ConnectionEvent,
): ConnectionTracker {
  switch (event.type) {
    case "status":
      if (event.status === "connected") {
        // Conexión nueva: hay que volver a hacer el saludo inicial.
        return { ...tracker, socket: "connected", synced: false, wentOffline: false };
      }
      if (event.status === "disconnected") {
        // Al reconectar se vuelve a pedir permiso: el rechazo anterior ya no vale.
        return {
          ...tracker,
          socket: "disconnected",
          synced: false,
          wentOffline: true,
          denied: false,
        };
      }
      return { ...tracker, socket: "connecting" };
    case "synced":
      return { ...tracker, synced: true };
    case "unsynced":
      return { ...tracker, unsyncedChanges: Math.max(0, event.count) };
    case "denied":
      return { ...tracker, denied: true, synced: false };
    case "authenticated":
      return { ...tracker, denied: false };
  }
}

// Lo que ve el usuario.
export type ConnectionState = "connecting" | "saving" | "saved" | "offline" | "denied";

export function connectionStateOf(tracker: ConnectionTracker): ConnectionState {
  if (tracker.socket === "disconnected") return "offline";
  // Mientras reintenta después de un corte, sigue "Sin conexión" (si no, parpadearía).
  if (tracker.socket === "connecting") return tracker.wentOffline ? "offline" : "connecting";
  if (tracker.denied) return "denied";
  if (!tracker.synced) return "connecting";
  return tracker.unsyncedChanges > 0 ? "saving" : "saved";
}

// ¿Hay algo que se perdería si se cierra la pestaña ahora?
export function hasPendingChanges(tracker: ConnectionTracker): boolean {
  return tracker.unsyncedChanges > 0;
}

export const CONNECTION_LABELS: Record<ConnectionState, string> = {
  connecting: "Conectando…",
  saving: "Guardando…",
  saved: "Guardado",
  offline: "Sin conexión",
  denied: "Sin permiso",
};

// Reintentos después de un rechazo (por ejemplo, si la API estaba caída al pedir el token).
// Son pocos y cada vez más espaciados: si el servidor sigue rechazando, no se insiste.
export const AUTH_RETRY_DELAYS_MS = [2000, 5000, 10000];
