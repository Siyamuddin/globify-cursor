'use client';

import Card from '@/app/shared/components/Card';

interface SkeletonCardProps {
  height?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * 스켈레톤 카드 컴포넌트
 * 로딩 중에 표시되는 플레이스홀더
 */
export default function SkeletonCard({ height = 200, className = '', style }: SkeletonCardProps) {
  return (
    <Card className={`animate-pulse ${className}`} style={style}>
      <div className="p-4" style={{ height: `${height}px` }}>
        <div className="h-4 bg-gray-200 rounded w-1/3 mb-4"></div>
        <div className="space-y-3">
          <div className="h-3 bg-gray-200 rounded w-full"></div>
          <div className="h-3 bg-gray-200 rounded w-5/6"></div>
          <div className="h-3 bg-gray-200 rounded w-4/6"></div>
        </div>
      </div>
    </Card>
  );
}

/**
 * 스켈레톤 차트 카드 컴포넌트
 */
export function SkeletonChartCard({ height = 200, className = '', style }: SkeletonCardProps) {
  return (
    <Card className={`animate-pulse ${className}`} style={style}>
      <div className="p-4" style={{ height: `${height}px` }}>
        <div className="h-4 bg-gray-200 rounded w-1/3 mb-4"></div>
        <div className="h-32 bg-gray-100 rounded"></div>
      </div>
    </Card>
  );
}

/**
 * SkeletonCard export (호환성)
 */
export { SkeletonCard };

