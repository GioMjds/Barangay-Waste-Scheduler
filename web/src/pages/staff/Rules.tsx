import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createRule,
  createStreet,
  generateRule,
  rulesQuery,
  staffStreetsQuery,
  type CreateRuleInput,
} from "@/features/staff/api";
import { apiErrorMessage } from "@/shared/lib/api-client";
import { StaffNav } from "./StaffNav";
import { Icon } from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Select,
  Skeleton,
  controlClass,
  cx,
} from "@/components/ui";
import {
  WEEKDAYS,
  formatCollectedBy,
  formatTimeRange,
  formatWasteType,
  wasteMeta,
} from "@/shared/lib/format";

const WASTE_TYPES = [
  { value: "BIODEGRADABLE", label: "Biodegradable" },
  { value: "RECYCLABLE", label: "Recyclable" },
  { value: "RESIDUAL", label: "Residual" },
  { value: "SPECIAL", label: "Special" },
];

const COLLECTED_BY = [
  { value: "BARANGAY", label: "Barangay" },
  { value: "CITY", label: "City" },
];

class RuleGenerationError extends Error {
  ruleId: number;
  stepError: unknown;
  constructor(ruleId: number, stepError: unknown) {
    super("Pickup generation failed");
    this.ruleId = ruleId;
    this.stepError = stepError;
  }
}

