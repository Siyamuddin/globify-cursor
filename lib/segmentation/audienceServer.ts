import { computeAudienceRecommendations, type Domain } from '@/lib/segmentation/audience';

type Purpose = 'product_decision' | 'message_decision' | 'portfolio_decision';

// Minimal supabase client shape we need (server-side)
type SupabaseLike = {
  from: (table: string) => any;
};

function normalizePiIntentForDetection(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s) return null;
  s = s.toLowerCase().replace(/\s+/g, '_');
  // Allow follow_up_* prefixes
  if (s.startsWith('follow_up_')) s = s.slice('follow_up_'.length);

  if (s.startsWith('personal_info_')) return s;
  // loose forms like "personal info age"
  if (s.includes('personal') && s.includes('info')) return s;
  return null;
}

function rowHasAnyPersonalInfoTurn(row: any): boolean {
  const turns = row?.turns_analysis;
  if (!Array.isArray(turns)) return false;
  return turns.some((t: any) => {
    const qi = normalizePiIntentForDetection(t?.question_intent);
    const ci = normalizePiIntentForDetection(t?.collection_intent);
    return !!qi || !!ci;
  });
}

/**
 * Compute privacy-safe audience recommendations for a survey using DB-side signals,
 * matching the Studio fallback behavior:
 * - completed sessions only (sessions.summary_recommendations IS NOT NULL)
 * - personal info signals from:
 *   1) response_turns.question_intent LIKE personal_info_%
 *   2) response_turns -> survey_turns.collection_intent LIKE personal_info_%
 *   3) responses.extracted_slots.personal_info
 *
 * Note: This function assumes ownership/auth has already been checked by the caller.
 */
