/**
 * 개인정보 마스킹 및 블러 처리 유틸리티
 * 스튜디오 페이지에서 개인정보를 안전하게 표시하기 위한 함수들
 */

interface PersonalInfo {
  name?: string | null;
  age_range?: string | null;
  gender?: string | null;
  location?: string | null;
  skin_type?: string | null;
  skin_concerns?: string[] | null;
}

/**
 * 개인정보 객체에서 민감한 정보를 마스킹
 */
export function maskPersonalInfo(personalInfo: PersonalInfo | null | undefined): PersonalInfo | null {
  if (!personalInfo) return null;

  return {
    name: personalInfo.name ? '***' : null,
    age_range: personalInfo.age_range ? '***' : null,
    gender: personalInfo.gender ? '***' : null,
    location: personalInfo.location ? '***' : null,
    skin_type: personalInfo.skin_type ? '***' : null,
    skin_concerns: personalInfo.skin_concerns ? ['***'] : null,
  };
}

/**
 * 텍스트에서 개인정보 패턴을 찾아 마스킹
 * 이름, 위치, 주소, 나이, 성별 등의 패턴을 감지하여 블러 처리
 */
export function maskPersonalInfoInText(text: string, personalInfo?: PersonalInfo | null): string {
  if (!text) return text;

  let maskedText = text;

  // 0. Extremely common "single value" answers in personal info turns (e.g., "26")
  // We keep this conservative: only 2-digit ages in a plausible human range.
  // This prevents leaks when a user answers age with just a number (no surrounding context).
  {
    const trimmed = maskedText.trim();
    const m = trimmed.match(/^(\d{1,2})[.!?]?$/
    );
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n >= 13 && n <= 100) {
        return '***';
      }
    }
  }

  // 1. personalInfo 객체에서 추출된 정보 마스킹 (정확한 값)
  if (personalInfo) {
    if (personalInfo.name) {
      // 이름을 다양한 패턴으로 마스킹
      const namePatterns = [
        new RegExp(`\\b${escapeRegex(personalInfo.name)}\\b`, 'gi'),
        new RegExp(`I'm ${escapeRegex(personalInfo.name)}`, 'gi'),
        new RegExp(`I am ${escapeRegex(personalInfo.name)}`, 'gi'),
        new RegExp(`My name is ${escapeRegex(personalInfo.name)}`, 'gi'),
        new RegExp(`This is ${escapeRegex(personalInfo.name)}`, 'gi'),
        new RegExp(`called ${escapeRegex(personalInfo.name)}`, 'gi'),
      ];
      namePatterns.forEach(pattern => {
        maskedText = maskedText.replace(pattern, '***');
      });
    }

    if (personalInfo.location) {
      // 위치 정보 마스킹
      const locationPatterns = [
        new RegExp(`\\b${escapeRegex(personalInfo.location)}\\b`, 'gi'),
        new RegExp(`in ${escapeRegex(personalInfo.location)}`, 'gi'),
        new RegExp(`from ${escapeRegex(personalInfo.location)}`, 'gi'),
        new RegExp(`live in ${escapeRegex(personalInfo.location)}`, 'gi'),
        new RegExp(`located in ${escapeRegex(personalInfo.location)}`, 'gi'),
        new RegExp(`based in ${escapeRegex(personalInfo.location)}`, 'gi'),
      ];
      locationPatterns.forEach(pattern => {
        maskedText = maskedText.replace(pattern, '***');
      });
    }

    if (personalInfo.age_range) {
      // 나이 범위 마스킹
      const agePatterns = [
        new RegExp(`\\b${escapeRegex(personalInfo.age_range)}\\b`, 'gi'),
        new RegExp(`in my ${escapeRegex(personalInfo.age_range)}`, 'gi'),
        new RegExp(`in the ${escapeRegex(personalInfo.age_range)}`, 'gi'),
        new RegExp(`I'm in my ${escapeRegex(personalInfo.age_range)}`, 'gi'),
        new RegExp(`I am in my ${escapeRegex(personalInfo.age_range)}`, 'gi'),
      ];
      agePatterns.forEach(pattern => {
        maskedText = maskedText.replace(pattern, '***');
      });
    }

    if (personalInfo.gender) {
      // 성별 마스킹
      const genderPatterns = [
        new RegExp(`\\b${escapeRegex(personalInfo.gender)}\\b`, 'gi'),
        new RegExp(`I'm ${escapeRegex(personalInfo.gender)}`, 'gi'),
        new RegExp(`I am ${escapeRegex(personalInfo.gender)}`, 'gi'),
      ];
      genderPatterns.forEach(pattern => {
        maskedText = maskedText.replace(pattern, '***');
      });
    }
  }

  // 2. 일반적인 나이 패턴 마스킹 (personalInfo 없어도 감지)
  // 나이 범위 패턴 (20s, 30s, 40s 등)
  maskedText = maskedText.replace(/\b(?:in my |in the |I'm in my |I am in my )?(?:early |mid |late )?(?:twenties|20s|thirties|30s|forties|40s|fifties|50s|sixties|60s|seventies|70s)\b/gi, '***');
  
  // 구체적인 나이 (I'm 25, I am 30 등)
  maskedText = maskedText.replace(/\b(?:I'm |I am |I'm |age |aged )(\d{1,2})\b/gi, (match, age) => {
    const ageNum = parseInt(age);
    if (ageNum >= 13 && ageNum <= 100) {
      return '***';
    }
    return match;
  });

  // Age echoed back by the interviewer without explicit "I'm/age" keyword
  // e.g., "Okay, 22. What's your gender?"
  maskedText = maskedText.replace(/\b(?:okay|ok|thanks)[,]?\s*(\d{1,2})\b/gi, (match, age) => {
    const ageNum = parseInt(age);
    if (Number.isFinite(ageNum) && ageNum >= 13 && ageNum <= 100) {
      return match.replace(age, '***');
    }
    return match;
  });

  // If a 2-digit number appears right before a gender question, treat it as echoed age
  maskedText = maskedText.replace(/\b(\d{1,2})\b(?=[^\n]{0,60}\b(?:what'?s your gender|what is your gender|gender\?)\b)/gi, (match, age) => {
    const ageNum = parseInt(age, 10);
    if (Number.isFinite(ageNum) && ageNum >= 13 && ageNum <= 100) return '***';
    return match;
  });
  
  // 나이 관련 표현
  maskedText = maskedText.replace(/\b(?:years old|years of age|y\.o\.|yo)\b/gi, '***');

  // 3. 일반적인 성별 패턴 마스킹
  maskedText = maskedText.replace(/\b(?:I'm |I am |I identify as |gender is |sex is )?(?:male|female|man|woman|boy|girl|guy|gentleman|gentlewoman|non-binary|nonbinary|transgender|trans|cisgender|cis)\b/gi, (match) => {
    // 문맥상 성별을 나타내는 경우만 마스킹
    const context = match.toLowerCase();
    if (context.includes('male') || context.includes('female') || 
        context.includes('gender') || context.includes('sex') ||
        context.includes('identify')) {
      return '***';
    }
    return match;
  });

  // 4. 일반적인 위치/지역 패턴 마스킹
  // 미국 주 이름들
  const usStates = [
    'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware',
    'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky',
    'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi',
    'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico',
    'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania',
    'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont',
    'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming'
  ];
  
  usStates.forEach(state => {
    const patterns = [
      new RegExp(`\\b(?:in |from |live in |located in |based in )${state}\\b`, 'gi'),
      new RegExp(`\\b${state}(?: state)?\\b`, 'gi'),
    ];
    patterns.forEach(pattern => {
      maskedText = maskedText.replace(pattern, '***');
    });
  });

  // 주요 도시 이름들
  const majorCities = [
    'New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix', 'Philadelphia', 'San Antonio',
    'San Diego', 'Dallas', 'San Jose', 'Austin', 'Jacksonville', 'San Francisco', 'Indianapolis',
    'Columbus', 'Fort Worth', 'Charlotte', 'Seattle', 'Denver', 'Washington', 'Boston', 'El Paso',
    'Nashville', 'Detroit', 'Oklahoma City', 'Portland', 'Las Vegas', 'Memphis', 'Louisville',
    'Baltimore', 'Milwaukee', 'Albuquerque', 'Tucson', 'Fresno', 'Sacramento', 'Kansas City',
    'Mesa', 'Atlanta', 'Omaha', 'Colorado Springs', 'Raleigh', 'Miami', 'Long Beach', 'Virginia Beach',
    'Oakland', 'Minneapolis', 'Tulsa', 'Tampa', 'Arlington', 'New Orleans', 'Wichita', 'Cleveland',
    'Bakersfield', 'Tampa', 'Aurora', 'Honolulu', 'Anaheim', 'Santa Ana', 'St. Louis', 'Corpus Christi',
    'Riverside', 'Lexington', 'Pittsburgh', 'Anchorage', 'Stockton', 'Cincinnati', 'St. Paul', 'Toledo',
    'Greensboro', 'Newark', 'Plano', 'Henderson', 'Lincoln', 'Buffalo', 'Jersey City', 'Chula Vista',
    'Fort Wayne', 'Orlando', 'St. Petersburg', 'Chandler', 'Laredo', 'Norfolk', 'Durham', 'Madison',
    'Lubbock', 'Irvine', 'Winston-Salem', 'Glendale', 'Garland', 'Hialeah', 'Reno', 'Chesapeake',
    'Gilbert', 'Baton Rouge', 'Irving', 'Scottsdale', 'North Las Vegas', 'Fremont', 'Boise', 'Richmond'
  ];
  
  majorCities.forEach(city => {
    const patterns = [
      new RegExp(`\\b(?:in |from |live in |located in |based in )${escapeRegex(city)}\\b`, 'gi'),
      new RegExp(`\\b${escapeRegex(city)}\\b`, 'gi'),
    ];
    patterns.forEach(pattern => {
      maskedText = maskedText.replace(pattern, '***');
    });
  });

  // 국가 이름들
  const countries = [
    'United States', 'USA', 'US', 'Canada', 'Mexico', 'United Kingdom', 'UK', 'France', 'Germany',
    'Italy', 'Spain', 'Japan', 'China', 'South Korea', 'Korea', 'India', 'Australia', 'Brazil',
    'Russia', 'Argentina', 'Chile', 'Colombia', 'Peru', 'Venezuela', 'Netherlands', 'Belgium',
    'Switzerland', 'Austria', 'Sweden', 'Norway', 'Denmark', 'Finland', 'Poland', 'Greece',
    'Portugal', 'Ireland', 'New Zealand', 'Singapore', 'Thailand', 'Vietnam', 'Philippines',
    'Indonesia', 'Malaysia', 'Taiwan', 'Hong Kong'
  ];
  
  countries.forEach(country => {
    const patterns = [
      new RegExp(`\\b(?:in |from |live in |located in |based in )${escapeRegex(country)}\\b`, 'gi'),
      new RegExp(`\\b${escapeRegex(country)}\\b`, 'gi'),
    ];
    patterns.forEach(pattern => {
      maskedText = maskedText.replace(pattern, '***');
    });
  });

  // 위치 관련 일반 표현
  maskedText = maskedText.replace(/\b(?:I live in |I'm from |I am from |located in |based in |reside in )([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\b/g, '***');

  // 5. 일반적인 개인정보 패턴 마스킹 (이메일, 전화번호, 주소 등)
  // 이메일
  maskedText = maskedText.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '***@***.***');
  
  // 전화번호 (미국 형식)
  maskedText = maskedText.replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, '***-***-****');
  
  // 주소 패턴 (숫자 + Street/St/Avenue/Ave 등)
  maskedText = maskedText.replace(/\b\d+\s+[A-Za-z\s]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Place|Pl|Way|Circle|Cir)\b/gi, '***');
  
  // 우편번호 (5자리 또는 5-4 형식)
  maskedText = maskedText.replace(/\b\d{5}(?:-\d{4})?\b/g, '*****');

  // 6. 이름 패턴 마스킹 (일반적인 이름 패턴)
  // "I'm [Name]", "My name is [Name]" 등의 패턴
  maskedText = maskedText.replace(/\b(?:I'm |I am |My name is |This is |called |named )([A-Z][a-z]{2,})\b/g, (match, name) => {
    // 일반적인 단어가 아닌 경우만 마스킹 (예: "I'm happy"는 제외)
    const commonWords = ['happy', 'sad', 'glad', 'sure', 'fine', 'good', 'well', 'here', 'there', 'ready', 'sorry'];
    if (!commonWords.includes(name.toLowerCase())) {
      return '***';
    }
    return match;
  });

  return maskedText;
}

/**
 * 정규식 특수문자 이스케이프
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 개인정보가 포함된 필드를 스켈레톤 처리
 * 실제 값 대신 스켈레톤 UI를 표시하기 위한 플래그
 */
export function shouldShowSkeleton(field: string): boolean {
  const sensitiveFields = ['name', 'location', 'age_range', 'gender', 'address', 'phone', 'email'];
  return sensitiveFields.includes(field.toLowerCase());
}

