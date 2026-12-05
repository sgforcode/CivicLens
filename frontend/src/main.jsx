import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import './styles.css';
import App from './App';
import { SessionProvider } from './service';
import { DraftNavigationProvider } from './useUnsavedChanges';

const router = createBrowserRouter([
  {
    path: '*',
    element: <DraftNavigationProvider><App /></DraftNavigationProvider>,
  },
]);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>
  </StrictMode>,
);
