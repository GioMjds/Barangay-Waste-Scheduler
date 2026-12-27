import { createBrowserRouter } from 'react-router';
import { HomePage } from '@/pages/HomePage';
import { StreetPage } from '@/pages/Street';
import { NotFoundPage } from '@/pages/NotFound';
import { RootLayout } from './RootLayout';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: RootLayout,
    children: [
      { index: true, Component: HomePage },
      { path: 'streets/:streetId', Component: StreetPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
