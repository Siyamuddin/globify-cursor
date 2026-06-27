# Landing Page Design & Structure Prompt

이 프롬프트를 사용하여 랜딩 페이지를 dialogueai.com 스타일의 전문적인 디자인으로 구성할 수 있습니다.

## 전체 디자인 컨셉

**목표**: dialogueai.com과 유사한 깔끔하고 전문적인 랜딩 페이지
- 미니멀하고 깔끔한 디자인
- 밝은 회색 배경 (bg-gray-50)
- 넓은 여백과 깔끔한 타이포그래피
- 내부 페이지(Studio)의 Card 컴포넌트와 일관된 디자인 언어

## 1. 네비게이션 헤더

**위치**: 페이지 최상단, sticky positioning
**스타일**:
- 배경: `bg-white/80 backdrop-blur-md`
- 하단 테두리: `border-b border-gray-200`
- 높이: `h-16`
- 최대 너비: `max-w-7xl mx-auto`
- 패딩: `px-4 sm:px-6 lg:px-8`

**구성 요소**:
- **왼쪽**: 로고 + 브랜드명 "VOIX"
  - 로고: 10x10 rounded-xl, 그라데이션 배경 (#2D19E0 to #4D39F0)
  - 브랜드명: text-xl font-semibold text-gray-900
  - 간격: gap-3
  - 호버 효과: scale-110 transition

- **오른쪽**: 네비게이션 링크
  - 로그인하지 않은 경우:
    - "Sign in" 링크: text-sm font-medium text-gray-700 hover:text-gray-900
    - "Start Trial" 버튼: px-4 py-2, 그라데이션 배경, text-white, rounded-lg
  - 간격: gap-6

## 2. 히어로 섹션

**배경**: `bg-gray-50`
**패딩**: `pt-20 pb-32 sm:pt-32 sm:pb-40`
**최대 너비**: `max-w-5xl mx-auto`
**정렬**: `text-center`

**구성 요소**:

### 2.1 메인 헤드라인
- 텍스트: "Real insights. Real people. Research for everyone."
- 스타일:
  - `text-5xl sm:text-6xl lg:text-7xl`
  - `font-bold text-gray-900`
  - `mb-6 leading-tight tracking-tight`
- 강조: "Real people." 부분은 `text-[#2D19E0]` (브랜드 컬러)

### 2.2 서브헤드라인
- 텍스트: "Source precise participants, execute research studies at scale, and gain immediate understanding—all with intelligent AI assistance."
- 스타일:
  - `text-xl sm:text-2xl text-gray-600`
  - `mb-10 max-w-3xl mx-auto leading-relaxed`

### 2.3 CTA 버튼
- 버튼 1: "Start Trial →"
  - `px-8 py-4 text-base font-semibold text-white rounded-lg`
  - 그라데이션 배경: linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)
  - 호버: scale-105, shadow-lg
- 버튼 2: "Watch Demo"
  - `px-8 py-4 text-base font-semibold text-gray-900 rounded-lg`
  - `border-2 border-gray-300 bg-white`
  - 호버: border-gray-400, shadow-md
- 간격: `gap-4 flex-wrap`

### 2.4 Trusted By 섹션
- 상단 테두리: `mt-16 pt-12 border-t border-gray-200`
- 텍스트: "Trusted by teams at"
  - `text-sm text-gray-500 mb-6`
- 로고 영역: 회사 로고들을 나열 (현재는 placeholder)
  - `flex items-center justify-center gap-8 sm:gap-12 flex-wrap opacity-60`

## 3. 기능 섹션 (Features)

**배경**: `bg-white`
**패딩**: `py-20 sm:py-28`
**최대 너비**: `max-w-7xl mx-auto`

**섹션 헤더**:
- 제목: "Why Beauty Brands Choose VOIX"
  - `text-4xl sm:text-5xl font-bold text-gray-900 mb-4 tracking-tight`
