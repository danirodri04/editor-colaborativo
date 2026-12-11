// Identidad de quien usa el editor en este navegador: un nombre y un color
// que se eligen al azar la primera vez y se guardan para las próximas visitas.

export type CollaboratorUser = {
  name: string;
  color: string; // color del cursor y de la etiqueta con el nombre
  colorLight: string; // el mismo color, transparente, para resaltar la selección
};

const STORAGE_KEY = "editor-colaborativo:user";

// Colores bien distintos entre sí y legibles sobre fondo blanco.
const COLORS = [
  "#e11d48", // rosa
  "#ea580c", // naranja
  "#ca8a04", // mostaza
  "#16a34a", // verde
  "#0891b2", // cian
  "#2563eb", // azul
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

// "33" al final de un color hexadecimal = 20 % de opacidad.
function withTransparency(color: string): string {
  return `${color}33`;
}

function createRandomUser(): Pick<CollaboratorUser, "name" | "color"> {
  const number = Math.floor(Math.random() * 90) + 10; // de 10 a 99
  return {
    name: `${randomItem(ANIMALS)} ${number}`,
    color: randomItem(COLORS),
  };
}

// Lo guardado en el navegador lo puede modificar cualquiera: lo validamos antes de usarlo.
function isValidSavedUser(value: unknown): value is Pick<CollaboratorUser, "name" | "color"> {
  if (typeof value !== "object" || value === null) return false;
  const { name, color } = value as Record<string, unknown>;
  return (
    typeof name === "string" &&
    name.length > 0 &&
    name.length <= 40 &&
    typeof color === "string" &&
    /^#[0-9a-fA-F]{6}$/.test(color)
  );
}

function readSavedUser(): Pick<CollaboratorUser, "name" | "color"> | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    return isValidSavedUser(parsed) ? parsed : null;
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
