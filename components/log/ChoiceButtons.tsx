'use client';

interface ChoiceButtonsProps {
  choices: string[];
  onSelect: (choice: string) => void;
  disabled?: boolean;
}

export default function ChoiceButtons({ choices, onSelect, disabled = false }: ChoiceButtonsProps) {
  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8">
      <div className="max-w-md mx-auto flex flex-col gap-3 sm:gap-4">
        {choices.map((choice) => (
          <button
            key={choice}
            onClick={() => onSelect(choice)}
            disabled={disabled}
            className="px-5 sm:px-6 py-3.5 sm:py-4 bg-white text-slate-700 border border-slate-200 rounded-2xl sm:rounded-3xl hover:bg-blue-50/80 hover:border-blue-300 hover:text-blue-700 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] font-medium text-sm sm:text-base shadow-sm hover:shadow-md"
          >
            {choice}
          </button>
        ))}
      </div>
    </div>
  );
}

