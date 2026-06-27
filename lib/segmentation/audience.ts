import { getDomainProfile, DEFAULT_DOMAIN, type Domain } from '@/lib/domains/registry';
import type { SegmentationCategory } from '@/lib/domains/types';

// Re-export Domain type for external use
export type { Domain } from '@/lib/domains/registry';

export type Tier = 'F' | 'D' | 'C' | 'B' | 'A' | 'S';
export type Confidence = 'low' | 'medium' | 'high';

export interface SessionAnalyticsLike {
  session_uuid?: string | null;
  session_id?: string | null;
  id?: string;
  purpose?: string;
  analysis_data?: any;
  turns_analysis?: any;
  total_turns?: number;
}

export interface AudienceSnapshot {
  tier: Tier;
  confidence: Confidence;
  notes: string[];
  ageSummary: string;
  skinTypeSummary: string;
  regionSummary: string;
  concernSummary: string;
}

export interface RecommendedSegment {
  label: string; // e.g., "Age 25–34 (Analysis)" or "25–34 × Dry (Analysis)"
  axes: { age?: string; skinType?: string; region?: string; concerns?: string[] };
  confidence: Confidence;
  why: string;
  whatDiffers: string[];
  actionHints: string[];
}

export interface AudienceRecommendations {
  tier: Tier;
  snapshot: AudienceSnapshot;
  segments: RecommendedSegment[];
  icp: {
    label: string;
    confidence: Confidence;
    rationale: string[];
    actionHints: string[];
  } | null;
}

const AGE_BUCKETS: Array<{ key: string; label: string; min?: number; max?: number }> = [
  { key: 'under_18', label: 'Under 18', max: 17 },
  { key: '18_24', label: '18–24', min: 18, max: 24 },
  { key: '25_34', label: '25–34', min: 25, max: 34 },
  { key: '35_44', label: '35–44', min: 35, max: 44 },
  { key: '45_plus', label: '45+', min: 45 },
  { key: 'unknown', label: 'Unknown' },
];

// Domain-specific segmentation moved to lib/domains/registry.ts
// Types and concerns are now loaded dynamically based on survey domain

// US regions for privacy-safe bucketing (not state-level in UI)
const US_REGION_LABELS = ['Northeast', 'South', 'Midwest', 'West', 'Unknown'] as const;
type USRegion = (typeof US_REGION_LABELS)[number];

// Minimal state->region mapping (supports both abbreviations and names)
const US_STATE_TO_REGION: Record<string, USRegion> = {
  // Northeast
  CT: 'Northeast', ME: 'Northeast', MA: 'Northeast', NH: 'Northeast', RI: 'Northeast', VT: 'Northeast',
  NJ: 'Northeast', NY: 'Northeast', PA: 'Northeast',
  CONNECTICUT: 'Northeast', MAINE: 'Northeast', MASSACHUSETTS: 'Northeast', 'NEW HAMPSHIRE': 'Northeast',
  'RHODE ISLAND': 'Northeast', VERMONT: 'Northeast', 'NEW JERSEY': 'Northeast', 'NEW YORK': 'Northeast', PENNSYLVANIA: 'Northeast',
  // Midwest
  IL: 'Midwest', IN: 'Midwest', MI: 'Midwest', OH: 'Midwest', WI: 'Midwest',
  IA: 'Midwest', KS: 'Midwest', MN: 'Midwest', MO: 'Midwest', NE: 'Midwest', ND: 'Midwest', SD: 'Midwest',
  ILLINOIS: 'Midwest', INDIANA: 'Midwest', MICHIGAN: 'Midwest', OHIO: 'Midwest', WISCONSIN: 'Midwest',
  IOWA: 'Midwest', KANSAS: 'Midwest', MINNESOTA: 'Midwest', MISSOURI: 'Midwest', NEBRASKA: 'Midwest', 'NORTH DAKOTA': 'Midwest', 'SOUTH DAKOTA': 'Midwest',
  // South
  DE: 'South', FL: 'South', GA: 'South', MD: 'South', NC: 'South', SC: 'South', VA: 'South', WV: 'South', DC: 'South',
  AL: 'South', KY: 'South', MS: 'South', TN: 'South',
  AR: 'South', LA: 'South', OK: 'South', TX: 'South',
  DELAWARE: 'South', FLORIDA: 'South', GEORGIA: 'South', MARYLAND: 'South', 'NORTH CAROLINA': 'South', 'SOUTH CAROLINA': 'South',
  VIRGINIA: 'South', 'WEST VIRGINIA': 'South', 'DISTRICT OF COLUMBIA': 'South',
  ALABAMA: 'South', KENTUCKY: 'South', MISSISSIPPI: 'South', TENNESSEE: 'South', ARKANSAS: 'South', LOUISIANA: 'South', OKLAHOMA: 'South', TEXAS: 'South',
  // West
  AK: 'West', CA: 'West', HI: 'West', OR: 'West', WA: 'West',
  AZ: 'West', CO: 'West', ID: 'West', MT: 'West', NV: 'West', NM: 'West', UT: 'West', WY: 'West',
  ALASKA: 'West', CALIFORNIA: 'West', HAWAII: 'West', OREGON: 'West', WASHINGTON: 'West',
  ARIZONA: 'West', COLORADO: 'West', IDAHO: 'West', MONTANA: 'West', NEVADA: 'West', 'NEW MEXICO': 'West', UTAH: 'West', WYOMING: 'West',
};

