'use client';

interface ErrorPopupProps {
  message: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function ErrorPopup({ message, isOpen, onClose }: ErrorPopupProps) {
  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4">
          <div className="flex-shrink-0 w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
            <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">입력 오류</h3>
            <p className="text-gray-700 mb-4">{message}</p>
            <button
              onClick={onClose}
              className="w-full bg-gradient-to-r from-[#2D19E0] to-[#4D39F0] text-white py-2.5 rounded-lg font-semibold hover:from-[#4D39F0] hover:to-[#6B5BFF] transition-all duration-300"
            >
              확인
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

