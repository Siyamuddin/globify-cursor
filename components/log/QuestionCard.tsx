'use client';

interface QuestionCardProps {
  question: string;
  isPlayingTTS?: boolean;
  productImageUrl?: string;
}

export default function QuestionCard({ question, isPlayingTTS = false, productImageUrl }: QuestionCardProps) {
  // Conversation zone: ~60-70% viewport height, anchored slightly above center
  return (
    <div className="flex-1 flex items-center justify-center px-4 sm:px-6" style={{ minHeight: '60vh', paddingTop: '10vh' }}>
      <div className="w-full max-w-2xl mx-auto relative">
        {/* Product image - subtle, behind text, centered with question - larger size with better readability */}
        {productImageUrl && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-48 h-48 sm:w-64 sm:h-64 md:w-80 md:h-80 rounded-xl overflow-hidden opacity-[0.08] blur-sm">
              <img
                src={productImageUrl}
                alt="Product"
                className="w-full h-full object-cover scale-110"
              />
            </div>
          </div>
        )}
        
        {/* Plain text question - vertically stable across states - enhanced readability */}
        <div className="text-center relative z-10">
          <p className="text-lg sm:text-xl md:text-2xl text-slate-900 leading-relaxed animate-fade-in-up drop-shadow-sm transition-opacity duration-300" style={{ textShadow: '0 1px 2px rgba(255, 255, 255, 0.8)' }}>
            {question}
          </p>
          {/* Conversational wait state while TTS is playing */}
          {isPlayingTTS && (
            <div className="mt-5 flex items-center justify-center gap-2 animate-fade-in">
              <p className="text-sm text-slate-400">
                Listening
                <span className="inline-block ml-1 animate-pulse">.</span>
                <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.2s' }}>.</span>
                <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.4s' }}>.</span>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

