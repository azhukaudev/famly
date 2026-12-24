# web

Famly's web app: TanStack Start on Cloudflare Workers, with D1, Drizzle and Better Auth.

## Scripts

Run inside `apps/web`:

| Command                    | What it does                                         |
| -------------------------- | ---------------------------------------------------- |
| `vp run dev`               | Start the dev server on http://localhost:3000        |
| `vp run db:generate`       | Create a migration after changing `src/db/schema.ts` |
| `vp run db:migrate`        | Apply migrations to the local D1                     |
| `vp run db:migrate:remote` | Apply migrations to the real D1                      |
| `vp run deploy`            | Build and deploy with `cf`                           |
| `vp run cf-typegen`        | Regenerate Cloudflare types                          |

Apply migrations before you deploy code that needs them.

## Local setup

`.env.local` needs `BETTER_AUTH_URL=http://localhost:3000` and a strong `BETTER_AUTH_SECRET` (`openssl rand -base64 32`).
