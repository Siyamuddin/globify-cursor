'use client';

import ChartCard from '../../../components/ChartCard';
import Badge from '@/app/shared/components/Badge';
import { calculateProportionSignificance } from '@/lib/utils/statistics';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { SkeletonChartCard } from '../SkeletonCard';
import EmptyState from '../EmptyState';

interface ProductDecisionInsightsProps {
  data: any;
  totalSessions: number;
  significance: any;
  onInfoClick: (title: string, description: string) => void;
  loading?: boolean;
}

export default function ProductDecisionInsights({
  data,
  totalSessions,
  significance,
  onInfoClick,
  loading = false,
}: ProductDecisionInsightsProps) {
  if (loading) {
    return (
      <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <SkeletonChartCard height={140} style={{ animationDelay: '150ms' }} />
          <SkeletonChartCard height={140} style={{ animationDelay: '170ms' }} />
          <SkeletonChartCard height={140} style={{ animationDelay: '190ms' }} />
        </div>
        <SkeletonChartCard height={200} style={{ animationDelay: '200ms' }} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonChartCard height={280} style={{ animationDelay: '220ms' }} />
          <SkeletonChartCard height={280} style={{ animationDelay: '240ms' }} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SkeletonChartCard height={140} style={{ animationDelay: '260ms' }} />
          <SkeletonChartCard height={140} style={{ animationDelay: '280ms' }} />
          <SkeletonChartCard height={140} style={{ animationDelay: '300ms' }} />
        </div>
        <SkeletonChartCard height={220} style={{ animationDelay: '320ms' }} />
        <SkeletonChartCard height={140} style={{ animationDelay: '340ms' }} />
        <SkeletonChartCard height={220} style={{ animationDelay: '360ms' }} />
        <SkeletonChartCard height={180} style={{ animationDelay: '380ms' }} />
      </>
    );
  }

  const showIssueType = !!(data.structuralVsPersonal && (data.structuralVsPersonal.structural > 0 || data.structuralVsPersonal.personal > 0));
  const showRepurchasePotential = !!data.repurchasePotential;
  const showAnyUpsideOrType = showRepurchasePotential || showIssueType;

  return (
    <div className="space-y-8">
      {/* Decision Snapshot (primary KPIs) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Decision Snapshot</h3>
            <p className="text-xs text-slate-600">Start here: what is the outcome, and what’s the upside?</p>
          </div>
          <Badge status="active" className="text-xs">
            n={totalSessions}
          </Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            <ChartCard 
              title="Repurchase Intent" 
              height={180}
              className="animate-slide-in"
              style={{ animationDelay: '150ms' }}
              description="Customer willingness to repurchase the product on a 0-10 scale."
              onInfoClick={() => onInfoClick(
                'Repurchase Intent', 
                'Measures customer willingness to repurchase the product on a 0-10 scale.\n\n**How to interpret:**\n- **7-10**: Strong customer loyalty, product is working well\n- **4-6**: Moderate satisfaction, room for improvement\n- **0-3**: Significant issues, urgent action needed'
              )}
            >
              {data.repurchaseIntent !== undefined && data.repurchaseIntent !== null ? (
                <div className="w-full h-full flex flex-col items-center justify-center">
                  <p className="text-5xl font-bold text-slate-900 leading-none mb-2">
                    {data.repurchaseIntent}/10
                  </p>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>±{significance.marginOfError}% margin</span>
                    <span className="text-slate-300">•</span>
                    <span>Use this as your headline KPI</span>
                  </div>
                </div>
              ) : (
                <EmptyState message="No data available" height={180} />
              )}
            </ChartCard>
          </div>

          <div className="lg:col-span-5">
            <ChartCard 
              title="Repurchase Intent Distribution" 
              height={180}
              className="animate-slide-in"
              style={{ animationDelay: '200ms' }}
              description="Distribution of repurchase intent scores across different ranges."
              onInfoClick={() => onInfoClick(
                'Repurchase Intent Distribution',
                'Shows how repurchase intent scores are distributed across different ranges.'
              )}
            >
              {data.repurchaseDistribution ? (
                <div className="w-full h-full flex items-center justify-center min-h-[140px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { name: '0-3', value: data.repurchaseDistribution['0-3'] || 0, color: '#ef4444' },
                        { name: '4-6', value: data.repurchaseDistribution['4-6'] || 0, color: '#f59e0b' },
                        { name: '7-8', value: data.repurchaseDistribution['7-8'] || 0, color: '#3b82f6' },
                        { name: '9-10', value: data.repurchaseDistribution['9-10'] || 0, color: '#10b981' }
                      ]}
                      margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {[
                          { name: '0-3', value: data.repurchaseDistribution['0-3'] || 0, color: '#ef4444' },
                          { name: '4-6', value: data.repurchaseDistribution['4-6'] || 0, color: '#f59e0b' },
                          { name: '7-8', value: data.repurchaseDistribution['7-8'] || 0, color: '#3b82f6' },
                          { name: '9-10', value: data.repurchaseDistribution['9-10'] || 0, color: '#10b981' }
                        ].map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState message="No data available" height={180} />
              )}
            </ChartCard>
          </div>
        </div>

        {showAnyUpsideOrType && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {showRepurchasePotential && (
              <div className={showIssueType ? 'lg:col-span-6' : 'lg:col-span-12'}>
                <ChartCard 
                  title="Repurchase Potential" 
                  height={140}
                  className="animate-slide-in"
                  style={{ animationDelay: '190ms' }}
                  description="Compares repurchase intent before and after potential improvements."
                  onInfoClick={() => onInfoClick(
                    'Repurchase Potential',
                    'Compares repurchase intent before and after potential improvements to evaluate ROI of product enhancements.'
                  )}
                >
                  <div className="w-full h-full flex items-center justify-center min-h-[100px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[
                          { 
                            name: 'Current', 
                            value: data.repurchasePotential.withoutImprovement || data.repurchaseIntent || 0 
                          },
                          { 
                            name: 'With Improvement', 
                            value: data.repurchasePotential.withImprovement || data.repurchaseIntent || 0 
                          }
                        ]}
                        layout="vertical"
                        margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis type="number" domain={[0, 10]} />
                        <YAxis dataKey="name" type="category" width={110} />
                        <Tooltip formatter={(value: any) => `${value.toFixed(1)}/10`} />
                        <Bar dataKey="value" fill="#10b981" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              </div>
            )}

            {showIssueType && (
              <div className={showRepurchasePotential ? 'lg:col-span-6' : 'lg:col-span-12'}>
                <ChartCard 
                  title="Issue Type" 
                  height={140}
                  className="animate-slide-in"
                  style={{ animationDelay: '170ms' }}
                  description="Classifies issues as product problems or individual preference differences."
                  onInfoClick={() => onInfoClick(
                    'Issue Type',
                    'Classifies customer complaints and improvement requests into two categories.\n\n**Product Issue**: Problems caused by the product that affect many users.\n\n**User Difference**: Variations caused by individual user characteristics.'
                  )}
                >
                  <div className="w-full h-full flex items-center justify-center min-h-[100px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Product Issue', value: data.structuralVsPersonal.structural || 0, color: '#ef4444' },
                            { name: 'User Difference', value: data.structuralVsPersonal.personal || 0, color: '#3b82f6' }
                          ]}
                          cx="50%"
                          cy="50%"
                          innerRadius={30}
                          outerRadius={50}
                          paddingAngle={2}
                          dataKey="value"
                        >
                          {[
                            { name: 'Product Issue', value: data.structuralVsPersonal.structural || 0, color: '#ef4444' },
                            { name: 'User Difference', value: data.structuralVsPersonal.personal || 0, color: '#3b82f6' }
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
                </ChartCard>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Drivers & Actions (prioritized) */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Drivers & Actions</h3>
          <p className="text-xs text-slate-600">What’s hurting the score, and what should you fix first?</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            <ChartCard 
              title="Complaint Types & Severity" 
              height={320}
          className="animate-slide-in"
          style={{ animationDelay: '220ms' }}
          description="Customer complaints categorized by type and severity."
          onInfoClick={() => onInfoClick(
            'Complaint Types & Severity',
            'Categorizes customer complaints by type and severity level.'
          )}
        >
          {data.complaintTypes && data.complaintTypes.length > 0 ? (
            <div className="w-full h-full flex flex-col">
              <div className="flex-shrink-0 mb-4" style={{ height: '128px', minHeight: '128px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.complaintTypes.slice(0, 5).map((c: any) => ({
                      name: c.type,
                      count: c.count,
                      percentage: c.percentage
                    }))}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 5, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" />
                    <YAxis dataKey="name" type="category" width={80} />
                    <Tooltip formatter={(value: any, name?: string) => 
                      name === 'count' ? `${value} mentions` : `${value}%`
                    } />
                    <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto min-h-0">
                {data.complaintTypes.map((complaint: any, idx: number) => {
                const propSignificance = calculateProportionSignificance(complaint.count, totalSessions);
                return (
                  <div 
                    key={idx} 
                    className="p-4 bg-gray-50 rounded-lg border-l-4 transition-all duration-200 hover:bg-gray-100"
                    style={{
                      borderLeftColor: complaint.severity === 'high' ? '#ef4444' : 
                                      complaint.severity === 'medium' ? '#f59e0b' : '#10b981'
                    }}
                  >
                    <div className="flex items-start justify-between mb-2 gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-semibold text-slate-900 capitalize">{complaint.type}</span>
                          {!propSignificance.isSignificant && (
                            <Badge status="error" className="text-xs">Low sample</Badge>
                          )}
                        </div>
                        {complaint.examples && complaint.examples.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {complaint.examples.slice(0, 2).map((example: string, eIdx: number) => (
                              <span key={eIdx} className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded">
                                {example}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                        <div className="flex items-center gap-2">
                          <Badge 
                            status={complaint.severity === 'high' ? 'error' : 
                                   complaint.severity === 'medium' ? 'warning' : 'success'}
                            className="text-xs"
                          >
                            {complaint.severity}
                          </Badge>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-slate-900">
                          {complaint.count} ({complaint.percentage}%)
                        </span>
                        <span className="text-xs text-slate-500">
                          ±{propSignificance.marginOfError}%
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                      <div 
                        className="h-2 rounded-full transition-all duration-300"
                        style={{
                          width: `${complaint.percentage}%`,
                          backgroundColor: complaint.severity === 'high' ? '#ef4444' : 
                                          complaint.severity === 'medium' ? '#f59e0b' : '#10b981'
                        }}
                      />
                    </div>
                  </div>
                );
                })}
              </div>
            </div>
          ) : (
            <EmptyState message="No data available" height={320} />
          )}
        </ChartCard>
          </div>

          <div className="lg:col-span-5">
            <ChartCard 
              title="Improvement Priority List" 
              height={320}
          className="animate-slide-in"
          style={{ animationDelay: '240ms' }}
          description="Prioritized list of improvement items based on frequency, severity, and priority score."
          onInfoClick={() => onInfoClick(
            'Improvement Priority List',
            'Prioritized list showing which improvements to tackle first, ranked by priority score.'
          )}
        >
          {data.improvementPriority && data.improvementPriority.length > 0 ? (
            <div className="w-full h-full space-y-2 overflow-y-auto max-h-[280px]">
              {data.improvementPriority.map((item: any, idx: number) => {
              const propSignificance = calculateProportionSignificance(item.frequency, totalSessions);
              return (
                <div 
                  key={idx} 
                  className="p-4 bg-gray-50 rounded-lg transition-all duration-200 hover:bg-gray-100"
                >
                  <div className="flex items-start justify-between mb-2 gap-2 min-w-0">
                    <div className="flex items-start gap-3 flex-1 min-w-0 overflow-hidden">
                      <span className="text-lg font-bold text-slate-600 w-6 flex-shrink-0">{idx + 1}</span>
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <span className="text-sm font-medium text-slate-900 block break-words">{item.issue}</span>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <span className="text-xs text-slate-600">Freq: {item.frequency}</span>
                          <span className="text-xs text-slate-400">•</span>
                          <span className="text-xs text-slate-600">Sev: {item.severity}/3</span>
                          {item.impact && (
                            <>
                              <span className="text-xs text-slate-400">•</span>
                              <span className="text-xs text-slate-600">{item.impact}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <span className="text-sm font-semibold tabular-nums text-blue-600">
                        {item.priority}
                      </span>
                      {!propSignificance.isSignificant && (
                        <Badge status="error" className="text-xs">Low sample</Badge>
                      )}
                    </div>
                  </div>
                </div>
              );
              })}
            </div>
          ) : (
            <EmptyState message="No data available" height={320} />
          )}
        </ChartCard>
          </div>
        </div>
      </div>

      {/* Usage Context - 데이터가 있을 때만 표시 */}
      {data.usageContext && (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Customer Context</h3>
            <p className="text-xs text-slate-600">Helpful secondary context for positioning and messaging.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <ChartCard 
            title="Usage Timing" 
            height={140}
            className="animate-slide-in"
            style={{ animationDelay: '260ms' }}
            description="When customers typically use the product."
            onInfoClick={() => onInfoClick(
              'Usage Timing',
              'Shows when customers typically use the product (e.g., morning, night, after shower).'
            )}
          >
            {Object.keys(data.usageContext.when || {}).length > 0 ? (
              <div className="w-full h-full space-y-2 overflow-y-auto" style={{ maxHeight: '100%' }}>
                {Object.entries(data.usageContext.when || {}).map(([when, count]: [string, any]) => (
                  <div key={when} className="flex items-center justify-between text-sm min-w-0">
                    <span className="text-slate-700 truncate flex-1 min-w-0">{when}</span>
                    <span className="font-semibold text-slate-900 flex-shrink-0 ml-2">{count}%</span>
                  </div>
                ))}
              </div>
            ) : null}
          </ChartCard>

          <ChartCard 
            title="Usage Reason" 
            height={140}
            className="animate-slide-in"
            style={{ animationDelay: '280ms' }}
            description="Why customers use the product."
            onInfoClick={() => onInfoClick(
              'Usage Reason',
              'Shows why customers use the product (e.g., dry skin, preventive care, recommended).'
            )}
          >
            {Object.keys(data.usageContext.why || {}).length > 0 ? (
              <div className="w-full h-full space-y-2 overflow-y-auto" style={{ maxHeight: '100%' }}>
                {Object.entries(data.usageContext.why || {}).map(([why, count]: [string, any]) => (
                  <div key={why} className="flex items-center justify-between text-sm min-w-0">
                    <span className="text-slate-700 truncate flex-1 min-w-0">{why}</span>
                    <span className="font-semibold text-slate-900 flex-shrink-0 ml-2">{count}%</span>
                  </div>
                ))}
              </div>
            ) : null}
          </ChartCard>

          <ChartCard 
            title="Usage Situation" 
            height={140}
            className="animate-slide-in"
            style={{ animationDelay: '300ms' }}
            description="Situations in which customers use the product."
            onInfoClick={() => onInfoClick(
              'Usage Situation',
              'Shows situations in which customers use the product (e.g., daily maintenance, seasonal, post-treatment).'
            )}
          >
            {Object.keys(data.usageContext.situation || {}).length > 0 ? (
              <div className="w-full h-full space-y-2 overflow-y-auto" style={{ maxHeight: '100%' }}>
                {Object.entries(data.usageContext.situation || {}).map(([situation, count]: [string, any]) => (
                  <div key={situation} className="flex items-center justify-between text-sm min-w-0">
                    <span className="text-slate-700 truncate flex-1 min-w-0">{situation}</span>
                    <span className="font-semibold text-slate-900 flex-shrink-0 ml-2">{count}%</span>
                  </div>
                ))}
              </div>
            ) : null}
          </ChartCard>
          </div>
        </div>
      )}

      {/* Efficacy Perception - 데이터가 있을 때만 표시 */}
      {data.efficacyPerception && (
        <ChartCard 
          title="Perceived Efficacy" 
          height={220}
          className="animate-slide-in"
          style={{ animationDelay: '320ms' }}
          description="How customers perceive the product's effectiveness."
          onInfoClick={() => onInfoClick(
            'Perceived Efficacy',
            'Measures how customers perceive the product\'s effectiveness and what specific benefits they experienced.'
          )}
        >
          <div className="w-full h-full space-y-4">
            <div className="text-center p-4 bg-green-50 rounded-lg">
              <p className="text-2xl font-bold text-green-600 mb-0.5">
                {data.efficacyPerception.hasEffect || 0}%
              </p>
              <p className="text-xs text-slate-600">Reported having effect</p>
            </div>
            {Object.keys(data.efficacyPerception.intensity || {}).length > 0 && (
              <div className="grid grid-cols-3 gap-3">
                {Object.entries(data.efficacyPerception.intensity || {}).map(([intensity, count]: [string, any]) => (
                  <div key={intensity} className="text-center p-3 bg-gray-50 rounded-lg">
                    <p className="text-xl font-bold text-slate-900 mb-0.5">{count}%</p>
                    <p className="text-xs text-slate-600 capitalize">{intensity} intensity</p>
                  </div>
                ))}
              </div>
            )}
            {data.efficacyPerception.specificBenefits && data.efficacyPerception.specificBenefits.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-slate-900 mb-2">Specific Benefits:</p>
                {data.efficacyPerception.specificBenefits.slice(0, 5).map((benefit: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded min-w-0">
                    <span className="text-sm text-slate-700 truncate flex-1 min-w-0">
                      {typeof benefit === 'string' ? benefit : benefit.benefit || benefit}
                    </span>
                    {benefit.frequency && (
                      <span className="text-sm font-semibold text-slate-900 flex-shrink-0 ml-2">
                        {benefit.frequency} {benefit.percentage ? `(${benefit.percentage}%)` : ''}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </ChartCard>
      )}

      {/* Emotional Intensity - 데이터가 있을 때만 표시 */}
      {data.emotionalIntensity && (data.emotionalIntensity.low > 0 || data.emotionalIntensity.medium > 0 || data.emotionalIntensity.high > 0) && (
        <ChartCard 
          title="Emotional Intensity" 
          height={140}
          className="animate-slide-in"
          style={{ animationDelay: '340ms' }}
          description="Distribution of emotional intensity in customer responses."
          onInfoClick={() => onInfoClick(
            'Emotional Intensity',
            'Shows the distribution of emotional intensity in customer responses (low/medium/high).'
          )}
        >
          <div className="w-full h-full flex items-center justify-center min-h-[100px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  { name: 'Low', value: data.emotionalIntensity.low || 0, color: '#6b7280' },
                  { name: 'Medium', value: data.emotionalIntensity.medium || 0, color: '#f59e0b' },
                  { name: 'High', value: data.emotionalIntensity.high || 0, color: '#ef4444' }
                ]}
                margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {[
                    { name: 'Low', value: data.emotionalIntensity.low || 0, color: '#6b7280' },
                    { name: 'Medium', value: data.emotionalIntensity.medium || 0, color: '#f59e0b' },
                    { name: 'High', value: data.emotionalIntensity.high || 0, color: '#ef4444' }
                  ].map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      )}

      {/* Improvement Request Clusters - 데이터가 있을 때만 표시 */}
      {data.improvementRequestClusters && data.improvementRequestClusters.length > 0 && (
        <ChartCard 
          title="Improvement Request Clusters" 
          height={220}
          className="animate-slide-in"
          style={{ animationDelay: '360ms' }}
          description="Grouped improvement requests to identify key areas for enhancement."
          onInfoClick={() => onInfoClick(
            'Improvement Request Clusters',
            'Groups similar improvement requests together to identify key areas for product enhancement.'
          )}
        >
          <div className="w-full h-full space-y-3 overflow-y-auto" style={{ maxHeight: '100%' }}>
            {data.improvementRequestClusters.map((cluster: any, idx: number) => (
              <div key={idx} className="p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center justify-between mb-2 min-w-0">
                  <span className="text-sm font-semibold text-slate-900 truncate flex-1 min-w-0">{cluster.cluster}</span>
                  <span className="text-sm font-semibold text-slate-900 flex-shrink-0 ml-2">
                    {cluster.count} ({cluster.percentage}%)
                  </span>
                </div>
                {cluster.examples && cluster.examples.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2 overflow-hidden">
                    {cluster.examples.map((example: any, eIdx: number) => (
                      <span key={eIdx} className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded break-words">
                        "{typeof example === 'string' ? example : example}"
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </ChartCard>
      )}

      {/* Risk Factors - 데이터가 있을 때만 표시 */}
      {data.riskFactors && (
        <ChartCard 
          title="Discontinuation Risk Analysis" 
          height={180}
          className="animate-slide-in"
          style={{ animationDelay: '380ms' }}
          description="Risk of customers discontinuing product use and the reasons why."
          onInfoClick={() => onInfoClick(
            'Discontinuation Risk Analysis',
            'Analyzes the risk of customers stopping product use and identifies the main reasons.'
          )}
        >
          <div className="w-full h-full space-y-4">
            <div className="text-center p-4 bg-red-50 rounded-lg">
              <p className="text-2xl font-bold text-red-600 mb-0.5">
                {data.riskFactors.discontinueRisk || 0}%
              </p>
              <p className="text-xs text-slate-600">Discontinuation Risk</p>
            </div>
            {data.riskFactors.riskReasons && data.riskFactors.riskReasons.length > 0 ? (
              <div className="space-y-2 overflow-y-auto" style={{ maxHeight: 'calc(100% - 80px)' }}>
                {data.riskFactors.riskReasons.map((risk: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg min-w-0">
                    <div className="flex items-center gap-3 flex-1 min-w-0 overflow-hidden">
                      <Badge 
                        status={risk.severity === 'high' ? 'error' : 'warning'}
                        className="text-xs flex-shrink-0"
                      >
                        {risk.severity}
                      </Badge>
                      <span className="text-sm text-slate-700 truncate flex-1 min-w-0">{risk.reason}</span>
                    </div>
                    <span className="text-sm font-semibold text-slate-900">{risk.count} mentions</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message="No risk reasons available" height={80} />
            )}
          </div>
        </ChartCard>
      )}
    </div>
  );
}
