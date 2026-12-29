import { expect, PASSWORD, test, visitorHeaders } from "./app.fixture.ts";
import { startApp } from "./app.ts";
import type { App } from "./app.ts";

test.describe("the logs", () => {
  const logs: string[] = [];
  let app: App;

  test.beforeAll(async () => {
    app = await startApp({
      onLog: (text) => {
        logs.push(text);
      },
    });
  });

  test("a failed sign-up is logged without what people typed", async ({
    request,
  }) => {
    await app.db.exec("drop table account");

    const email = "ann@example.com";

    const answer = await request.post(`${app.url}/api/auth/sign-up/email`, {
      headers: visitorHeaders(app.url),
      data: { email, name: "Ann", password: PASSWORD },
    });

    expect(answer.status()).toBe(500);
    expect(await answer.text()).toBe("");
    await expect
      .poll(() => logs.join("\n"))
      .toContain("no such table: account");
    await app.stop();

    expect(
      logs.filter((text) => !/^\{"message":.*\}$/u.test(text)),
      "aren't JSON"
    ).toStrictEqual([]);
    expect(logs.join("\n")).not.toMatch(
      /params:|ann@example\.com|[0-9a-f]{32}/iu
    );
  });
});
