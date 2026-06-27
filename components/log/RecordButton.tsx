'use client';

interface RecordButtonProps {
  isRecording: boolean;
  recordingDuration?: number; // seconds
  disabled?: boolean;
  onClick: () => void;
  isProcessing?: boolean; // 처리 중 상태
  isCompletion?: boolean; // 종료 준비 상태 (Done 버튼 표시)
}

export default function RecordButton({
  isRecording,
  recordingDuration = 0,
  disabled = false,
  onClick,
  isProcessing = false,
  isCompletion = false,
}: RecordButtonProps) {
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 sm:px-6">
      {/* Recording timer - subtle, muted, above button */}
      {isRecording && recordingDuration > 0 && (
        <div className="mb-4 text-center animate-fade-in-up">
          <p className="text-base text-slate-500 font-medium">
            {formatTime(recordingDuration)}
          </p>
        </div>
      )}

      {/* Neutral circular button - outline by default, filled on hover/active */}
      <div className="flex flex-col items-center">
        <button
          onClick={onClick}
          disabled={disabled || isProcessing}
          className={`
            rounded-full
            transition-all duration-300 ease-out
            disabled:opacity-40 disabled:cursor-not-allowed
            flex items-center justify-center
            relative
            transform
            ${isRecording 
              ? 'border-2 border-slate-400 bg-white text-slate-700 hover:bg-slate-50 active:scale-95' 
              : isProcessing
              ? 'border border-slate-300 bg-white text-slate-500'
              : 'border-2 border-blue-600 bg-white text-blue-600 hover:bg-blue-600 hover:text-white hover:scale-105 active:scale-95'
            }
            ${!disabled && !isProcessing && !isRecording ? 'animate-fade-in-up' : ''}
          `}
          style={{ width: '120px', height: '120px' }}
        >
          {/* Recording: animated outline only, no color change */}
          {isRecording && (
            <div className="absolute inset-0 rounded-full border-2 border-slate-400 animate-pulse"></div>
          )}
          {/* Answer button active state: glowing border animation */}
          {!isRecording && !isProcessing && !disabled && (
            <div 
              className="absolute inset-0 rounded-full border-2 border-blue-600"
              style={{
                animation: 'pulse-glow 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
              }}
            ></div>
          )}
          <span className="text-base font-medium relative z-10">
            {isRecording ? 'Stop' : isProcessing ? '…' : isCompletion ? 'Done' : 'Answer'}
          </span>
        </button>
      </div>
    </div>
  );
}

