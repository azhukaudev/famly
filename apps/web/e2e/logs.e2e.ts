import { startApp } from "./app.ts";
import { expect, PASSWORD, test, visitorHeaders } from "./fixtures.ts";

test("a failed sign-up is logged without what people typed", async ({ request }) => {
  const logs: Array<string> = [];
  // An app of its own, because this breaks its database.
  const app = await startApp({ onLog: (text) => logs.push(text) });
  await app.db.exec("drop table account");

  const email = "ann@example.com";
  const answer = await request.post(`${app.url}/api/auth/sign-up/email`, {
    headers: visitorHeaders(app.url),
    data: { name: "Ann", email, password: PASSWORD },
  });
  expect(answer.status()).toBe(500);
  expect(await answer.text()).toBe("");
  await expect.poll(() => logs.join("\n")).toContain("no such table: account");
  await app.stop();

  for (const text of logs) {
    expect(text, "is JSON").toMatch(/^\{"message":.*\}$/);
    // A query that failed holds the values it was given, with the password's hash.
    expect(text).not.toMatch(/params:|ann@example\.com|[0-9a-f]{32}/i);
  }
});
