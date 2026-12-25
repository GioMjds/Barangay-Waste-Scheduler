import { HealthStatus } from '@/features/health/HealthStatus';

export function HomePage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Waste pickup schedule</h1>
      <HealthStatus />
    </>
  );
}