function getTier(totalCompletedSessions: number): Tier {
  if (totalCompletedSessions <= 1) return 'F';
  if (totalCompletedSessions <= 9) return 'D';
  if (totalCompletedSessions <= 19) return 'C';
  if (totalCompletedSessions <= 49) return 'B';
  if (totalCompletedSessions <= 199) return 'A';
  return 'S';
}

function confidenceFromTier(tier: Tier): Confidence {
  if (tier === 'S' || tier === 'A') return 'high';
  if (tier === 'B' || tier === 'C') return 'medium';
  return 'low';
}

function normalizeText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function getTurnAnswerLike(turn: any): unknown {
  if (!turn || typeof turn !== 'object') return null;
  // common keys across pipelines
  if (turn.answer_text !== undefined) return turn.answer_text;
  if (turn.answerText !== undefined) return turn.answerText;
  if (turn.answer !== undefined) return turn.answer;
  if (turn.user_text !== undefined) return turn.user_text;
  if (turn.userText !== undefined) return turn.userText;
  if (turn.text !== undefined) return turn.text;
  if (turn.value !== undefined) return turn.value;
  if (turn.extracted_value !== undefined) return turn.extracted_value;
  if (turn.extractedValue !== undefined) return turn.extractedValue;
  if (turn.extracted_slots?.personal_info) return turn.extracted_slots.personal_info;
  if (turn.personal_info) return turn.personal_info;
  if (turn.personalInfo) return turn.personalInfo;
  return null;
}

function getTurnIntentLike(turn: any): string | null {
  if (!turn || typeof turn !== 'object') return null;
  const v =
    turn.question_intent ??
    turn.questionIntent ??
    turn.collection_intent ??
    turn.collectionIntent ??
    null;
  return typeof v === 'string' ? v : null;
}

function normalizePersonalInfoIntent(raw: string | null): string | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase().replace(/\s+/g, '_');
  if (!key) return null;

  // Canonical
  if (key === 'personal_info_age') return 'personal_info_age';
  if (key === 'personal_info_gender') return 'personal_info_gender';
  if (key === 'personal_info_skin_type') return 'personal_info_skin_type';
  if (key === 'personal_info_skin_concerns') return 'personal_info_skin_concerns';
  if (key === 'personal_info_location') return 'personal_info_location';

  // Common variants
  if (key === 'personal_info_region' || key === 'personal_info_state') return 'personal_info_location';
  if (key === 'personal_info_skinconcerns' || key === 'personal_info_skin_concern') return 'personal_info_skin_concerns';
  if (key === 'personal_info_skintype' || key === 'personal_info_skin-type') return 'personal_info_skin_type';

  // Space/loose variants like "personal info age"
  if (key.includes('personal') && key.includes('info')) {
    if (key.includes('age')) return 'personal_info_age';
    if (key.includes('gender')) return 'personal_info_gender';
    if (key.includes('skin') && key.includes('type')) return 'personal_info_skin_type';
    if (key.includes('skin') && key.includes('concern')) return 'personal_info_skin_concerns';
    if (key.includes('location') || key.includes('state') || key.includes('region')) return 'personal_info_location';
  }

  return null;
}

