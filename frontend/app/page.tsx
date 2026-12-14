import AppHeader from "./components/AppHeader";
import NewDocumentButton from "./components/NewDocumentButton";
import ThemeToggle from "./components/ThemeToggle";
import UserMenu from "./components/UserMenu";

export default function Home() {
  return (
    <>
      <AppHeader>
        <ThemeToggle />
        <UserMenu />
      </AppHeader>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
        <span className="rounded-full border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">
          Tiempo real · Guardado automático
        </span>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Escribí en equipo, <span className="text-primary">al mismo tiempo</span>
        </h1>
        <p className="max-w-xl text-muted-foreground">
          Creá un documento, compartí el link y mirá los cambios y los cursores de los demás al
          instante.
        </p>
        <NewDocumentButton />
      </main>
    </>
  );
}
