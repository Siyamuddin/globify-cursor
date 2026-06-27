# Domain System

## Overview

The domain system allows SurveyVoice to support multiple product categories (e.g., beauty, electronics) without modifying core logic.

## Architecture

```
lib/domains/
  types.ts           - Domain type definitions (Domain enum, DomainProfile interface)
  registry.ts        - Domain registry (imports & exports profiles)
  profiles/          - Individual domain configurations (1 file per domain)
    beauty.ts        - Beauty/Skincare domain
    electronics.ts   - Electronics/Shaver domain
    README.md        - Guide for adding new domains
```

## Current Domains

### Beauty (Active)
**File**: `profiles/beauty.ts`
- **Label**: Beauty / Skincare
- **Audience Fields**: Age, Skin type, Region, Concerns
- **Segmentation**: Skin types (dry, oily, combination, sensitive), Skin concerns (breakouts, redness, etc.)
- **Personal Info**: Skin type, skin concerns, age, gender, location

### Electronics Shaver (Prepared)
**File**: `profiles/electronics.ts`
- **Label**: Electronics (Shaver)
- **Audience Fields**: Age, Beard type, Region, Sensitivity
- **Segmentation**: Beard types (coarse, fine, normal, patchy), Shaving concerns (irritation, razor burn, etc.)
- **Personal Info**: Beard type, shaving concerns, age, gender, location

## Adding a New Domain

See detailed guide in `profiles/README.md`.

**Quick Steps**:
1. Create `profiles/your_domain.ts` with domain configuration
2. Add domain to `types.ts` Domain enum
3. Import and register in `registry.ts`
4. Uncomment in `getAvailableDomains()` when ready
5. Deploy analytics endpoint + set environment variable
6. Test end-to-end

## Domain-Aware Components

The following components automatically adapt to the selected domain:

- **Survey Creation** (`app/studio/surveys/new/page.tsx`) - Domain selection dropdown
- **Question Generation** (`lib/log/surveyPurposes.ts`) - Domain-specific personal info questions
- **System Prompt** (`lib/log/systemPrompt.ts`) - Domain-specific product attributes
- **Analytics Routing** (`app/api/modal/analyze/route.ts`) - Domain-specific endpoints
- **Segmentation** (`lib/segmentation/audience.ts`) - Domain-specific types and concerns
- **Insights UI** (`app/studio/insights/components/AudienceSegments.tsx`) - Domain-specific fields
- **Reports UI** (`app/studio/reports/page.tsx`) - Domain-specific fields

## Benefits of File-Based Structure

✅ **Isolated Changes**: Modify one domain without touching others
✅ **Merge Safety**: Multiple people can work on different domains simultaneously
✅ **Readability**: Each domain file is < 100 lines
✅ **Scalability**: Can support 20+ domains without complexity
✅ **Discoverability**: Easy to find all settings for a domain
