import { RiQuillPenLine } from "@remixicon/react";
import Link from "next/link";
import type { ReactNode } from "react";

type AppHeaderProps = {
  children?: ReactNode; // lo que va a la derecha (botones, usuarios conectados...)
};

export default function AppHeader({ children }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <RiQuillPenLine className="size-5 text-primary" />
          <span className="hidden sm:inline">Editor colaborativo</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">{children}</div>
      </div>
    </header>
  );
}
