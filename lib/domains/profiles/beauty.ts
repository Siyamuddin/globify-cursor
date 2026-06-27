import type { DomainProfile } from '../types';

/**
 * Beauty domain profile
 * Analytics endpoint is managed centrally in registry.ts
 */
export const beautyProfile: DomainProfile = {
  label: 'Beauty',
  analyticsEndpoint: '', // Managed by getAnalyticsEndpoint() in registry.ts

  audienceFields: [
    { key: 'age', label: 'Age', summaryKey: 'ageSummary' },
    { key: 'skinType', label: 'Skin type', summaryKey: 'skinTypeSummary' },
    { key: 'region', label: 'Region', summaryKey: 'regionSummary' },
    { key: 'concerns', label: 'Concerns', summaryKey: 'concernSummary' },
  ],

  personalInfoPrompts: [
    { key: 'skin_type', question: "What's your skin type?", intent: 'personal_info_skin_type' },
    { key: 'skin_concerns', question: "What are your main skin concerns?", intent: 'personal_info_skin_concerns' },
    { key: 'age', question: "How old are you?", intent: 'personal_info_age' },
    { key: 'gender', question: "What's your gender?", intent: 'personal_info_gender' },
    { key: 'location', question: "What state are you in?", intent: 'personal_info_location' },
  ],

  productAttributeKey: 'targetSkinType',

  segmentation: {
    types: [
      { key: 'dry', label: 'Dry', keywords: ['dry', 'dehydrated', 'flaky', 'tight', '건성', '건조'] },
      { key: 'oily', label: 'Oily', keywords: ['oily', 'oil', 'shiny', '지성', '유분'] },
      { key: 'combination', label: 'Combination', keywords: ['combination', 'combo', '복합'] },
      { key: 'sensitive', label: 'Sensitive', keywords: ['sensitive', 'irritat', 'reactive', '민감', '자극'] },
      { key: 'unknown', label: 'Unknown', keywords: [] },
    ],
    concerns: [
      { key: 'breakouts', label: 'Breakouts', keywords: ['acne', 'breakout', 'pimple', 'blemish', '여드름', '트러블'] },
      { key: 'redness', label: 'Redness', keywords: ['red', 'redness', 'rosacea', '홍조'] },
      { key: 'dryness', label: 'Dryness', keywords: ['dry', 'dehydrat', 'tight', '속건조', '건조'] },
      { key: 'oiliness', label: 'Oiliness', keywords: ['oily', 'oil', 'sebum', '유분', '피지'] },
      { key: 'pores', label: 'Pores', keywords: ['pore', '모공'] },
      { key: 'wrinkles', label: 'Wrinkles', keywords: ['wrinkle', 'fine line', 'anti-aging', '주름'] },
      { key: 'pigmentation', label: 'Pigmentation', keywords: ['spot', 'dark', 'hyperpig', 'tone', '잡티', '색소', '톤'] },
      { key: 'sensitivity', label: 'Sensitivity', keywords: ['sensitive', 'irritat', 'sting', 'burn', '민감', '자극'] },
    ],
  },
};

