'use client';

import { ReactNode } from 'react';
import { TrendingUp } from 'lucide-react';
import Card from '@/app/shared/components/Card';

interface DashboardCardProps {
  title: string;
  value: string | number;
  change?: {
    value: number;
    trend: 'up' | 'down';
  };
  icon?: ReactNode;
  color?: 'blue' | 'green' | 'purple' | 'red';
  onClick?: () => void;
  live?: boolean; // Live 인디케이터 (Last 15 min용)
  description?: string; // 카드 설명
  className?: string;
  style?: React.CSSProperties;
}

export default function DashboardCard({
  title,
  value,
  change,
  icon,
  color = 'blue',
  onClick,
  live = false,
  description,
  className = '',
  style,
}: DashboardCardProps) {
  const colorClasses = {
    blue: 'bg-blue-50 border-blue-200 text-blue-600',
    green: 'bg-green-50 border-green-200 text-green-600',
    purple: 'bg-purple-50 border-purple-200 text-purple-600',
    red: 'bg-red-50 border-red-200 text-red-600',
  };

  const changeColorClasses = {
    up: 'text-green-600',
    down: 'text-red-600',
  };

  return (
    <Card
      onClick={onClick}
      className={`${onClick ? 'cursor-pointer hover:shadow-md transition-all duration-200' : ''} ${className}`}
      style={style}
    >
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-medium text-slate-600">{title}</h3>
          {description && (
            <p className="text-xs text-slate-400 mt-0.5">{description}</p>
          )}
        </div>
        {icon && (
          <div className={`w-10 h-10 rounded-lg border flex items-center justify-center flex-shrink-0 ${colorClasses[color]}`}>
            {icon}
          </div>
        )}
      </div>
      
      <div className="space-y-1">
        <p className="text-3xl font-semibold tabular-nums text-slate-900 mb-1">{value}</p>
        {change && (
          <div className="flex items-center gap-1 text-sm">
            <TrendingUp className={`w-4 h-4 ${changeColorClasses[change.trend]}`} />
            <span className={`font-medium ${changeColorClasses[change.trend]}`}>
              {change.trend === 'up' ? '+' : '-'}{Math.abs(change.value)}%
            </span>
            <span className="text-slate-500">vs yesterday</span>
          </div>
        )}
        {live && (
          <div className="flex items-center gap-1 text-sm">
            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
            <span className="text-slate-500">Live</span>
          </div>
        )}
      </div>
    </Card>
  );
}