- 설명: "Built specifically for beauty brands targeting US consumers"
  - `text-xl text-gray-600 max-w-2xl mx-auto`
- 하단 여백: `mb-16`

**카드 그리드**: `grid grid-cols-1 md:grid-cols-3 gap-6`

**각 카드** (내부 페이지의 Card 컴포넌트 사용):
- 아이콘 영역:
  - `w-12 h-12 rounded-xl flex items-center justify-center mb-6 shadow-sm`
  - 그라데이션 배경: linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)
  - 흰색 아이콘
- 제목:
  - `text-2xl font-semibold text-gray-900 mb-3`
- 설명:
  - `text-gray-600 leading-relaxed`
- 호버 효과: `hover:shadow-lg transition-all duration-200`

**카드 내용**:
1. **Identify Repeat Buyers**
   - 아이콘: 체크마크 원
   - 설명: "Discover customers with genuine purchase intent through authentic voice feedback from US consumers."

2. **Boost Conversion Rates**
   - 아이콘: 차트 상승
   - 설명: "Transform voice insights into actionable marketing strategies that drive higher conversions."

3. **Optimize Product & Marketing**
   - 아이콘: 달러 기호
   - 설명: "Reduce marketing costs while refining products based on real customer voice insights."

## 4. How It Works 섹션

**배경**: `bg-gray-50`
**패딩**: `py-20 sm:py-28`
**최대 너비**: `max-w-7xl mx-auto`

**섹션 헤더**:
- 제목: "How It Works"
  - `text-4xl sm:text-5xl font-bold text-gray-900 mb-4 tracking-tight`
- 설명: "From purchase to actionable insights in four simple steps"
  - `text-xl text-gray-600 max-w-2xl mx-auto`
- 하단 여백: `mb-16`

**데스크톱 버전** (md 이상):
- 수평선: `absolute top-12 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-gray-300 to-transparent`
- 4단계 가로 배치: `flex justify-between gap-8`

**각 단계**:
- 번호 원형:
  - `w-16 h-16 rounded-full flex items-center justify-center mb-8 shadow-md`
  - 그라데이션 배경: linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)
  - `text-2xl font-bold text-white`
- 아이콘: `text-gray-700 mb-4`
- 제목: `text-lg font-semibold text-gray-900 mb-2`
- 설명: `text-sm text-gray-600 leading-relaxed`

**4단계 내용**:
1. **Customer Purchases** - 쇼핑카트 아이콘
   - "A customer completes a purchase on your website or Shopify store."

2. **Review Link Sent** - 이메일 아이콘
   - "An automated email sends a unique, one-time review link to the customer."

3. **Voice Review** - 마이크 아이콘
   - "The customer shares their experience via voice, guided by your custom questions."

4. **Instant Insights** - 차트 아이콘
   - "AI analyzes responses and delivers actionable insights in real time."

**모바일 버전** (md 미만):
- Card 컴포넌트 사용
- 세로 배치: `space-y-8`
- 각 카드: 번호 원형 + 아이콘 + 제목 + 설명을 가로로 배치

## 5. Customer Stories 섹션

**배경**: `bg-white`
**패딩**: `py-20 sm:py-28`
**최대 너비**: `max-w-7xl mx-auto`

**섹션 헤더**:
- 제목: "Customer trust VOIX"
  - `text-4xl sm:text-5xl font-bold text-gray-900 mb-4 tracking-tight`
- 설명: "See how leading teams uncover insights, validate decisions, and strengthen their connection with customers using VOIX."
  - `text-xl text-gray-600 max-w-2xl mx-auto`
- 하단 여백: `mb-16`

**케이스 스터디 카드 그리드**: `grid grid-cols-1 md:grid-cols-3 gap-6`

**각 카드** (Card 컴포넌트):
- 제목: `text-xl font-semibold text-gray-900 mb-2`
- 링크: `text-gray-600 mb-4` + "Learn more →"
- 호버: `hover:shadow-lg transition-all duration-200`

