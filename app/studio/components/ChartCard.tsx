'use client';

import { ReactNode } from 'react';
import Card from '@/app/shared/components/Card';
import { Info } from 'lucide-react';

interface ChartCardProps {
  title: string;
  children: ReactNode;
  height?: number | 'auto';
  actions?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  description?: string;
  onInfoClick?: () => void;
}

export default function ChartCard({
  title,
  children,
  height = 300,
  actions,
  className = '',
  style,
  description,
  onInfoClick,
}: ChartCardProps) {
  const renderDescription = (text: string) => {
    // Support simple bold markers like **important** without showing raw asterisks.
    const parts = text.split('**');
    return parts.map((part, idx) =>
      idx % 2 === 1 ? (
        <strong key={idx} className="font-semibold text-slate-600">
          {part}
        </strong>
      ) : (
        <span key={idx}>{part}</span>
      )
    );
  };

  return (
    <Card className={className} style={style}>
      <div className="flex items-start justify-between mb-3 min-w-0 gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
          {description && (
            <p className="text-xs text-slate-500 mt-0.5 whitespace-normal break-words leading-snug">
              {renderDescription(description)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {description && onInfoClick && (
            <button
              onClick={onInfoClick}
              className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
              title="Learn more"
            >
              <Info className="w-4 h-4" />
            </button>
          )}
          {actions && <div>{actions}</div>}
        </div>
      </div>
      <div 
        style={height === 'auto' ? undefined : { height: `${height}px` }} 
        className={height === 'auto' ? 'flex flex-col' : 'flex flex-col overflow-hidden'}
      >
        {children}
      </div>
    </Card>
  );
}

