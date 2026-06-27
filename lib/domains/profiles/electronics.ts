import type { DomainProfile } from '../types';

/**
 * Electronics domain profile
 * Analytics endpoint is managed centrally in registry.ts
 */
export const electronicsProfile: DomainProfile = {
  label: 'Electronics',
  analyticsEndpoint: '', // Managed by getAnalyticsEndpoint() in registry.ts

  audienceFields: [
    { key: 'age', label: 'Age', summaryKey: 'ageSummary' },
    { key: 'beardType', label: 'Beard type', summaryKey: 'beardTypeSummary' },
    { key: 'region', label: 'Region', summaryKey: 'regionSummary' },
    { key: 'sensitivity', label: 'Sensitivity', summaryKey: 'sensitivitySummary' },
  ],

  personalInfoPrompts: [
    { key: 'beard_type', question: "What's your beard type?", intent: 'personal_info_skin_type' }, // reuse intent
    { key: 'shaving_concerns', question: "What are your main shaving concerns?", intent: 'personal_info_skin_concerns' }, // reuse intent
    { key: 'age', question: "How old are you?", intent: 'personal_info_age' },
    { key: 'gender', question: "What's your gender?", intent: 'personal_info_gender' },
    { key: 'location', question: "What state are you in?", intent: 'personal_info_location' },
  ],

  productAttributeKey: 'targetBeardType',

  segmentation: {
    types: [
      { key: 'coarse', label: 'Coarse', keywords: ['coarse', 'thick', 'dense', 'heavy', '굵', '두꺼'] },
      { key: 'fine', label: 'Fine', keywords: ['fine', 'thin', 'light', 'soft', '가는', '얇'] },
      { key: 'normal', label: 'Normal', keywords: ['normal', 'regular', 'average', '보통'] },
      { key: 'patchy', label: 'Patchy', keywords: ['patchy', 'uneven', 'sparse', '듬성', '불규칙'] },
      { key: 'unknown', label: 'Unknown', keywords: [] },
    ],
    concerns: [
      { key: 'irritation', label: 'Irritation', keywords: ['irritat', 'burn', 'sting', 'rash', '자극', '따가'] },
      { key: 'razor_burn', label: 'Razor Burn', keywords: ['razor burn', 'burn', 'red', 'bump', '면도 화상'] },
      { key: 'ingrown', label: 'Ingrown Hair', keywords: ['ingrown', 'embedded', 'trapped hair', '인그로운'] },
      { key: 'dryness', label: 'Dryness', keywords: ['dry', 'tight', 'flaky', '건조'] },
      { key: 'cuts', label: 'Cuts/Nicks', keywords: ['cut', 'nick', 'bleed', '베', '상처'] },
      { key: 'closeness', label: 'Closeness', keywords: ['close', 'smooth', 'clean shave', '깔끔'] },
      { key: 'speed', label: 'Speed', keywords: ['fast', 'quick', 'time', '빠른', '시간'] },
    ],
  },
};

