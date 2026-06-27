'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

// Products
export function useProducts() {
  return useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const response = await fetch('/api/studio/products', {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load products');
      }
      return data;
    },
    refetchInterval: 30000, // 30초마다 자동 refetch
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/studio/products/${id}`, {
        method: 'DELETE',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete product');
      }
      return data;
    },
    onSuccess: () => {
      // 제품 목록 자동 refetch
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

// Surveys
export function useSurveys() {
  return useQuery({
    queryKey: ['surveys'],
    queryFn: async () => {
      const response = await fetch('/api/studio/surveys', {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load surveys');
      }
      return data;
    },
    refetchInterval: 30000, // 30초마다 자동 refetch
  });
}

// Survey detail (includes responseCount)
export function useSurvey(surveyId: string) {
  return useQuery({
    queryKey: ['survey', surveyId],
    queryFn: async () => {
      const response = await fetch(`/api/studio/surveys/${surveyId}`, {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load survey');
      }
      return data;
    },
    enabled: !!surveyId,
    refetchInterval: 10000, // 10초마다 자동 refetch (Insights에서 실시간에 가깝게)
  });
}

// Completed sessions count (sessions.summary_recommendations IS NOT NULL)
export function useCompletedSessionCount(surveyId: string = 'all') {
  return useQuery({
    queryKey: ['completedSessionCount', surveyId],
    queryFn: async () => {
      const url =
        surveyId === 'all'
          ? '/api/studio/sessions/completed-count'
          : `/api/studio/sessions/completed-count?surveyId=${surveyId}`;

      const response = await fetch(url, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load completed session count');
      }
      return data as { count: number };
    },
    enabled: surveyId === 'all' || !!surveyId,
    refetchInterval: 10000,
  });
}

export function useDeleteSurvey() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/studio/surveys/${id}`, {
        method: 'DELETE',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete survey');
      }
      return data;
    },
    onSuccess: () => {
      // 설문지 목록 자동 refetch
      queryClient.invalidateQueries({ queryKey: ['surveys'] });
    },
  });
}

// Responses
export function useResponses(surveyId: string = 'all') {
  return useQuery({
    queryKey: ['responses', surveyId],
    queryFn: async () => {
      const url = surveyId === 'all' 
        ? '/api/studio/responses'
        : `/api/studio/responses?surveyId=${surveyId}`;
      
      const response = await fetch(url, {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load responses');
      }
      return data;
    },
    refetchInterval: 10000, // 10초마다 자동 refetch (응답은 더 자주 업데이트)
  });
}

export function useResponse(id: string) {
  return useQuery({
    queryKey: ['response', id],
    queryFn: async () => {
      const response = await fetch(`/api/studio/responses/${id}`, {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load response');
      }
      return data;
    },
    enabled: !!id, // id가 있을 때만 실행
  });
}

// Dashboard
export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const response = await fetch('/api/studio/responses', {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load dashboard data');
      }
      return data;
    },
    refetchInterval: 15000, // 15초마다 자동 refetch
  });
}

