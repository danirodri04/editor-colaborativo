// Título de un documento para la lista "Mis documentos" (paso 7.4): la primera línea con texto.
//
// Tiptap guarda el contenido como un árbol (Y.XmlFragment "default"): bloques (párrafos,
// títulos, listas...) con texto adentro. Se recorre el árbol y se junta solo el texto, sin
// formato (negrita, cursiva, etc.).
import * as Y from "yjs";

import { TIPTAP_FIELD } from "./convert.js";

export const MAX_TITLE_LENGTH = 80;

// Texto plano de un nodo y todo lo que tiene adentro.
function plainText(node) {
  if (node instanceof Y.XmlText) {
    // toDelta() da los pedazos de texto con su formato; nos quedamos con el texto.
    return node
      .toDelta()
      .map((part) => (typeof part.insert === "string" ? part.insert : ""))
      .join("");
  }
  if (node instanceof Y.XmlElement) {
    // Cada bloque hijo (por ejemplo, ítems de una lista) separado por un espacio.
    return node
      .toArray()
      .map(plainText)
      .filter((text) => text.trim() !== "")
      .join(" ");
  }
  return "";
}

// Devuelve el título ("" si el documento no tiene texto), sin espacios repetidos y recortado.
export function documentTitle(doc) {
  for (const block of doc.getXmlFragment(TIPTAP_FIELD).toArray()) {
    const text = plainText(block).replace(/\s+/g, " ").trim();
    if (text) {
      // Array.from cuenta caracteres (no mitades de emoji), así el corte no rompe ninguno.
      const chars = Array.from(text);
      return chars.length > MAX_TITLE_LENGTH
        ? `${chars.slice(0, MAX_TITLE_LENGTH - 1).join("")}…`
        : text;
    }
  }
  return "";
}
