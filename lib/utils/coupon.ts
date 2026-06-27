/**
 * 쿠폰 코드 생성 유틸리티
 */

/**
 * 랜덤 쿠폰 코드 생성
 * 형식: BEAUTY-XXXX-XXXX (예: BEAUTY-A3B7-C9D2)
 * 
 * @param prefix - 쿠폰 코드 프리픽스 (기본값: 'BEAUTY')
 * @returns 생성된 쿠폰 코드
 */
export function generateCouponCode(prefix: string = 'BEAUTY'): string {
  // 혼동 방지를 위해 0, O, I, 1 제외
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codeLength = 8;
  
  let code = '';
  for (let i = 0; i < codeLength; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  // 4자리씩 나누기
  return `${prefix}-${code.substring(0, 4)}-${code.substring(4, 8)}`;
}

