'use client';

import { ReactNode, ButtonHTMLAttributes } from 'react';
import { cn } from '@/app/lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'outline';
  className?: string;
}

export default function Button({ 
  children, 
  variant = 'primary', 
  className = '',
  disabled,
  ...props 
}: ButtonProps) {
  const baseClasses = 'px-4 py-2 rounded-lg font-medium text-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]';
  
  const variantClasses = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm hover:shadow-md',
    secondary: 'bg-white text-slate-700 border border-gray-200 hover:bg-gray-50 hover:border-gray-300',
    ghost: 'bg-transparent text-slate-600 hover:bg-gray-50 hover:text-slate-900',
    outline: 'bg-transparent text-slate-700 border border-gray-300 hover:bg-gray-50 hover:border-gray-400',
  };

  return (
    <button
      className={cn(baseClasses, variantClasses[variant], className)}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}
