export type Domain = 'beauty' | 'electronics_shaver';

export interface AudienceField {
  key: string;        // e.g., 'skinType', 'beardType'
  label: string;      // e.g., 'Skin type', 'Beard type'
  summaryKey: string; // e.g., 'skinTypeSummary', 'beardTypeSummary' (from recommendations)
}

export interface SegmentationCategory {
  key: string;        // e.g., 'dry', 'coarse'
  label: string;      // e.g., 'Dry', 'Coarse'
  keywords: string[]; // e.g., ['dry', 'dehydrated', 'flaky']
}

export interface SegmentationConfig {
  /** Product/user types for segmentation (e.g., skin types, beard types) */
  types: SegmentationCategory[];

  /** User concerns for segmentation (e.g., skin concerns, shaving concerns) */
  concerns: SegmentationCategory[];
}

export interface PersonalInfoPrompt {
  key: string;        // e.g., 'skin_type', 'beard_type'
  question: string;   // e.g., "What's your skin type?", "What's your beard type?"
  intent: string;     // e.g., 'personal_info_skin_type', 'personal_info_beard_type'
}

export interface DomainProfile {
  /** Human-readable label for Studio UI (optional) */
  label: string;

  /** External analytics endpoint (Modal/FastAPI) for this domain */
  analyticsEndpoint: string;

  /** Audience fields to display in Insights/Reports Audience Snapshot */
  audienceFields: AudienceField[];

  /** Segmentation configuration (keywords for types and concerns) */
  segmentation: SegmentationConfig;

  /** Personal info questions for survey generation */
  personalInfoPrompts: PersonalInfoPrompt[];

  /** Product attribute key (e.g., 'targetSkinType', 'targetBeardType') for system prompt */
  productAttributeKey?: string;
}


