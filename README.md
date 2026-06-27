# Beautyin.site - Voice Insight Platform

**Last updated:** June 27, 2026

음성 기반 사용자 경험 데이터를 구조화된 인사이트로 변환하는 Voice Insight Platform입니다.

## 서비스 구조

- **공통 서비스명**: Beautyin.site
- **User-facing 앱**: Log (현재: Voice Survey)
- **Brand/Admin 앱**: Studio (향후 추가)
- 동일한 구조를 커뮤니티, 리뷰, CRM 등 다른 사업에도 재사용 가능

## 기술 스택

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Voice API**: OpenAI GPT Realtime Voice API
- **Database**: Supabase (Postgres, Auth, Storage) - 향후 추가

## 현재 기능 (MVP)

### Log - Voice Survey
- 음성 기반 인터뷰 진행
- 실시간 전사 및 대화
- Push-to-talk 방식의 음성 입력
- TTS로 질문 읽기
- 자동 질문 진행
- 전체 대화 스크립트 다운로드

## 프로젝트 구조

```
app/
├─ (log)/
│  └─ voice-survey/        ← 사용자용 Voice Survey
├─ (studio)/
│  └─ dashboard/           ← 향후 브랜드/관리자 대시보드
├─ shared/
│  ├─ components/          ← 공통 컴포넌트
│  ├─ design-system/      ← 디자인 시스템
│  └─ lib/                 ← 공통 유틸리티
├─ api/
│  └─ realtime/           ← OpenAI Realtime API 라우트
└─ data/
   └─ questions.ts        ← 질문 데이터
```

## 디자인 시스템

### 컬러
- **Primary**: Blue (#2563EB)
- **Background**: White / Light Gray (#F9FAFB)
- **Text**: Slate (#0F172A)
- **Border**: Gray (#E5E7EB)

### 스타일 키워드
- AI / Tech / Startup
- Flat + Soft shadow
- Card-based layout
- Ample whitespace
- Minimal animation

자세한 내용은 [DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) 참고

## 시작하기

### 1. 의존성 설치
```bash
npm install
```

### 2. 환경 변수 설정
`.env` 파일을 생성하고 OpenAI API 키를 설정하세요:

```env
OPENAI_API_KEY=your_openai_api_key_here
```

### 3. 개발 서버 실행
```bash
npm run dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)을 열어 확인하세요.

## 아키텍처

자세한 아키텍처 설계는 다음 문서를 참고하세요:

- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) - 전체 시스템 구조
- [DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) - 디자인 시스템
- [MODULE_STRATEGY.md](./docs/MODULE_STRATEGY.md) - 모듈화 전략

## 주요 기능

### Voice Survey
1. **시작**: "Start Survey" 버튼 클릭
2. **대화**: "Hold to Speak" 버튼을 누르고 말하기
3. **진행**: AI 인터뷰어가 자동으로 질문 진행
4. **완료**: 모든 질문 완료 후 스크립트 다운로드

### 질문 관리
- 코어 질문: 필수 질문 (순차 진행)
- 조건부 질문: 특정 응답에 따라 표시

## 언어 지원

- **UI**: EN / KR 토글 지원 (향후)
- **Voice**: 캠페인 단위로 언어 고정 (현재: EN)
- **제한**: 한 캠페인 = 한 언어 (혼합 금지)

## 향후 계획

- [ ] Studio (Brand/Admin) 대시보드
- [ ] Supabase 통합 (Auth, Database, Storage)
- [ ] 커뮤니티 모듈
- [ ] 리뷰 모듈
- [ ] CRM 모듈
- [ ] 다국어 지원 (UI)

## 라이선스

Copyright (c) 2026 Jeongwoo Park. All rights reserved.

This repository is **NOT** released under an open-source license.

- **Evaluation / personal use**: You may view and evaluate the code for non-commercial purposes only.
- **Commercial use** (including running a paid service, client delivery, internal business use, resale, hosting for production, or generating revenue in any form): **requires a separate written agreement** from the copyright holder. No oral statements or informal messages grant Commercial Use rights.

See:
- `LICENSE`
- `COMMERCIAL_LICENSE.md`

## Author / Contact

- **Name**: Jeongwoo Park
- **GitHub**: `2eong0`
- **Email**: `hope20@yonsei.ac.kr`
