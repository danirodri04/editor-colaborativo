import NewDocumentButton from "./components/NewDocumentButton";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-4xl font-semibold">Editor colaborativo</h1>
      <p className="text-gray-600">
        Creá un documento y compartí el link para editarlo en equipo.
      </p>
      <NewDocumentButton />
    </main>
  );
}
