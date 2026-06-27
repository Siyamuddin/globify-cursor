# Domain Profiles

Each domain has its own configuration file defining:
- Audience fields (for Insights/Reports UI)
- Personal info prompts (for survey questions)
- Product attribute keys (for system prompts)
- Segmentation config (types and concerns)

## Adding a New Domain

### 1. Create Profile File

Create `lib/domains/profiles/your_domain.ts`:

```typescript
import type { DomainProfile } from '../types';

const DEFAULT_ANALYTICS_ENDPOINT =
  process.env.ANALYTICS_ENDPOINT_BEAUTY ||
  process.env.ANALYTICS_ENDPOINT_DEFAULT ||
  'https://globifyus--analytics-fastapi-app.modal.run/analyze-session';

export const yourDomainProfile: DomainProfile = {
  label: 'Your Domain Label',
  analyticsEndpoint:
    process.env.ANALYTICS_ENDPOINT_YOUR_DOMAIN ||
    DEFAULT_ANALYTICS_ENDPOINT,

  audienceFields: [
    { key: 'age', label: 'Age', summaryKey: 'ageSummary' },
    { key: 'yourType', label: 'Your Type', summaryKey: 'yourTypeSummary' },
    // ...
  ],

  personalInfoPrompts: [
    { key: 'your_type', question: "What's your type?", intent: 'personal_info_skin_type' },
    // ...
  ],

  productAttributeKey: 'targetYourType',

  segmentation: {
    types: [
      { key: 'type1', label: 'Type 1', keywords: ['keyword1', 'keyword2'] },
      // ...
    ],
    concerns: [
      { key: 'concern1', label: 'Concern 1', keywords: ['keyword1', 'keyword2'] },
      // ...
    ],
  },
};
```

### 2. Register in Registry

Edit `lib/domains/types.ts`:
```typescript
export type Domain = 'beauty' | 'electronics_shaver' | 'your_domain';
```

Edit `lib/domains/registry.ts`:
```typescript
import { yourDomainProfile } from './profiles/your_domain';

const PROFILES: Record<Domain, DomainProfile> = {
  beauty: beautyProfile,
  electronics_shaver: electronicsProfile,
  your_domain: yourDomainProfile, // ← Add here
};
```

### 3. Enable in UI

Uncomment in `getAvailableDomains()` in `registry.ts`:
```typescript
export function getAvailableDomains() {
  return [
    { value: 'beauty', label: PROFILES.beauty.label },
    { value: 'your_domain', label: PROFILES.your_domain.label }, // ← Uncomment
  ];
}
```

### 4. Deploy & Test

1. Set environment variable: `ANALYTICS_ENDPOINT_YOUR_DOMAIN`
2. Deploy domain-specific analytics endpoint
3. Test: Create survey → Collect responses → Verify insights

## Benefits of Separate Files

✅ **Maintainability**: Each domain is isolated, reducing merge conflicts
✅ **Readability**: Shorter files are easier to review
✅ **Safety**: Changes to one domain don't affect others
✅ **Scalability**: Can add 10+ domains without cluttering registry.ts