export function RulesPage() {
  const queryClient = useQueryClient();
  const streets = useQuery(staffStreetsQuery);
  const rules = useQuery(rulesQuery);

  const [streetName, setStreetName] = useState("");
  const [streetId, setStreetId] = useState(0);
  const [wasteType, setWasteType] = useState("RESIDUAL");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [startTime, setStartTime] = useState("06:00");
  const [endTime, setEndTime] = useState("08:00");
  const [collectedBy, setCollectedBy] = useState("BARANGAY");
  const [formError, setFormError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [ruleSuccess, setRuleSuccess] = useState<string | null>(null);
  const [generationStatus, setGenerationStatus] = useState<{
    ruleId: number;
    text: string;
    isError: boolean;
  } | null>(null);

  const invalidateStreets = () =>
    queryClient.invalidateQueries({ queryKey: ["staff", "streets"] });
  const invalidateRules = async () => {
    await queryClient.invalidateQueries({ queryKey: ["staff", "rules"] });
    await queryClient.invalidateQueries({ queryKey: ["staff", "pickups"] });
  };

  const streetMutation = useMutation({
    mutationFn: () => createStreet(streetName.trim()),
    onSuccess: async () => {
      setStreetName("");
      await invalidateStreets();
    },
  });

  const ruleMutation = useMutation({
    mutationFn: async (input: CreateRuleInput) => {
      const rule = await createRule(input);
      try {
        await generateRule(rule.id);
      } catch (stepError) {
        throw new RuleGenerationError(rule.id, stepError);
      }
      return rule;
    },
    onSuccess: async () => {
      setCreateError(null);
      setRuleSuccess("Rule created and pickups generated for the next 28 days.");
      await invalidateRules();
    },
    onError: async (error) => {
      setRuleSuccess(null);
      if (error instanceof RuleGenerationError) {
        setCreateError(
          `Rule created (id ${error.ruleId}), but pickup generation failed: ${apiErrorMessage(error.stepError, "Please try again.")} Use "Generate pickups" on the rule to retry.`,
        );
      } else {
        setCreateError(
          `Could not create the rule: ${apiErrorMessage(error, "Please try again.")}`,
        );
      }
      // Refetch rules in both cases: generation failure still leaves a created rule.
      await invalidateRules();
    },
  });

  const generateMutation = useMutation({
    mutationFn: (ruleId: number) => generateRule(ruleId),
    onSuccess: async (result, ruleId) => {
      setGenerationStatus({
        ruleId,
        text: `Generated ${result.rowsCreated} pickups.`,
        isError: false,
      });
      await invalidateRules();
    },
    onError: async (error, ruleId) => {
      setGenerationStatus({
        ruleId,
        text: apiErrorMessage(error, "Could not generate pickups."),
        isError: true,
      });
      await invalidateRules();
    },
  });

  const streetNameById = new Map(
    (streets.data ?? []).map((street) => [street.id, street.name]),
  );

  const toggleWeekday = (day: number) => {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  };

  const submitRule = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setCreateError(null);
    setRuleSuccess(null);
    setGenerationStatus(null);
    if (streetId === 0) {
      setFormError("Choose a street.");
      return;
    }
    if (weekdays.length === 0) {
      setFormError("Choose at least one weekday.");
      return;
    }
    ruleMutation.mutate({
      streetId,
      wasteType,
      weekdays,
      startTime,
      endTime,
      collectedBy,
    });
  };

  return (
    <div className="pb-24 sm:pb-0">
      <StaffNav />

      <div className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight">Schedule rules</h1>
        <p className="mt-1.5 max-w-xl text-stone-600">
          Rules repeat every week and generate pickups 28 days ahead. Moving
          or cancelling a generated pickup never changes the rule.
        </p>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          {/* Streets */}
          <Card className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-100 text-sky-900">
                <Icon name="pin" className="h-5 w-5" />
              </span>
              Streets
              {streets.data ? (
                <Badge tone="stone">{streets.data.length}</Badge>
              ) : null}
            </h2>

            <form
              className="mt-4 flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                streetMutation.mutate();
              }}
            >
              <Field label="New street name" htmlFor="new-street-name">
                <input
                  id="new-street-name"
                  type="text"
                  className={controlClass}
                  placeholder="e.g. Rizal Street"
                  value={streetName}
                  onChange={(event) => setStreetName(event.target.value)}
                  required
                />
              </Field>
              <Button
                type="submit"
                loading={streetMutation.isPending}
                className="self-start"
              >
                <Icon name="plus" className="h-5 w-5" />
                {streetMutation.isPending ? "Creating street…" : "Create street"}
              </Button>
              {streetMutation.isError ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-800 ring-1 ring-red-200"
                >
                  <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                  {apiErrorMessage(streetMutation.error, "Could not create the street.")}
                </p>
              ) : null}
            </form>

            {streets.isPending ? (
              <div className="mt-4 flex flex-col gap-2" aria-busy="true">
                <span className="sr-only">Loading streets…</span>
                <Skeleton className="h-8 w-2/3" />
                <Skeleton className="h-8 w-1/2" />
              </div>
            ) : null}
            {streets.isError ? (
              <div className="mt-4">
                <ErrorState
                  compact
                  message="Could not load streets."
                  onRetry={() => void streets.refetch()}
                />
              </div>
            ) : null}
            {streets.data && streets.data.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {streets.data.map((street) => (
                  <span
                    key={street.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 ring-1 ring-stone-200"
                  >
                    <Icon name="pin" className="h-3.5 w-3.5 text-stone-400" />
                    {street.name}
                  </span>
                ))}
              </div>
            ) : null}
          </Card>

          {/* New rule */}
          <Card className="p-5 shadow-lift sm:p-6">
            <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-green-800/10 text-green-900">
                <Icon name="sliders" className="h-5 w-5" />
              </span>
              New rule
            </h2>

            <form className="mt-4 flex flex-col gap-4" onSubmit={submitRule}>
              <Field label="Street" htmlFor="rule-street">
                <Select
                  id="rule-street"
                  value={streetId}
                  onChange={(event) => setStreetId(Number(event.target.value))}
                >
                  <option value={0}>Choose a street</option>
                  {streets.data?.map((street) => (
                    <option key={street.id} value={street.id}>
                      {street.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Waste type" htmlFor="rule-waste-type">
                <Select
                  id="rule-waste-type"
                  value={wasteType}
                  onChange={(event) => setWasteType(event.target.value)}
                >
                  {WASTE_TYPES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>

              <fieldset className="flex flex-col gap-1.5">
                <legend className="text-sm font-bold text-stone-800">
                  Weekdays
                </legend>
                <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Weekdays">
                  {WEEKDAYS.map((day, index) => (
                    <label
                      key={day}
                      htmlFor={`weekday-${index}`}
                      className="relative block cursor-pointer"
                    >
                      <input
                        id={`weekday-${index}`}
                        type="checkbox"
                        className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        checked={weekdays.includes(index)}
                        onChange={() => toggleWeekday(index)}
                      />
                      <span className="flex min-h-11 items-center justify-center rounded-xl bg-stone-100 text-sm font-bold text-stone-600 ring-1 ring-stone-200 transition duration-200 peer-checked:bg-green-800 peer-checked:text-white peer-checked:ring-green-800 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green-700">
                        {day}
                      </span>
                    </label>
                  ))}
                </div>
                <p className="text-sm text-stone-500">
                  Tap the days this pickup repeats every week.
                </p>
              </fieldset>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Start time" htmlFor="rule-start-time">
                  <input
                    id="rule-start-time"
                    type="time"
                    className={cx(controlClass, "tabular-nums")}
                    value={startTime}
                    onChange={(event) => setStartTime(event.target.value)}
                    required
                  />
                </Field>
                <Field label="End time" htmlFor="rule-end-time">
                  <input
                    id="rule-end-time"
                    type="time"
                    className={cx(controlClass, "tabular-nums")}
                    value={endTime}
                    onChange={(event) => setEndTime(event.target.value)}
                    required
                  />
                </Field>
              </div>

              <Field label="Collected by" htmlFor="rule-collected-by">
                <Select
                  id="rule-collected-by"
                  value={collectedBy}
                  onChange={(event) => setCollectedBy(event.target.value)}
                >
                  {COLLECTED_BY.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>

              {formError ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-800 ring-1 ring-red-200"
                >
                  <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                  {formError}
                </p>
              ) : null}
              {createError ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 ring-1 ring-amber-200"
                >
                  <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                  {createError}
                </p>
              ) : null}
              {ruleSuccess ? (
                <p
                  role="status"
                  className="animate-pop flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200"
                >
                  <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
                  {ruleSuccess}
                </p>
              ) : null}

              <Button
                type="submit"
                loading={ruleMutation.isPending}
                className="w-full"
              >
                {ruleMutation.isPending ? "Creating rule…" : "Create rule"}
              </Button>
            </form>
          </Card>
        </div>

        {/* Rules list */}
        <section aria-labelledby="rules-heading">
          <div className="flex items-center gap-2.5">
            <h2 id="rules-heading" className="text-xl font-bold tracking-tight">
              Rules
            </h2>
            {rules.data ? (
              <Badge tone="stone">{rules.data.length}</Badge>
            ) : null}
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {rules.isPending ? (
              <div className="flex flex-col gap-3" aria-busy="true">
                <span className="sr-only">Loading…</span>
                <Skeleton className="h-36 w-full" />
                <Skeleton className="h-36 w-full" />
                <Skeleton className="h-36 w-full" />
              </div>
            ) : null}
            {rules.isError ? (
              <ErrorState
                message="Could not load rules."
                onRetry={() => void rules.refetch()}
              />
            ) : null}
            {rules.data?.length === 0 ? (
              <EmptyState
                icon="sliders"
                title="No rules yet"
                description="Create your first rule on the left — pickups will be generated for the next 28 days."
              />
            ) : null}

            <ul className="flex flex-col gap-3">
              {rules.data?.map((rule) => {
                const meta = wasteMeta(rule.wasteType);
                const status = generationStatus?.ruleId === rule.id ? generationStatus : null;
                return (
                  <li key={rule.id}>
                    <Card className="p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="inline-flex min-w-0 items-center gap-2 text-lg font-bold text-stone-900">
                          <Icon name="pin" className="h-5 w-5 shrink-0 text-green-800" />
                          <span className="truncate">
                            {streetNameById.get(rule.streetId) ?? `Street ${rule.streetId}`}
                          </span>
                        </p>
                        <Badge tone={rule.active ? "green" : "stone"}>
                          <span
                            aria-hidden="true"
                            className={cx(
                              "h-2 w-2 rounded-full",
                              rule.active ? "bg-green-600" : "bg-stone-400",
                            )}
                          />
                          {rule.active ? "Active" : "Inactive"}
                        </Badge>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset", meta.badgeClass)}>
                          <Icon name={meta.icon} className="h-3.5 w-3.5" />
                          {formatWasteType(rule.wasteType)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700 tabular-nums">
                          <Icon name="clock" className="h-4 w-4 text-stone-400" />
                          {formatTimeRange(rule.startTime, rule.endTime)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-sm text-stone-500">
                          <Icon name="truck" className="h-4 w-4 text-stone-400" />
                          {formatCollectedBy(rule.collectedBy)}
                        </span>
                      </div>

                      <div
                        className="mt-3 flex flex-wrap gap-1.5"
                        aria-label={`Repeats on ${rule.weekdays.map((day) => WEEKDAYS[day]).join(", ")}`}
                      >
                        {WEEKDAYS.map((day, index) => (
                          <span
                            key={day}
                            aria-hidden="true"
                            className={cx(
                              "grid h-8 min-w-9 place-items-center rounded-lg px-1.5 text-xs font-bold",
                              rule.weekdays.includes(index)
                                ? "bg-green-800 text-white"
                                : "bg-stone-100 text-stone-400",
                            )}
                          >
                            {day}
                          </span>
                        ))}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={
                            generateMutation.isPending &&
                            generateMutation.variables === rule.id
                          }
                          disabled={
                            generateMutation.isPending &&
                            generateMutation.variables === rule.id
                          }
                          onClick={() => generateMutation.mutate(rule.id)}
                        >
                          <Icon name="refresh" className="h-4 w-4" />
                          Generate pickups
                        </Button>
                        {status ? (
                          <p
                            role={status.isError ? "alert" : "status"}
                            className={cx(
                              "inline-flex items-center gap-1.5 text-sm font-medium",
                              status.isError ? "text-red-700" : "text-emerald-800",
                            )}
                          >
                            <Icon
                              name={status.isError ? "alert" : "check"}
                              className="h-4 w-4 shrink-0"
                            />
                            {status.text}
                          </p>
                        ) : null}
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
