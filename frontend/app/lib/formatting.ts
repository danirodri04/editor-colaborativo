// Botones de formato de la barra del editor (paso 5.8.3).
//
// Cada botón describe: qué muestra, qué atajo tiene (los mismos que ya trae Tiptap), cómo saber
// si está activo y qué comando ejecuta. La barra solo recorre esta lista.
import type { Editor } from "@tiptap/core";

export type FormatId =
  | "bold"
  | "italic"
  | "heading1"
  | "heading2"
  | "bulletList"
  | "orderedList"
  | "blockquote"
  | "code";

export type FormatAction = {
  id: FormatId;
  label: string;
  // Teclas del atajo; "Mod" = Ctrl en Windows/Linux y ⌘ en Mac (igual que en Tiptap).
  shortcut: string[];
  isActive: (editor: Editor) => boolean;
  run: (editor: Editor) => void;
};

// Grupos separados por una línea en la barra: estilo del texto, títulos, bloques.
export const FORMAT_GROUPS: { label: string; actions: FormatAction[] }[] = [
  {
    label: "Estilo del texto",
    actions: [
      {
        id: "bold",
        label: "Negrita",
        shortcut: ["Mod", "B"],
        isActive: (e) => e.isActive("bold"),
        run: (e) => e.chain().focus().toggleBold().run(),
      },
      {
        id: "italic",
        label: "Cursiva",
        shortcut: ["Mod", "I"],
        isActive: (e) => e.isActive("italic"),
        run: (e) => e.chain().focus().toggleItalic().run(),
      },
      {
        id: "code",
        label: "Código",
        shortcut: ["Mod", "E"],
        isActive: (e) => e.isActive("code"),
        run: (e) => e.chain().focus().toggleCode().run(),
      },
    ],
  },
  {
    label: "Títulos",
    actions: [
      {
        id: "heading1",
        label: "Título 1",
        shortcut: ["Mod", "Alt", "1"],
        isActive: (e) => e.isActive("heading", { level: 1 }),
        run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(),
      },
      {
        id: "heading2",
        label: "Título 2",
        shortcut: ["Mod", "Alt", "2"],
        isActive: (e) => e.isActive("heading", { level: 2 }),
        run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
      },
    ],
  },
  {
    label: "Bloques",
    actions: [
      {
        id: "bulletList",
        label: "Lista con viñetas",
        shortcut: ["Mod", "Shift", "8"],
        isActive: (e) => e.isActive("bulletList"),
        run: (e) => e.chain().focus().toggleBulletList().run(),
      },
      {
        id: "orderedList",
        label: "Lista numerada",
        shortcut: ["Mod", "Shift", "7"],
        isActive: (e) => e.isActive("orderedList"),
        run: (e) => e.chain().focus().toggleOrderedList().run(),
      },
      {
        id: "blockquote",
        label: "Cita",
        shortcut: ["Mod", "Shift", "B"],
        isActive: (e) => e.isActive("blockquote"),
        run: (e) => e.chain().focus().toggleBlockquote().run(),
      },
    ],
  },
];

export const ALL_FORMAT_ACTIONS = FORMAT_GROUPS.flatMap((group) => group.actions);

export function isMacPlatform(platform: string): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform);
}

// Texto que se ve en el tooltip: "Ctrl+B" en Windows, "⌘B" en Mac.
export function shortcutLabel(keys: string[], isMac: boolean): string {
  if (isMac) {
    const symbols: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧" };
    return keys.map((key) => symbols[key] ?? key).join("");
  }
  return keys.map((key) => (key === "Mod" ? "Ctrl" : key)).join("+");
}

// Valor de aria-keyshortcuts (lo leen los lectores de pantalla): "Control+B" o "Meta+B".
export function ariaShortcut(keys: string[], isMac: boolean): string {
  return keys.map((key) => (key === "Mod" ? (isMac ? "Meta" : "Control") : key)).join("+");
}

// Qué botones están activos donde está el cursor. Se calcula en cada cambio del editor.
export function activeFormats(editor: Editor): Record<FormatId, boolean> {
  return Object.fromEntries(
    ALL_FORMAT_ACTIONS.map((action) => [action.id, action.isActive(editor)]),
  ) as Record<FormatId, boolean>;
}
