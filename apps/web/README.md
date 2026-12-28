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
| `vp run deploy:staging`    | The same for the staging copy                        |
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

## Trying it on staging

Staging is a second copy of the app with its own database, on a `workers.dev` address. Try migrations there before you apply them to the real database.

Set it up once:

1. Create its database with `vp exec cf d1 create --name famly-staging`, and put the id it prints in `cloudflare.config.ts`. Without an id, `deploy:staging` refuses.
2. Create `.env.staging.local` with `BETTER_AUTH_URL=https://famly-staging.<your subdomain>.workers.dev` and its own `BETTER_AUTH_SECRET` (`openssl rand -base64 32`). Git ignores this file. `deploy:staging` sends both to Cloudflare as secrets.

Then, for each change:

```sh
vp exec cf d1 migrations apply <staging id> --dir drizzle
vp run deploy:staging
```

A migration that deletes something goes after the deploy here too. Open the staging address, sign in and use what you changed. If it works, go live.

## Logs

The app logs JSON through `src/lib/log.ts`, which leaves out the values of failed queries, because they are what people typed. Log errors only through it.

Logs and traces are in the Cloudflare dashboard, under the Worker's Observability tab. A trace shows how long each database query of a request took.

## Local setup

`.env.local` needs `BETTER_AUTH_URL=http://localhost:3000` and a strong `BETTER_AUTH_SECRET` (`openssl rand -base64 32`).

## Your own copy on Cloudflare

`cloudflare.config.ts` and the `db:migrate` scripts in `package.json` name the D1 database of the original app. Put the id of your own there. The two `rateLimit` namespaces have to be numbers that no other Worker on your account uses. Then give your Worker the secrets `BETTER_AUTH_URL` (its address) and `BETTER_AUTH_SECRET`.
