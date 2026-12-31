import { createContext, useContext, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { meQuery, type AuthUser } from './api';

interface AuthContextValue {
  user: AuthUser | null;
  isPending: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isPending: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const me = useQuery(meQuery);

  return (
    <AuthContext.Provider
      // status-gated: React Query keeps prior `data` on refetch error, so
      // `me.data` alone would keep a logged-out/expired user "signed in".
      value={{
        user: me.status === 'success' ? (me.data ?? null) : null,
        isPending: me.isPending,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
