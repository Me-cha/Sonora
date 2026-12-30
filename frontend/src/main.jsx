import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import App from '@/app/App';
import { queryClient } from '@/app/query-client';
import '@/assets/fonts/figtree.css';
import '@/index.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider><BrowserRouter><App /></BrowserRouter></TooltipProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
