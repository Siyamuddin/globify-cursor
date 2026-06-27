'use client';

import { ReactNode } from 'react';
import { cn } from '@/app/lib/utils';

interface CardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  variant?: 'default' | 'highlight';
  style?: React.CSSProperties;
}

export default function Card({ 
  children, 
  className = '', 
  onClick,
  variant = 'default',
  style
}: CardProps) {
  const baseClasses = 'rounded-xl border border-gray-200 bg-white shadow-sm p-6 transition-all duration-200 overflow-hidden';
  const variantClasses = {
    default: 'hover:shadow-md',
    highlight: 'border-blue-200 bg-blue-50 hover:shadow-md hover:border-blue-300',
  };
  const interactiveClasses = onClick ? 'cursor-pointer active:scale-[0.98]' : '';

  return (
    <div
      onClick={onClick}
      style={style}
      className={cn(
        baseClasses,
        variantClasses[variant],
        interactiveClasses,
        className
      )}
    >
      {children}
    </div>
  );
}
