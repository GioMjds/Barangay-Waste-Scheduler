import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRule,
  createStreet,
  generateRule,
  rulesQuery,
  staffStreetsQuery,
  type CreateRuleInput,
} from '@/features/staff/api';
import { apiErrorMessage } from '@/shared/lib/api-client';
import { StaffNav } from './StaffNav';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const WASTE_TYPES = [
  { value: 'BIODEGRADABLE', label: 'Biodegradable' },
  { value: 'RECYCLABLE', label: 'Recyclable' },
  { value: 'RESIDUAL', label: 'Residual' },
  { value: 'SPECIAL', label: 'Special' },
];

const COLLECTED_BY = [
  { value: 'BARANGAY', label: 'Barangay' },
  { value: 'CITY', label: 'City' },
];

function formatWasteType(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

class RuleGenerationError extends Error {
  ruleId: number;
  stepError: unknown;
  constructor(ruleId: number, stepError: unknown) {
    super('Pickup generation failed');
    this.ruleId = ruleId;
    this.stepError = stepError;
  }
}

export function RulesPage() {
  const queryClient = useQueryClient();
  const streets = useQuery(staffStreetsQuery);
  const rules = useQuery(rulesQuery);

  const [streetName, setStreetName] = useState('');
  const [streetId, setStreetId] = useState(0);
  const [wasteType, setWasteType] = useState('RESIDUAL');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [startTime, setStartTime] = useState('06:00');
  const [endTime, setEndTime] = useState('08:00');
  const [collectedBy, setCollectedBy] = useState('BARANGAY');
  const [formError, setFormError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [generationStatus, setGenerationStatus] = useState<{
    ruleId: number;
    text: string;
    isError: boolean;
  } | null>(null);

  const invalidateStreets = () =>
    queryClient.invalidateQueries({ queryKey: ['staff', 'streets'] });
  const invalidateRules = async () => {
    await queryClient.invalidateQueries({ queryKey: ['staff', 'rules'] });
    await queryClient.invalidateQueries({ queryKey: ['staff', 'pickups'] });
  };

  const streetMutation = useMutation({
    mutationFn: () => createStreet(streetName.trim()),
    onSuccess: async () => {
      setStreetName('');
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
      await invalidateRules();
    },
    onError: async (error) => {
      if (error instanceof RuleGenerationError) {
        setCreateError(
          `Rule created (id ${error.ruleId}), but pickup generation failed: ${apiErrorMessage(error.stepError, 'Please try again.')} Use "Generate pickups" on the rule to retry.`,
        );
      } else {
        setCreateError(
          `Could not create the rule: ${apiErrorMessage(error, 'Please try again.')}`,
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
        text: apiErrorMessage(error, 'Could not generate pickups.'),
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
    setGenerationStatus(null);
    if (streetId === 0) {
      setFormError('Choose a street.');
      return;
    }
    if (weekdays.length === 0) {
      setFormError('Choose at least one weekday.');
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
    <div className="flex flex-col gap-6">
      <StaffNav />
      <h1 className="text-2xl font-bold">Schedule rules</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Streets</h2>
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            streetMutation.mutate();
          }}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="new-street-name" className="text-sm font-medium">
              New street name
            </label>
            <input
              id="new-street-name"
              type="text"
              className="rounded-lg border p-2"
              value={streetName}
              onChange={(event) => setStreetName(event.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="self-start rounded-lg bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-50"
            disabled={streetMutation.isPending}
          >
            Create street
          </button>
          {streetMutation.isError ? (
            <p className="text-sm text-red-600">
              {apiErrorMessage(streetMutation.error, 'Could not create the street.')}
            </p>
          ) : null}
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">New rule</h2>
        <form className="flex flex-col gap-3" onSubmit={submitRule}>
          <div className="flex flex-col gap-1">
            <label htmlFor="rule-street" className="text-sm font-medium">
              Street
            </label>
            <select
              id="rule-street"
              className="rounded-lg border p-2"
              value={streetId}
              onChange={(event) => setStreetId(Number(event.target.value))}
            >
              <option value={0}>Choose a street</option>
              {streets.data?.map((street) => (
                <option key={street.id} value={street.id}>
                  {street.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rule-waste-type" className="text-sm font-medium">
              Waste type
            </label>
            <select
              id="rule-waste-type"
              className="rounded-lg border p-2"
              value={wasteType}
              onChange={(event) => setWasteType(event.target.value)}
            >
              {WASTE_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-medium">Weekdays</legend>
            <div className="flex flex-wrap gap-3">
              {WEEKDAYS.map((day, index) => (
                <label key={day} className="flex items-center gap-1 text-sm">
                  <input
                    type="checkbox"
                    checked={weekdays.includes(index)}
                    onChange={() => toggleWeekday(index)}
                  />
                  {day}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex gap-3">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="rule-start-time" className="text-sm font-medium">
                Start time
              </label>
              <input
                id="rule-start-time"
                type="time"
                className="rounded-lg border p-2"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                required
              />
            </div>
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="rule-end-time" className="text-sm font-medium">
                End time
              </label>
              <input
                id="rule-end-time"
                type="time"
                className="rounded-lg border p-2"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rule-collected-by" className="text-sm font-medium">
              Collected by
            </label>
            <select
              id="rule-collected-by"
              className="rounded-lg border p-2"
              value={collectedBy}
              onChange={(event) => setCollectedBy(event.target.value)}
            >
              {COLLECTED_BY.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {formError ? <p className="text-sm text-red-600">{formError}</p> : null}
          {createError ? (
            <p className="text-sm text-red-600">{createError}</p>
          ) : null}
          <button
            type="submit"
            className="self-start rounded-lg bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-50"
            disabled={ruleMutation.isPending}
          >
            Create rule
          </button>
        </form>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Rules</h2>
        {rules.isPending ? <p className="text-sm">Loading…</p> : null}
        {rules.isError ? (
          <p className="text-sm text-red-600">Could not load rules.</p>
        ) : null}
        {rules.data?.length === 0 ? (
          <p className="text-sm text-neutral-500">No rules yet.</p>
        ) : null}
        <ul className="flex flex-col gap-2">
          {rules.data?.map((rule) => (
            <li key={rule.id} className="rounded-lg border p-3">
              <div className="font-medium">
                {streetNameById.get(rule.streetId) ?? `Street ${rule.streetId}`}
              </div>
              <div>
                {formatWasteType(rule.wasteType)} —{' '}
                {rule.weekdays.map((day) => WEEKDAYS[day]).join(', ')} —{' '}
                {rule.startTime.slice(0, 5)}–{rule.endTime.slice(0, 5)} —{' '}
                {formatWasteType(rule.collectedBy)}
              </div>
              <button
                type="button"
                className="mt-2 rounded-lg border px-3 py-1 text-sm font-medium disabled:opacity-50"
                disabled={
                  generateMutation.isPending &&
                  generateMutation.variables === rule.id
                }
                onClick={() => generateMutation.mutate(rule.id)}
              >
                Generate pickups
              </button>
              {generationStatus?.ruleId === rule.id ? (
                <p
                  className={`text-sm ${generationStatus.isError ? 'text-red-600' : 'text-green-700'}`}
                >
                  {generationStatus.text}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
