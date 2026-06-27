/**
 * 통계적 유의성 계산 유틸리티
 * 샘플 크기에 따른 신뢰도와 유의확률 계산
 */

export interface StatisticalSignificance {
  sampleSize: number;
  confidenceLevel: 'insufficient' | 'low' | 'medium' | 'high';
  confidenceScore: number; // 0-100
  marginOfError: number; // ±%
  recommendation: string;
}

/**
 * 샘플 크기 기반 통계적 유의성 계산
 * @param sampleSize 전체 샘플 크기
 * @param confidenceLevel 신뢰수준 (기본 95%)
 */
export function calculateSignificance(
  sampleSize: number,
  confidenceLevel: number = 95
): StatisticalSignificance {
  // 30개 미만: 근거 부족
  if (sampleSize < 30) {
    return {
      sampleSize,
      confidenceLevel: 'insufficient',
      confidenceScore: Math.min(50, (sampleSize / 30) * 50),
      marginOfError: calculateMarginOfError(sampleSize, confidenceLevel),
      recommendation: 'More responses needed for reliable insights. Current data is indicative but not statistically significant.',
    };
  }

  // 30-99: 낮은 신뢰도
  if (sampleSize < 100) {
    const score = 50 + ((sampleSize - 30) / 70) * 20; // 50-70점
    return {
      sampleSize,
      confidenceLevel: 'low',
      confidenceScore: Math.round(score),
      marginOfError: calculateMarginOfError(sampleSize, confidenceLevel),
      recommendation: 'Moderate confidence. Results are directional but should be validated with more data.',
    };
  }

  // 100-299: 중간 신뢰도
  if (sampleSize < 300) {
    const score = 70 + ((sampleSize - 100) / 200) * 20; // 70-90점
    return {
      sampleSize,
      confidenceLevel: 'medium',
      confidenceScore: Math.round(score),
      marginOfError: calculateMarginOfError(sampleSize, confidenceLevel),
      recommendation: 'Good confidence level. Results are reliable for decision-making.',
    };
  }

  // 300 이상: 높은 신뢰도
  const score = 90 + Math.min(10, ((sampleSize - 300) / 200) * 10); // 90-100점
  return {
    sampleSize,
    confidenceLevel: 'high',
    confidenceScore: Math.round(score),
    marginOfError: calculateMarginOfError(sampleSize, confidenceLevel),
    recommendation: 'High confidence. Results are statistically significant and reliable.',
  };
}

/**
 * 마진 오브 에러 계산 (±%)
 * @param sampleSize 샘플 크기
 * @param confidenceLevel 신뢰수준 (95% = 1.96, 90% = 1.65)
 */
function calculateMarginOfError(sampleSize: number, confidenceLevel: number): number {
  const zScore = confidenceLevel === 95 ? 1.96 : confidenceLevel === 90 ? 1.65 : 2.58;
  // 최대 마진 오브 에러 (p = 0.5일 때)
  const margin = (zScore * Math.sqrt(0.5 * (1 - 0.5)) / Math.sqrt(sampleSize)) * 100;
  return Math.round(margin * 10) / 10; // 소수점 1자리
}

/**
 * 비율 데이터의 통계적 유의성 계산
 * @param count 해당 항목의 개수
 * @param total 전체 샘플 크기
 */
export function calculateProportionSignificance(
  count: number,
  total: number
): {
  percentage: number;
  marginOfError: number;
  isSignificant: boolean;
} {
  const percentage = (count / total) * 100;
  const overallSignificance = calculateSignificance(total);
  const marginOfError = overallSignificance.marginOfError;

  // 5% 미만의 비율은 샘플 크기가 충분해도 신뢰도가 낮을 수 있음
  const isSignificant = overallSignificance.confidenceLevel !== 'insufficient' && percentage >= 5;

  return {
    percentage: Math.round(percentage * 10) / 10,
    marginOfError,
    isSignificant,
  };
}

