'use client';

import { useState, useCallback } from 'react';

interface DialogOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  type?: 'info' | 'success' | 'warning' | 'error';
  showCancel?: boolean;
}

export function useDialog() {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<DialogOptions>({
    message: '',
  });

  const showDialog = useCallback((opts: DialogOptions) => {
    setOptions(opts);
    setIsOpen(true);
  }, []);

  const closeDialog = useCallback(() => {
    setIsOpen(false);
  }, []);

  // 간편 메서드들
  const alert = useCallback((message: string, title?: string) => {
    showDialog({ message, title, type: 'info' });
  }, [showDialog]);

  const confirm = useCallback((
    message: string,
    onConfirm: () => void,
    title?: string
  ) => {
    showDialog({
      message,
      title,
      type: 'info',
      showCancel: true,
      onConfirm,
    });
  }, [showDialog]);

  const success = useCallback((message: string, title?: string) => {
    showDialog({ message, title, type: 'success' });
  }, [showDialog]);

  const warning = useCallback((message: string, title?: string) => {
    showDialog({ message, title, type: 'warning' });
  }, [showDialog]);

  const error = useCallback((message: string, title?: string) => {
    showDialog({ message, title, type: 'error' });
  }, [showDialog]);

  return {
    isOpen,
    options,
    showDialog,
    closeDialog,
    alert,
    confirm,
    success,
    warning,
    error,
  };
}

