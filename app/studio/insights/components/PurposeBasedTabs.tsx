'use client';

import { useState } from 'react';
import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';
import ProductDecisionInsights from './product-decision/ProductDecisionInsights';
import MessageDecisionInsights from './message-decision/MessageDecisionInsights';
import PortfolioDecisionInsights from './portfolio-decision/PortfolioDecisionInsights';

interface PurposeBasedTabsProps {
  purposes: string[];
  selectedPurpose: string;
  onPurposeChange: (purpose: string) => void;
  data: any;
  totalSessions: number;
  significance: any;
  onInfoClick: (title: string, description: string) => void;
  loading?: boolean;
}

/**
 * Purpose-Based Tabs 컴포넌트
 * 각 설문 목적별로 탭을 제공하고 해당 인사이트를 표시
 */
export default function PurposeBasedTabs({
  purposes,
  selectedPurpose,
  onPurposeChange,
  data,
  totalSessions,
  significance,
  onInfoClick,
  loading = false,
}: PurposeBasedTabsProps) {
  const purposeLabels: Record<string, string> = {
    product_decision: 'Product Decision',
    message_decision: 'Message Decision',
    portfolio_decision: 'Portfolio Decision',
  };

  if (purposes.length === 0) {
    return (
      <Card>
        <div className="p-8 text-center">
          <p className="text-sm text-slate-600">No purposes configured for this survey</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 mb-1">Purpose-Based Insights</h2>
          <p className="text-sm text-slate-600">
            Decision-focused view. Pick a purpose to see insights in the order you’d use them.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Badge status="active" className="text-xs">
            {purposeLabels[selectedPurpose] || selectedPurpose}
          </Badge>
          <Badge status="active" className="text-xs">
            n={totalSessions}
          </Badge>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-4">
          {purposes.map((purpose) => (
            <button
              key={purpose}
              onClick={() => onPurposeChange(purpose)}
              className={`
                py-2 px-4 border-b-2 font-medium text-sm transition-colors
                ${
                  selectedPurpose === purpose
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-gray-300'
                }
              `}
            >
              {purposeLabels[purpose] || purpose}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="mt-3">
        {/* 데이터가 없을 때 메시지 표시 */}
        {!loading && totalSessions === 0 && (
          <Card>
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 mb-2">No completed surveys found for this purpose.</p>
              <p className="text-xs text-slate-500">Analysis data will appear here once surveys are completed and analyzed.</p>
            </div>
          </Card>
        )}
        
        {!loading && totalSessions > 0 && (
          <>
            {selectedPurpose === 'product_decision' && (
              <ProductDecisionInsights
                data={data}
                totalSessions={totalSessions}
                significance={significance}
                onInfoClick={onInfoClick}
                loading={loading}
              />
            )}

            {selectedPurpose === 'message_decision' && (
              <MessageDecisionInsights
                data={data}
                totalSessions={totalSessions}
                significance={significance}
                onInfoClick={onInfoClick}
                loading={loading}
              />
            )}

            {selectedPurpose === 'portfolio_decision' && (
              <PortfolioDecisionInsights
                data={data}
                totalSessions={totalSessions}
                significance={significance}
                onInfoClick={onInfoClick}
                loading={loading}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

