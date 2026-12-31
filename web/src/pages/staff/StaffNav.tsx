import { NavLink, useNavigate } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/AuthContext";
import { logout } from "@/features/auth/api";
import { Icon, type IconName } from "@/components/icons";
import { Spinner, cx } from "@/components/ui";

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return cx(
    "flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 text-xs font-bold transition duration-200 active:scale-[0.96] sm:min-h-11 sm:flex-none sm:flex-row sm:gap-2 sm:rounded-full sm:px-4 sm:text-sm",
    isActive
      ? "bg-green-800 text-white shadow-sm"
      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
  );
}

const linkProps = (icon: IconName, label: string) => ({
  children: (
    <>
      <Icon name={icon} className="h-5 w-5 shrink-0 sm:h-4.5 sm:w-4.5" />
      {label}
    </>
  ),
});

export function StaffNav() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      // Reset (not invalidate/remove) the mounted `me` query: reset drops
      // the cached user on the same query object observers hold, where
      // invalidation keeps it through the refetch's 401 and removal orphans
      // the observer. Staff pages unmount once `me` is pending again;
      // remaining staff cache is dropped on next login.
      void queryClient.cancelQueries({ queryKey: ["staff"] });
      queryClient.removeQueries({ queryKey: ["staff"], type: "inactive" });
      await queryClient.resetQueries({ queryKey: ["auth", "me"] });
      navigate("/login");
    },
  });

  if (!user) return null;

  const isOfficial = user.role === "OFFICIAL";
  const roleLabel = isOfficial ? "Official" : "Collector";

  return (
    <header className="mb-6">
      {/* Identity + logout row (visible at every size) */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-green-800/10 text-green-900 ring-1 ring-green-800/20">
            <Icon name="user" className="h-5.5 w-5.5" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-bold text-stone-900">
              {roleLabel} workspace
            </span>
            <span className="block text-xs font-medium text-stone-500 sm:text-sm">
              Barangay staff
            </span>
          </span>
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-bold text-stone-700 shadow-sm ring-1 ring-stone-300 transition hover:ring-stone-400 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55"
          disabled={logoutMutation.isPending}
          onClick={() => logoutMutation.mutate()}
        >
          {logoutMutation.isPending ? (
            <Spinner className="h-4 w-4" />
          ) : (
            <Icon name="logout" className="h-4.5 w-4.5" />
          )}
          Logout
        </button>
      </div>

      {logoutMutation.isError ? (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800 ring-1 ring-red-200"
        >
          Could not log out.
        </p>
      ) : null}

      {/*
        One nav element, two presentations: a fixed bottom bar on phones
        (with safe-area padding) and an inline pill bar from sm up.
      */}
      <nav
        aria-label="Staff"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 shadow-[0_-8px_24px_-12px_rgb(28_25_23/0.25)] backdrop-blur-md sm:static sm:border-0 sm:bg-transparent sm:shadow-none sm:backdrop-blur-none"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center gap-1 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:mx-0 sm:w-fit sm:max-w-full sm:justify-start sm:gap-1.5 sm:rounded-full sm:bg-white sm:p-1.5 sm:pb-1.5 sm:shadow-card sm:ring-1 sm:ring-stone-900/5">
          <NavLink to="/staff" end className={navLinkClass} {...linkProps("home", "Today")} />
          {isOfficial ? (
            <>
              <NavLink to="/staff/rules" className={navLinkClass} {...linkProps("sliders", "Rules")} />
              <NavLink to="/staff/reports" className={navLinkClass} {...linkProps("file", "Reports")} />
              <NavLink to="/staff/schedule" className={navLinkClass} {...linkProps("calendar", "Schedule")} />
              <NavLink to="/staff/history" className={navLinkClass} {...linkProps("alert", "History")} />
            </>
          ) : null}
          <NavLink
            to="/staff/notifications"
            className={navLinkClass}
            {...linkProps("bell", "Reminders")}
          />
        </div>
      </nav>
    </header>
  );
}
