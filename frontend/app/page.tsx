import AppHeader from "./components/AppHeader";
import HomeContent from "./components/HomeContent";
import ThemeToggle from "./components/ThemeToggle";
import UserMenu from "./components/UserMenu";

export default function Home() {
  return (
    <>
      <AppHeader>
        <ThemeToggle />
        <UserMenu />
      </AppHeader>
      <HomeContent />
    </>
  );
}
