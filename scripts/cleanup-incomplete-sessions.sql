-- ============================================================================
-- 완료되지 않은 세션 데이터 정리 SQL 쿼리
-- ============================================================================
-- 
-- 이 쿼리는 다음을 삭제합니다:
-- 1. summary_recommendations가 null인 세션 (완료되지 않은 세션)
-- 2. 관련된 responses 데이터
-- 3. 관련된 response_turns 데이터
-- 4. 관련된 session_analytics 데이터
--
-- 주의: Supabase Storage의 오디오 파일은 별도로 삭제해야 합니다.
--       삭제할 세션 목록을 확인한 후 Storage에서 수동 삭제하거나
--       Supabase Storage API를 사용하여 삭제하세요.
--
-- 사용 방법:
-- 1. 먼저 삭제될 세션 목록 확인 (SELECT 쿼리 실행)
-- 2. 확인 후 실제 삭제 (DELETE 쿼리 실행)
-- ============================================================================

-- ============================================================================
-- 1. 삭제될 세션 목록 확인 (먼저 실행하여 확인)
-- ============================================================================
-- days_old: 삭제할 세션의 최소 일수 (기본값: 7일)
-- 예: 7일 이상 오래된 완료되지 않은 세션만 삭제

WITH cutoff_date AS (
  SELECT NOW() - INTERVAL '7 days' AS cutoff
),
incomplete_sessions AS (
  SELECT 
    s.id,
    s.session_id,
    s.created_at,
    s.summary_recommendations,
    COUNT(r.id) AS response_count,
    COUNT(rt.id) AS turn_count,
    COUNT(sa.id) AS analytics_count
  FROM sessions s
  LEFT JOIN responses r ON r.session_id = s.session_id
  LEFT JOIN response_turns rt ON rt.response_id = r.id
  LEFT JOIN session_analytics sa ON sa.session_id = s.session_id
  CROSS JOIN cutoff_date cd
  WHERE s.summary_recommendations IS NULL
    AND s.created_at < cd.cutoff
  GROUP BY s.id, s.session_id, s.created_at, s.summary_recommendations
)
SELECT 
  id,
  session_id,
  created_at,
  response_count,
  turn_count,
  analytics_count,
  EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400 AS days_old
FROM incomplete_sessions
ORDER BY created_at ASC;

-- ============================================================================
-- 2. 실제 삭제 쿼리 (확인 후 실행)
-- ============================================================================
-- 주의: 이 쿼리는 데이터를 영구적으로 삭제합니다!
-- 먼저 위의 SELECT 쿼리로 확인하세요.

DO $$
DECLARE
  cutoff_date TIMESTAMP WITH TIME ZONE;
  deleted_sessions INTEGER := 0;
  deleted_responses INTEGER := 0;
  deleted_turns INTEGER := 0;
  deleted_analytics INTEGER := 0;
  session_record RECORD;
BEGIN
  -- 삭제할 세션의 최소 일수 (기본값: 7일)
  cutoff_date := NOW() - INTERVAL '7 days';
  
  RAISE NOTICE 'Starting cleanup of incomplete sessions older than %', cutoff_date;
  
  -- 완료되지 않은 세션 찾기
  FOR session_record IN
    SELECT id, session_id
    FROM sessions
    WHERE summary_recommendations IS NULL
      AND created_at < cutoff_date
  LOOP
    -- 1. response_turns 삭제
    WITH response_ids AS (
      SELECT id FROM responses WHERE session_id = session_record.session_id
    )
    DELETE FROM response_turns
    WHERE response_id IN (SELECT id FROM response_ids);
    
    GET DIAGNOSTICS deleted_turns = ROW_COUNT;
    
    -- 2. responses 삭제
    DELETE FROM responses
    WHERE session_id = session_record.session_id;
    
    GET DIAGNOSTICS deleted_responses = ROW_COUNT;
    
    -- 3. session_analytics 삭제
    DELETE FROM session_analytics
    WHERE session_id = session_record.session_id;
    
    GET DIAGNOSTICS deleted_analytics = ROW_COUNT;
    
    -- 4. sessions 삭제 (마지막에 삭제 - 외래 키 제약 때문)
    DELETE FROM sessions
    WHERE id = session_record.id;
    
    deleted_sessions := deleted_sessions + 1;
    
    RAISE NOTICE 'Deleted session %: % responses, % turns, % analytics', 
      session_record.session_id, 
      deleted_responses, 
      deleted_turns, 
      deleted_analytics;
  END LOOP;
  
  RAISE NOTICE 'Cleanup completed: % sessions deleted', deleted_sessions;
END $$;

-- ============================================================================
-- 3. 삭제할 오디오 파일 목록 확인 (Storage에서 수동 삭제 필요)
-- ============================================================================
-- 이 쿼리는 삭제될 세션의 session_id 목록을 반환합니다.
-- 이 session_id를 사용하여 Supabase Storage에서 오디오 파일을 삭제하세요.
-- 
-- Storage 경로 형식:
-- - {session_id}/question_{turnNumber}.webm
-- - {session_id}/answer_{turnNumber}.webm

SELECT 
  s.session_id,
  s.created_at,
  COUNT(DISTINCT r.id) AS response_count,
  COUNT(DISTINCT rt.id) AS turn_count
FROM sessions s
LEFT JOIN responses r ON r.session_id = s.session_id
LEFT JOIN response_turns rt ON rt.response_id = r.id
WHERE s.summary_recommendations IS NULL
  AND s.created_at < NOW() - INTERVAL '7 days'
GROUP BY s.session_id, s.created_at
ORDER BY s.created_at ASC;

-- ============================================================================
-- 4. 특정 일수로 필터링하여 삭제 (예: 30일 이상)
-- ============================================================================
-- days_old 값을 변경하여 원하는 일수로 조정하세요.

DO $$
DECLARE
  days_old INTEGER := 30;  -- 변경 가능
  cutoff_date TIMESTAMP WITH TIME ZONE;
  deleted_sessions INTEGER := 0;
  deleted_responses INTEGER := 0;
  deleted_turns INTEGER := 0;
  deleted_analytics INTEGER := 0;
  session_record RECORD;
BEGIN
  cutoff_date := NOW() - (days_old || ' days')::INTERVAL;
  
  RAISE NOTICE 'Starting cleanup of incomplete sessions older than % days (before %)', days_old, cutoff_date;
  
  FOR session_record IN
    SELECT id, session_id
    FROM sessions
    WHERE summary_recommendations IS NULL
      AND created_at < cutoff_date
  LOOP
    -- response_turns 삭제
    WITH response_ids AS (
      SELECT id FROM responses WHERE session_id = session_record.session_id
    )
    DELETE FROM response_turns
    WHERE response_id IN (SELECT id FROM response_ids);
    
    GET DIAGNOSTICS deleted_turns = ROW_COUNT;
    
    -- responses 삭제
    DELETE FROM responses
    WHERE session_id = session_record.session_id;
    
    GET DIAGNOSTICS deleted_responses = ROW_COUNT;
    
    -- session_analytics 삭제
    DELETE FROM session_analytics
    WHERE session_id = session_record.session_id;
    
    GET DIAGNOSTICS deleted_analytics = ROW_COUNT;
    
    -- sessions 삭제
    DELETE FROM sessions
    WHERE id = session_record.id;
    
    deleted_sessions := deleted_sessions + 1;
  END LOOP;
  
  RAISE NOTICE 'Cleanup completed: % sessions, % responses, % turns, % analytics deleted', 
    deleted_sessions, deleted_responses, deleted_turns, deleted_analytics;
END $$;

