'use client';

import ChartCard from '../../../components/ChartCard';
import Badge from '@/app/shared/components/Badge';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { SkeletonChartCard } from '../SkeletonCard';
import EmptyState from '../EmptyState';

interface PortfolioDecisionInsightsProps {
  data: any;
  totalSessions: number;
  significance: any;
  onInfoClick: (title: string, description: string) => void;
  loading?: boolean;
}

export default function PortfolioDecisionInsights({
  data,
  totalSessions,
  significance,
  onInfoClick,
  loading = false,
}: PortfolioDecisionInsightsProps) {
  if (loading) {
    return (
      <>
        <SkeletonChartCard height={180} style={{ animationDelay: '150ms' }} />
        <SkeletonChartCard height={220} style={{ animationDelay: '200ms' }} />
        <SkeletonChartCard height={180} style={{ animationDelay: '250ms' }} />
        <SkeletonChartCard height={220} style={{ animationDelay: '270ms' }} />
        <SkeletonChartCard height={180} style={{ animationDelay: '290ms' }} />
        <SkeletonChartCard height={220} style={{ animationDelay: '310ms' }} />
        <SkeletonChartCard height={180} style={{ animationDelay: '330ms' }} />
        <SkeletonChartCard height={140} style={{ animationDelay: '350ms' }} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonChartCard height={140} style={{ animationDelay: '370ms' }} />
          <SkeletonChartCard height={140} style={{ animationDelay: '390ms' }} />
        </div>
      </>
    );
  }
  return (
    <div className="space-y-6">
      <ChartCard 
        title="Product Position Map" 
        height={180}
        className="animate-slide-in"
        style={{ animationDelay: '150ms' }}
        description="How customers position this product in their portfolio."
        onInfoClick={() => onInfoClick(
          'Product Position Map',
          'Shows how customers position this product: primary, secondary, or alternative.'
        )}
      >
        {data.positionMap && (data.positionMap.primary > 0 || data.positionMap.secondary > 0 || data.positionMap.alternative > 0) ? (
          <div className="w-full h-full flex items-center justify-center min-h-[140px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: 'Primary', value: data.positionMap.primary || 0, color: '#3b82f6' },
                    { name: 'Secondary', value: data.positionMap.secondary || 0, color: '#f59e0b' },
                    { name: 'Alternative', value: data.positionMap.alternative || 0, color: '#6b7280' }
                  ]}
                  cx="50%"
                  cy="50%"
                  innerRadius={30}
                  outerRadius={60}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {[
                    { name: 'Primary', value: data.positionMap.primary || 0, color: '#3b82f6' },
                    { name: 'Secondary', value: data.positionMap.secondary || 0, color: '#f59e0b' },
                    { name: 'Alternative', value: data.positionMap.alternative || 0, color: '#6b7280' }
                  ].map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: any) => `${value}%`} />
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
        ) : (
          <EmptyState message="No data available" height={180} />
        )}
      </ChartCard>

      <ChartCard 
        title="Comparison Products" 
        height={220}
        className="animate-slide-in"
        style={{ animationDelay: '200ms' }}
        description="Products customers compare this product with."
        onInfoClick={() => onInfoClick(
          'Comparison Products',
          'Shows which products customers compare this product with and how often.'
        )}
      >
        {data.comparisonProducts && data.comparisonProducts.length > 0 ? (
          <div className="w-full h-full flex flex-col">
            <div className="flex-shrink-0 mb-4" style={{ height: '128px', minHeight: '128px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.comparisonProducts.slice(0, 5).map((comp: any) => ({
                    name: comp.product?.substring(0, 15) + (comp.product?.length > 15 ? '...' : '') || 'Product',
                    frequency: comp.frequency || 0
                  }))}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 5, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" width={80} />
                  <Tooltip />
                  <Bar dataKey="frequency" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto min-h-0">
              {data.comparisonProducts.map((comp: any, idx: number) => (
                <div 
                  key={idx} 
                  className="p-4 bg-gray-50 rounded-lg transition-all duration-200 hover:bg-gray-100"
                >
                  <div className="flex items-center justify-between mb-2 min-w-0">
                    <div className="flex items-center gap-3 flex-1 min-w-0 overflow-hidden">
                      <span className="text-sm font-semibold text-slate-900 truncate flex-1 min-w-0">{comp.product}</span>
                      <Badge 
                        status={comp.type === 'competitor' ? 'error' : comp.type === 'same_brand' ? 'warning' : 'default'}
                        className="text-xs"
                      >
                        {comp.type}
                      </Badge>
                    </div>
                    <span className="text-sm font-semibold text-slate-900">
                      {comp.frequency} ({comp.percentage}%)
                    </span>
                  </div>
                  {comp.context && (
                    <p className="text-xs text-slate-600 mt-1">{comp.context}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState message="No data available" height={220} />
        )}
      </ChartCard>

      <ChartCard 
        title="Lineup Overlap" 
        height={180}
        className="animate-slide-in"
        style={{ animationDelay: '250ms' }}
        description="Overlap with other products in the brand portfolio."
        onInfoClick={() => onInfoClick(
          'Lineup Overlap',
          'Shows how much this product overlaps with other products in the brand portfolio.'
        )}
      >
        {data.lineupOverlap && data.lineupOverlap.length > 0 ? (
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {data.lineupOverlap.map((overlap: any, idx: number) => (
              <div 
                key={idx} 
                className="p-4 bg-gray-50 rounded-lg border-l-4 transition-all duration-200 hover:bg-gray-100"
                style={{
                  borderLeftColor: overlap.risk === 'high' ? '#ef4444' : 
                                  overlap.risk === 'medium' ? '#f59e0b' : '#10b981'
                }}
              >
                <div className="flex items-center justify-between mb-2 min-w-0">
                  <span className="text-sm font-semibold text-slate-900 truncate flex-1 min-w-0">{overlap.product}</span>
                  <Badge 
                    status={overlap.risk === 'high' ? 'error' : overlap.risk === 'medium' ? 'warning' : 'success'}
                    className="text-xs"
                  >
                    {overlap.overlapRate}% overlap
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 mb-1">{overlap.context}</p>
                {overlap.recommendation && (
                  <p className="text-xs text-blue-600">{overlap.recommendation}</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={180} />
        )}
      </ChartCard>

      {/* Switching Context - 항상 표시 */}
      <ChartCard 
        title="Switching Context" 
        height={220}
        className="animate-slide-in"
        style={{ animationDelay: '270ms' }}
        description="Customer switching intentions and potential alternatives."
        onInfoClick={() => onInfoClick(
          'Switching Context',
          'Analyzes customer intentions to switch products and identifies potential alternatives.'
        )}
      >
        {data.switchingContext ? (
          <div className="w-full h-full space-y-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-4 bg-red-50 rounded-lg">
                <p className="text-2xl font-bold text-red-600 mb-0.5">
                  {data.switchingContext.wouldSwitch || 0}%
                </p>
                <p className="text-xs text-slate-600">Would Switch</p>
              </div>
              <div className="text-center p-4 bg-green-50 rounded-lg">
                <p className="text-2xl font-bold text-green-600 mb-0.5">
                  {data.switchingContext.wouldNotSwitch || 0}%
                </p>
                <p className="text-xs text-slate-600">Would Not Switch</p>
              </div>
            </div>
            {data.switchingContext.toWhat && data.switchingContext.toWhat.length > 0 ? (
              <div className="space-y-2 overflow-y-auto" style={{ maxHeight: '100px' }}>
                <p className="text-sm font-semibold text-slate-900 mb-2">Would Switch To:</p>
                {data.switchingContext.toWhat.map((item: any, idx: number) => (
                  <div key={idx} className="p-2 bg-gray-50 rounded-lg">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-slate-900">{item.product || item}</span>
                      <Badge 
                        status={item.type === 'competitor' ? 'error' : item.type === 'same_brand' ? 'info' : 'success'}
                        className="text-xs"
                      >
                        {item.type || 'unknown'}
                      </Badge>
                    </div>
                    {item.reason && (
                      <p className="text-xs text-slate-600 break-words">Reason: {item.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
            {data.switchingContext.notSwitchReasons && data.switchingContext.notSwitchReasons.length > 0 ? (
              <div className="space-y-2 overflow-y-auto" style={{ maxHeight: '100px' }}>
                <p className="text-sm font-semibold text-slate-900 mb-2">Why Not Switching:</p>
                {data.switchingContext.notSwitchReasons.map((reason: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between p-2 bg-green-50 rounded min-w-0">
                    <span className="text-sm text-slate-700">{reason.reason || reason}</span>
                    <span className="text-sm font-semibold text-slate-900">{reason.frequency || 1} mentions</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState message="No data available" height={220} />
        )}
      </ChartCard>

      {/* Switching Resistance Factors */}
      <ChartCard 
        title="Switching Resistance Factors" 
        height={180}
        className="animate-slide-in"
        style={{ animationDelay: '350ms' }}
        description="Factors that prevent customers from switching to other products."
        onInfoClick={() => onInfoClick(
          'Switching Resistance Factors',
          'Identifies factors that prevent customers from switching to other products.'
        )}
      >
        {data.switchingResistanceFactors && data.switchingResistanceFactors.length > 0 ? (
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {data.switchingResistanceFactors.map((factor: any, idx: number) => (
              <div 
                key={idx} 
                className="p-4 bg-gray-50 rounded-lg transition-all duration-200 hover:bg-gray-100"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-slate-900">{factor.factor}</span>
                    <Badge 
                      status={factor.strength === 'high' ? 'success' : 'default'}
                      className="text-xs"
                    >
                      {factor.strength || 'medium'} strength
                    </Badge>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">
                    {factor.frequency} {factor.percentage ? `(${factor.percentage}%)` : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={180} />
        )}
      </ChartCard>

      {/* Position Details */}
      <ChartCard 
        title="Position Details" 
        height={220}
        className="animate-slide-in"
        style={{ animationDelay: '400ms' }}
        description="Detailed characteristics of each product position."
        onInfoClick={() => onInfoClick(
          'Position Details',
          'Provides detailed characteristics of how the product is perceived in each position (Primary/Secondary/Alternative).'
        )}
      >
        {data.positionDetails && Object.keys(data.positionDetails).length > 0 ? (
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {Object.entries(data.positionDetails).map(([position, details]: [string, any]) => (
              <div key={position} className="p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-900 capitalize">{position}</span>
                  <span className="text-sm font-semibold text-slate-900">{details.frequency || 0} users</span>
                </div>
                {details.description && (
                  <p className="text-xs text-slate-600 mb-2 break-words">{details.description}</p>
                )}
                {details.characteristics && details.characteristics.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {details.characteristics.map((char: any, idx: number) => (
                      <span key={idx} className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded">
                        {char}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={220} />
        )}
      </ChartCard>

      {/* Unique Value */}
      <ChartCard 
        title="Unique Value Proposition" 
        height={180}
        className="animate-slide-in"
        style={{ animationDelay: '450ms' }}
        description="Unique value or features that differentiate the product."
        onInfoClick={() => onInfoClick(
          'Unique Value Proposition',
          'Identifies unique value or features that differentiate this product from competitors.'
        )}
      >
        {data.uniqueValue && data.uniqueValue.length > 0 ? (
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {data.uniqueValue.map((value: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-slate-900">{value.value || value}</span>
                  <Badge 
                    status={value.uniqueness === 'high' ? 'success' : value.uniqueness === 'medium' ? 'warning' : 'default'}
                    className="text-xs"
                  >
                    {value.uniqueness || 'medium'} uniqueness
                  </Badge>
                </div>
                <span className="text-sm font-semibold text-slate-900">{value.frequency || 1} mentions</span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={180} />
        )}
      </ChartCard>

      {/* Role Perception */}
      <ChartCard 
        title="Role Perception" 
        height={140}
        className="animate-slide-in"
        style={{ animationDelay: '500ms' }}
        description="How customers perceive the product's role in their routine."
        onInfoClick={() => onInfoClick(
          'Role Perception',
          'Shows how customers perceive the product\'s role in their skincare routine.'
        )}
      >
        {data.rolePerception && Object.keys(data.rolePerception).length > 0 ? (
          <div className="w-full h-full grid grid-cols-3 gap-4">
            {Object.entries(data.rolePerception).map(([role, percentage]: [string, any]) => (
              <div key={role} className="text-center p-4 bg-gray-50 rounded-lg">
                <p className="text-3xl font-bold text-slate-900 mb-1">{percentage}%</p>
                <p className="text-xs text-slate-600 capitalize">{role}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState message="No data available" height={140} />
        )}
      </ChartCard>

      {/* Usage Context */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChartCard 
          title="Usage Timing" 
          height={140}
          className="animate-slide-in"
          style={{ animationDelay: '550ms' }}
          description="When customers typically use the product in their routine."
          onInfoClick={() => onInfoClick(
            'Usage Timing',
            'Shows when customers typically use the product in their skincare routine (e.g., morning, night).'
          )}
        >
          {data.usageContext && Object.keys(data.usageContext.when || {}).length > 0 ? (
            <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
              {Object.entries(data.usageContext.when || {}).map(([when, count]: [string, any], idx: number) => (
                <div 
                  key={idx} 
                  className="flex items-center justify-between p-2 bg-gray-50 rounded min-w-0"
                >
                  <span className="text-sm text-slate-700">{when}</span>
                  <span className="text-sm font-semibold text-slate-900">{count}%</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No data available" height={140} />
          )}
        </ChartCard>
        <ChartCard 
          title="Usage Frequency" 
          height={140}
          className="animate-slide-in"
          style={{ animationDelay: '570ms' }}
          description="How often customers use the product in their routine."
          onInfoClick={() => onInfoClick(
            'Usage Frequency',
            'Shows how often customers use the product in their skincare routine (e.g., daily, weekly, occasionally).'
          )}
        >
          {data.usageContext && Object.keys(data.usageContext.frequency || {}).length > 0 ? (
            <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
              {Object.entries(data.usageContext.frequency || {}).map(([freq, count]: [string, any], idx: number) => (
                <div 
                  key={idx} 
                  className="flex items-center justify-between p-2 bg-gray-50 rounded min-w-0"
                >
                  <span className="text-sm text-slate-700 capitalize">{freq}</span>
                  <span className="text-sm font-semibold text-slate-900">{count}%</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No data available" height={140} />
          )}
        </ChartCard>
      </div>
    </div>
  );
}
