"use client";

import { useEffect, useRef } from "react";
import { EditorView, basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { yCollab } from "y-codemirror.next";

import { getLocalUser } from "../lib/user";

type EditorProps = {
  documentName: string;
};

export default function Editor({ documentName }: EditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const ydoc = new Y.Doc();
    const provider = new HocuspocusProvider({
      url: "ws://127.0.0.1:1234",
      name: documentName,
      document: ydoc,
    });
    const ytext = ydoc.getText("codemirror");

    // Nombre y color de este navegador: los demás los ven en el cursor (awareness).
    provider.awareness?.setLocalStateField("user", getLocalUser());

    const view = new EditorView({
      state: EditorState.create({
        doc: ytext.toString(),
        extensions: [basicSetup, yCollab(ytext, provider.awareness)],
      }),
      parent: containerRef.current,
    });

    return () => {
      view.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }, [documentName]);

  return <div ref={containerRef} className="h-96 w-full max-w-3xl border bg-white text-black" />;
}