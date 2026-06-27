import type { Domain, DomainProfile } from './types';
import { beautyProfile } from './profiles/beauty';
import { electronicsProfile } from './profiles/electronics';

// Re-export Domain type for external use
export type { Domain } from './types';

export const DEFAULT_DOMAIN: Domain = 'beauty';

/**
 * Get analytics endpoint URL for a domain
 * Prioritizes domain-specific env var, falls back to default
 */
export function getAnalyticsEndpoint(domain: Domain): string {
  const endpoints: Record<Domain, string> = {
    beauty: 
      process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT_BEAUTY ||
      process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT_DEFAULT ||
      'https://globifyus--analytics-fastapi-app.modal.run/analyze-session',
    electronics_shaver:
      process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT_ELECTRONICS ||
      process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT_ELECTRONICS_SHAVER ||
      process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT_DEFAULT ||
      'https://globifyus--analytics-fastapi-app.modal.run/analyze-session',
  };
  
  return endpoints[domain] || endpoints[DEFAULT_DOMAIN];
}

/**
 * Domain profile registry
 * Each domain is defined in a separate file under ./profiles/
 */
const PROFILES: Record<Domain, DomainProfile> = {
  beauty: beautyProfile,
  electronics_shaver: electronicsProfile,
};

export function normalizeDomain(raw: unknown): Domain {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (v === 'electronics_shaver' || v === 'electronics' || v === 'shaver') return 'electronics_shaver';
  if (v === 'beauty' || v === 'skincare' || v === 'cosmetics') return 'beauty';
  return DEFAULT_DOMAIN;
}

export function getDomainProfile(domain: unknown): DomainProfile {
  const normalized = normalizeDomain(domain);
  return PROFILES[normalized] || PROFILES[DEFAULT_DOMAIN];
}

/**
 * Get list of available domains for UI dropdowns
 * Returns only domains that are ready for production use
 */
export function getAvailableDomains(): Array<{ value: Domain; label: string }> {
  // TODO: When electronics_shaver is ready, add it here
  return [
    { value: 'beauty', label: PROFILES.beauty.label },
    // { value: 'electronics_shaver', label: PROFILES.electronics_shaver.label },
  ];
}