function parseAgeBucket(raw: unknown): string | null {
  const s = normalizeText(raw).trim();
  if (!s) return null;
  // try numeric age
  const m = s.match(/(\d{1,2})/);
  if (m) {
    const age = parseInt(m[1], 10);
    if (!Number.isFinite(age)) return null;
    const bucket = AGE_BUCKETS.find(b => b.key !== 'unknown' && (b.min === undefined || age >= b.min) && (b.max === undefined || age <= b.max));
    return bucket?.label || null;
  }
  // allow already bucketed strings
  const lowered = s.toLowerCase();
  if (lowered.includes('18') && lowered.includes('24')) return '18–24';
  if (lowered.includes('25') && lowered.includes('34')) return '25–34';
  if (lowered.includes('35') && lowered.includes('44')) return '35–44';
  if (lowered.includes('45')) return '45+';
  return null;
}

function parseGender(raw: unknown): string | null {
  const s = normalizeText(raw).toLowerCase();
  if (!s) return null;
  if (s.includes('female') || s.includes('woman') || s.includes('girl') || s.includes('여') || s.includes('여자')) return 'Female';
  if (s.includes('male') || s.includes('man') || s.includes('boy') || s.includes('남') || s.includes('남자')) return 'Male';
  if (s.includes('nonbinary') || s.includes('non-binary')) return 'Non-binary';
  return null;
}

function parseType(raw: unknown, typeCategories: SegmentationCategory[]): string | null {
  const s = normalizeText(raw).toLowerCase();
  if (!s) return null;
  for (const t of typeCategories) {
    if (t.key === 'unknown') continue;
    if (t.keywords.some(k => s.includes(k))) return t.label;
  }
  return null;
}

function parseConcerns(raw: unknown, concernCategories: SegmentationCategory[]): string[] {
  if (raw === null || raw === undefined) return [];
  if (Array.isArray(raw)) {
    return raw.flatMap(v => parseConcerns(v, concernCategories));
  }
  const s = normalizeText(raw).toLowerCase();
  if (!s) return [];
  const matched = new Set<string>();
  for (const c of concernCategories) {
    if (c.keywords.some(k => s.includes(k))) matched.add(c.label);
  }
  // also split comma lists and try again (for short tokens)
  const tokens = s.split(/[,\n/|]+/).map(t => t.trim()).filter(Boolean);
  for (const tok of tokens) {
    for (const c of concernCategories) {
      if (c.keywords.some(k => tok.includes(k))) matched.add(c.label);
    }
  }
  return Array.from(matched);
}

function parseUSRegion(raw: unknown): USRegion | null {
  const s = normalizeText(raw).trim();
  if (!s) return null;
  const upper = s.toUpperCase();
  // try state abbreviation tokens
  const tokens = upper.split(/[^A-Z]/).filter(Boolean);
  for (const tok of tokens) {
    if (US_STATE_TO_REGION[tok as keyof typeof US_STATE_TO_REGION]) return US_STATE_TO_REGION[tok];
  }
  // try state names (multi-word)
  for (const [k, v] of Object.entries(US_STATE_TO_REGION)) {
    if (k.length <= 2) continue;
    if (upper.includes(k)) return v;
  }
  // coarse fallback
  if (upper.includes('USA') || upper.includes('UNITED STATES') || upper.includes('US')) return 'Unknown';
  return null;
}

function pickKey<T extends string>(counts: Record<T, number>): { key: T; share: number } | null {
  const entries = Object.entries(counts) as Array<[T, number]>;
  if (entries.length === 0) return null;
  const total = entries.reduce((s, [, v]) => s + v, 0) || 0;
  if (total === 0) return null;
  entries.sort((a, b) => b[1] - a[1]);
  return { key: entries[0][0], share: entries[0][1] / total };
}

function shareToPhrase(share: number): string {
  if (share >= 0.65) return 'mostly';
  if (share >= 0.45) return 'leans';
  return 'mixed';
}

