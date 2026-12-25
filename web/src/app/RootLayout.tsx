import { Outlet } from 'react-router';

export function RootLayout() {
  return (
    <main className="mx-auto max-w-2xl p-4">
      <Outlet />
    </main>
  );
}
