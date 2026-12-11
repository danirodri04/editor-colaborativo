"use client";

import { EditorState } from "@codemirror/state";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { basicSetup, EditorView } from "codemirror";
import { useEffect, useEffectEvent, useRef } from "react";
import { yCollab } from "y-codemirror.next";
import * as Y from "yjs";

import {
  type ConnectedUser,
  findFreeColorIfTaken,
  getLocalUser,
  listConnectedUsers,
  readAwarenessEntries,
  withTransparency,
} from "../lib/user";

// Estilos del editor usando las variables de color del tema (cambian solas en modo oscuro).
const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "15px",
    color: "var(--card-foreground)",
    backgroundColor: "var(--card)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
    lineHeight: "1.6",
  },
  ".cm-content": { caretColor: "var(--foreground)", padding: "16px 0" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
  ".cm-gutters": {
    backgroundColor: "var(--card)",
    color: "var(--muted-foreground)",
    border: "none",
  },
  ".cm-activeLine": { backgroundColor: "color-mix(in oklch, var(--muted) 60%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--foreground)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground":
    { backgroundColor: "color-mix(in oklch, var(--primary) 25%, transparent)" },
});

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
        extensions: [basicSetup, editorTheme, EditorView.lineWrapping, yCollab(ytext, awareness)],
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
