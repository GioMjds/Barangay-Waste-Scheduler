import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { login } from "@/features/auth/api";
import { useAuth } from "@/features/auth/AuthContext";
import { ApiError } from "@/shared/lib/api-client";
import { Icon } from "@/components/icons";
import { Button, Card, Field, Skeleton, controlClass, cx } from "@/components/ui";

export function LoginPage() {
  const { user, isPending } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const loginMutation = useMutation({
    mutationFn: () => login(email, password),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ["staff"] });
      try {
        await queryClient.invalidateQueries(
          { queryKey: ["auth", "me"] },
          { throwOnError: true },
        );
      } catch {
        return;
      }
      const from = (location.state as { from?: unknown } | null)?.from;
      navigate(typeof from === "string" && from.startsWith("/staff") ? from : "/staff");
    },
  });

  if (!isPending && user) return <Navigate to="/staff" replace />;

  return (
    <div className="relative mx-auto w-full max-w-md pt-10 sm:pt-14">
      <div
        aria-hidden="true"
        className="bg-dotgrid pointer-events-none absolute inset-0 -z-10 mask-[radial-gradient(ellipse_75%_70%_at_50%_20%,black,transparent)]"
      />

      {isPending ? (
        <Card className="p-6 sm:p-8" aria-busy="true">
          <span className="sr-only">Loading…</span>
          <div className="flex flex-col items-center gap-3">
            <Skeleton className="h-14 w-14 rounded-2xl" />
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
          <div className="mt-6 flex flex-col gap-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </Card>
      ) : (
        <Card className="p-6 shadow-lift sm:p-8">
          <div className="text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-green-800 text-white shadow-card">
              <Icon name="truck" className="h-7 w-7" />
            </span>
            <h1 className="mt-4 text-2xl font-bold tracking-tight">Staff sign in</h1>
            <p className="mt-1 text-sm text-stone-600 sm:text-base">
              For barangay officials and collectors managing pickup schedules.
            </p>
          </div>

          <form
            className="mt-6 flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              loginMutation.mutate();
            }}
          >
            <Field label="Email" htmlFor="email">
              <span className="relative block">
                <Icon
                  name="mail"
                  className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-stone-400"
                />
                <input
                  id="email"
                  type="email"
                  autoComplete="username"
                  className={cx(controlClass, "pl-11")}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </span>
            </Field>

            <Field label="Password" htmlFor="password">
              <span className="relative block">
                <Icon
                  name="lock"
                  className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-stone-400"
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className={cx(controlClass, "pr-13 pl-11")}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute top-1/2 right-1 grid h-11 w-11 -translate-y-1/2 cursor-pointer place-items-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-800 active:scale-95"
                >
                  <Icon name={showPassword ? "eyeOff" : "eye"} className="h-5 w-5" />
                </button>
              </span>
            </Field>

            {loginMutation.isError ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-3 text-sm font-medium text-red-800 ring-1 ring-red-200"
              >
                <Icon name="alert" className="mt-0.5 h-4.5 w-4.5 shrink-0" />
                {loginMutation.error instanceof ApiError &&
                loginMutation.error.status === 401
                  ? "Invalid email or password."
                  : "Could not sign in. Please try again."}
              </p>
            ) : null}

            <Button
              type="submit"
              loading={loginMutation.isPending}
              className="w-full"
            >
              {loginMutation.isPending ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 rounded-2xl bg-stone-50 px-4 py-3 text-center text-sm text-stone-600 ring-1 ring-stone-200/70">
            Resident looking for a schedule?{" "}
            <Link to="/" className="font-bold text-green-900 underline decoration-amber-400 decoration-2 underline-offset-2">
              Find your street
            </Link>{" "}
            — no account needed.
          </p>
        </Card>
      )}
    </div>
  );
}
