// Pruebas de la conversión de documentos (paso 5.8.1). Se corren con `npm test` (node:test).
import assert from "node:assert/strict";
import { test } from "node:test";
import * as Y from "yjs";

import {
  convertDocument,
  LEGACY_TEXT_FIELD,
  lineToBlock,
  needsConversion,
  TIPTAP_FIELD,
} from "../convert.js";

function legacyDoc(text) {
  const doc = new Y.Doc();
  doc.getText(LEGACY_TEXT_FIELD).insert(0, text);
  return doc;
}

function blocksOf(doc) {
  return doc
    .getXmlFragment(TIPTAP_FIELD)
    .toArray()
    .map((el) => ({
      type: el.nodeName,
      level: el.getAttribute("level"),
      text: el.toArray().map((t) => t.toString()).join(""),
    }));
}

test("cada línea pasa a ser un bloque; # y ## pasan a títulos", () => {
  assert.deepEqual(lineToBlock("# Hola"), { type: "heading", level: 1, text: "Hola" });
  assert.deepEqual(lineToBlock("## Sub"), { type: "heading", level: 2, text: "Sub" });
  assert.deepEqual(lineToBlock("### Tres"), { type: "paragraph", text: "### Tres" });
  assert.deepEqual(lineToBlock("#sin espacio"), { type: "paragraph", text: "#sin espacio" });
  assert.deepEqual(lineToBlock(""), { type: "paragraph", text: "" });
});

test("convierte un documento de CodeMirror sin perder texto", () => {
  const original = "# Título\nPrimer párrafo con **negrita**\n\n## Subtítulo\r\nÚltima línea";
  const doc = legacyDoc(original);
  assert.equal(convertDocument(doc), 5);
  assert.deepEqual(blocksOf(doc), [
    { type: "heading", level: 1, text: "Título" },
    { type: "paragraph", level: undefined, text: "Primer párrafo con **negrita**" },
    { type: "paragraph", level: undefined, text: "" },
    { type: "heading", level: 2, text: "Subtítulo" },
    { type: "paragraph", level: undefined, text: "Última línea" },
  ]);
  // El texto viejo sigue intacto (la conversión no borra nada).
  assert.equal(doc.getText(LEGACY_TEXT_FIELD).toString(), original);
});

test("es idempotente: correrla dos veces no duplica nada", () => {
  const doc = legacyDoc("a\nb");
  assert.equal(convertDocument(doc), 2);
  assert.equal(needsConversion(doc), false);
  assert.equal(convertDocument(doc), 0);
  assert.equal(doc.getXmlFragment(TIPTAP_FIELD).length, 2);
});

test("no toca documentos vacíos ni documentos que ya son de Tiptap", () => {
  const empty = new Y.Doc();
  assert.equal(convertDocument(empty), 0);

  const tiptap = legacyDoc("texto viejo");
  tiptap.getXmlFragment(TIPTAP_FIELD).insert(0, [new Y.XmlElement("paragraph")]);
  assert.equal(convertDocument(tiptap), 0);
});

test("sobrevive a guardar y volver a cargar (bytes de Yjs, como en la base)", () => {
  const doc = legacyDoc("# Hola\nmundo");
  convertDocument(doc);
  const reloaded = new Y.Doc();
  Y.applyUpdate(reloaded, Y.encodeStateAsUpdate(doc));
  assert.deepEqual(blocksOf(reloaded), blocksOf(doc));
  assert.equal(reloaded.getText(LEGACY_TEXT_FIELD).toString(), "# Hola\nmundo");
});
