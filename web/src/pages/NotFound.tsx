import { Link } from "react-router";
import { Icon } from "@/components/icons";
import { Card } from "@/components/ui";

export function NotFoundPage() {
  return (
    <div className="relative mx-auto w-full max-w-md pt-14 sm:pt-20">
      <div
        aria-hidden="true"
        className="bg-dotgrid pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_75%_70%_at_50%_20%,black,transparent)]"
      />
      <Card className="p-6 text-center shadow-lift sm:p-8">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-amber-100 text-amber-800 ring-1 ring-amber-300/60">
          <Icon name="pin" className="h-8 w-8" />
        </span>
        <p aria-hidden="true" className="mt-4 text-5xl font-bold tracking-tight text-stone-300 tabular-nums">
          404
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">
          This page took a wrong turn
        </h1>
        <p className="mt-2 text-sm text-stone-600 sm:text-base">
          Page not found. The link may be old, or the address might have a
          typo.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-green-800 px-5 font-bold text-white shadow-sm transition hover:bg-green-900 active:scale-[0.98] sm:w-auto"
        >
          <Icon name="home" className="h-5 w-5" />
          Go home
        </Link>
      </Card>
    </div>
  );
}
