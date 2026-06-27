# Embed 자동 시작 문제 디버깅 가이드

## 문제
iframe Embed에서 설문이 자동으로 시작되어 첫 번째 질문이 바로 나옴 (시작 페이지가 표시되지 않음)

## 네트워크 탭에서 확인할 사항

### 1. 브라우저 개발자 도구 열기
- **Chrome/Edge**: `F12` 또는 `Ctrl+Shift+I` (Mac: `Cmd+Option+I`)
- **Firefox**: `F12` 또는 `Ctrl+Shift+I` (Mac: `Cmd+Option+I`)

### 2. Network 탭 열기
- 개발자 도구 상단의 **Network** 탭 클릭
- **Preserve log** 체크박스 활성화 (페이지 새로고침 시 로그 유지)

### 3. 확인할 요청들

#### A. `/api/gemini/chat` 요청 확인
이 요청이 **자동으로** 발생하는지 확인:

1. **필터링**: Network 탭의 필터에 `gemini` 입력
2. **요청 찾기**: `/api/gemini/chat` 요청 찾기
3. **타이밍 확인**: 
   - 페이지 로드 직후 자동으로 발생하는지?
   - 아니면 "Start" 버튼 클릭 후에 발생하는지?

4. **복사할 정보**:
   - **Request Headers** (요청 헤더)
   - **Request Payload** (요청 본문)
   - **Response** (응답 내용)

#### B. 복사 방법

**방법 1: 전체 요청 정보 복사**
1. `/api/gemini/chat` 요청을 **우클릭**
2. **Copy** → **Copy as cURL** 선택
3. 또는 **Copy** → **Copy as fetch** 선택

**방법 2: 개별 정보 복사**
1. `/api/gemini/chat` 요청 클릭
2. **Headers** 탭에서:
   - **Request Headers** 섹션의 전체 내용 복사
   - **Request Payload** 섹션의 전체 내용 복사
3. **Response** 탭에서:
   - 응답 내용 전체 복사

#### C. 스크린샷
- Network 탭 전체 화면 스크린샷
- `/api/gemini/chat` 요청의 Headers 탭 스크린샷
- `/api/gemini/chat` 요청의 Response 탭 스크린샷

### 4. Console 탭 확인
- **Console** 탭에서 에러 메시지 확인
- 빨간색 에러가 있으면 전체 에러 메시지 복사

### 5. Application 탭 확인
- **Application** 탭 → **Local Storage** → `http://localhost:3000` (또는 해당 도메인)
- `surveyvoice_`로 시작하는 키가 있는지 확인
- 있으면 키 이름과 값 복사

## 전송할 정보

다음 정보를 복사해서 보내주세요:

1. **Network 탭**:
   - `/api/gemini/chat` 요청의 **cURL** 또는 **fetch** 복사본
   - 또는 Headers, Payload, Response 전체 내용

2. **Console 탭**:
   - 에러 메시지 (있는 경우)

3. **Application 탭**:
   - `surveyvoice_`로 시작하는 키 목록 (있는 경우)

4. **스크린샷**:
   - Network 탭 전체 화면
   - Console 탭 (에러가 있는 경우)

## 예상되는 문제

만약 `/api/gemini/chat` 요청이 **페이지 로드 직후 자동으로** 발생한다면:
- `adapter.connect()`가 자동으로 호출되고 있음
- `handleStart`가 자동으로 호출되고 있음
- 또는 다른 로직이 자동으로 설문을 시작하고 있음

이 경우 해당 요청의 **타이밍**과 **호출 스택**을 확인해야 합니다.

