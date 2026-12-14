import AdminPanel from "../components/AdminPanel";
import AppHeader from "../components/AppHeader";
import ThemeToggle from "../components/ThemeToggle";
import UserMenu from "../components/UserMenu";

export const metadata = { title: "Usuarios · Editor colaborativo" };

// Administración de usuarios de la empresa (paso 7.3). Página estática: el panel pide los datos
// en el navegador, y la API decide si quien pregunta es administrador.
export default function AdminPage() {
  return (
    <>
      <AppHeader>
        <ThemeToggle />
        <UserMenu />
      </AppHeader>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-10">
        <AdminPanel />
      </main>
    </>
  );
}
