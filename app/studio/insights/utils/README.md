# Data Converter 유틸리티

이 디렉토리의 함수들은 `session_analytics` 테이블의 `analysis_data` JSONB 필드를 
실제 Insights 페이지에서 사용하는 형식으로 변환합니다.

## 실제 데이터 구조 확인 방법

실제 저장된 데이터 구조를 확인하려면 디버그 API를 사용하세요:

```
GET /api/debug/analysis-data-structure?survey_id={survey_id}&purpose={purpose}
```

또는 브라우저에서:
```
http://localhost:3000/api/debug/analysis-data-structure?survey_id=xxx&purpose=product_decision
```

## 데이터 변환 로직

### Product Decision
- `analysis_data`에서 직접 읽는 필드: `repurchaseIntent` / `repurchase_intent`
- `turns_analysis`에서 계산하는 필드: 재구매 의향 분포 (sentiment score 기반)
- 집계하는 필드: `complaint_types`, `improvement_mentions`, `usageContext`, etc.

### Message Decision
- `analysis_data`에서 직접 읽는 필드: `messageAlignment`, `customerLanguage`, etc.
- 집계하는 필드: `expectationGap`, `preExpectation`, `actualImpression`, etc.

### Portfolio Decision
- `analysis_data`에서 직접 읽는 필드: `positionMap`, `comparisonProducts`, etc.
- 집계하는 필드: `switchingContext`, `positionDetails`, etc.

## 필드명 변환 규칙

모달 서버가 camelCase 또는 snake_case로 데이터를 보낼 수 있으므로,
모든 필드 접근 시 두 가지 형식을 모두 지원합니다:

```typescript
const value = data.fieldName || data.field_name;
```

## 데이터 구조 변경 시

모달 서버가 보내는 데이터 구조가 변경되면:
1. `/api/debug/analysis-data-structure`로 실제 구조 확인
2. `dataConverter.ts`의 해당 변환 함수 수정
3. 타입 정의 (`lib/analytics/types.ts`) 확인 및 업데이트

