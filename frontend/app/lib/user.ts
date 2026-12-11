// Identidad de quien usa el editor en este navegador: un nombre y un color
// que se eligen al azar la primera vez y se guardan para las próximas visitas.

export type CollaboratorUser = {
  name: string;
  color: string; // color del cursor y de la etiqueta con el nombre
  colorLight: string; // el mismo color, transparente, para resaltar la selección
};

const STORAGE_KEY = "editor-colaborativo:user";

// Colores bien distintos entre sí, legibles sobre fondo claro y oscuro, y lejos del
// ámbar de la interfaz (sin naranjas ni amarillos, para no confundir cursores con botones).
export const COLORS = [
  "#e11d48", // rosa
  "#16a34a", // verde
  "#0d9488", // verde azulado
  "#0891b2", // cian
  "#2563eb", // azul
  "#4f46e5", // índigo
  "#7c3aed", // violeta
  "#c026d3", // fucsia
] as const;

const ANIMALS = [
  "Carpincho",
  "Hornero",
  "Yaguareté",
  "Cóndor",
  "Pingüino",
  "Zorro",
  "Puma",
  "Tortuga",
  "Delfín",
  "Búho",
] as const;

function randomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

// Negro o blanco, el que más contraste tenga sobre ese color (para el texto de las etiquetas
// de los cursores). Usa la luminancia relativa de WCAG.
export function readableTextColor(background: string): "#000000" | "#ffffff" {
  if (!isHexColor(background)) return "#ffffff";
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(background.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contraste con blanco: 1.05 / (L + 0.05). Con negro: (L + 0.05) / 0.05.
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05 ? "#ffffff" : "#000000";
}

// "33" al final de un color hexadecimal = 20 % de opacidad.
export function withTransparency(color: string): string {
  return `${color}33`;
}

function createRandomUser(): Pick<CollaboratorUser, "name" | "color"> {
  const number = Math.floor(Math.random() * 90) + 10; // de 10 a 99
  return {
    name: `${randomItem(ANIMALS)} ${number}`,
    color: randomItem(COLORS),
  };
}

// Lo guardado en el navegador (y lo que mandan otros usuarios) lo puede modificar cualquiera:
// lo validamos antes de usarlo.
function isValidUser(value: unknown): value is Pick<CollaboratorUser, "name" | "color"> {
  if (typeof value !== "object" || value === null) return false;
  const { name, color } = value as Record<string, unknown>;
  return (
    typeof name === "string" &&
    name.length > 0 &&
    name.length <= 40 &&
    isHexColor(color)
  );
}

function readSavedUser(): Pick<CollaboratorUser, "name" | "color"> | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    return isValidUser(parsed) ? parsed : null;
  } catch {
    // JSON roto o localStorage bloqueado (por ejemplo, algunos modos privados).
    return null;
  }
}

// Solo funciona en el navegador (usa localStorage): llamarla desde un useEffect.
export function getLocalUser(): CollaboratorUser {
  let user = readSavedUser();

  if (!user) {
    user = createRandomUser();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    } catch {
      // Si no se puede guardar, el usuario igual funciona durante esta visita.
    }
  }

  return { ...user, colorLight: withTransparency(user.color) };
}

// ---------------------------------------------------------------------------
// Usuarios conectados a un documento (a partir de la "awareness" de Yjs)
// ---------------------------------------------------------------------------

export type ConnectedUser = CollaboratorUser & { isMe: boolean };

// Cada conexión (pestaña) tiene un clientId numérico y publica su usuario.
export type AwarenessEntry = { clientId: number; user: CollaboratorUser };

// Convierte los estados de la awareness en una lista, descartando datos inválidos.
export function readAwarenessEntries(states: Map<number, Record<string, unknown>>): AwarenessEntry[] {
  const entries: AwarenessEntry[] = [];
  for (const [clientId, state] of states) {
    if (isValidUser(state.user)) {
      const { name, color } = state.user;
      entries.push({ clientId, user: { name, color, colorLight: withTransparency(color) } });
    }
  }
  return entries;
}

// Una entrada por persona: varias pestañas del mismo navegador comparten nombre y cuentan como una.
// "Vos" aparece primero; el resto, en orden alfabético.
export function listConnectedUsers(entries: AwarenessEntry[], myClientId: number): ConnectedUser[] {
  const myName = entries.find((entry) => entry.clientId === myClientId)?.user.name;
  const byName = new Map<string, ConnectedUser>();

  for (const { user } of entries) {
    if (!byName.has(user.name)) {
      byName.set(user.name, { ...user, isMe: user.name === myName });
    }
  }

  return [...byName.values()].sort(
    (a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name),
  );
}

// Si otra persona ya usa mi color, devuelve un color libre (o null si no hace falta cambiar).
// Regla fija para que, ante un empate, cambie solo uno de los dos: cambia el de clientId mayor.
export function findFreeColorIfTaken(entries: AwarenessEntry[], myClientId: number): string | null {
  const me = entries.find((entry) => entry.clientId === myClientId);
  if (!me) return null;

  const isOtherPerson = (entry: AwarenessEntry) => entry.user.name !== me.user.name;
  const hasConflict = entries.some(
    (entry) =>
      isOtherPerson(entry) && entry.user.color === me.user.color && entry.clientId < myClientId,
  );
  if (!hasConflict) return null;

  const usedColors = new Set(entries.filter(isOtherPerson).map((entry) => entry.user.color));
  return COLORS.find((color) => !usedColors.has(color)) ?? null; // null: no quedan colores libres
}
