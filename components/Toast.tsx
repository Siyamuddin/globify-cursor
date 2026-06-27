'use client';

import { useEffect } from 'react';

interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'info' | 'warning';
  isOpen: boolean;
  onClose: () => void;
  duration?: number;
}

export default function Toast({
  message,
  type = 'info',
  isOpen,
  onClose,
  duration = 3000,
}: ToastProps) {
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        onClose();
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [isOpen, duration, onClose]);

  if (!isOpen) return null;

  const getTypeStyles = () => {
    switch (type) {
      case 'success':
        return {
          bg: 'bg-green-50',
          border: 'border-green-200',
          text: 'text-green-800',
          icon: '✓',
          iconBg: 'bg-green-100',
        };
      case 'error':
        return {
          bg: 'bg-red-50',
          border: 'border-red-200',
          text: 'text-red-800',
          icon: '✕',
          iconBg: 'bg-red-100',
        };
      case 'warning':
        return {
          bg: 'bg-yellow-50',
          border: 'border-yellow-200',
          text: 'text-yellow-800',
          icon: '⚠',
          iconBg: 'bg-yellow-100',
        };
      default:
        return {
          bg: 'bg-blue-50',
          border: 'border-blue-200',
          text: 'text-blue-800',
          icon: 'ℹ',
          iconBg: 'bg-blue-100',
        };
    }
  };

  const styles = getTypeStyles();

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-3 rounded-xl border-2 ${styles.border} ${styles.bg} px-4 py-3 shadow-lg transition-all animate-in slide-in-from-top-5 max-w-md w-[calc(100%-2rem)]`}
      style={{
        animation: 'slideIn 0.3s ease-out',
        zIndex: 9999,
        top: '120px', // 네비게이션바 아래에 표시 (네비게이션바 높이 + 여백 고려: top 1rem + 높이 약 80px + 여백 20px)
        position: 'fixed',
      }}
    >
      <div className={`flex h-8 w-8 items-center justify-center rounded-full ${styles.iconBg} ${styles.text} text-sm font-semibold`}>
        {styles.icon}
      </div>
      <p className={`text-sm font-medium ${styles.text}`}>{message}</p>
      <button
        onClick={onClose}
        className={`ml-2 text-lg ${styles.text} opacity-60 hover:opacity-100 transition-opacity`}
      >
        ×
      </button>
      <style jsx>{`
        @keyframes slideIn {
          from {
            transform: translate(-50%, -100%);
            opacity: 0;
          }
          to {
            transform: translate(-50%, 0);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
}

