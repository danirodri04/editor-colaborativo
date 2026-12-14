// Pruebas del título para "Mis documentos" (paso 7.4). Se corren con `npm test` (node:test).
import assert from "node:assert/strict";
import { test } from "node:test";
import * as Y from "yjs";

import { TIPTAP_FIELD } from "../convert.js";
import { documentTitle, MAX_TITLE_LENGTH } from "../title.js";

// Arma un documento con la misma forma que guarda Tiptap: bloques con texto adentro.
function docWith(...blocks) {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment(TIPTAP_FIELD);
  fragment.insert(0, blocks.map(toXml));
  return doc;
}

function toXml(block) {
  const element = new Y.XmlElement(block.type);
  if (block.text !== undefined) {
    const text = new Y.XmlText();
    element.insert(0, [text]);
    // Pedazos con formato distinto, como "Hola **mundo**". La posición se lleva a mano: antes
    // de entrar al documento, text.length todavía vale 0.
    let position = 0;
    for (const [index, part] of (Array.isArray(block.text) ? block.text : [block.text]).entries()) {
      text.insert(position, part, index % 2 === 1 ? { bold: true } : {});
      position += part.length;
    }
  }
  if (block.children) element.insert(0, block.children.map(toXml));
  return element;
}

test("el título es la primera línea con texto", () => {
  const doc = docWith(
    { type: "paragraph" },
    { type: "heading", text: "  Presupuesto   2027 " },
    { type: "paragraph", text: "detalle" },
  );
  assert.equal(documentTitle(doc), "Presupuesto 2027");
});

test("el formato no aparece en el título", () => {
  const doc = docWith({ type: "paragraph", text: ["Hola ", "mundo", "!"] });
  assert.equal(documentTitle(doc), "Hola mundo!");
});

test("una lista al principio usa el texto de sus ítems", () => {
  const item = (text) => ({ type: "listItem", children: [{ type: "paragraph", text }] });
  const doc = docWith({ type: "bulletList", children: [item("uno"), item("dos")] });
  assert.equal(documentTitle(doc), "uno dos");
});

test("un documento vacío no tiene título", () => {
  assert.equal(documentTitle(new Y.Doc()), "");
  assert.equal(documentTitle(docWith({ type: "paragraph" }, { type: "paragraph", text: " " })), "");
});

test("los títulos largos se recortan sin romper emojis", () => {
  const long = "🙂".repeat(MAX_TITLE_LENGTH + 10);
  const title = documentTitle(docWith({ type: "paragraph", text: long }));
  assert.equal(Array.from(title).length, MAX_TITLE_LENGTH);
  assert.ok(title.endsWith("…"));
  assert.ok(!title.includes("�"));
});
