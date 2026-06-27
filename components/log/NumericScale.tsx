'use client';

interface NumericScaleProps {
  min: number;
  max: number;
  onSelect: (value: number) => void;
  disabled?: boolean;
}

export default function NumericScale({ min, max, onSelect, disabled = false }: NumericScaleProps) {
  const values = Array.from({ length: max - min + 1 }, (_, i) => min + i);

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8">
      <div className="max-w-md mx-auto">
        <div className="grid grid-cols-6 gap-2 sm:gap-3 mb-4 sm:mb-5">
          {values.map((value) => (
            <button
              key={value}
              onClick={() => onSelect(value)}
              disabled={disabled}
              className="px-2 sm:px-3 py-2.5 sm:py-3 bg-white text-slate-700 border border-slate-200 rounded-2xl sm:rounded-3xl hover:bg-blue-600 hover:border-blue-600 hover:text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.95] font-semibold text-sm sm:text-base shadow-sm hover:shadow-lg"
            >
              {value}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between text-xs sm:text-sm text-slate-500 font-medium px-1">
          <span>Not likely</span>
          <span>Extremely likely</span>
        </div>
      </div>
    </div>
  );
}

