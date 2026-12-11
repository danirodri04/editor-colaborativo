"use client";

import type { JSONContent } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

// Vista previa de una versión: un editor Tiptap de solo lectura, sin colaboración.
// Se dibuja con el mismo esquema que el editor real, así se ve igual.
export default function VersionPreview({ content }: { content: JSONContent }) {
  const editor = useEditor(
    {
      immediatelyRender: false,
      editable: false,
      extensions: [StarterKit.configure({ heading: { levels: [1, 2] } })],
      content,
      editorProps: {
        attributes: {
          class: "document-content document-preview",
          "aria-label": "Vista previa de la versión",
          "aria-readonly": "true",
        },
      },
    },
    [content],
  );
  return <EditorContent editor={editor} />;
}
