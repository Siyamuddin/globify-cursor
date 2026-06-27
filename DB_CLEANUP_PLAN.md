# Database Cleanup Plan

## 🎯 목표
- 사용되지 않는 테이블/컬럼 제거
- 스키마 최적화
- 기존 서비스 100% 유지

---

## 📊 현재 상태 분석

### ✅ 사용되는 테이블 (유지)
1. **users** - 인증 및 프로필
2. **brands** - Studio 사용자
3. **products** - 제품 정보
4. **surveys** - 설문지
5. **survey_turns** - 질문 템플릿
6. **campaigns** - 캠페인
7. **sessions** - 세션 추적
8. **responses** - 응답 데이터
9. **response_turns** - 질문별 응답
10. **session_analytics** - 분석 결과 (Modal API)
11. **masked_response_turns** - PII 마스킹 데이터
12. **coupons** - 쿠폰 관리
13. **reports** - 생성된 리포트

### ❌ 사용되지 않는 테이블 (삭제 대상)
1. **aggregations** - 집계 데이터 (코드에서 전혀 사용 안 함)
   - 0개의 INSERT
   - 0개의 SELECT
   - **삭제 안전함**

---

## 📋 사용되지 않는 컬럼 분석

### 1. **sessions 테이블**
| 컬럼 | 사용 여부 | 결정 |
|------|-----------|------|
| `device_info` | ✅ 저장됨, ❌ 읽지 않음 | 유지 (향후 분석 가능) |
| `language` | ✅ 사용됨 | 유지 |
| `reward_code` | ✅ 쿠폰에서 사용 | 유지 |

### 2. **responses 테이블**
| 컬럼 | 사용 여부 | 결정 |
|------|-----------|------|
| `extracted_slots` | ✅ 저장됨, ❌ 읽지 않음 | 유지 (Modal 분석 후 사용) |
| `themes` | ❌ 전혀 사용 안 함 | **삭제 고려** |
| `intent_score` | ❌ 사용 안 함 | **삭제 고려** |
| `sentiment` | ❌ 사용 안 함 | **삭제 고려** |

**참고**: `intent_score`, `sentiment`, `themes`는 초기 설계에서 계획했지만, 
실제로는 `session_analytics` 테이블에서 Modal API가 생성한 분석 결과를 사용 중

### 3. **users 테이블**
| 컬럼 | 사용 여부 | 결정 |
|------|-----------|------|
| `brand_approval_status` | ❌ 거의 사용 안 함 | **삭제 고려** |
| `brand_website` | ⚠️ 설정 페이지에서만 사용 | 유지 |
| `profile_image_url` | ⚠️ 설정 페이지에서만 사용 | 유지 |
| `brand_name` | ✅ 사용됨 | 유지 |
| `brand_image_url` | ✅ 사용됨 | 유지 |

### 4. **response_turns 테이블**
| 컬럼 | 사용 여부 | 결정 |
|------|-----------|------|
| `metadata` | ❌ 사용 안 함 | 유지 (JSONB, 확장 가능) |
| `confidence` | ✅ 응답 시간 저장용 | 유지 |

### 5. **campaigns 테이블**
| 컬럼 | 사용 여부 | 결정 |
|------|-----------|------|
| `reward_enabled` | ✅ 쿠폰 기능 | 유지 |
| `product_id` | ✅ 분석용 | 유지 |
| 모든 컬럼 | ✅ 사용 중 | 유지 |

---

## 🗑️ 삭제 계획

### Phase 1: 안전한 삭제 (즉시 가능)
1. **aggregations 테이블 전체** ✅
   - 전혀 사용되지 않음
   - 의존성 없음

### Phase 2: 보수적 삭제 (신중히)
1. **responses.themes** (TEXT[]) ⚠️
   - 사용되지 않음, 하지만 JSONB 변환 고려 가능
   
2. **responses.intent_score** (NUMERIC) ⚠️
   - session_analytics에서 동일 데이터 존재
   