## 6. 최종 CTA 섹션

**배경**: `bg-gray-50`
**패딩**: `py-20 sm:py-28`
**최대 너비**: `max-w-4xl mx-auto`
**정렬**: `text-center`

**제목**: "Start interviewing your customers today"
- `text-4xl sm:text-5xl font-bold text-gray-900 mb-6 tracking-tight`

**버튼**: "Start Trial →"
- `px-8 py-4 text-base font-semibold text-white rounded-lg`
- 그라데이션 배경: linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)
- 호버: scale-105, shadow-lg

## 7. 푸터

**배경**: `bg-white`
**테두리**: `border-t border-gray-200`
**패딩**: `py-12 px-4 sm:px-6 lg:px-8`

**그리드**: `grid grid-cols-2 md:grid-cols-4 gap-8 mb-8`

**섹션**:
1. **Company**
   - About us
   - Blog
   - Careers

2. **Resources**
   - Contact us

3. **Terms & Policies**
   - Privacy policy
   - Terms of service

4. **Follow us**
   - 소셜 미디어 아이콘 (Instagram, Twitter, LinkedIn)

**저작권**: `border-t border-gray-200 pt-8 text-center`
- "© 2026 VOIX. All rights reserved."
- `text-sm text-gray-500`

## 8. 데모 비디오 모달

**트리거**: "Watch Demo" 버튼 클릭

**모달 스타일**:
- 배경: `fixed inset-0 z-50 bg-black/80 backdrop-blur-sm`
- 컨테이너: `w-full max-w-6xl bg-white rounded-2xl shadow-2xl`
- 닫기 버튼: 우측 상단, 원형, 흰색 배경

**비디오**:
- iframe으로 Arcade 소프트웨어 임베드
- URL: `https://app.arcade.software/share/aJXFgXydgLcs6FONhYGc`
- 비율: 16:9 (paddingBottom: 56.25%)

## 색상 팔레트

- **주요 배경**: `bg-gray-50` (밝은 회색)
- **카드 배경**: `bg-white` (흰색)
- **주요 텍스트**: `text-gray-900` (진한 회색)
- **보조 텍스트**: `text-gray-600` (중간 회색)
- **브랜드 컬러**: `#2D19E0` (진한 파란색)
- **브랜드 그라데이션**: linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)

## 타이포그래피

- **메인 헤드라인**: `text-5xl sm:text-6xl lg:text-7xl font-bold`
- **섹션 제목**: `text-4xl sm:text-5xl font-bold`
- **카드 제목**: `text-2xl font-semibold`
- **본문**: `text-base` 또는 `text-lg`
- **작은 텍스트**: `text-sm`

## 간격 및 레이아웃

- **섹션 간 패딩**: `py-20 sm:py-28`
- **카드 간격**: `gap-6`
- **최대 너비**: `max-w-7xl` (대부분), `max-w-5xl` (히어로), `max-w-4xl` (최종 CTA)
- **좌우 패딩**: `px-4 sm:px-6 lg:px-8`

## 반응형 디자인

- **모바일**: 1열 그리드, 세로 배치
- **태블릿 (md)**: 2-3열 그리드, 가로 배치
- **데스크톱 (lg)**: 최대 너비 제한, 최적화된 간격

## 컴포넌트 사용

- **Card 컴포넌트**: `@/app/shared/components/Card` 사용
- **일관성**: 내부 Studio 페이지와 동일한 디자인 언어 유지

## 구현 시 주의사항

1. 모든 섹션은 `section` 태그 사용
2. 접근성을 위해 적절한 `aria-label` 사용
3. 반응형 디자인을 위해 Tailwind의 반응형 클래스 활용
4. 호버 효과는 부드러운 transition 적용
5. 버튼은 명확한 시각적 피드백 제공 (scale, shadow 변화)

---

이 프롬프트를 사용하여 dialogueai.com 스타일의 전문적인 랜딩 페이지를 구성할 수 있습니다.

