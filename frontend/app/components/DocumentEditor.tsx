"use client";

import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

import { isHexColor, readableTextColor, withTransparency } from "../lib/user";
import type { CollaborationSession } from "./Editor";
import EditorToolbar from "./EditorToolbar";
import HistoryPanel from "./HistoryPanel";

const CONTENT_ID = "document-content";
const FALLBACK_COLOR = "#6b7280"; // gris, por si otro cliente manda un color inválido

// Cursor de otra persona: una línea de su color y una etiqueta con su nombre.
// Los datos vienen de otros navegadores: el color se valida y el nombre va como texto
// (textContent), nunca como HTML.
function renderCaret(user: Record<string, unknown>): HTMLElement {
  const color = isHexColor(user.color) ? user.color : FALLBACK_COLOR;
  const name = typeof user.name === "string" ? user.name.slice(0, 40) : "Anónimo";

  const caret = document.createElement("span");
  caret.classList.add("collaboration-carets__caret");
  caret.style.borderColor = color;

  const label = document.createElement("div");
  label.classList.add("collaboration-carets__label");
  label.style.backgroundColor = color;
  label.style.color = readableTextColor(color); // negro o blanco, el que se lea mejor
  label.textContent = name;

  caret.append(label);
  return caret;
}

// Selección de otra persona: su color con transparencia.
function renderSelection(user: Record<string, unknown>) {
  const color = isHexColor(user.color) ? user.color : FALLBACK_COLOR;
  return {
    nodeName: "span",
    class: "collaboration-carets__selection",
    style: `background-color: ${withTransparency(color)}`,
  };
}

type DocumentEditorProps = {
  session: CollaborationSession;
};

// El editor de texto enriquecido (Tiptap), conectado al documento compartido.
export default function DocumentEditor({ session }: DocumentEditorProps) {
  const { documentName, ydoc, provider, getUser } = session;

  const editor = useEditor(
    {
      // En el servidor no hay documento todavía: se dibuja recién en el navegador
      // (evita errores de hidratación, según la doc de Tiptap para Next.js).
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({
          // El deshacer lo pone Collaboration (Yjs): cada uno deshace solo sus cambios.
          undoRedo: false,
          heading: { levels: [1, 2] },
        }),
        Placeholder.configure({ placeholder: "Empezá a escribir…" }),
        // Usa el campo "default" del Y.Doc: el mismo que llena la conversión de documentos.
        Collaboration.configure({ document: ydoc }),
        CollaborationCaret.configure({
          provider,
          user: getUser(),
          render: renderCaret,
          selectionRender: renderSelection,
        }),
      ],
      // CollaborationCaret escribe su `user` en awareness al montarse. Si el nombre o el color
      // cambiaron mientras tanto, se vuelve a poner la identidad actual.
      onCreate: ({ editor }) => {
        editor.commands.updateUser(getUser());
      },
      editorProps: {
        attributes: {
          id: CONTENT_ID,
          class: "document-content",
          "aria-label": "Contenido del documento",
        },
      },
    },
    [ydoc, provider],
  );

  return (
    <div className="flex h-full flex-col">
      {editor && (
        <div className="flex shrink-0 items-center border-b">
          <EditorToolbar editor={editor} controls={CONTENT_ID} />
          <HistoryPanel documentName={documentName} provider={provider} editor={editor} />
        </div>
      )}
      <EditorContent editor={editor} className="min-h-0 flex-1 overflow-y-auto" />
    </div>
  );
}
