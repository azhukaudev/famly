<p align="center">
  <img src="apps/web/public/favicon.svg" width="72" alt="">
</p>

<h1 align="center">Famly</h1>

<p align="center">
  A budget app for the whole household.<br>
  Log what you spend together, and see the day the money runs out while you can still change it.
</p>

![Overview: what the household earned, spent and has left, its bills, and a budget for each category](docs/screenshots/overview.png)

## What it does

- **One budget, shared.** Invite your household with a code. Everyone logs spends and incomes, and you can see who added what. You can be in several households, and switch between them.
- **Payday to payday.** A period starts and ends on the days you choose, not on the 1st of the month.
- **A limit for each category.** The bar turns orange when you get close and red when you go over. The next period starts with the same limits.
- **Bills that don't surprise you.** Add rent or internet once. What you still have to pay is already taken off the money left.
- **A look ahead.** Analytics continues your spending at today's pace, and shows when the money ends or how much will be left.
- **Your currency.** Pick one of more than 150 for your household.

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/analytics.png" alt="Analytics: a line of spending that reaches the household's money on January 5, and a pie of spends by category">
      <p align="center">When the money runs out, and where it went</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/transactions.png" alt="Transactions: a table of spends and incomes with date, category, note, amount and the person who added each one">
      <p align="center">Every spend and income, and who added it</p>
    </td>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/period.png" alt="A period: its totals and a limit for each category">
      <p align="center">Limits for one period</p>
    </td>
    <td>
      <img src="docs/screenshots/periods.png" alt="Periods: a year of periods with money earned, spent, to pay and left">
      <p align="center">How each period went</p>
    </td>
  </tr>
</table>

A year at a glance. Darker days cost more, and a click opens that day's spends:

![Daily spending: a square for each day of the last year, in four shades of green](docs/screenshots/heatmap.png)

It works on a phone too:

<p align="center">
  <img src="docs/screenshots/phone-add-spend.png" width="270" alt="Adding a spend on a phone">
  &nbsp;&nbsp;
  <img src="docs/screenshots/phone-analytics.png" width="270" alt="Analytics on a phone">
</p>

<sub>The Millers and their money are made up.</sub>

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer and [Vite+](https://viteplus.dev/guide/) (`vp`). You don't need a Cloudflare account.

```sh
git clone https://github.com/azhukaudev/famly.git
cd famly
vp install
cd apps/web
printf 'BETTER_AUTH_URL=http://localhost:3000\nBETTER_AUTH_SECRET=%s\n' "$(openssl rand -base64 32)" > .env.local
vp run db:migrate
vp run dev
```

Open http://localhost:3000 and create an account. Your data stays in a local database.

The other commands, such as deploying, are in [apps/web/README.md](apps/web/README.md).

## Built with

[TanStack Start](https://tanstack.com/start) and React on [Cloudflare Workers](https://workers.cloudflare.com), with a [D1](https://developers.cloudflare.com/d1/) database, [Drizzle](https://orm.drizzle.team), [Better Auth](https://www.better-auth.com), [Tailwind CSS](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com).

## Working on the code

`vp run ready` runs every check, from types and lint to tests in a real browser. It also runs before each commit. [AGENTS.md](AGENTS.md) explains each check and how to write tests, for people and coding agents.

## License

[MIT](LICENSE)
