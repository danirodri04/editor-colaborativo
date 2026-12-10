"use client";

import { useEffect, useRef } from "react";
import { EditorView, basicSetup } from "codemirror";

export default function Editor() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const view = new EditorView({
        doc: "Escribí acá...",
        extensions: [basicSetup],
        parent: containerRef.current,
    });

    return () => view.destroy();
  }, []);

  return <div ref={containerRef} className="h-96 w-full max-w-3xl border bg-white text-black" />;
}