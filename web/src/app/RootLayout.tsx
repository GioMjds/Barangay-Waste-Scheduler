import { Outlet } from 'react-router';
import { AuthProvider } from '@/features/auth/AuthContext';

export function RootLayout() {
  return (
    <AuthProvider>
      <main className="mx-auto max-w-2xl p-4">
        <Outlet />
      </main>
    </AuthProvider>
  );
}