export async function getAudienceRecommendationsForSurvey(supabase: SupabaseLike, surveyId: string, domain?: string) {
  const isAllUnknownSnapshot = (rec: any) => {
    const s = rec?.snapshot;
    return (
      s?.ageSummary === 'mixed/unknown' &&
      s?.skinTypeSummary === 'mixed/unknown' &&
      s?.regionSummary === 'mixed/unknown' &&
      s?.concernSummary === 'mixed/unknown'
    );
  };

  const { count: completedCount, error: countError } = await supabase
    .from('sessions')
    .select('id, responses!inner(survey_id)', { count: 'exact', head: true })
    .not('summary_recommendations', 'is', null)
    .eq('responses.survey_id', surveyId);

  if (countError) {
    throw new Error(`Failed to count completed sessions: ${countError.message || String(countError)}`);
  }

  if (!completedCount || completedCount === 0) {
    return {
      completedCount: 0,
      recommendations: computeAudienceRecommendations([], 0, domain as Domain),
    };
  }

  const { data: completedSessions, error: sessionsError } = await supabase
    .from('sessions')
    .select('id, session_id, responses!inner(survey_id)')
    .not('summary_recommendations', 'is', null)
    .eq('responses.survey_id', surveyId)
    .limit(5000);

  if (sessionsError) {
    throw new Error(`Failed to fetch completed sessions: ${sessionsError.message || String(sessionsError)}`);
  }

  const completedSessionIds = Array.from(
    new Set((completedSessions || []).map((s: any) => s.session_id).filter(Boolean))
  );
  const completedSessionUuids = Array.from(
    new Set((completedSessions || []).map((s: any) => s.id).filter(Boolean))
  );

  if (completedSessionIds.length === 0) {
    return {
      completedCount: completedCount || 0,
      recommendations: computeAudienceRecommendations([], completedCount || 0, domain as Domain),
    };
  }

  // Prefer session_analytics (server-side analyzed & stored) if it contains personal_info_* signals.
  // Some pipelines store personal info turns inside session_analytics.turns_analysis.
  try {
    const [byUuid, bySessionId] = await Promise.all([
      completedSessionUuids.length > 0
        ? supabase
            .from('session_analytics')
            .select('session_uuid, session_id, turns_analysis, analysis_timestamp')
            .eq('survey_id', surveyId)
            .in('session_uuid', completedSessionUuids)
            .order('analysis_timestamp', { ascending: false })
            .limit(20000)
        : Promise.resolve({ data: [], error: null } as any),
      completedSessionIds.length > 0
        ? supabase
            .from('session_analytics')
            .select('session_uuid, session_id, turns_analysis, analysis_timestamp')
            .eq('survey_id', surveyId)
            .in('session_id', completedSessionIds)
            .order('analysis_timestamp', { ascending: false })
            .limit(20000)
        : Promise.resolve({ data: [], error: null } as any),
    ]);

    const rows = [
      ...(byUuid?.data || []),
      ...(bySessionId?.data || []),
    ];

    const hasPiSignals =
      rows.some((r: any) =>
        Array.isArray(r?.turns_analysis) &&
        r.turns_analysis.some((t: any) => {
          const qi = normalizePiIntentForDetection(t?.question_intent);
          const ci = normalizePiIntentForDetection(t?.collection_intent);
          return !!qi || !!ci;
        })
      );

    if (hasPiSignals) {
      // Choose best row per session key: prefer rows that actually contain PI turns
      const byKey = new Map<string, any[]>();
      for (const r of rows) {
        const key = (r?.session_uuid || r?.session_id || r?.id || '').toString();
        if (!key) continue;
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key)!.push(r);
      }
      const bestRows = Array.from(byKey.entries()).map(([, group]) => {
        // group is already roughly newest-first due to query order, so find first with PI turns
        const withPi = group.find(rowHasAnyPersonalInfoTurn);
        return withPi || group[0];
      });

      const rec = computeAudienceRecommendations(bestRows as any, completedCount || 0, domain as Domain);
      const allUnknown = isAllUnknownSnapshot(rec);
      // If session_analytics has PI intents but we couldn't parse any usable signals,
      // fall back to response_turns / extracted_slots instead of returning mixed/unknown.
      if (!allUnknown) {
        return { completedCount: completedCount || 0, recommendations: rec };
      }
    }
  } catch {
    // best-effort: fall back below
  }

  const [piTurnsByQuestionIntent, piTurnsByCollectionIntent] = await Promise.all([
    supabase
      .from('response_turns')
      .select('question_intent, answer_text, responses!inner(session_id, survey_id)')
      .like('question_intent', 'personal_info_%')
      .eq('responses.survey_id', surveyId)
      .in('responses.session_id', completedSessionIds)
      .limit(20000),
    supabase
      .from('response_turns')
      .select('answer_text, responses!inner(session_id, survey_id), survey_turns!inner(collection_intent)')
      .like('survey_turns.collection_intent', 'personal_info_%')
      .eq('responses.survey_id', surveyId)
      .in('responses.session_id', completedSessionIds)
      .limit(20000),
  ]);

  if (piTurnsByQuestionIntent.error) {
    throw new Error(`Failed to fetch personal info turns (question_intent): ${piTurnsByQuestionIntent.error.message || String(piTurnsByQuestionIntent.error)}`);
  }
  if (piTurnsByCollectionIntent.error) {
    throw new Error(`Failed to fetch personal info turns (collection_intent): ${piTurnsByCollectionIntent.error.message || String(piTurnsByCollectionIntent.error)}`);
  }

  const piTurns = [
    ...(piTurnsByQuestionIntent.data || []),
    ...(piTurnsByCollectionIntent.data || []).map((row: any) => ({
      question_intent: row?.survey_turns?.collection_intent,
      answer_text: row?.answer_text,
      responses: row?.responses,
    })),
  ];

  const sessionTurnsMap = new Map<string, any[]>();
  for (const row of piTurns || []) {
    const sid = (row as any).responses?.session_id;
    if (!sid) continue;
    if (!sessionTurnsMap.has(sid)) sessionTurnsMap.set(sid, []);
    sessionTurnsMap.get(sid)!.push({
      question_intent: (row as any).question_intent,
      answer_text: (row as any).answer_text,
    });
  }

  // Fallback: responses.extracted_slots.personal_info
  if (sessionTurnsMap.size === 0) {
    const { data: responses, error: responsesError } = await supabase
      .from('responses')
      .select('session_id, extracted_slots')
      .eq('survey_id', surveyId)
      .in('session_id', completedSessionIds)
      .limit(5000);

    if (!responsesError) {
      for (const r of responses || []) {
        const sid = (r as any).session_id;
        const pi = (r as any).extracted_slots?.personal_info;
        if (!sid || !pi) continue;
        const turns: any[] = [];
        if (pi.age) turns.push({ question_intent: 'personal_info_age', answer_text: pi.age });
        if (pi.gender) turns.push({ question_intent: 'personal_info_gender', answer_text: pi.gender });
        if (pi.skin_type) turns.push({ question_intent: 'personal_info_skin_type', answer_text: pi.skin_type });
        if (pi.skin_concerns) turns.push({ question_intent: 'personal_info_skin_concerns', answer_text: pi.skin_concerns });
        if (pi.location) turns.push({ question_intent: 'personal_info_location', answer_text: pi.location });
        if (turns.length > 0) sessionTurnsMap.set(sid, turns);
      }
    }
  }

  const syntheticRows = Array.from(sessionTurnsMap.entries()).map(([sid, turns]) => ({
    session_id: sid,
    turns_analysis: turns,
  }));

  return {
    completedCount: completedCount || 0,
    recommendations: computeAudienceRecommendations(syntheticRows, completedCount || 0, domain as Domain),
  };
}


