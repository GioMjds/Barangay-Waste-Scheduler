import { Link, Outlet, useLocation } from "react-router";
import { AuthProvider, useAuth } from "@/features/auth/AuthContext";
import { Icon } from "@/components/icons";

function BrandMark() {
  return (
    <Link to="/" className="group flex min-h-11 items-center gap-3 rounded-2xl">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-green-800 text-white shadow-card transition duration-200 group-hover:bg-green-900 group-active:scale-95">
        <Icon name="truck" className="h-6 w-6" />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-[15px] font-bold tracking-tight text-stone-900 sm:text-lg">
          Barangay Waste Scheduler
        </span>
        <span className="hidden text-xs font-medium text-stone-500 sm:block">
          Waste pickup schedules for every street
        </span>
      </span>
    </Link>
  );
}

function Shell() {
  const location = useLocation();
  const { user } = useAuth();
  const onLogin = location.pathname === "/login";

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-green-800 focus:px-4 focus:py-2 focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-stone-900/5 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <BrandMark />
          <nav aria-label="Quick actions" className="ml-auto">
            {user ? (
              <Link
                to="/staff"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-green-800 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-green-900 active:scale-[0.97]"
              >
                <Icon name="home" className="h-4 w-4" />
                <span className="hidden sm:inline">Staff workspace</span>
                <span className="sm:hidden">Staff</span>
              </Link>
            ) : onLogin ? null : (
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-3.5 text-sm font-bold whitespace-nowrap text-green-900 shadow-sm ring-1 ring-stone-300 transition hover:ring-green-700 active:scale-[0.97] sm:px-4"
              >
                <Icon name="user" className="h-4 w-4" />
                Staff sign in
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6"
      >
        <div key={location.pathname} className="animate-rise">
          <Outlet />
        </div>
      </main>

      <footer className="bg-green-950 text-green-100">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-8 sm:px-6">
          <p className="flex items-center gap-2 font-bold">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10">
              <Icon name="truck" className="h-4.5 w-4.5" />
            </span>
            Barangay Waste Scheduler
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-green-200/90">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="clock" className="h-4 w-4" />
              All schedule times are Philippine Time (Asia/Manila)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="check" className="h-4 w-4" />
              Residents need no account to check a schedule
            </span>
          </p>
          <p className="text-xs text-green-200/70">
            Street names and locations:{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="underline decoration-green-300/50 underline-offset-2 hover:text-white"
            >
              © OpenStreetMap contributors
            </a>{" "}
            (ODbL)
          </p>
        </div>
      </footer>
    </div>
  );
}

export function RootLayout() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
