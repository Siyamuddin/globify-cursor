/**
 * 실시간 분석 데이터 검증 유틸리티
 * 
 * 분석 결과의 신빙성을 보장하기 위한 검증 로직
 */

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * 응답 데이터 검증
 */
export function validateResponse(response: any): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 필수 필드 확인
  if (!response.id) {
    errors.push('Response ID is missing');
  }

  if (!response.transcript || typeof response.transcript !== 'string') {
    errors.push('Transcript is missing or invalid');
  } else {
    // Transcript 최소 길이 확인
    const transcriptLength = response.transcript.trim().length;
    if (transcriptLength < 10) {
      warnings.push('Transcript is too short (may not be meaningful)');
    }
    if (transcriptLength > 10000) {
      warnings.push('Transcript is very long (may contain errors)');
    }
  }

  // Session ID 확인
  if (!response.session_id) {
    errors.push('Session ID is missing');
  }

  // Survey ID 확인
  if (!response.survey_id) {
    errors.push('Survey ID is missing');
  }

  // Response turns 확인
  if (response.response_turns && Array.isArray(response.response_turns)) {
    if (response.response_turns.length === 0) {
      warnings.push('No response turns found');
    }

    // 각 turn 검증
    response.response_turns.forEach((turn: any, index: number) => {
      if (!turn.answer_text || turn.answer_text.trim().length < 1) {
        errors.push(`Turn ${index + 1}: Answer text is missing`);
      }
      if (!turn.turn_number || turn.turn_number < 1) {
        warnings.push(`Turn ${index + 1}: Invalid turn number`);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * 세션 데이터 검증
 */
export function validateSession(session: any): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!session.session_id) {
    errors.push('Session ID is missing');
  }

  // 완료 여부 확인
  if (!session.completed_at) {
    errors.push('Session is not completed');
  }

  if (!session.summary_recommendations) {
    errors.push('Session summary_recommendations is missing');
  }

  // 완료 시간이 너무 오래된 경우 경고
  if (session.completed_at) {
    const completedAt = new Date(session.completed_at);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    if (completedAt < thirtyDaysAgo) {
      warnings.push('Session completed more than 30 days ago (may be outdated)');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * 분석 결과 검증
 */
export function validateInsights(insights: any, purpose: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!insights) {
    errors.push('Insights data is missing');
    return { valid: false, errors, warnings };
  }

  if (insights.purpose !== purpose) {
    errors.push(`Purpose mismatch: expected ${purpose}, got ${insights.purpose}`);
  }

  // Purpose별 필수 필드 확인
  switch (purpose) {
    case 'product_decision':
      if (typeof insights.repurchaseIntent !== 'number') {
        warnings.push('repurchaseIntent is missing or invalid');
      }
      if (!insights.complaintTypes || !Array.isArray(insights.complaintTypes)) {
        warnings.push('complaintTypes is missing or invalid');
      }
      break;

    case 'message_decision':
      if (!insights.messageAlignment || !Array.isArray(insights.messageAlignment)) {
        warnings.push('messageAlignment is missing or invalid');
      }
      if (!insights.customerLanguage || !Array.isArray(insights.customerLanguage)) {
        warnings.push('customerLanguage is missing or invalid');
      }
      break;

    case 'portfolio_decision':
      if (typeof insights.repurchaseIntent !== 'number') {
        warnings.push('repurchaseIntent is missing or invalid');
      }
      if (!insights.positionMap || typeof insights.positionMap !== 'object') {
        warnings.push('positionMap is missing or invalid');
      }
      break;
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * 응답 배열 검증 (배치 검증)
 */
export function validateResponses(responses: any[]): {
  valid: any[];
  invalid: Array<{ response: any; errors: string[] }>;
  warnings: string[];
} {
  const valid: any[] = [];
  const invalid: Array<{ response: any; errors: string[] }> = [];
  const allWarnings: string[] = [];

  responses.forEach((response) => {
    const validation = validateResponse(response);
    
    if (validation.valid) {
      valid.push(response);
      allWarnings.push(...validation.warnings);
    } else {
      invalid.push({
        response,
        errors: validation.errors,
      });
    }
  });

  return {
    valid,
    invalid,
    warnings: allWarnings,
  };
}

/**
 * 최소 응답 수 확인
 */
export function checkMinimumResponses(
  responseCount: number,
  minRequired: number = 3
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (responseCount < minRequired) {
    warnings.push(
      `Insufficient responses for reliable analysis: ${responseCount} < ${minRequired}. Results may not be statistically significant.`
    );
  }

  if (responseCount === 0) {
    errors.push('No responses available for analysis');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

