import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchInterval: false,
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});
