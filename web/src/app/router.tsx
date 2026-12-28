import { createBrowserRouter } from 'react-router';
import { HomePage } from '@/pages/HomePage';
import { StreetPage } from '@/pages/Street';
import { NotFoundPage } from '@/pages/NotFound';
import { LoginPage } from '@/pages/Login';
import { TodayPage } from '@/pages/staff/Today';
import { RulesPage } from '@/pages/staff/Rules';
import { ReportsPage } from '@/pages/staff/Reports';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { RootLayout } from './RootLayout';
import { NotificationsPage } from '@/pages/staff/Notifications';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: RootLayout,
    children: [
      { index: true, Component: HomePage },
      { path: 'streets/:streetId', Component: StreetPage },
      { path: 'login', Component: LoginPage },
      {
        path: 'staff',
        element: (
          <ProtectedRoute>
            <TodayPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'staff/rules',
        element: (
          <ProtectedRoute roles={['OFFICIAL']}>
            <RulesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'staff/reports',
        element: (
          <ProtectedRoute roles={['OFFICIAL']}>
            <ReportsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'staff/notifications',
        element: (
          <ProtectedRoute>
            <NotificationsPage />
          </ProtectedRoute>
        ),
      },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
