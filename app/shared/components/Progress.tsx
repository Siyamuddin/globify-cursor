'use client';

interface ProgressProps {
  current: number;
  total: number;
  showPercentage?: boolean;
  className?: string;
}

export default function Progress({ 
  current, 
  total, 
  showPercentage = false,
  className = '' 
}: ProgressProps) {
  const percentage = (current / total) * 100;

  return (
    <div className={className}>
      <div className="flex items-center justify-between text-sm text-slate-600 mb-2">
        <span>Question {current} of {total}</span>
        {showPercentage && (
          <span>{Math.round(percentage)}%</span>
        )}
      </div>
      <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
        <div 
          className="h-full bg-blue-600 rounded-full transition-all duration-300"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

