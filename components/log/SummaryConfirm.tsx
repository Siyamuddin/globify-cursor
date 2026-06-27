'use client';

interface SummaryConfirmProps {
  summary: string;
  onConfirm: (confirmed: boolean) => void;
  disabled?: boolean;
}

export default function SummaryConfirm({ summary, onConfirm, disabled = false }: SummaryConfirmProps) {
  return (
    <div className="px-4 sm:px-6 py-8 sm:py-12 flex-1 flex items-center justify-center">
      <div className="w-full max-w-2xl mx-auto text-center">
        {/* Summary text inline - no card container */}
        <p className="text-base sm:text-lg text-slate-700 mb-8 sm:mb-10 leading-relaxed animate-fade-in">
          {summary}
        </p>
        {/* Small text-based buttons - no emphasis */}
        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
          <button
            onClick={() => onConfirm(true)}
            disabled={disabled}
            className="px-6 py-2.5 text-sm text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors duration-300 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Yes
          </button>
          <button
            onClick={() => onConfirm(false)}
            disabled={disabled}
            className="px-6 py-2.5 text-sm text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors duration-300 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Not exactly
          </button>
        </div>
      </div>
    </div>
  );
}

