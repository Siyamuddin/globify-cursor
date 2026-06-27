'use client';

import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';

interface InsightsSummaryProps {
  purpose: string;
  data: any;
  totalSessions: number;
}

/**
 * Insights Summary 컴포넌트
 * 전체 인사이트를 한눈에 볼 수 있는 요약 카드
 */
export default function InsightsSummary({ purpose, data, totalSessions }: InsightsSummaryProps) {
  const getSummaryInsights = () => {
    if (purpose === 'product_decision') {
      const insights = [];
      
      // 재구매 의향 기반 인사이트
      if (data.repurchaseIntent !== undefined) {
        if (data.repurchaseIntent >= 7) {
          insights.push({
            type: 'positive',
            title: '강한 고객 충성도',
            message: `재구매 의향이 ${data.repurchaseIntent.toFixed(1)}/10으로 높습니다. 제품이 고객에게 잘 맞고 있습니다.`,
            priority: 'high',
          });
        } else if (data.repurchaseIntent < 4) {
          insights.push({
            type: 'critical',
            title: '긴급 개선 필요',
            message: `재구매 의향이 ${data.repurchaseIntent.toFixed(1)}/10으로 낮습니다. 즉시 조치가 필요합니다.`,
            priority: 'critical',
          });
        }
      }

      // 불만 유형 기반 인사이트
      if (data.complaintTypes && data.complaintTypes.length > 0) {
        const topComplaint = data.complaintTypes[0];
        insights.push({
          type: 'warning',
          title: `주요 불만: ${topComplaint.type}`,
          message: `${topComplaint.count}명의 고객이 ${topComplaint.type}에 대해 불만을 표현했습니다 (${topComplaint.percentage}%).`,
          priority: topComplaint.severity === 'high' ? 'high' : 'medium',
        });
      }

      // 개선 우선순위 기반 인사이트
      if (data.improvementPriority && data.improvementPriority.length > 0) {
        const topImprovement = data.improvementPriority[0];
        insights.push({
          type: 'info',
          title: `최우선 개선 항목`,
          message: `"${topImprovement.issue}" - ${topImprovement.frequency}명이 언급했습니다.`,
          priority: 'high',
        });
      }

      return insights;
    } else if (purpose === 'message_decision') {
      const insights = [];
      
      // 마케팅 메시지 일치율 기반 인사이트
      if (data.messageAlignment && data.messageAlignment.length > 0) {
        const lowMatchMessages = data.messageAlignment.filter((msg: any) => msg.matchRate < 50);
        if (lowMatchMessages.length > 0) {
          insights.push({
            type: 'critical',
            title: `${lowMatchMessages.length}개 마케팅 메시지 수정 필요`,
            message: `고객 경험과 일치하지 않는 마케팅 메시지가 ${lowMatchMessages.length}개 있습니다.`,
            priority: 'high',
          });
        }

        const highMatchMessages = data.messageAlignment.filter((msg: any) => msg.matchRate >= 70);
        if (highMatchMessages.length > 0) {
          insights.push({
            type: 'positive',
            title: `${highMatchMessages.length}개 메시지가 고객 경험과 잘 일치`,
            message: `이 메시지들은 고객의 실제 경험을 잘 반영하고 있습니다.`,
            priority: 'medium',
          });
        }
      }

      // 고객 언어 기반 인사이트
      if (data.customerLanguage && data.customerLanguage.length > 0) {
        const positiveExpressions = data.customerLanguage.filter((lang: any) => lang.sentiment === 'positive');
        if (positiveExpressions.length > 0) {
          insights.push({
            type: 'info',
            title: `${positiveExpressions.length}개의 긍정적 고객 표현 발견`,
            message: `이 표현들을 마케팅 카피에 활용할 수 있습니다.`,
            priority: 'medium',
          });
        }
      }

      return insights;
    } else if (purpose === 'portfolio_decision') {
      const insights = [];
      
      // 포지셔닝 기반 인사이트
      if (data.positionMap) {
        const primaryRate = data.positionMap.primary || 0;
        if (primaryRate >= 50) {
          insights.push({
            type: 'positive',
            title: '주요 제품으로 인식',
            message: `${primaryRate}%의 고객이 이 제품을 주요 제품으로 사용하고 있습니다.`,
            priority: 'high',
          });
        } else if (primaryRate < 30) {
          insights.push({
            type: 'warning',
            title: '보조 제품으로 인식',
            message: `대부분의 고객이 이 제품을 보조 또는 대체 제품으로 사용하고 있습니다.`,
            priority: 'medium',
          });
        }
      }

      // 전환 의향 기반 인사이트
      if (data.switchingContext) {
        const wouldSwitch = data.switchingContext.wouldSwitch || 0;
        if (wouldSwitch > 30) {
          insights.push({
            type: 'critical',
            title: '고객 전환 위험',
            message: `${wouldSwitch}%의 고객이 다른 제품으로 전환할 의향이 있습니다.`,
            priority: 'critical',
          });
        }
      }

      return insights;
    }

    return [];
  };

  const insights = getSummaryInsights();
  const sortedInsights = insights.sort((a, b) => {
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    return priorityOrder[a.priority as keyof typeof priorityOrder] - priorityOrder[b.priority as keyof typeof priorityOrder];
  });

  if (insights.length === 0) {
    return null;
  }

  return (
    <Card className="animate-slide-in" style={{ animationDelay: '50ms' }}>
      <div className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <h3 className="text-lg font-bold text-slate-900">핵심 인사이트 요약</h3>
          <Badge status="active" className="bg-blue-100 text-blue-700 border-blue-200">
            {totalSessions} responses
          </Badge>
        </div>
        <div className="space-y-3">
          {sortedInsights.slice(0, 5).map((insight, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-lg border-l-4 ${
                insight.type === 'critical' ? 'bg-red-50 border-red-400' :
                insight.type === 'positive' ? 'bg-green-50 border-green-400' :
                insight.type === 'warning' ? 'bg-yellow-50 border-yellow-400' :
                'bg-blue-50 border-blue-400'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="text-sm font-semibold text-slate-900">{insight.title}</h4>
                    <Badge
                      status={
                        insight.priority === 'critical' ? 'error' :
                        insight.priority === 'high' ? 'warning' :
                        'default'
                      }
                      className="text-xs"
                    >
                      {insight.priority === 'critical' ? '긴급' :
                       insight.priority === 'high' ? '높음' :
                       insight.priority === 'medium' ? '중간' : '낮음'}
                    </Badge>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{insight.message}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

