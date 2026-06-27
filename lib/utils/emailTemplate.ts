/**
 * 이메일/SMS 템플릿 변수 처리 유틸리티
 */

export interface TemplateVariables {
  survey_url?: string;
  survey_name?: string;
  brand_name?: string;
  customer_name?: string;
  estimated_time?: number;
  product_name?: string;
  [key: string]: string | number | undefined;
}

/**
 * 템플릿 문자열에서 변수를 치환
 * 
 * @param template 템플릿 문자열 (예: "안녕하세요 {{customer_name}}님")
 * @param variables 변수 객체
 * @returns 치환된 문자열
 * 
 * @example
 * replaceTemplateVariables(
 *   "안녕하세요 {{customer_name}}님, {{brand_name}}의 설문에 참여해주세요!",
 *   { customer_name: "홍길동", brand_name: "MyBrand" }
 * )
 * // => "안녕하세요 홍길동님, MyBrand의 설문에 참여해주세요!"
 */
export function replaceTemplateVariables(
  template: string,
  variables: TemplateVariables
): string {
  let result = template;
  
  // {{variable_name}} 형식의 변수 치환
  Object.keys(variables).forEach((key) => {
    const value = variables[key];
    if (value !== undefined && value !== null) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
      result = result.replace(regex, String(value));
    }
  });
  
  // 치환되지 않은 변수는 빈 문자열로 처리 (또는 원본 유지)
  result = result.replace(/\{\{[\w_]+\}\}/g, '');
  
  return result;
}

/**
 * 기본 이메일 템플릿 생성
 */
export function getDefaultEmailTemplate(language: 'ko' | 'en' = 'ko'): string {
  if (language === 'ko') {
    return `안녕하세요 {{customer_name}}님,

{{brand_name}}의 새로운 제품에 대한 의견을 들려주세요!

설문 참여: {{survey_url}}
예상 소요 시간: {{estimated_time}}분

감사합니다.
{{brand_name}} 팀`;
  } else {
    return `Hello {{customer_name}},

We'd love to hear your thoughts on {{brand_name}}'s new product!

Take the survey: {{survey_url}}
Estimated time: {{estimated_time}} minutes

Thank you,
{{brand_name}} Team`;
  }
}

/**
 * 기본 SMS 템플릿 생성
 */
export function getDefaultSMSTemplate(language: 'ko' | 'en' = 'ko'): string {
  if (language === 'ko') {
    return `{{brand_name}} 설문에 참여해주세요! {{survey_url}} (약 {{estimated_time}}분 소요)`;
  } else {
    return `Take {{brand_name}}'s survey: {{survey_url}} (~{{estimated_time}} min)`;
  }
}

/**
 * 사용 가능한 템플릿 변수 목록 반환
 */
export function getAvailableVariables(): Array<{ key: string; description: string; example: string }> {
  return [
    { key: 'survey_url', description: '설문 링크 URL', example: 'https://your-app.com/survey-abc12345' },
    { key: 'survey_name', description: '설문 제목', example: 'New Product Survey' },
    { key: 'brand_name', description: '브랜드 이름', example: 'MyBrand' },
    { key: 'customer_name', description: '고객 이름', example: '홍길동' },
    { key: 'estimated_time', description: '예상 소요 시간 (분)', example: '5' },
    { key: 'product_name', description: '제품 이름', example: 'New Product' },
  ];
}