function computeSessionSentimentScore(turns: any[]): number | null {
  // mimic VoiceSpecificInsights sentiment extraction; exclude personal_info_* turns
  const scores: number[] = [];
  for (const t of turns || []) {
    if (!t || typeof t !== 'object') continue;
    const intent = t.question_intent;
    if (typeof intent === 'string' && intent.startsWith('personal_info_')) continue;

    let sentiment = 0.5;
    if (t.sentiment_analysis) {
      const pos = t.sentiment_analysis.positive_count || 0;
      const neg = t.sentiment_analysis.negative_count || 0;
      const total = pos + neg;
      if (total > 0) sentiment = pos / total;
      else if (t.voice_analysis?.emotion?.detected === 'positive') sentiment = 0.7;
      else if (t.voice_analysis?.emotion?.detected === 'negative') sentiment = 0.3;
    } else if (t.score !== undefined) {
      const v = Number(t.score);
      if (Number.isFinite(v)) sentiment = (v + 5) / 10;
    } else if (t.voice_analysis?.emotion) {
      const e = t.voice_analysis.emotion.detected;
      if (e === 'positive') sentiment = 0.7;
      else if (e === 'negative') sentiment = 0.3;
    } else {
      continue;
    }
    scores.push(sentiment);
  }
  if (scores.length === 0) return null;
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}

function describeSentimentDelta(segmentAvg: number | null, overallAvg: number | null): string | null {
  if (segmentAvg === null || overallAvg === null) return null;
  const delta = segmentAvg - overallAvg;
  if (delta > 0.08) return 'Tends to be more positive than overall.';
  if (delta < -0.08) return 'Tends to be more negative than overall.';
  return 'Similar sentiment profile to overall.';
}

