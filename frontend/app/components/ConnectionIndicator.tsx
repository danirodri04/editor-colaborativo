import {
  RiCheckLine,
  RiLoader4Line,
  RiLockLine,
  RiUploadCloud2Line,
  RiWifiOffLine,
  type RemixiconComponentType,
} from "@remixicon/react";
import { cn } from "cn";

import { CONNECTION_LABELS, type ConnectionState } from "../lib/connection";

const ICONS: Record<ConnectionState, RemixiconComponentType> = {
  connecting: RiLoader4Line,
  saving: RiUploadCloud2Line,
  saved: RiCheckLine,
  offline: RiWifiOffLine,
  denied: RiLockLine,
};

type ConnectionIndicatorProps = {
  state: ConnectionState;
};

// Estado de la conexión en la barra. Va aparte de los puntos de color (que son el color del
// cursor de cada persona) para que no se confundan.
// No es una región "live": "Guardando…/Guardado" cambia todo el tiempo mientras se escribe y
// sería ruido para un lector de pantalla. El corte de conexión se anuncia con el aviso aparte.
export default function ConnectionIndicator({ state }: ConnectionIndicatorProps) {
  const Icon = ICONS[state];
  const label = CONNECTION_LABELS[state];
  return (
    <span
      title={label}
      className={cn(
        "flex items-center gap-1 rounded-full px-2 py-1 text-xs",
        state === "offline" || state === "denied"
          ? "bg-destructive/10 font-medium text-foreground [&>svg]:text-destructive"
          : "text-muted-foreground",
      )}
    >
      <Icon
        className={cn(
          "size-3.5",
          state === "connecting" && "animate-spin motion-reduce:animate-none",
        )}
        aria-hidden
      />
      {/* En pantallas chicas solo el icono; el texto queda para lectores de pantalla. */}
      <span className="sr-only sm:not-sr-only">{label}</span>
    </span>
  );
}
