/**
 * 실시간 분석 서비스
 * 
 * Supabase Realtime을 통해 데이터베이스 변경을 감지하고
 * 자동으로 분석을 실행하는 서비스
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { RealtimeChannel } from '@supabase/supabase-js';

export interface RealtimeAnalyzerConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceKey: string;
  apiBaseUrl: string; // Next.js API Base URL
}

export class RealtimeAnalyzer {
  private supabase: SupabaseClient;
  private serviceSupabase: SupabaseClient;
  private apiBaseUrl: string;
  private channels: Map<string, RealtimeChannel> = new Map();
  private isRunning = false;

  constructor(config: RealtimeAnalyzerConfig) {
    // 클라이언트용 Supabase (Realtime 구독)
    this.supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10, // 이벤트 제한
        },
      },
    });

    // 서비스 역할 키용 Supabase (데이터 조회 및 업데이트)
    this.serviceSupabase = createClient(
      config.supabaseUrl,
      config.supabaseServiceKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    this.apiBaseUrl = config.apiBaseUrl;
  }

  /**
   * 실시간 분석 시작
   * sessions 테이블의 summary_recommendations 업데이트를 감지하여 분석 실행
   * (설문 완료 시점 = summary_recommendations에 값이 들어오는 시점)
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    // sessions 테이블의 summary_recommendations 업데이트 감지
    // 설문이 완료되면 summary_recommendations에 값이 들어옴
    const sessionsChannel = this.supabase
      .channel('realtime-analyzer-sessions')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE', // UPDATE만 감지 (summary_recommendations가 업데이트될 때)
          schema: 'public',
          table: 'sessions',
          filter: 'summary_recommendations=not.is.null', // null이 아닌 경우만
        },
        async (payload) => {
          await this.handleSessionCompletion(payload);
        }
      )
      .subscribe();

    this.channels.set('sessions', sessionsChannel);

    console.log('RealtimeAnalyzer started successfully (monitoring sessions.summary_recommendations)');
  }

  /**
   * 실시간 분석 중지
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;

    // 모든 채널 구독 해제
    for (const [name, channel] of this.channels.entries()) {
      await this.supabase.removeChannel(channel);
    }

    this.channels.clear();
  }

  /**
   * sessions 테이블의 summary_recommendations 업데이트 처리
   * 설문이 완료되어 summary_recommendations에 값이 들어온 시점을 감지
   */
  private async handleSessionCompletion(payload: any): Promise<void> {
    try {
      const { new: newRecord, old: oldRecord } = payload;

      // summary_recommendations가 null에서 값으로 변경된 경우만 처리
      const oldSummary = oldRecord?.summary_recommendations;
      const newSummary = newRecord?.summary_recommendations;

      // 이전에 null이었고 지금 값이 있는 경우만 처리
      if (oldSummary !== null || !newSummary) {
        return;
      }

      const sessionId = newRecord?.session_id;
      if (!sessionId) {
        return;
      }

      // session에서 campaign_id 조회
      const { data: session, error: sessionError } = await this.serviceSupabase
        .from('sessions')
        .select('campaign_id, campaigns!inner(survey_id)')
        .eq('session_id', sessionId)
        .single();

      if (sessionError || !session) {
        return;
      }

      const surveyId = (session as any).campaigns?.survey_id;
      if (!surveyId) {
        return;
      }


      // 분석 실행 (debounce 적용)
      await this.triggerAnalysis(surveyId, sessionId, 'session_completion');
    } catch (error) {
    }
  }

  /**
   * 분석 트리거 (debounce 적용)
   */
  private analysisQueue: Map<string, NodeJS.Timeout> = new Map();
  private readonly DEBOUNCE_DELAY = 5000; // 5초 debounce

  private async triggerAnalysis(
    surveyId: string,
    sessionId: string,
    triggerType: string
  ): Promise<void> {
    const key = `survey_${surveyId}`;

    // 기존 timeout 제거
    const existingTimeout = this.analysisQueue.get(key);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }

    // 새로운 timeout 설정
    const timeout = setTimeout(async () => {
      try {
        console.log(`Triggering analysis for survey ${surveyId} (trigger: ${triggerType})`);

        const response = await fetch(`${this.apiBaseUrl}/api/realtime/analyze`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            survey_id: surveyId,
            session_id: sessionId,
            trigger_type: triggerType,
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          return;
        }

        const result = await response.json();
        console.log('Analysis completed:', {
          survey_id: surveyId,
          total_responses: result.total_responses,
          purposes: result.analysis_results?.map((r: any) => r.purpose),
        });
      } catch (error) {
      } finally {
        // 큐에서 제거
        this.analysisQueue.delete(key);
      }
    }, this.DEBOUNCE_DELAY);

    this.analysisQueue.set(key, timeout);
  }

  /**
   * 특정 설문에 대한 수동 분석 트리거
   */
  async analyzeSurvey(surveyId: string): Promise<void> {
    await this.triggerAnalysis(surveyId, '', 'manual');
  }
}

/**
 * 싱글톤 인스턴스 (서버 사이드에서 사용)
 */
let analyzerInstance: RealtimeAnalyzer | null = null;

export function getRealtimeAnalyzer(): RealtimeAnalyzer | null {
  if (typeof window !== 'undefined') {
    // 클라이언트 사이드에서는 null 반환 (서버 사이드 전용)
    return null;
  }

  if (!analyzerInstance) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const apiBaseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      return null;
    }

    analyzerInstance = new RealtimeAnalyzer({
      supabaseUrl,
      supabaseAnonKey,
      supabaseServiceKey,
      apiBaseUrl,
    });
  }

  return analyzerInstance;
}

