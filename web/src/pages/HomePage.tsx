import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { barangaysQuery, streetsQuery } from '@/features/public/api';
import { Icon } from '@/components/icons';
import {
  Badge,
  Card,
  ErrorState,
  Field,
  Select,
  Skeleton,
  cx,
} from '@/components/ui';
import {
  WASTE_TYPES_ORDER,
  formatDate,
  todayInManila,
  wasteMeta,
} from '@/shared/lib/format';

const STEPS = [
  {
    icon: 'pin' as const,
    title: 'Find your street',
    text: 'Pick your barangay, then your street or purok.',
  },
  {
    icon: 'clock' as const,
    title: 'Check the window',
    text: 'See the date and time window for the next collections.',
  },
  {
    icon: 'flag' as const,
    title: 'Report a miss',
    text: 'If a truck passes without collecting, send a report from the street page.',
  },
];

function Stepper({ barangayId }: { barangayId: number }) {
  const steps = [
    { label: 'Barangay', done: barangayId > 0, current: barangayId === 0 },
    { label: 'Street', done: false, current: barangayId > 0 },
  ];
  return (
    <ol
      className="flex items-center gap-2"
      aria-label="Schedule finder progress"
    >
      {steps.map((step, index) => (
        <li key={step.label} className="flex items-center gap-2">
          {index > 0 ? (
            <span
              aria-hidden="true"
              className={cx(
                'h-0.5 w-8 rounded-full transition-colors duration-300 sm:w-12',
                step.current || step.done ? 'bg-green-700' : 'bg-stone-200',
              )}
            />
          ) : null}
          <span
            className={cx(
              'flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-bold transition-colors duration-300',
              step.done && 'bg-green-800 text-white',
              step.current &&
                'bg-green-800/10 text-green-950 ring-1 ring-green-800/30',
              !step.done && !step.current && 'bg-stone-100 text-stone-500',
            )}
            aria-current={step.current ? 'step' : undefined}
          >
            <span
              className={cx(
                'grid h-6 w-6 place-items-center rounded-full text-xs',
                step.done ? 'bg-white/20' : 'bg-white shadow-sm',
              )}
            >
              {step.done ? (
                <Icon name="check" className="h-4 w-4" />
              ) : (
                index + 1
              )}
            </span>
            {step.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const [barangayId, setBarangayId] = useState(0);

  const barangays = useQuery(barangaysQuery);
  const streets = useQuery(streetsQuery(barangayId));

  const selectedBarangay = barangays.data?.find((b) => b.id === barangayId);
  const streetList = streets.data ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Hero */}
      <section className="relative pt-10 pb-2 text-center sm:pt-14">
        <div
          aria-hidden="true"
          className="bg-dotgrid pointer-events-none absolute inset-0 -z-10 mask-[radial-gradient(ellipse_70%_80%_at_50%_30%,black,transparent)]"
        />
        <p className="animate-pop inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-green-950 shadow-card ring-1 ring-stone-900/5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-600" />
          </span>
          Today in Manila · {formatDate(todayInManila())}
        </p>
        <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance text-stone-900 sm:text-5xl">
          Know your next{' '}
          <span className="text-green-800 underline decoration-amber-400 decoration-[0.18em] underline-offset-8">
            waste pickup
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base text-pretty text-stone-600 sm:text-lg">
          Choose your barangay and street to see upcoming collection dates and
          time windows — no account needed, always in Philippine time.
        </p>
      </section>

      {/* Finder */}
      <Card className="mt-8 p-5 shadow-lift sm:p-7">
        <Stepper barangayId={barangayId} />

        <div className="mt-6 flex flex-col gap-5">
          <Field
            label="Barangay"
            htmlFor="barangay"
            hint={
              <>
                <span aria-live="polite">
                  {barangays.isPending
                    ? 'Loading barangays…'
                    : barangays.isError
                      ? "We couldn't load the barangays."
                      : selectedBarangay
                        ? `${streetList.length > 0 ? `${streetList.length} streets available below.` : 'Now choose your street.'}`
                        : 'The city or barangay your street belongs to.'}
                </span>
                {selectedBarangay?.isDemo ? (
                  <Badge
                    tone="amber"
                    icon="tag"
                    className="animate-pop mt-1.5 ml-2 align-middle"
                  >
                    Demo data
                  </Badge>
                ) : null}
              </>
            }
          >
            {barangays.isPending ? (
              <Skeleton className="h-12 w-full" />
            ) : (
              <Select
                id="barangay"
                value={barangayId}
                onChange={(event) => setBarangayId(Number(event.target.value))}
              >
                <option value={0}>Choose a barangay</option>
                {barangays.data?.map((barangay) => (
                  <option key={barangay.id} value={barangay.id}>
                    {barangay.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          {barangays.isError ? (
            <ErrorState
              compact
              message="Could not load barangays. Check your connection and try again."
              onRetry={() => void barangays.refetch()}
            />
          ) : null}

          <Field
            label="Street"
            htmlFor="street"
            hint={
              barangayId === 0
                ? 'Choose a barangay first.'
                : streets.isPending
                  ? 'Loading streets…'
                  : streets.isError
                    ? "We couldn't load the streets for this barangay."
                    : streetList.length === 0
                      ? 'No streets listed yet for this barangay.'
                      : `${streetList.length} ${streetList.length === 1 ? 'street' : 'streets'} found.`
            }
          >
            {barangayId > 0 && streets.isPending ? (
              <Skeleton className="h-12 w-full" />
            ) : (
              <Select
                id="street"
                disabled={barangayId === 0 || streets.isPending}
                onChange={(event) => {
                  const streetId = Number(event.target.value);
                  if (streetId > 0) navigate(`/streets/${streetId}`);
                }}
                defaultValue={0}
              >
                <option value={0}>Choose a street</option>
                {streetList.map((street) => (
                  <option key={street.id} value={street.id}>
                    {street.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          {streets.isError ? (
            <ErrorState
              compact
              message="Could not load streets. Check your connection and try again."
              onRetry={() => void streets.refetch()}
            />
          ) : null}
        </div>

        <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-stone-100 pt-4 text-sm text-stone-500">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="check" className="h-4 w-4 text-green-700" />
            Free for residents
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Icon name="lock" className="h-4 w-4 text-green-700" />
            No sign-up, no personal data
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Icon name="clock" className="h-4 w-4 text-green-700" />
            Philippine Time
          </span>
        </p>
      </Card>

      {/* How it works */}
      <section aria-labelledby="how-heading" className="mt-12">
        <h2
          id="how-heading"
          className="text-xl font-bold tracking-tight sm:text-2xl"
        >
          How it works
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <Card
              key={step.title}
              className="group p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-green-800/10 text-green-900 transition group-hover:bg-green-800 group-hover:text-white">
                <Icon name={step.icon} className="h-5.5 w-5.5" />
              </span>
              <p className="mt-3 font-bold">
                <span className="mr-1.5 text-stone-400">{index + 1}.</span>
                {step.title}
              </p>
              <p className="mt-1 text-sm text-stone-600">{step.text}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Waste guide */}
      <section aria-labelledby="waste-heading" className="mt-12">
        <h2
          id="waste-heading"
          className="text-xl font-bold tracking-tight sm:text-2xl"
        >
          What goes out on collection day?
        </h2>
        <p className="mt-1 text-sm text-stone-600 sm:text-base">
          Segregate waste by type — each kind is collected on its own schedule.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {WASTE_TYPES_ORDER.map((wasteType) => {
            const meta = wasteMeta(wasteType);
            return (
              <Card
                key={wasteType}
                className="flex gap-3.5 overflow-hidden p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
              >
                <span
                  className={cx(
                    'w-1.5 shrink-0 self-stretch rounded-full',
                    meta.barClass,
                  )}
                  aria-hidden="true"
                />
                <span
                  className={cx(
                    'grid h-12 w-12 shrink-0 place-items-center rounded-2xl',
                    meta.tileClass,
                  )}
                >
                  <Icon name={meta.icon} className="h-6 w-6" />
                </span>
                <span>
                  <span className="block font-bold">{meta.label}</span>
                  <span className="mt-0.5 block text-sm text-stone-600">
                    {meta.description}
                  </span>
                </span>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Staff CTA */}
      <section className="relative mt-12 overflow-hidden rounded-4xl bg-green-950 p-6 text-white shadow-lift sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-emerald-500/20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-amber-400/10 blur-2xl"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 text-sm font-bold tracking-wide text-emerald-300 uppercase">
              <Icon name="user" className="h-4 w-4" />
              Barangay staff
            </p>
            <h2 className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">
              Manage your barangay's schedule
            </h2>
            <p className="mt-1 max-w-md text-sm text-green-100/85 sm:text-base">
              Officials and collectors sign in to set rules, confirm pickups and
              follow up on reports.
            </p>
          </div>
          <Link
            to="/login"
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 font-bold text-green-950 shadow-sm transition hover:bg-green-50 active:scale-[0.98]"
          >
            Staff sign in
            <Icon name="arrowR" className="h-5 w-5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
