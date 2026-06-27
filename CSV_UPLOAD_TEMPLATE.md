# CSV 일괄 업로드 템플릿

제품을 일괄적으로 업로드할 수 있는 CSV 파일 형식 가이드입니다.

## CSV 파일 형식

### 필수 컬럼
- `product_name`: 제품명 (필수)
- `list_image_url`: 제품 이미지 URL (필수, 빈 값 가능)
- `ingredients`: 성분 및 제품 설명 (필수, 빈 값 가능)

### 선택 컬럼
- `domain`: 제품 도메인 (선택사항, 기본값: `beauty`)
  - 가능한 값: `beauty`, `electronics`, `electronics_shaver`

## 예시 CSV

### 기본 (domain 없이)
```csv
product_name,list_image_url,ingredients
"Hydrating Serum","https://example.com/serum.jpg","Hyaluronic acid, Niacinamide, Vitamin E"
"Gentle Cleanser","https://example.com/cleanser.jpg","Glycerin, Ceramides, pH 5.5"
"Anti-aging Cream","","Retinol, Peptides, Antioxidants"
```

### domain 포함
```csv
product_name,list_image_url,ingredients,domain
"Hydrating Serum","https://example.com/serum.jpg","Hyaluronic acid, Niacinamide, Vitamin E","beauty"
"Electric Shaver Pro","https://example.com/shaver.jpg","5-blade system, waterproof, rechargeable battery","electronics_shaver"
"Gentle Cleanser","https://example.com/cleanser.jpg","Glycerin, Ceramides, pH 5.5","beauty"
```

## 자동 추출 정보

AI(GPT-4)가 자동으로 다음 정보를 추출합니다:
- **Category**: 제품 카테고리 (Serum, Cleanser, Cream 등)
- **Key Benefits**: 주요 효능 3-5개
- **Key Ingredients**: 주요 성분 3-7개
- **Target Skin Type**: 타겟 피부 타입 또는 고민
- **Description**: 제품 설명 (2-3문장)

## 업로드 방법

1. Studio → Products 페이지 이동
2. "Upload CSV" 버튼 클릭
3. CSV 파일 선택
4. 자동으로 제품 생성 시작
5. 진행 상황 확인 및 결과 확인

## 주의사항

- CSV 파일은 UTF-8 인코딩으로 저장해야 합니다
- 제품명이 중복되면 해당 행은 스킵됩니다
- OpenAI API 호출 제한으로 인해 각 제품 사이에 0.5초 딜레이가 있습니다
- 이미지 URL은 공개적으로 접근 가능해야 합니다
- `domain`을 지정하지 않으면 자동으로 `beauty`로 설정됩니다

## Domain 값 정규화

입력한 domain 값은 자동으로 정규화됩니다:
- `beauty`, `Beauty`, `BEAUTY`, `skincare`, `cosmetics` → `beauty`
- `electronics`, `Electronics`, `shaver`, `electronics_shaver` → `electronics_shaver`

## 에러 처리

- 파싱 실패, 중복 제품, API 에러 등은 개별적으로 기록됩니다
- 업로드 완료 후 성공/실패 통계를 확인할 수 있습니다
- 실패한 제품은 다시 업로드할 수 있습니다

