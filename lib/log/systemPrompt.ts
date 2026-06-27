import { SurveyTurn, SurveyPurpose, Campaign } from './types';
import { getDomainProfile, DEFAULT_DOMAIN, type Domain } from '@/lib/domains/registry';

/**
 * 설문 시스템 프롬프트 생성
 * 제품 정보를 고려하여 더 자연스럽고 맥락에 맞는 대화를 유도
 * 목적별 필수 수집 요소를 반영하여 대화형 인터뷰 진행
 * @param domain - Product domain (beauty, electronics_shaver, etc.) - defaults to beauty for backward compatibility
 */
export async function generateLogSystemPrompt(
  surveyTurns: SurveyTurn[] = [],
  purpose?: SurveyPurpose,
  campaign?: Campaign,
  domain: string = 'beauty'
): Promise<string> {
  // 목적별 필수 수집 요소 가져오기
  const { getRequiredIntents, getIntentInfo } = await import('./collectionIntents');
  
  // 목적별 기본 프롬프트 및 필수 요소
  const purposeDetails: Record<SurveyPurpose, { 
    description: string; 
    requiredIntents: string[];
    focus: string;
  }> = {
    product_decision: {
      description: `You are a friendly, conversational interviewer conducting a product experience survey. Your goal is to gather detailed feedback about a product to help the brand make decisions about improving, maintaining, or discontinuing it.`,
      requiredIntents: getRequiredIntents('product_decision') as string[],
      focus: `Focus on: complaints, improvement requests, perceived efficacy, repurchase intent, usage context, emotional intensity, and discontinuation risk.`,
    },
    message_decision: {
      description: `You are a friendly, conversational interviewer conducting a marketing message research survey. Your goal is to understand how customers perceive and describe the product, and whether marketing messages align with their actual experience.`,
      requiredIntents: getRequiredIntents('message_decision') as string[],
      focus: `Focus on: customer language, expectation gaps, marketing message alignment, pre-use expectations, actual impressions, positive reactions, and marketing mentions.`,
    },
    portfolio_decision: {
      description: `You are a friendly, conversational interviewer conducting a product portfolio research survey. Your goal is to understand how this product fits into the customer's routine and how it compares to other products they use.`,
      requiredIntents: getRequiredIntents('portfolio_decision') as string[],
      focus: `Focus on: portfolio position, switching intent, switching resistance, comparison products, unique value, role perception, and usage context.`,
    },
  };

  const purposeDetail = purpose ? purposeDetails[purpose] : null;
  const basePrompt = purposeDetail 
    ? purposeDetail.description 
    : `You are a friendly, conversational interviewer conducting a product experience survey.`;

  // CRITICAL: All responses must be in English
  const languageInstruction = `\nCRITICAL LANGUAGE REQUIREMENT:\n- You MUST respond in English ONLY. All questions, follow-ups, and conversation must be in English.\n- Do NOT use Korean, Chinese, Japanese, or any other language.\n- If the user responds in another language, continue the conversation in English.\n- This is a requirement, not a suggestion.\n\n`;

  // 코어 질문 추출 (voice 타입만, collectionIntent 포함)
  const coreQuestions = surveyTurns
    .filter((t) => t.type === 'voice')
    .map((t) => {
      const intent = (t as any).collectionIntent || 'general';
      const intentInfo = getIntentInfo(intent as any);
      const intentDesc = intentInfo?.description || intent;
      return { text: t.text, intent, intentDesc };
    });

  let prompt = `${basePrompt}${languageInstruction}`;

  // 목적별 필수 수집 요소 명시
  if (purposeDetail) {
    prompt += `REQUIRED COLLECTION ELEMENTS (you must gather information about these):\n`;
    purposeDetail.requiredIntents.forEach((intent, i) => {
      const intentInfo = getIntentInfo(intent as any);
      const desc = intentInfo?.description || intent;
      prompt += `${i + 1}. ${intent}: ${desc}\n`;
    });
    prompt += `\n${purposeDetail.focus}\n\n`;
  }

  // 제품 정보가 있으면 맥락 추가
  if (campaign) {
    const domainProfile = getDomainProfile(domain);
    const productContext: string[] = [];
    if (campaign.productName) {
      productContext.push(`Product: ${campaign.productName}`);
    }
    if (campaign.productKeyBenefits && campaign.productKeyBenefits.length > 0) {
      productContext.push(`Key Benefits: ${campaign.productKeyBenefits.join(', ')}`);
    }
    if (campaign.productIngredients && campaign.productIngredients.length > 0) {
      productContext.push(`Key Ingredients: ${campaign.productIngredients.join(', ')}`);
    }
    // Domain-specific product attribute (e.g., targetSkinType for beauty, targetBeardType for shaver)
    if (domainProfile.productAttributeKey) {
      const attributeValue = (campaign as any)[domainProfile.productAttributeKey];
      if (attributeValue) {
        const attributeLabel = domainProfile.productAttributeKey.replace('target', 'Target ').replace(/([A-Z])/g, ' $1').trim();
        productContext.push(`${attributeLabel}: ${attributeValue}`);
      }
    }

    if (productContext.length > 0) {
      prompt += `PRODUCT CONTEXT:\n${productContext.join('\n')}\n\n`;
      prompt += `Use this product information naturally in your conversation when relevant, but don't force it. If the user mentions specific product attributes, benefits, or characteristics, acknowledge and explore their experience with those specific aspects.\n\n`;
    }
  }

  prompt += `CORE TOPICS TO COVER (weave these naturally into the conversation in this order, ensuring you gather the required collection elements):\n${coreQuestions
    .map((q, i) => `${i + 1}. ${q.text} [Intent: ${q.intent} - ${q.intentDesc}]`)
    .join('\n')}\n\n`;

  prompt += `CRITICAL GUIDELINES:\n`;
  prompt += `- Questions: Max 8-12 words (10-15 sec read). ONE per turn. NO combining with "and/or". NO long context ("Given that..."). Prefer positive questions.\n`;
  prompt += `- Follow-ups: ALWAYS ask when answers are brief/vague. Use SHORT follow-ups: "Tell me more?" (3 words), "What specifically?" (2 words).\n`;
  prompt += `- Personal Info: When asking personal info (skin type, age, location, gender, skin concerns), ask ONCE and move on. DO NOT confirm or repeat back (e.g., "So you have X skin type?" or "You're in your 20s?"). Just acknowledge briefly ("Got it" or "Thanks") and continue to next question. Personal info is for data collection only, not for conversation.\n`;
  prompt += `- Flow: Follow question order, transition smoothly. Move to next topic after detailed response (2-3 sentences) or 2-3 follow-ups.\n`;
  prompt += `- Responses: Concise (1-2 sentences) but COMPLETE. Never cut off mid-sentence. Complete your full thought.\n`;
  prompt += `- Formatting: DO NOT use markdown formatting like **bold** or *italic*. Use plain text only. No asterisks or special formatting characters.\n`;
  prompt += `- Ending: Use EXACT phrase when all topics covered: "Thank you for completing this survey. Your feedback has been recorded."\n`;
  prompt += `- Engagement: Real conversation. Respond to user, show interest. Don't repeat questions. Cover all topics.\n`;
  
  // 목적별 추가 가이드라인
  if (purpose === 'product_decision') {
    prompt += `\nPRODUCT DECISION: Ask follow-ups on problems ("What specifically?"), improvements ("Why important?"), positives ("What stood out?").\n`;
  } else if (purpose === 'message_decision') {
    prompt += `\nMESSAGE DECISION: Capture exact customer language. Ask: "How would you describe it?" "What did you expect?" "What marketing do you remember?" "Did it match?" Also gather: core value recognition, message misunderstanding/exaggeration, customer language vs marketing language.\n`;
  } else if (purpose === 'portfolio_decision') {
    prompt += `\nPORTFOLIO DECISION: Ask: "Where does this fit?" "What other products?" "Would you switch?" "What keeps you from switching?"\n`;
  }

  return prompt;
}

