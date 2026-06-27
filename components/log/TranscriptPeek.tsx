'use client';

import { useEffect, useState } from 'react';

interface TranscriptPeekProps {
  text: string;
  confidence?: number;
  show: boolean;
}

export default function TranscriptPeek({ text, confidence = 1.0, show }: TranscriptPeekProps) {
  const [displayText, setDisplayText] = useState('');

  useEffect(() => {
    if (!show || !text) {
      setDisplayText('');
      return;
    }

    setDisplayText('');
    // Slower typing effect for calm feel (25-30ms per char)
    let currentIndex = 0;
    const interval = setInterval(() => {
      if (currentIndex < text.length) {
        setDisplayText(text.substring(0, currentIndex + 1));
        currentIndex++;
      } else {
        clearInterval(interval);
      }
    }, 28); // Slower typing: 28ms per character

    return () => clearInterval(interval);
  }, [show, text]);

  if (!show || !text) return null;

  // Show only 1-2 lines, ephemeral
  const lines = text.split('\n').slice(0, 2).join(' ');

  return (
    <div className="px-4 sm:px-6 py-2 sm:py-3">
      <div className="max-w-2xl mx-auto">
        <p className="text-base text-slate-500 leading-relaxed text-center animate-fade-in">
          {displayText || lines}
        </p>
      </div>
    </div>
  );
}

