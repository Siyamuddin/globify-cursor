'use client';

import ChartCard from '../../../components/ChartCard';
import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { SkeletonChartCard } from '../SkeletonCard';
import EmptyState from '../EmptyState';

interface MessageDecisionInsightsProps {
  data: any;
  totalSessions: number;
  significance: any;
  onInfoClick: (title: string, description: string) => void;
  loading?: boolean;
}

export default function MessageDecisionInsights({
  data,
  totalSessions,
  significance,
  onInfoClick,
  loading = false,
}: MessageDecisionInsightsProps) {
  if (loading) {
    return (
      <>
        <SkeletonChartCard height={260} style={{ animationDelay: '150ms' }} />
        <SkeletonChartCard height={220} style={{ animationDelay: '200ms' }} />
        <SkeletonChartCard height={180} style={{ animationDelay: '250ms' }} />
        <SkeletonChartCard height={140} style={{ animationDelay: '300ms' }} />
        <SkeletonChartCard height={180} style={{ animationDelay: '320ms' }} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonChartCard height={180} style={{ animationDelay: '340ms' }} />
          <SkeletonChartCard height={180} style={{ animationDelay: '360ms' }} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonChartCard height={180} style={{ animationDelay: '380ms' }} />
          <SkeletonChartCard height={180} style={{ animationDelay: '400ms' }} />
        </div>
        <SkeletonChartCard height={180} style={{ animationDelay: '420ms' }} />
      </>
    );
  }
  return (
    <div className="space-y-6">
      <ChartCard 
        title="Marketing Message Alignment" 
        height={260}
        className="animate-slide-in"
        style={{ animationDelay: '150ms' }}
        description="How well marketing messages align with actual customer experience."
        onInfoClick={() => onInfoClick(
          'Marketing Message Alignment',
          'Measures how well your marketing claims match actual customer experiences.'
        )}
      >
        {data.messageAlignment && data.messageAlignment.length > 0 ? (
          <div className="w-full h-full flex flex-col">
            <div className="flex-shrink-0 mb-4" style={{ height: '128px', minHeight: '128px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.messageAlignment.map((msg: any) => ({
                    name: msg.claim?.substring(0, 20) + (msg.claim?.length > 20 ? '...' : '') || 'Message',
                    matchRate: msg.matchRate || 0
                  }))}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 5, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" domain={[0, 100]} />
                  <YAxis dataKey="name" type="category" width={100} />
                  <Tooltip formatter={(value: any) => `${value}%`} />
                  <Bar dataKey="matchRate" radius={[0, 4, 4, 0]}>
                    {data.messageAlignment.map((msg: any, idx: number) => (
                      <Cell 
                        key={`cell-${idx}`} 
                        fill={msg.matchRate >= 70 ? '#10b981' : msg.matchRate >= 50 ? '#f59e0b' : '#ef4444'} 
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto min-h-0">
              {data.messageAlignment.map((msg: any, idx: number) => (
              <div 
                key={idx} 
                className="p-4 bg-gray-50 rounded-lg transition-all duration-200 hover:bg-gray-100"
              >
                <div className="flex items-center justify-between mb-2 min-w-0">
                  <span className="text-sm font-semibold text-slate-900 truncate flex-1 min-w-0">"{msg.claim}"</span>
                  <div className="flex items-center gap-3 flex-shrink-0 ml-2">
                    <Badge 
                      status={msg.matchRate >= 70 ? 'success' : msg.matchRate >= 50 ? 'warning' : 'error'}
                      className="text-xs"
                    >
                      {msg.matchRate}% match
                    </Badge>
                  </div>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3 mb-2">
                  <div 
                    className="h-3 rounded-full transition-all duration-300"
                    style={{
                      width: `${msg.matchRate}%`,
                      backgroundColor: msg.matchRate >= 70 ? '#10b981' : 
                                      msg.matchRate >= 50 ? '#f59e0b' : '#ef4444'
                    }}
                  />
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600 mb-2">
                  <span className="text-green-600">✓ Hit: {msg.hitCount}</span>
                  <span className="text-red-600">✗ Miss: {msg.missCount}</span>
                  <span className="text-blue-600">• Spontaneous: {msg.spontaneous}</span>
                  <span className="text-gray-600">• Prompted: {msg.prompted}</span>
                </div>
                {msg.customerQuotes && msg.customerQuotes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {msg.customerQuotes.map((quote: string, qIdx: number) => (
                      <span key={qIdx} className="text-xs px-2 py-1 bg-gray-100 text-slate-700 rounded italic">
                        "{quote}"
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-2">
                  <Badge 
                    status={msg.alignment === 'match' ? 'success' : msg.alignment === 'mismatch' ? 'error' : 'warning'}
                    className="text-xs"
                  >
                    {msg.alignment}
                  </Badge>
                </div>
              </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState message="No data available" height={260} />
        )}
      </ChartCard>

      {/* 고객 언어 강조 섹션 - 보이스 설문의 핵심 가치 */}
      {/* <Card className="animate-slide-in bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-200" style={{ animationDelay: '200ms' }}>
        <div className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
            <h3 className="text-lg font-bold text-slate-900">고객의 실제 목소리</h3>
            <Badge status="active" className="bg-blue-100 text-blue-700 border-blue-200">
              Voice Survey Only
            </Badge>
          </div>
          <p className="text-sm text-slate-600 mb-4">
            보이스 설문을 통해 수집한 고객의 실제 표현입니다. 텍스트 설문에서는 얻을 수 없는 자연스러운 언어와 뉘앙스를 확인할 수 있습니다.
          </p>
        </div>
      </Card> */}

      <ChartCard 
        title="Customer Language (Raw Quotes)" 
        height={280}
        className="animate-slide-in"
        style={{ animationDelay: '220ms' }}
        description="Actual expressions customers use when describing the product."
        onInfoClick={() => onInfoClick(
          'Customer Language (Raw Quotes)',
          'Collects actual expressions customers use when describing the product, categorized by sentiment. This is a unique value of voice surveys - capturing natural, authentic customer language that text surveys cannot provide.'
        )}
      >
        {data.customerLanguage && data.customerLanguage.length > 0 ? (
          <div className="w-full h-full">
            {(() => {
            const sentimentCounts = data.customerLanguage.reduce((acc: any, lang: any) => {
              acc[lang.sentiment] = (acc[lang.sentiment] || 0) + (lang.frequency || 1);
              return acc;
            }, {});
            const chartData = [
              { name: 'Positive', value: sentimentCounts.positive || 0, color: '#10b981' },
              { name: 'Neutral', value: sentimentCounts.neutral || 0, color: '#6b7280' },
              { name: 'Negative', value: sentimentCounts.negative || 0, color: '#ef4444' }
            ];
            return (
              <div className="flex-shrink-0 mb-4" style={{ height: '96px', minHeight: '96px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={20}
                      outerRadius={40}
                      paddingAngle={2}
                      dataKey="value"
                    >
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend 
                      verticalAlign="bottom" 
                      height={36}
                      formatter={(value) => (
                        <span className="text-xs text-slate-700">{value}</span>
                      )}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            );
          })()}
          <div className="space-y-3 overflow-y-auto" style={{ maxHeight: 'calc(100% - 100px)' }}>
            {(data.customerLanguage || []).map((lang: any, idx: number) => (
              <div 
                key={idx} 
                className="p-4 bg-gray-50 rounded-lg border-l-4 transition-all duration-200 hover:bg-gray-100"
                style={{
                  borderLeftColor: lang.sentiment === 'positive' ? '#10b981' : 
                                lang.sentiment === 'negative' ? '#ef4444' : '#6b7280'
                }}
              >
                <div className="flex items-center justify-between min-w-0">
                  <div className="flex items-center gap-3 flex-1 min-w-0 overflow-hidden">
                    <span className="text-sm font-medium text-slate-900 truncate flex-1 min-w-0">"{lang.expression}"</span>
                    <Badge 
                      status={lang.sentiment === 'positive' ? 'success' : 
                             lang.sentiment === 'negative' ? 'error' : 'default'}
                      className="text-xs"
                    >
                      {lang.sentiment}
                    </Badge>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">
                    {lang.frequency} mentions
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
        ) : (
          <EmptyState message="No data available" height={280} />
        )}
      </ChartCard>

      <ChartCard 
        title="Discard Copy List" 
        height={180}
        className="animate-slide-in"
        style={{ animationDelay: '250ms' }}
        description="Marketing messages that don't align with customer experience and should be removed."
        onInfoClick={() => onInfoClick(
          'Discard Copy List',
          'Identifies marketing messages that don\'t match customer experience and may cause confusion or distrust.'
        )}
      >
        {data.discardCopyList && data.discardCopyList.length > 0 ? (
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {data.discardCopyList.map((copy: any, idx: number) => (
            <div 
              key={idx} 
              className="p-4 bg-red-50 rounded-lg border border-red-200 transition-all duration-200 hover:bg-red-100"
            >
              <div className="flex items-center justify-between mb-2 min-w-0">
                <div className="flex items-center gap-3 flex-1 min-w-0 overflow-hidden">
                  <span className="text-lg font-bold text-red-600 flex-shrink-0">⚠</span>
                  <span className="text-sm font-semibold text-slate-900 truncate flex-1 min-w-0">{copy.claim}</span>
                </div>
                <Badge 
                  status={copy.risk === 'critical' ? 'error' : 'warning'}
                  className="text-xs flex-shrink-0 ml-2"
                >
                  {copy.risk} risk
                </Badge>
              </div>
              <p className="text-xs text-slate-600 ml-8 break-words">{copy.reason}</p>
              <p className="text-xs text-red-600 ml-8 mt-1">Match Rate: {copy.matchRate}%</p>
            </div>
            ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={180} />
        )}
      </ChartCard>

      <ChartCard 
        title="Keep Copy List" 
        height={140}
        className="animate-slide-in"
        style={{ animationDelay: '300ms' }}
        description="Marketing messages that align well with customer experience and should be maintained."
        onInfoClick={() => onInfoClick(
          'Keep Copy List',
          'Identifies marketing messages that align well with customer experience and should be continued.'
        )}
      >
        {data.keepCopyList && data.keepCopyList.length > 0 ? (
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {(data.keepCopyList || []).map((copy: any, idx: number) => (
              <div 
                key={idx} 
                className="p-4 bg-green-50 rounded-lg border border-green-200 transition-all duration-200 hover:bg-green-100"
              >
                <div className="flex items-center justify-between mb-2 min-w-0">
                  <div className="flex items-center gap-3 flex-1 min-w-0 overflow-hidden">
                    <span className="text-lg font-bold text-green-600 flex-shrink-0">✓</span>
                    <span className="text-sm font-semibold text-slate-900 truncate flex-1 min-w-0">{copy.claim}</span>
                  </div>
                  <Badge status="success" className="text-xs">
                    {copy.strength} strength
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 ml-8 break-words">{copy.reason}</p>
                <p className="text-xs text-green-600 ml-8 mt-1">Match Rate: {copy.matchRate}%</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={140} />
        )}
      </ChartCard>

      {/* Expectation Gap */}
      <ChartCard 
        title="Expectation Gap" 
        height={180}
        className="animate-slide-in"
        style={{ animationDelay: '350ms' }}
        description="Differences between pre-purchase expectations and actual experience."
        onInfoClick={() => onInfoClick(
          'Expectation Gap',
          'Identifies areas where customer expectations before purchase differ from actual experience.'
        )}
      >
        {data.expectationGap && data.expectationGap.length > 0 ? (
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {data.expectationGap.map((gap: any, idx: number) => (
              <div 
                key={idx} 
                className="p-4 bg-yellow-50 rounded-lg border border-yellow-200 transition-all duration-200 hover:bg-yellow-100"
              >
                <div className="flex items-center justify-between mb-2 min-w-0">
                  <span className="text-sm font-semibold text-slate-900 truncate flex-1 min-w-0">{gap.area}</span>
                  <span className="text-xs text-slate-600 flex-shrink-0 ml-2">{gap.frequency} mentions</span>
                </div>
                <p className="text-xs text-slate-600 break-words">{gap.description}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={180} />
        )}
      </ChartCard>

      {/* Pre Expectation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard 
          title="Why Interested" 
          height={180}
          className="animate-slide-in"
          style={{ animationDelay: '400ms' }}
          description="Reasons customers were interested in the product."
          onInfoClick={() => onInfoClick(
            'Why Interested',
            'Shows reasons customers were interested in the product before purchase.'
          )}
        >
          {data.preExpectation && data.preExpectation.whyInterested && data.preExpectation.whyInterested.length > 0 ? (
            <div className="w-full h-full space-y-2 overflow-y-auto" style={{ maxHeight: '100%' }}>
              {data.preExpectation.whyInterested.map((item: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded min-w-0">
                  <span className="text-sm text-slate-700 truncate flex-1 min-w-0">{item.reason || item}</span>
                  <span className="text-sm font-semibold text-slate-900 flex-shrink-0 ml-2">
                    {item.frequency || 1} {item.percentage ? `(${item.percentage}%)` : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No data available" height={180} />
          )}
        </ChartCard>
        <ChartCard 
          title="What Expected" 
          height={180}
          className="animate-slide-in"
          style={{ animationDelay: '420ms' }}
          description="What customers expected from the product."
          onInfoClick={() => onInfoClick(
            'What Expected',
            'Shows what customers expected from the product before purchase.'
          )}
        >
          {data.preExpectation && data.preExpectation.whatExpected && data.preExpectation.whatExpected.length > 0 ? (
            <div className="w-full h-full space-y-2 overflow-y-auto" style={{ maxHeight: '100%' }}>
              {data.preExpectation.whatExpected.map((item: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded min-w-0">
                  <span className="text-sm text-slate-700 truncate flex-1 min-w-0">{item.expectation || item}</span>
                  <span className="text-sm font-semibold text-slate-900 flex-shrink-0 ml-2">
                    {item.frequency || 1} {item.percentage ? `(${item.percentage}%)` : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No data available" height={180} />
          )}
        </ChartCard>
      </div>

      {/* Actual Impression */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard 
          title="Memorable Aspects" 
          height={180}
          className="animate-slide-in"
          style={{ animationDelay: '440ms' }}
          description="Aspects of the product that customers remember most."
          onInfoClick={() => onInfoClick(
            'Memorable Aspects',
            'Shows aspects of the product that customers remember most from their experience.'
          )}
        >
          {data.actualImpression && data.actualImpression.memorableAspects && data.actualImpression.memorableAspects.length > 0 ? (
            <div className="w-full h-full space-y-2 overflow-y-auto" style={{ maxHeight: '100%' }}>
              {data.actualImpression.memorableAspects.map((item: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded min-w-0">
                  <span className="text-sm text-slate-700 truncate flex-1 min-w-0">{item.aspect || item}</span>
                  <span className="text-sm font-semibold text-slate-900 flex-shrink-0 ml-2">
                    {item.frequency || 1} {item.percentage ? `(${item.percentage}%)` : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No data available" height={180} />
          )}
        </ChartCard>
        <ChartCard 
          title="Standout Features" 
          height={180}
          className="animate-slide-in"
          style={{ animationDelay: '460ms' }}
          description="Features that stand out to customers."
          onInfoClick={() => onInfoClick(
            'Standout Features',
            'Shows features that stand out to customers in their experience.'
          )}
        >
          {data.actualImpression && data.actualImpression.standoutFeatures && data.actualImpression.standoutFeatures.length > 0 ? (
            <div className="w-full h-full space-y-2 overflow-y-auto" style={{ maxHeight: '100%' }}>
              {data.actualImpression.standoutFeatures.map((item: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded min-w-0">
                  <span className="text-sm text-slate-700 truncate flex-1 min-w-0">{item.feature || item}</span>
                  <span className="text-sm font-semibold text-slate-900 flex-shrink-0 ml-2">
                    {item.frequency || 1} {item.percentage ? `(${item.percentage}%)` : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No data available" height={180} />
          )}
        </ChartCard>
      </div>

      {/* Positive Reaction Expressions */}
      <ChartCard 
        title="Positive Reaction Expressions" 
        height={180}
        className="animate-slide-in"
        style={{ animationDelay: '480ms' }}
        description="Positive expressions customers use that can be used in marketing copy."
        onInfoClick={() => onInfoClick(
          'Positive Reaction Expressions',
          'Collects positive expressions customers use that can be used in marketing copy.'
        )}
      >
        {data.positiveReactionExpressions && data.positiveReactionExpressions.length > 0 ? (
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {data.positiveReactionExpressions
              .filter((expr: any) => expr.useInCopy)
              .map((expr: any, idx: number) => (
                <div 
                  key={idx} 
                  className="p-3 bg-green-50 rounded-lg border border-green-200"
                >
                  <div className="flex items-center justify-between min-w-0">
                    <span className="text-sm font-medium text-slate-900 truncate flex-1 min-w-0">"{expr.expression}"</span>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                      <Badge status="success" className="text-xs">Use in copy</Badge>
                      <span className="text-sm font-semibold text-slate-900">{expr.frequency} mentions</span>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={180} />
        )}
      </ChartCard>
    </div>
  );
}
