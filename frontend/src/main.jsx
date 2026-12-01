/**
 * App entry: providers wrap the whole app.
 *   QueryClientProvider - server data cache (React Query)
 *   BrowserRouter       - URLs / pages
 *   AuthProvider        - logged-in user (uses the router + query client)
 *   Toaster             - success / error messages
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000, // data is "fresh" for 30 s
      refetchOnWindowFocus: false,
      // Retry network/5xx errors once, never 4xx (e.g. 403/404 will not fix themselves)
      retry: (failureCount, error) => {
        const status = error?.response?.status;
        if (status && status < 500) return false;
        return failureCount < 1;
      },
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <App />
          <Toaster position="top-center" toastOptions={{ duration: 4000, style: { fontSize: '14px' } }} />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
