# Environment Variables Setup

## Analytics Endpoints Configuration

The analytics endpoints for domain-specific analysis are configured via environment variables.

### Required Variables

```bash
# Default endpoint (fallback for all domains)
NEXT_PUBLIC_ANALYTICS_ENDPOINT_DEFAULT=https://globifyus--analytics-fastapi-app.modal.run/analyze-session
```

### Optional Domain-Specific Overrides

```bash
# Beauty domain (optional, falls back to DEFAULT)
NEXT_PUBLIC_ANALYTICS_ENDPOINT_BEAUTY=https://your-beauty-analytics-endpoint.modal.run/analyze-session

# Electronics domain (optional, falls back to DEFAULT)
NEXT_PUBLIC_ANALYTICS_ENDPOINT_ELECTRONICS=https://your-electronics-analytics-endpoint.modal.run/analyze-session
NEXT_PUBLIC_ANALYTICS_ENDPOINT_ELECTRONICS_SHAVER=https://your-shaver-analytics-endpoint.modal.run/analyze-session
```

## How It Works

1. **Domain Resolution**: When a survey is completed, the system determines the domain:
   - `session_id` → `responses.survey_id` → `surveys.domain`

2. **Endpoint Selection**: The `getAnalyticsEndpoint(domain)` function selects the endpoint:
   - Checks for domain-specific env var (e.g., `NEXT_PUBLIC_ANALYTICS_ENDPOINT_BEAUTY`)
   - Falls back to `NEXT_PUBLIC_ANALYTICS_ENDPOINT_DEFAULT` if not set

3. **API Call**: The selected endpoint is used in `/api/modal/analyze`

## Adding a New Domain

1. **Deploy Analytics Server**: Deploy your domain-specific Modal/FastAPI endpoint
2. **Set Environment Variable**: Add to Vercel or `.env.local`:
   ```bash
   NEXT_PUBLIC_ANALYTICS_ENDPOINT_YOUR_DOMAIN=https://your-endpoint.modal.run/analyze-session
   ```
3. **Update Registry**: Add to `lib/domains/registry.ts` → `getAnalyticsEndpoint()`
4. **Redeploy**: Push changes and redeploy

## Current Configuration (Vercel)

- `NEXT_PUBLIC_ANALYTICS_ENDPOINT_DEFAULT`: Set to production Modal endpoint
- Domain-specific overrides: Add as needed when deploying new domains

## Local Development

Create `.env.local`:
```bash
NEXT_PUBLIC_ANALYTICS_ENDPOINT_DEFAULT=http://localhost:8000/analyze-session
# Or use production endpoint for testing
```

