import { Suspense } from 'react';
import AppRoutes from './routes';
import { PageSpinner } from './components/ui';

export default function App() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <AppRoutes />
    </Suspense>
  );
}
