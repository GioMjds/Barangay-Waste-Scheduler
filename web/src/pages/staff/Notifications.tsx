import { useEffect, useState } from "react";
import {
  getExistingSubscription,
  isIos,
  isPushSupported,
  isStandalone,
  subscribePushReminders,
} from "@/features/push/api";
import { StaffNav } from "./StaffNav";
import { Icon, type IconName } from "@/components/icons";
import { Button, Card, Skeleton, cx } from "@/components/ui";

type State =
  | "checking"
  | "unsupported"
  | "idle"
  | "subscribing"
  | "subscribed"
  | "error";

function TimingCard({
  icon,
  time,
  title,
  text,
  tileClass,
}: {
  icon: IconName;
  time: string;
  title: string;
  text: string;
  tileClass: string;
}) {
  return (
    <Card className="flex gap-3.5 p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift sm:p-5">
      <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-2xl", tileClass)}>
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <span>
        <span className="block text-xs font-bold tracking-wide text-stone-500 uppercase">
          {time}
        </span>
        <span className="block font-bold">{title}</span>
        <span className="mt-0.5 block text-sm text-stone-600">{text}</span>
      </span>
    </Card>
  );
}

export function NotificationsPage() {
  const [state, setState] = useState<State>("checking");
  const [message, setMessage] = useState("");

  const iosNeedsInstall = isIos() && !isStandalone();
  const insecure = !window.isSecureContext;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isPushSupported()) {
        if (!cancelled) setState("unsupported");
        return;
      }
      const existing = await getExistingSubscription();
      if (!cancelled) setState(existing ? "subscribed" : "idle");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setState("subscribing");
    setMessage("");
    try {
      await subscribePushReminders();
      setState("subscribed");
    } catch (error) {
      setState("error");
      setMessage(
        error instanceof Error ? error.message : "Could not enable reminders.",
      );
    }
  }

  const busy =
    state === "checking" ||
    state === "unsupported" ||
    state === "subscribing" ||
    state === "subscribed" ||
    insecure;

  return (
    <div className="pb-24 sm:pb-0">
      <StaffNav />

      <div className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight">Reminders</h1>
        <p className="mt-1.5 max-w-xl text-stone-600">
          Push reminders are per device and browser — enable them on each
          phone you use.
        </p>
      </div>

      <div className="mt-5 grid max-w-3xl gap-3 sm:grid-cols-2">
        <TimingCard
          icon="bell"
          time="18:00 · Day before"
          title="Pickup reminder"
          text="The primary official is reminded about tomorrow's pickups."
          tileClass="bg-green-800 text-white"
        />
        <TimingCard
          icon="alert"
          time="Window end + 2 hours"
          title="Unconfirmed alert"
          text="If a pickup is still unconfirmed 2 hours after its window ends, the backup official is alerted."
          tileClass="bg-amber-500 text-white"
        />
      </div>

      <Card className="mt-5 max-w-3xl p-5 shadow-lift sm:p-6">
        {iosNeedsInstall ? (
          <div className="mb-4 flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-amber-950 ring-1 ring-amber-200">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-amber-500 text-white">
              <Icon name="share" className="h-5 w-5" />
            </span>
            <div>
              <p className="font-bold">Install the app first on iPhone</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-amber-900/90">
                <li>Tap Share, then “Add to Home Screen”.</li>
                <li>Open the app from your Home Screen.</li>
                <li>Come back here to enable reminders.</li>
              </ol>
              <p className="mt-1 text-sm text-amber-900/80">
                On iPhone, push only works after the app is installed (iOS
                16.4 or later).
              </p>
            </div>
          </div>
        ) : null}

        {insecure ? (
          <p
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200 sm:text-base"
          >
            <Icon name="lock" className="mt-0.5 h-5 w-5 shrink-0" />
            This page is not on HTTPS, so push cannot be enabled. Open the
            site over HTTPS (localhost also counts as secure).
          </p>
        ) : null}

        {state === "checking" ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <span className="text-sm text-stone-500">Checking…</span>
            <Skeleton className="h-12 w-full sm:w-56" />
          </div>
        ) : null}

        {state === "unsupported" ? (
          <p
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl bg-red-50 p-4 text-sm text-red-900 ring-1 ring-red-200 sm:text-base"
          >
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            This browser does not support push reminders. On iPhone you need
            iOS 16.4 or later and the installed app (see above).
          </p>
        ) : null}

        {state === "subscribed" ? (
          <div
            role="status"
            className="animate-pop flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white">
              <Icon name="check" className="h-6 w-6" />
            </span>
            <div>
              <p className="font-bold text-emerald-950">
                Reminders enabled on this device.
              </p>
              <p className="text-sm text-emerald-900/80">
                You&apos;ll get the 18:00 day-before reminder and unconfirmed
                alerts here. The in-app Today list always shows anything
                overdue, even if a push doesn&apos;t arrive.
              </p>
            </div>
          </div>
        ) : null}

        {state === "error" ? (
          <p
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-2xl bg-red-50 p-4 text-sm text-red-900 ring-1 ring-red-200 sm:text-base"
          >
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            {message}
          </p>
        ) : null}

        {state !== "subscribed" ? (
          <Button
            loading={state === "subscribing"}
            disabled={busy}
            onClick={() => void enable()}
            className="w-full sm:w-auto"
          >
            <Icon name="bell" className="h-5 w-5" />
            {state === "subscribing" ? "Enabling…" : "Enable reminders"}
          </Button>
        ) : null}

        <p className="mt-4 flex items-start gap-2 text-sm text-stone-500">
          <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
          Reminders are sent once per pickup. If a push doesn&apos;t arrive,
          the Today page lists unconfirmed pickups first as the fallback.
        </p>
      </Card>
    </div>
  );
}