export function computeAudienceRecommendations(
  sessionRows: SessionAnalyticsLike[],
  totalCompletedSessionsOverride?: number,
  domain?: Domain
): AudienceRecommendations {
  const domainToUse = domain || DEFAULT_DOMAIN;
  const domainProfile = getDomainProfile(domainToUse);
  const { types: typeCategories, concerns: concernCategories } = domainProfile.segmentation;
  // Deduplicate sessions (session_analytics has rows per purpose)
  const bySessionKey = new Map<string, SessionAnalyticsLike>();
  for (const row of sessionRows || []) {
    const k = (row.session_uuid || row.session_id || row.id || '').toString();
    if (!k) continue;
    // keep the latest-ish (first wins if already sorted by timestamp)
    if (!bySessionKey.has(k)) bySessionKey.set(k, row);
  }
  const uniqueSessions = Array.from(bySessionKey.values());
  const total = totalCompletedSessionsOverride ?? uniqueSessions.length;
  const tier = getTier(total);
  const baseConfidence = confidenceFromTier(tier);

  // Extract per-session demographics from turns_analysis
  type SessionProfile = {
    key: string;
    age?: string;
    gender?: string;
    skinType?: string;
    region?: USRegion;
    concerns: string[];
    sentimentScore: number | null;
    turns: any[];
  };

  const profiles: SessionProfile[] = uniqueSessions.map((row) => {
    const key = (row.session_uuid || row.session_id || row.id || '').toString();
    const turnsRaw = row.turns_analysis;
    const turns = Array.isArray(turnsRaw)
      ? turnsRaw
      : typeof turnsRaw === 'string'
        ? (() => { try { const p = JSON.parse(turnsRaw); return Array.isArray(p) ? p : [p]; } catch { return []; } })()
        : turnsRaw ? [turnsRaw] : [];

    let age: string | undefined;
    let gender: string | undefined;
    let skinType: string | undefined;
    let region: USRegion | undefined;
    const concerns = new Set<string>();

    for (const t of turns) {
      const intent = normalizePersonalInfoIntent(getTurnIntentLike(t));
      if (!intent) continue;
      const raw = getTurnAnswerLike(t);

      if (intent === 'personal_info_age') {
        const parsed = parseAgeBucket(raw);
        if (parsed) age = parsed;
      }
      if (intent === 'personal_info_gender') {
        const parsed = parseGender(raw);
        if (parsed) gender = parsed;
      }
      if (intent === 'personal_info_skin_type') {
        const parsed = parseType(raw, typeCategories);
        if (parsed) skinType = parsed;
      }
      if (intent === 'personal_info_location') {
        const parsed = parseUSRegion(raw);
        if (parsed) region = parsed;
      }
      if (intent === 'personal_info_skin_concerns') {
        parseConcerns(raw, concernCategories).forEach((c) => concerns.add(c));
      }
    }

    const sentimentScore = computeSessionSentimentScore(turns);

    return {
      key,
      age,
      gender,
      skinType,
      region,
      concerns: Array.from(concerns),
      sentimentScore,
      turns,
    };
  });

  const ageCounts: Record<string, number> = {};
  const skinCounts: Record<string, number> = {};
  const regionCounts: Record<string, number> = {};
  const concernCounts: Record<string, number> = {};

  for (const p of profiles) {
    if (p.age) ageCounts[p.age] = (ageCounts[p.age] || 0) + 1;
    if (p.skinType) skinCounts[p.skinType] = (skinCounts[p.skinType] || 0) + 1;
    if (p.region) regionCounts[p.region] = (regionCounts[p.region] || 0) + 1;
    for (const c of p.concerns) concernCounts[c] = (concernCounts[c] || 0) + 1;
  }

  const ageTop = pickKey(ageCounts as any);
  const skinTop = pickKey(skinCounts as any);
  const regionTop = pickKey(regionCounts as any);
  const concernTop = pickKey(concernCounts as any);

  const notes: string[] = [];
  if (tier === 'F' || tier === 'D') {
    notes.push('Early-stage: signals are still forming and may be mixed.');
  } else if (tier === 'C') {
    notes.push('Early signal: directional analysis with limited segmentation.');
  } else {
    notes.push('Directional targeting signals designed for decision-making.');
  }

  const snapshot: AudienceSnapshot = {
    tier,
    confidence: baseConfidence,
    notes,
    ageSummary: ageTop ? `${shareToPhrase(ageTop.share)} ${ageTop.key}` : 'mixed/unknown',
    skinTypeSummary: skinTop ? `${shareToPhrase(skinTop.share)} ${skinTop.key}` : 'mixed/unknown',
    regionSummary: regionTop ? `${shareToPhrase(regionTop.share)} ${regionTop.key}` : 'mixed/unknown',
    concernSummary: concernTop ? `${concernTop.key}` : 'mixed/unknown',
  };

  // Determine allowed axes based on tier (no user-driven filters; only auto)
  const allow1Axis = tier !== 'F';
  const allow2Axis = tier === 'A' || tier === 'S';
  const allow3Axis = tier === 'S';

  // Minimum sample for a segment candidate (internal only)
  const minSegmentSize = (() => {
    if (tier === 'S') return 20;
    if (tier === 'A') return 10;
    if (tier === 'B') return 5;
    if (tier === 'C') return 5;
    return 999999;
  })();
  const minComboSize = (() => {
    if (tier === 'S') return 50;
    if (tier === 'A') return 20;
    return 999999;
  })();

  // Helper to count profiles matching axes
  const matches = (p: SessionProfile, axes: { age?: string; skinType?: string; region?: USRegion; concern?: string }) => {
    if (axes.age && p.age !== axes.age) return false;
    if (axes.skinType && p.skinType !== axes.skinType) return false;
    if (axes.region && p.region !== axes.region) return false;
    if (axes.concern && !p.concerns.includes(axes.concern)) return false;
    return true;
  };

  const overallSent = (() => {
    const vals = profiles.map(p => p.sentimentScore).filter((v): v is number => typeof v === 'number');
    if (vals.length === 0) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  })();

  type Candidate = { axes: { age?: string; skinType?: string; region?: USRegion; concern?: string }; n: number; label: string; segmentAvgSent: number | null };
  const candidates: Candidate[] = [];

  if (allow1Axis) {
    for (const [age] of Object.entries(ageCounts)) {
      const n = profiles.filter(p => p.age === age).length;
      if (n >= minSegmentSize) candidates.push({ axes: { age }, n, label: `Age ${age} (Analysis)`, segmentAvgSent: avgSentFor({ age }) });
    }
    for (const [skinType] of Object.entries(skinCounts)) {
      const n = profiles.filter(p => p.skinType === skinType).length;
      if (n >= minSegmentSize) candidates.push({ axes: { skinType }, n, label: `Skin type ${skinType} (Analysis)`, segmentAvgSent: avgSentFor({ skinType }) });
    }
    for (const [region] of Object.entries(regionCounts)) {
      const n = profiles.filter(p => p.region === region).length;
      if (n >= minSegmentSize) candidates.push({ axes: { region: region as USRegion }, n, label: `Region ${region} (Analysis)`, segmentAvgSent: avgSentFor({ region: region as USRegion }) });
    }
    // concerns are powerful; keep limited and only if sample is safe
    const topConcerns = Object.entries(concernCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([c]) => c);
    for (const concern of topConcerns) {
      const n = profiles.filter(p => p.concerns.includes(concern)).length;
      if (n >= minSegmentSize) candidates.push({ axes: { concern }, n, label: `Concern signal: ${concern} (Analysis)`, segmentAvgSent: avgSentFor({ concern }) });
    }
  }

  if (allow2Axis) {
    for (const age of Object.keys(ageCounts)) {
      for (const skinType of Object.keys(skinCounts)) {
        const n = profiles.filter(p => p.age === age && p.skinType === skinType).length;
        if (n >= minComboSize) candidates.push({ axes: { age, skinType }, n, label: `${age} × ${skinType} (Analysis)`, segmentAvgSent: avgSentFor({ age, skinType }) });
      }
    }
  }

  if (allow3Axis) {
    for (const age of Object.keys(ageCounts)) {
      for (const skinType of Object.keys(skinCounts)) {
        for (const region of Object.keys(regionCounts)) {
          const n = profiles.filter(p => p.age === age && p.skinType === skinType && p.region === region).length;
          if (n >= minComboSize) candidates.push({ axes: { age, skinType, region: region as USRegion }, n, label: `${age} × ${skinType} × ${region} (Analysis)`, segmentAvgSent: avgSentFor({ age, skinType, region: region as USRegion }) });
        }
      }
    }
  }

  function avgSentFor(axes: { age?: string; skinType?: string; region?: USRegion; concern?: string }): number | null {
    const vals = profiles
      .filter(p => matches(p, axes))
      .map(p => p.sentimentScore)
      .filter((v): v is number => typeof v === 'number');
    if (vals.length === 0) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  // Score candidates: representativeness + divergence in sentiment (privacy-safe)
  const scored = candidates.map((c) => {
    const rep = c.n;
    const deltaDesc = describeSentimentDelta(c.segmentAvgSent, overallSent);
    const deltaScore = c.segmentAvgSent !== null && overallSent !== null ? Math.abs(c.segmentAvgSent - overallSent) : 0;
    const score = rep + deltaScore * 50; // weight divergence without exposing numbers
    return { c, score, deltaDesc };
  }).sort((a, b) => b.score - a.score);

  // Build Top 3 recommended segments (no counts)
  const topSegments: RecommendedSegment[] = [];
  const usedLabels = new Set<string>();
  for (const s of scored) {
    if (topSegments.length >= 3) break;
    if (usedLabels.has(s.c.label)) continue;
    usedLabels.add(s.c.label);
    const whatDiffers: string[] = [];
    if (s.deltaDesc) whatDiffers.push(s.deltaDesc);
    // add a concern hint if segment is not already concern-based
    if (!s.c.axes.concern && concernTop?.key) {
      whatDiffers.push(`Common concern signal in this survey: ${concernTop.key}.`);
    }
    const actionHints = [
      'Use this segment as a primary lens for product improvements and messaging.',
      'Validate with follow-up questions if confidence is medium/low.',
    ];
    topSegments.push({
      label: s.c.label,
      axes: {
        age: s.c.axes.age,
        skinType: s.c.axes.skinType,
        region: s.c.axes.region,
        concerns: s.c.axes.concern ? [s.c.axes.concern] : undefined,
      },
      confidence: baseConfidence,
      why: 'Auto-selected based on privacy-safe sample sufficiency and distinct signal vs overall.',
      whatDiffers,
      actionHints,
    });
  }

  const icp = topSegments.length > 0 ? {
    label: topSegments[0].label.replace(' (Analysis)', '') + ' • Primary ICP (Analysis)',
    confidence: baseConfidence,
    rationale: [
      'Selected as the most representative + distinct segment signal under privacy constraints.',
      ...topSegments[0].whatDiffers.slice(0, 2),
    ],
    actionHints: [
      'Align product roadmap and key message claims to this ICP first.',
      'Use the other recommended segments as secondary targets.',
    ],
  } : null;

  return {
    tier,
    snapshot,
    segments: topSegments,
    icp,
  };
}


