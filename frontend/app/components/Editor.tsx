"use client";

import { defaultKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightSpecialChars,
  keymap,
  placeholder,
} from "@codemirror/view";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { tags } from "@lezer/highlight";
import { useEffect, useEffectEvent, useRef } from "react";
import { yCollab, yUndoManagerKeymap } from "y-codemirror.next";
import * as Y from "yjs";

import {
  type ConnectedUser,
  findFreeColorIfTaken,
  getLocalUser,
  listConnectedUsers,
  readAwarenessEntries,
  withTransparency,
} from "../lib/user";

// Diseño de hoja: columna centrada, fuente proporcional y colores del tema
// (las variables CSS cambian solas en modo oscuro).
const documentTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "16px",
    color: "var(--card-foreground)",
    backgroundColor: "var(--card)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
    lineHeight: "1.7",
  },
  // Ancho máximo de ~70 caracteres por línea (cómodo para leer), centrado con margin auto.
  ".cm-content": {
    maxWidth: "70ch",
    margin: "0 auto",
    padding: "48px 24px",
    caretColor: "var(--foreground)",
  },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
  ".cm-placeholder": { color: "var(--muted-foreground)", fontStyle: "italic" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground":
    { backgroundColor: "color-mix(in oklch, var(--primary) 25%, transparent)" },
});

// Cómo se ve cada parte del Markdown. Las marcas (#, **, >, -) se ven en gris suave
// para que se note el texto y no la sintaxis.
const documentHighlightStyle = HighlightStyle.define([
  { tag: tags.heading1, fontSize: "1.75em", fontWeight: "700" },
  { tag: tags.heading2, fontSize: "1.4em", fontWeight: "700" },
  { tag: tags.heading3, fontSize: "1.2em", fontWeight: "600" },
  { tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: "600" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.link, textDecoration: "underline" },
  { tag: [tags.url, tags.processingInstruction], color: "var(--muted-foreground)" },
  { tag: tags.quote, fontStyle: "italic", color: "var(--muted-foreground)" },
  { tag: tags.monospace, fontFamily: "var(--font-geist-mono), monospace", fontSize: "0.9em" },
]);

type EditorProps = {
  documentName: string;
  onUsersChange?: (users: ConnectedUser[]) => void;
};

export default function Editor({ documentName, onUsersChange }: EditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // useEffectEvent: permite llamar a la versión más nueva de onUsersChange desde el efecto
  // sin que el efecto se vuelva a ejecutar (y reconecte) cada vez que cambia esa función.
  const reportUsers = useEffectEvent((users: ConnectedUser[]) => onUsersChange?.(users));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ydoc = new Y.Doc();
    const provider = new HocuspocusProvider({
      url: "ws://127.0.0.1:1234",
      name: documentName,
      document: ydoc,
    });
    const ytext = ydoc.getText("codemirror");
    const awareness = provider.awareness;
    const me = getLocalUser();

    // Se ejecuta cada vez que alguien entra, sale o cambia su nombre/color.
    function handleAwarenessChange() {
      if (!awareness) return;
      const entries = readAwarenessEntries(awareness.getStates());

      const freeColor = findFreeColorIfTaken(entries, awareness.clientID);
      if (freeColor) {
        // Mi color ya lo usa otra persona: tomo uno libre (solo para esta sesión).
        // Esto vuelve a disparar el evento, y ahí se actualiza la lista.
        awareness.setLocalStateField("user", {
          ...me,
          color: freeColor,
          colorLight: withTransparency(freeColor),
        });
        return;
      }

      reportUsers(listConnectedUsers(entries, awareness.clientID));
    }

    if (awareness) {
      // Nombre y color de este navegador: los demás los ven en el cursor y en la barra.
      awareness.setLocalStateField("user", me);
      awareness.on("change", handleAwarenessChange);
      handleAwarenessChange();
    }

    const view = new EditorView({
      state: EditorState.create({
        doc: ytext.toString(),
        extensions: [
          // Ctrl+Z / Ctrl+Y usan el deshacer de Yjs, que solo deshace MIS cambios.
          // (El historial propio de CodeMirror también deshacía lo que escribían los demás.)
          keymap.of([...yUndoManagerKeymap, ...defaultKeymap]),
          highlightSpecialChars(),
          drawSelection(),
          // GFM: el Markdown de GitHub (suma tablas y ~~tachado~~). Enter continúa las listas.
          markdown({ base: markdownLanguage }),
          syntaxHighlighting(documentHighlightStyle),
          placeholder("Empezá a escribir…"),
          documentTheme,
          EditorView.lineWrapping,
          yCollab(ytext, awareness),
        ],
      }),
      parent: container,
    });

    return () => {
      awareness?.off("change", handleAwarenessChange);
      view.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }, [documentName]);

  return <div ref={containerRef} className="h-full w-full" />;
}
