'use client';

import { Campaign } from '@/lib/log/types';

interface ProductHeaderProps {
  campaign: Campaign;
  isCompact: boolean;
}

export default function ProductHeader({ campaign, isCompact }: ProductHeaderProps) {
  if (!isCompact) {
    return null;
  }

  return (
    <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6" style={{ height: '48px' }}>
      <div className="flex items-center gap-2 sm:gap-3 max-w-2xl mx-auto h-full">
        {/* Product thumbnail only - information anchor, not brand banner */}
        {campaign.productImageUrl ? (
          <div className="flex-shrink-0 w-6 h-6 sm:w-7 sm:h-7 rounded overflow-hidden bg-slate-50">
            <img 
              src={campaign.productImageUrl} 
              alt={campaign.productName}
              className="w-full h-full object-cover"
            />
          </div>
        ) : null}
        <div className="flex-1 min-w-0">
          <p className="text-sm sm:text-base text-slate-600 truncate">
            {campaign.productName}
          </p>
        </div>
      </div>
    </div>
  );
}