3. **responses.sentiment** (TEXT) ⚠️
   - session_analytics에서 동일 데이터 존재

4. **users.brand_approval_status** ⚠️
   - 승인 프로세스 미사용

---

## 🚀 실행 계획

### Step 1: 안전한 삭제 (즉시)
```sql
-- Migration: 031_cleanup_unused_tables.sql
DROP TABLE IF EXISTS aggregations CASCADE;
```

### Step 2: 인덱스 정리
```sql
-- 사용되지 않는 인덱스 제거 (aggregations 관련)
-- (aggregations 테이블 삭제 시 자동 삭제됨)
```

### Step 3: 보수적 컬럼 삭제 (선택사항)
```sql
-- Migration: 032_cleanup_unused_columns.sql (선택)
ALTER TABLE responses DROP COLUMN IF EXISTS themes;
ALTER TABLE responses DROP COLUMN IF EXISTS intent_score;
ALTER TABLE responses DROP COLUMN IF EXISTS sentiment;

-- users 테이블 정리 (선택)
ALTER TABLE users DROP COLUMN IF EXISTS brand_approval_status;
```

---

## ⚠️ 주의사항

### 유지해야 할 컬럼 (미래 사용 가능)
1. **device_info**: 향후 디바이스별 분석 가능
2. **extracted_slots**: Modal API 호출 전 임시 저장, Gemini 추출 데이터
3. **metadata**: JSONB 확장 필드

### 삭제하면 안 되는 것
1. ✅ **session_analytics**: Modal API 결과 저장 (핵심!)
2. ✅ **masked_response_turns**: PII 마스킹 데이터 (중요!)
3. ✅ **coupons**: 쿠폰 기능 (활성)
4. ✅ **reports**: 리포트 생성 결과 (활성)

---

## 📊 예상 효과

### Before
- 테이블 수: 13개
- 사용되지 않는 테이블: 1개 (aggregations)
- 사용되지 않는 컬럼: 3-4개

### After (Phase 1만 실행)
- 테이블 수: 12개 ✅
- 사용되지 않는 테이블: 0개 ✅
- 사용되지 않는 컬럼: 3-4개 (보수적 유지)

### After (Phase 1 + 2 실행)
- 테이블 수: 12개 ✅
- 사용되지 않는 테이블: 0개 ✅
- 사용되지 않는 컬럼: 0개 ✅

---

## ✅ 권장사항

### 즉시 실행 (안전)
1. ✅ **aggregations 테이블 삭제**

### 보수적 접근 (나중에)
1. ⚠️ **responses.themes 삭제** (3개월 후 재검토)
2. ⚠️ **responses.intent_score 삭제** (3개월 후 재검토)
3. ⚠️ **responses.sentiment 삭제** (3개월 후 재검토)

### 유지 (미래 사용 가능성)
1. ✅ **device_info** - 디바이스 분석
2. ✅ **extracted_slots** - Gemini 추출
3. ✅ **metadata** - 확장성

---

## 🎯 다음 단계

1. **Phase 1 실행**: aggregations 테이블 삭제
2. **언어 지원 추가**: language 컬럼 활용
3. **3개월 후 재검토**: Phase 2 실행 여부 결정

---

## 📝 마이그레이션 파일

### 031_cleanup_unused_tables.sql (즉시 실행)
```sql
-- Drop unused aggregations table
DROP TABLE IF EXISTS aggregations CASCADE;
```

### 032_cleanup_unused_columns.sql (선택, 3개월 후)
```sql
-- Remove unused columns from responses table
-- (Only execute after confirming they are still unused)
ALTER TABLE responses DROP COLUMN IF EXISTS themes;
ALTER TABLE responses DROP COLUMN IF EXISTS intent_score;
ALTER TABLE responses DROP COLUMN IF EXISTS sentiment;

-- Remove unused approval status from users
ALTER TABLE users DROP COLUMN IF EXISTS brand_approval_status;
```

