'use client';

/**
 * 마스킹된 텍스트를 스켈레톤 스타일로 표시하는 컴포넌트
 * *** 패턴을 감지하여 스켈레톤 스타일로 렌더링
 */
export default function MaskedText({ text, className = '' }: { text: string; className?: string }) {
  if (!text) return null;

  // *** 패턴을 감지하여 스켈레톤 스타일로 변환
  const parts: React.ReactNode[] = [];
  const regex = /(\*{3,})/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    // 마스킹 전 텍스트 추가
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    // 마스킹된 부분을 스켈레톤 스타일로 표시
    parts.push(
      <span
        key={match.index}
        className="inline-block bg-slate-200 rounded px-1.5 py-0.5 animate-pulse"
        style={{ minWidth: '40px', height: '1.25em' }}
        aria-label="Masked personal information"
      >
        {' '}
      </span>
    );
    lastIndex = regex.lastIndex;
  }

  // 마지막 부분 추가
  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  // 마스킹이 없으면 원본 텍스트 반환
  if (parts.length === 0) {
    return <span className={className}>{text}</span>;
  }

  return <span className={className}>{parts}</span>;
}

