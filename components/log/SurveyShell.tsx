'use client';

import { ReactNode } from 'react';

interface SurveyShellProps {
  children: ReactNode;
  className?: string;
}

export default function SurveyShell({ children, className = '' }: SurveyShellProps) {
  return (
    <div className={`min-h-screen bg-white flex flex-col ${className}`}>
      {children}
    </div>
  );
}

