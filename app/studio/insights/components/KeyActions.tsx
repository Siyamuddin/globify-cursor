'use client';

import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';

interface KeyActionsProps {
  purpose: string;
  data: any;
  totalSessions: number;
}

/**
 * Key Actions 컴포넌트
 * 즉시 실행 가능한 인사이트를 상단에 배치
 */
export default function KeyActions({ purpose, data, totalSessions }: KeyActionsProps) {
  const getKeyActions = () => {
    if (purpose === 'product_decision') {
      const actions = [];
      
      // 개선 우선순위 Top 3
      if (data.improvementPriority && data.improvementPriority.length > 0) {
        const top3 = data.improvementPriority.slice(0, 3);
        top3.forEach((item: any, idx: number) => {
          actions.push({
            id: `improvement-${idx}`,
            type: 'improvement',
            title: `개선 필요: ${item.issue}`,
            description: `${item.frequency}명이 언급 (우선순위 점수: ${item.priority})`,
            priority: item.priority >= 6 ? 'high' : item.priority >= 3 ? 'medium' : 'low',
            impact: item.impact || 'medium',
            action: '제품 개선 검토',
          });
        });
      }

      // 불만 유형 Top 3
      if (data.complaintTypes && data.complaintTypes.length > 0) {
        const top3 = data.complaintTypes.slice(0, 3);
        top3.forEach((complaint: any, idx: number) => {
          if (complaint.severity === 'high') {
            actions.push({
              id: `complaint-${idx}`,
              type: 'complaint',
              title: `긴급 조치: ${complaint.type} 불만`,
              description: `${complaint.count}명 (${complaint.percentage}%) - 즉시 대응 필요`,
              priority: 'critical',
              impact: 'high',
              action: '불만 해소 방안 수립',
            });
          }
        });
      }

      // 재구매 의향이 낮은 경우
      if (data.repurchaseIntent !== undefined && data.repurchaseIntent < 5) {
        actions.push({
          id: 'repurchase-low',
          type: 'repurchase',
          title: '재구매 의향 저조',
          description: `재구매 의향이 ${data.repurchaseIntent.toFixed(1)}/10입니다. 제품 개선이 시급합니다.`,
          priority: 'critical',
          impact: 'high',
          action: '제품 개선 로드맵 수립',
        });
      }

      return actions;
    } else if (purpose === 'message_decision') {
      const actions = [];
      
      // 마케팅 메시지 수정 필요
      if (data.discardCopyList && data.discardCopyList.length > 0) {
        data.discardCopyList.slice(0, 3).forEach((copy: any, idx: number) => {
          actions.push({
            id: `discard-${idx}`,
            type: 'message',
            title: `마케팅 메시지 제거: "${copy.claim}"`,
            description: `고객 경험과 일치하지 않음 (일치율: ${copy.matchRate}%)`,
            priority: copy.risk === 'critical' ? 'critical' : 'high',
            impact: 'high',
            action: '마케팅 메시지 수정',
          });
        });
      }

      // 마케팅 메시지 유지
      if (data.keepCopyList && data.keepCopyList.length > 0) {
        data.keepCopyList.slice(0, 2).forEach((copy: any, idx: number) => {
          actions.push({
            id: `keep-${idx}`,
            type: 'message',
            title: `마케팅 메시지 유지: "${copy.claim}"`,
            description: `고객 경험과 잘 일치함 (일치율: ${copy.matchRate}%)`,
            priority: 'low',
            impact: 'medium',
            action: '현재 메시지 유지',
          });
        });
      }

      // 고객 언어 활용
      if (data.positiveReactionExpressions && data.positiveReactionExpressions.length > 0) {
        const usableExpressions = data.positiveReactionExpressions.filter((expr: any) => expr.useInCopy);
        if (usableExpressions.length > 0) {
          actions.push({
            id: 'customer-language',
            type: 'message',
            title: `${usableExpressions.length}개의 고객 표현을 카피에 활용`,
            description: '고객이 실제로 사용한 긍정적 표현을 마케팅에 활용하세요.',
            priority: 'medium',
            impact: 'medium',
            action: '마케팅 카피 작성',
          });
        }
      }

      return actions;
    } else if (purpose === 'portfolio_decision') {
      const actions = [];
      
      // 전환 위험
      if (data.switchingContext && data.switchingContext.wouldSwitch > 30) {
        actions.push({
          id: 'switching-risk',
          type: 'portfolio',
          title: '고객 전환 위험',
          description: `${data.switchingContext.wouldSwitch}%의 고객이 다른 제품으로 전환할 의향`,
          priority: 'critical',
          impact: 'high',
          action: '고객 유지 전략 수립',
        });
      }

      // 라인업 중복
      if (data.lineupOverlap && data.lineupOverlap.length > 0) {
        const highOverlap = data.lineupOverlap.filter((overlap: any) => overlap.risk === 'high');
        if (highOverlap.length > 0) {
          highOverlap.slice(0, 2).forEach((overlap: any, idx: number) => {
            actions.push({
              id: `overlap-${idx}`,
              type: 'portfolio',
              title: `라인업 중복: ${overlap.product}`,
              description: `${overlap.overlapRate}% 중복 - 포지셔닝 재검토 필요`,
              priority: 'high',
              impact: 'medium',
              action: '제품 포지셔닝 재정의',
            });
          });
        }
      }

      return actions;
    }

    return [];
  };

  const actions = getKeyActions();
  const sortedActions = actions.sort((a, b) => {
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    return priorityOrder[a.priority as keyof typeof priorityOrder] - priorityOrder[b.priority as keyof typeof priorityOrder];
  });

  if (actions.length === 0) {
    return null;
  }

  return (
    <Card className="animate-slide-in" style={{ animationDelay: '30ms' }}>
      <div className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <h3 className="text-lg font-bold text-slate-900">즉시 실행 가능한 액션</h3>
          <Badge status="active" className="bg-orange-100 text-orange-700 border-orange-200">
            {sortedActions.filter((a: any) => a.priority === 'critical' || a.priority === 'high').length} urgent
          </Badge>
        </div>
        <div className="space-y-3">
          {sortedActions.slice(0, 5).map((action: any) => (
            <div
              key={action.id}
              className={`p-4 rounded-lg border-l-4 transition-all hover:shadow-md ${
                action.priority === 'critical' ? 'bg-red-50 border-red-500' :
                action.priority === 'high' ? 'bg-orange-50 border-orange-400' :
                action.priority === 'medium' ? 'bg-yellow-50 border-yellow-400' :
                'bg-blue-50 border-blue-400'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h4 className="text-sm font-semibold text-slate-900">{action.title}</h4>
                    <Badge
                      status={
                        action.priority === 'critical' ? 'error' :
                        action.priority === 'high' ? 'warning' :
                        'default'
                      }
                      className="text-xs"
                    >
                      {action.priority === 'critical' ? '긴급' :
                       action.priority === 'high' ? '높음' :
                       action.priority === 'medium' ? '중간' : '낮음'}
                    </Badge>
                    {action.impact && (
                      <Badge
                        status={action.impact === 'high' ? 'warning' : 'default'}
                        className="text-xs"
                      >
                        영향도: {action.impact === 'high' ? '높음' : action.impact === 'medium' ? '중간' : '낮음'}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-slate-700 mb-2 leading-relaxed">{action.description}</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-600">권장 액션:</span>
                    <span className="text-xs text-slate-900 font-semibold">{action.action}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

