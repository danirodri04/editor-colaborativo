// Conversión de documentos de CodeMirror a Tiptap (paso 5.8).
//
// CodeMirror guardaba el contenido como texto plano en un Y.Text llamado "codemirror".
// Tiptap lo guarda como un árbol (Y.XmlFragment "default"): párrafos y títulos, cada uno con su
// texto adentro, igual que ProseMirror.
//
// La conversión NO borra nada: agrega el árbol y deja el texto viejo intacto dentro del mismo
// documento. Si algo saliera mal, el original sigue ahí.
import * as Y from "yjs";

export const LEGACY_TEXT_FIELD = "codemirror";
export const TIPTAP_FIELD = "default";

// "# Título" → título 1, "## Título" → título 2. El resto (incluido "###") queda como párrafo
// con el texto tal cual, para no perder nada.
export function lineToBlock(line) {
  const heading = /^(#{1,2}) (.*)$/.exec(line);
  if (heading) return { type: "heading", level: heading[1].length, text: heading[2] };
  return { type: "paragraph", text: line };
}

export function needsConversion(doc) {
  return (
    doc.getText(LEGACY_TEXT_FIELD).length > 0 && doc.getXmlFragment(TIPTAP_FIELD).length === 0
  );
}

function blockToXml(block) {
  const element = new Y.XmlElement(block.type);
  if (block.type === "heading") element.setAttribute("level", block.level);
  if (block.text) element.insert(0, [new Y.XmlText(block.text)]);
  return element;
}

// Devuelve cuántos bloques creó (0 si no hacía falta convertir).
export function convertDocument(doc) {
  if (!needsConversion(doc)) return 0;
  const blocks = doc.getText(LEGACY_TEXT_FIELD).toString().split(/\r?\n/).map(lineToBlock);
  // transact: todo el cambio viaja como una sola actualización.
  doc.transact(() => {
    doc.getXmlFragment(TIPTAP_FIELD).insert(0, blocks.map(blockToXml));
  });
  return blocks.length;
}
