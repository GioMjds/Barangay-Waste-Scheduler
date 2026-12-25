import { useQuery } from '@tanstack/react-query';
import { healthQuery } from './api';

export function HealthStatus() {
  const { data, isPending, isError } = useQuery(healthQuery);

  if (isPending) return <p>Checking API...</p>;
  if (isError) return <p className="text-red-600">API is unreachable!</p>;
  return (
    <p className="text-green-600">
      API: {data.status}, DB: {data.db}
    </p>
  );
}
