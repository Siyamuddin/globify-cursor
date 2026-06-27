'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode, useState } from 'react';

export function ReactQueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // 자동 refetch 설정
            refetchOnWindowFocus: true, // 창 포커스 시 자동 refetch
            refetchOnReconnect: true, // 네트워크 재연결 시 자동 refetch
            refetchOnMount: true, // 컴포넌트 마운트 시 refetch
            staleTime: 0, // 데이터를 즉시 stale로 간주 (항상 최신 데이터)
            gcTime: 5 * 60 * 1000, // 5분간 캐시 유지 (이전 cacheTime)
            retry: 1, // 실패 시 1번 재시도
          },
          mutations: {
            // Mutation 성공 시 관련 쿼리 자동 refetch
            onSuccess: () => {
              queryClient.invalidateQueries();
            },
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}

