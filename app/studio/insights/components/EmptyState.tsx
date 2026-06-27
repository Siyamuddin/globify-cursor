'use client';

interface EmptyStateProps {
  message?: string;
  height?: number;
  className?: string;
}

/**
 * 빈 상태 컴포넌트
 * 데이터가 없을 때 표시되는 메시지
 */
export default function EmptyState({ 
  message = 'No data available', 
  height = 200,
  className = ''
}: EmptyStateProps) {
  return (
    <div 
      className={`flex items-center justify-center ${className}`}
      style={{ height: `${height}px`, minHeight: `${height}px` }}
    >
      <p className="text-sm text-slate-400 text-center">{message}</p>
    </div>
  );
}

