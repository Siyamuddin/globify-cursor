'use client';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'status' | 'count';
  status?: 'active' | 'inactive' | 'draft' | 'paused' | 'success' | 'error' | 'warning' | 'info' | 'default';
  className?: string;
}

export default function Badge({ 
  children, 
  variant = 'status', 
  status = 'active',
  className = '' 
}: BadgeProps) {
  if (variant === 'count') {
    return (
      <span className={`px-2 py-1 text-xs font-semibold rounded-full bg-blue-600 text-white ${className}`}>
        {children}
      </span>
    );
  }

  const statusClasses: Record<string, string> = {
    active: 'bg-green-100 text-green-700',
    inactive: 'bg-gray-100 text-gray-700',
    draft: 'bg-gray-100 text-gray-700',
    paused: 'bg-amber-100 text-amber-700',
    success: 'bg-green-100 text-green-700',
    error: 'bg-red-100 text-red-700',
    warning: 'bg-yellow-100 text-yellow-700',
    info: 'bg-blue-100 text-blue-700',
    default: 'bg-gray-100 text-gray-700',
  };

  return (
    <span className={`px-2 py-1 text-xs font-medium rounded ${statusClasses[status] || statusClasses.default} ${className}`}>
      {children}
    </span>
  );
}

