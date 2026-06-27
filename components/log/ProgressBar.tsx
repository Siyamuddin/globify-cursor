'use client';

interface ProgressBarProps {
  progress: number; // 0 to 1
}

export default function ProgressBar({ progress }: ProgressBarProps) {
  return (
    <div className="px-4 sm:px-6 pt-3 sm:pt-4 pb-2 sm:pb-3">
      <div className="w-full h-0.5 bg-slate-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-300 rounded-full transition-all duration-500 ease-out"
          style={{ width: `${Math.min(100, progress * 100)}%` }}
        />
      </div>
    </div>
  );
}

