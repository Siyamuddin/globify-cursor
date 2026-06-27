# Scripts

## Maintenance Scripts

- `check-session-analytics.ts` - Check session analytics status
- `find-missing-analytics.ts` - Find sessions missing analytics
- `cleanup-incomplete-sessions.sql` - Clean up incomplete sessions
- `cleanup-incomplete-sessions.ts` - Clean up incomplete sessions (TypeScript version)
- `normalize-logos.cjs` - Normalize logo files

## Usage

Run TypeScript scripts with:
```bash
npx tsx scripts/<script-name>.ts
```

Run SQL scripts with Supabase CLI:
```bash
supabase db execute < scripts/<script-name>.sql
```
