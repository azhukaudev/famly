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

## Going live

`vp run db:migrate:remote` applies every migration that is waiting. When to run it depends on what they do:

- **They add something:** before you deploy, because the new code needs it.
- **They delete something:** after you deploy, because the live code may still use it.

When both kinds are waiting, apply only the first ones, deploy, then apply the rest. For example, `0004_drop_rate_limit.sql` deletes a table and the ones before it add things:

```sh
vp run db:migrate:remote --pattern 'drizzle/000[0-3]_*.sql'
vp run deploy
vp run db:migrate:remote
```

## Local setup

`.env.local` needs `BETTER_AUTH_URL=http://localhost:3000` and a strong `BETTER_AUTH_SECRET` (`openssl rand -base64 32`).

## Your own copy on Cloudflare

`cloudflare.config.ts` and the `db:migrate` scripts in `package.json` name the D1 database of the original app. Put the id of your own there. The two `rateLimit` namespaces have to be numbers that no other Worker on your account uses. Then give your Worker the secrets `BETTER_AUTH_URL` (its address) and `BETTER_AUTH_SECRET`.
