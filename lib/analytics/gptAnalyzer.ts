/**
 * GPT API를 사용한 맥락 분석
 * 단순 키워드 매칭이 아닌 맥락을 이해한 정확한 분석
 */

interface GPTAnalysisResult {
  sentiment: 'positive' | 'neutral' | 'negative';
  sentimentScore: number; // 0-1
  intentScore: number; // 0-10
  keywords: string[];
  complaints: Array<{
    type: string;
    severity: 'high' | 'medium' | 'low';
    description: string;
  }>;
  positives: Array<{
    aspect: string;
    intensity: 'high' | 'medium' | 'low';
    description: string;
  }>;
  emotionalIntensity: 'low' | 'medium' | 'high';
  authenticity: number; // 0-1, 진정성 점수
  context: string; // 맥락 요약
}

/**
 * GPT API로 응답 텍스트 분석
 */
export async function analyzeWithGPT(
  transcript: string,
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision'
): Promise<GPTAnalysisResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY not configured');
  }

  // 목적별 프롬프트 생성
  const prompt = generateAnalysisPrompt(transcript, purpose);

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini', // 빠르고 저렴한 모델
        messages: [
          {
            role: 'system',
            content: 'You are an expert analyst specializing in customer feedback analysis. Analyze the given customer response and return a structured JSON analysis.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3, // 일관성 있는 분석
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`GPT API error: ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    const analysisText = data.choices[0].message.content;
    
    // JSON 파싱
    const analysis = JSON.parse(analysisText) as GPTAnalysisResult;
    
    // 검증 및 기본값 설정
    return validateAndNormalize(analysis);
  } catch (error) {
    // 실패 시 기본값 반환
    return getDefaultAnalysis();
  }
}

/**
 * 목적별 분석 프롬프트 생성
 */
function generateAnalysisPrompt(
  transcript: string,
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision'
): string {
  const basePrompt = `Analyze the following customer response in detail:

"${transcript}"

Return a JSON object with the following structure:
{
  "sentiment": "positive" | "neutral" | "negative",
  "sentimentScore": 0.0-1.0,
  "intentScore": 0-10,
  "keywords": ["keyword1", "keyword2", ...],
  "complaints": [
    {
      "type": "texture" | "irritation" | "absorption" | "scent" | "packaging" | "efficacy" | "other",
      "severity": "high" | "medium" | "low",
      "description": "detailed description"
    }
  ],
  "positives": [
    {
      "aspect": "moisturizing" | "texture" | "absorption" | "scent" | "packaging" | "efficacy" | "other",
      "intensity": "high" | "medium" | "low",
      "description": "detailed description"
    }
  ],
  "emotionalIntensity": "low" | "medium" | "high",
  "authenticity": 0.0-1.0,
  "context": "brief context summary"
}`;

  switch (purpose) {
    case 'product_decision':
      return `${basePrompt}

Focus on:
- Product effectiveness and perceived benefits
- Specific complaints or issues
- Usage context and experience
- Repurchase intent indicators`;

    case 'message_decision':
      return `${basePrompt}

Focus on:
- Alignment with marketing messages
- Customer's own language and expressions
- Expectation vs reality gap
- Memorable aspects`;

    case 'portfolio_decision':
      return `${basePrompt}

Focus on:
- Product position in customer's routine
- Comparison with other products
- Switching context
- Unique value perception`;

    default:
      return basePrompt;
  }
}

/**
 * 분석 결과 검증 및 정규화
 */
function validateAndNormalize(analysis: any): GPTAnalysisResult {
  return {
    sentiment: ['positive', 'neutral', 'negative'].includes(analysis.sentiment)
      ? analysis.sentiment
      : 'neutral',
    sentimentScore: Math.max(0, Math.min(1, analysis.sentimentScore || 0.5)),
    intentScore: Math.max(0, Math.min(10, analysis.intentScore || 5)),
    keywords: Array.isArray(analysis.keywords) ? analysis.keywords : [],
    complaints: Array.isArray(analysis.complaints) ? analysis.complaints : [],
    positives: Array.isArray(analysis.positives) ? analysis.positives : [],
    emotionalIntensity: ['low', 'medium', 'high'].includes(analysis.emotionalIntensity)
      ? analysis.emotionalIntensity
      : 'medium',
    authenticity: Math.max(0, Math.min(1, analysis.authenticity || 0.5)),
    context: analysis.context || '',
  };
}

/**
 * 기본 분석 결과 (GPT API 실패 시)
 */
function getDefaultAnalysis(): GPTAnalysisResult {
  return {
    sentiment: 'neutral',
    sentimentScore: 0.5,
    intentScore: 5,
    keywords: [],
    complaints: [],
    positives: [],
    emotionalIntensity: 'medium',
    authenticity: 0.5,
    context: '',
  };
}

/**
 * 여러 응답을 일괄 분석 (배치 처리)
 */
export async function analyzeBatchWithGPT(
  transcripts: string[],
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision'
): Promise<GPTAnalysisResult[]> {
  // 병렬 처리 (동시에 최대 5개)
  const batchSize = 5;
  const results: GPTAnalysisResult[] = [];

  for (let i = 0; i < transcripts.length; i += batchSize) {
    const batch = transcripts.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(transcript => analyzeWithGPT(transcript, purpose))
    );
    results.push(...batchResults);
  }

  return results;
}

