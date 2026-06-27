/**
 * 설문 토큰 관리 (브라우저 스토리지)
 * 
 * 토큰 기반 설문 진행 상태 관리:
 * - 고정된 공통 링크에서 토큰 생성/저장
 * - 재접속 시 스토리지 기반으로 이어서 진행
 * - 설문 완료 시 스토리지 삭제
 */

const STORAGE_KEY_PREFIX = 'surveyvoice_token_';

export interface SurveyTokenData {
  token: string;
  campaignId: string;
  surveyId: string;
  sessionId: string;
  createdAt: number;
  lastActivity: number;
  progress: {
    currentTurnIndex: number;
    completed: boolean;
  };
}

/**
 * 토큰 생성 및 저장
 */
export function createAndStoreToken(
  campaignId: string,
  surveyId: string,
  sessionId: string
): SurveyTokenData {
  const token = `token_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const tokenData: SurveyTokenData = {
    token,
    campaignId,
    surveyId,
    sessionId,
    createdAt: Date.now(),
    lastActivity: Date.now(),
    progress: {
      currentTurnIndex: 0,
      completed: false,
    },
  };

  const storageKey = `${STORAGE_KEY_PREFIX}${campaignId}`;
  try {
    localStorage.setItem(storageKey, JSON.stringify(tokenData));
  } catch (error) {
  }

  return tokenData;
}

/**
 * 저장된 토큰 조회
 */
export function getStoredToken(campaignId: string): SurveyTokenData | null {
  try {
    const storageKey = `${STORAGE_KEY_PREFIX}${campaignId}`;
    const stored = localStorage.getItem(storageKey);
    
    if (!stored) return null;

    const tokenData = JSON.parse(stored) as SurveyTokenData;
    
    // 토큰 만료 확인 (7일)
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    if (Date.now() - tokenData.createdAt > sevenDays) {
      removeToken(campaignId);
      return null;
    }

    return tokenData;
  } catch (error) {
    return null;
  }
}

/**
 * 토큰 업데이트 (진행 상태 저장)
 */
export function updateTokenProgress(
  campaignId: string,
  progress: Partial<SurveyTokenData['progress']>
): void {
  const tokenData = getStoredToken(campaignId);
  if (!tokenData) return;

  tokenData.progress = {
    ...tokenData.progress,
    ...progress,
  };
  tokenData.lastActivity = Date.now();

  const storageKey = `${STORAGE_KEY_PREFIX}${campaignId}`;
  localStorage.setItem(storageKey, JSON.stringify(tokenData));
}

/**
 * 토큰 삭제 (설문 완료 시)
 */
export function removeToken(campaignId: string): void {
  const storageKey = `${STORAGE_KEY_PREFIX}${campaignId}`;
  localStorage.removeItem(storageKey);
}

/**
 * 모든 토큰 삭제 (로그아웃 시 등)
 */
export function clearAllTokens(): void {
  const keys = Object.keys(localStorage);
  keys.forEach(key => {
    if (key.startsWith(STORAGE_KEY_PREFIX)) {
      localStorage.removeItem(key);
    }
  });
}

/**
 * 토큰 존재 여부 확인
 */
export function hasToken(campaignId: string): boolean {
  return getStoredToken(campaignId) !== null;
}

/**
 * Summary Recommendations 저장 (localStorage)
 */
const SUMMARY_STORAGE_KEY_PREFIX = 'surveyvoice_summary_';

export interface SummaryRecommendations {
  summary: string;
  recommendations: Array<{
    product_id: string;
    product_name: string;
    reason: string;
    image_url?: string;
  }>;
}

export function storeSummaryRecommendations(
  surveyId: string,
  data: SummaryRecommendations
): void {
  const storageKey = `${SUMMARY_STORAGE_KEY_PREFIX}${surveyId}`;
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch (error) {
  }
}

/**
 * Summary Recommendations 조회
 */
export function getStoredSummaryRecommendations(
  surveyId: string
): SummaryRecommendations | null {
  try {
    const storageKey = `${SUMMARY_STORAGE_KEY_PREFIX}${surveyId}`;
    const stored = localStorage.getItem(storageKey);
    
    if (!stored) return null;

    return JSON.parse(stored) as SummaryRecommendations;
  } catch (error) {
    return null;
  }
}

/**
 * Summary Recommendations 삭제
 */
export function removeSummaryRecommendations(surveyId: string): void {
  const storageKey = `${SUMMARY_STORAGE_KEY_PREFIX}${surveyId}`;
  localStorage.removeItem(storageKey);
}

