import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
  queryOptions,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type { ComponentProps } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { render } from "vitest-browser-react";

import { refreshHouseholdData } from "#/lib/queries.ts";

import { BudgetLimitsCard } from "./budget-limits-card.tsx";

type Save = ComponentProps<typeof BudgetLimitsCard>["onSave"];

interface Server {
  limits: Record<string, number | null>;
  down: boolean;
  refresh: Promise<undefined>;
  nextSave: Save | null;
}

const server: Server = {
  limits: {},
  down: false,
  refresh: Promise.resolve(undefined),
  nextSave: null,
};

const sent = vi.fn<(limits: Parameters<Save>[0]) => void>();

const travel = async () => {
  await Promise.resolve();
};

const store = (limits: Parameters<Save>[0]) => {
  for (const { categoryId, amount } of limits) {
    server.limits = { ...server.limits, [categoryId]: amount };
  }
};

const travelAndStore: Save = async (limits) => {
  await travel();
  store(limits);
};

const save: Save = async (limits) => {
  sent(limits);
  const answer = server.nextSave ?? travelAndStore;
  server.nextSave = null;
  await answer(limits);
};

const limitsQuery = queryOptions({
  queryKey: ["household", "limits"],
  queryFn: async () => {
    await server.refresh;

    if (server.down) {
      throw new Error("No connection.");
    }

    return server.limits;
  },
  staleTime: Infinity,
  retry: false,
});

const Card = () => {
  const { data, dataUpdatedAt } = useSuspenseQuery(limitsQuery);

  return (
    <>
      <output>{data.Food}</output>
      <BudgetLimitsCard
        currency="EUR"
        fetchedAt={dataUpdatedAt}
        categories={["Food", "Fun"].map((name) => ({
          name,
          id: name,
          icon: "tag",
          color: "#ec4899",
          spent: 0,
          limit: data[name] ?? null,
        }))}
        onSave={save}
      />
    </>
  );
};

const renderCard = async (food: number | null) => {
  server.limits = { Food: food, Fun: null };
  const client = new QueryClient();
  client.setQueryData(limitsQuery.queryKey, server.limits);

  const screen = await render(
    <QueryClientProvider client={client}>
      <Card />
    </QueryClientProvider>
  );

  return {
    arrive: async (limit: number | null) => {
      server.limits = { ...server.limits, Food: limit };
      await refreshHouseholdData(client);
    },
    food: screen.getByLabelText("Food limit"),
    fun: screen.getByLabelText("Fun limit"),
    button: screen.getByRole("button", { name: "Save limits" }),
    alert: screen.getByRole("alert"),
  };
};

const holdSave = () => {
  const answer = Promise.withResolvers<undefined>();
  server.nextSave = async (limits) => {
    await answer.promise;
    store(limits);
  };

  return {
    succeed: () => {
      answer.resolve(undefined);
    },
    fail: () => {
      answer.reject(new Error("No connection."));
    },
  };
};

const savedLimits = () => sent.mock.calls.map(([limits]) => limits);

describe(BudgetLimitsCard, () => {
  beforeEach(() => {
    server.down = false;
    server.refresh = Promise.resolve(undefined);
    server.nextSave = null;
    sent.mockClear();
  });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("shows what others saved, and saves only what was changed here", async () => {
    const { arrive, food, fun, button } = await renderCard(3000);
    await fun.fill("20");
    await arrive(5000);

    await expect.element(food).toHaveValue("50.00");
    await expect.element(fun).toHaveValue("20");

    await button.click();

    expect(savedLimits()).toStrictEqual([
      [{ categoryId: "Fun", amount: 2000 }],
    ]);
  });

  it.each([
    { was: 3000, typed: "300", back: "30" },
    { was: null, typed: "40", back: "" },
  ])(
    "counts $typed taken back to '$back' as no change",
    async ({ was, typed, back }) => {
      const { arrive, food, fun, button } = await renderCard(was);
      await food.fill(typed);
      await arrive(5000);

      await expect.element(food).toHaveValue(typed);

      await food.fill(back);

      await expect.element(food).toHaveValue(back);
      await expect.element(button).toBeDisabled();

      await fun.fill("20");

      await expect.element(food).toHaveValue("50.00");

      await button.click();

      expect(savedLimits()).toStrictEqual([
        [{ categoryId: "Fun", amount: 2000 }],
      ]);
    }
  );

  it("doesn't change the text of the field someone is in", async () => {
    const { arrive, food, fun, button } = await renderCard(3000);
    await food.click();
    await arrive(4000);

    await expect.element(food).toHaveValue("30.00");

    await food.fill("30");
    await arrive(5000);
    await userEvent.keyboard("5");

    await expect.element(food).toHaveValue("305");

    await food.fill("30");

    await expect.element(button).toBeDisabled();

    await fun.click();

    await expect.element(food).toHaveValue("50.00");
  });

  it("lets someone type on while a save ends", async () => {
    const { arrive, food, button } = await renderCard(3000);
    const held = holdSave();
    await food.fill("4");
    await userEvent.keyboard("{Enter}");

    await expect.element(button).toBeDisabled();

    await userEvent.keyboard(".");
    held.succeed();
    await arrive(400);

    await expect.element(button).toBeDisabled();

    await userEvent.keyboard("5{Enter}");

    await expect.element(food).toHaveValue("4.5");
    expect(savedLimits().at(-1)).toStrictEqual([
      { categoryId: "Food", amount: 450 },
    ]);
  });

  it.each([
    { was: 3000, back: "30", amount: 3000 },
    { was: null, back: "", amount: null },
  ])(
    "keeps '$back' when it's typed again during a save",
    async ({ was, back, amount }) => {
      const { arrive, food, button } = await renderCard(was);
      const held = holdSave();
      await food.fill("40");
      await button.click();

      await expect.element(button).toBeDisabled();

      await food.fill(back);
      await userEvent.tab();
      await arrive(4000);

      await expect.element(food).toHaveValue(back);

      held.succeed();

      await expect.element(button).toBeEnabled();
      await expect.element(food).toHaveValue(back);

      await button.click();

      expect(savedLimits().at(-1)).toStrictEqual([
        { categoryId: "Food", amount },
      ]);
    }
  );

  it("keeps the old amount typed during a save, also when someone else saved before", async () => {
    const { arrive, food, fun, button } = await renderCard(3000);
    await food.fill("300");
    await arrive(5000);
    const held = holdSave();
    await button.click();
    await food.fill("30");
    await fun.click();

    await expect.element(food).toHaveValue("30");

    held.succeed();

    await expect.element(button).toBeEnabled();
    await expect.element(food).toHaveValue("30");

    await button.click();

    expect(savedLimits().at(-1)).toStrictEqual([
      { categoryId: "Food", amount: 3000 },
    ]);
  });

  it("shows the newest amount after a failed save that was taken back", async () => {
    const { arrive, food, fun, button } = await renderCard(3000);
    await food.fill("300");
    await arrive(5000);
    const held = holdSave();
    await button.click();
    await food.fill("30");
    await fun.click();
    held.fail();

    await expect.element(food).toHaveValue("50.00");
    await expect.element(button).toBeDisabled();
  });

  it("shows what was saved until fresh data comes, also when that is the old amount", async () => {
    const { arrive, food, button } = await renderCard(3000);
    server.down = true;
    await food.fill("40");
    await button.click();

    await expect.element(food).toHaveValue("40.00");
    await expect.element(button).toBeDisabled();

    server.down = false;
    await arrive(3000);

    await expect.element(food).toHaveValue("30.00");
  });

  it("shows a removed limit as removed when no fresh data comes", async () => {
    const { food, fun, button } = await renderCard(3000);
    server.down = true;
    await food.fill("");
    await button.click();

    await expect.element(food).toHaveValue("");
    await expect.element(button).toBeDisabled();

    await fun.fill("20");
    await button.click();

    await expect.element(fun).toHaveValue("20.00");
    await expect.element(food).toHaveValue("");
  });

  it("shows what was saved when the connection goes right after it", async () => {
    const { food, button } = await renderCard(3000);
    server.nextSave = async (limits) => {
      await travelAndStore(limits);
      onlineManager.setOnline(false);
    };

    await food.fill("40");
    await button.click();

    await expect.element(food).toHaveValue("40.00");

    onlineManager.setOnline(true);

    await expect.element(food).toHaveValue("40.00");
  });

  it("shows this save over one that came during it, when no fresh data comes", async () => {
    const { arrive, food, fun, button } = await renderCard(3000);
    const held = holdSave();
    await food.fill("40");
    await button.click();
    server.limits = { ...server.limits, Fun: 1000 };
    await arrive(7000);

    await expect.element(fun).toHaveValue("10.00");

    server.down = true;
    held.succeed();

    await expect.element(food).toHaveValue("40.00");
  });

  it("can save again while fresh data is still on its way", async () => {
    const { food, fun, button } = await renderCard(3000);
    server.refresh = Promise.withResolvers<undefined>().promise;
    await food.fill("40");
    await button.click();

    await expect.element(food).toHaveValue("40.00");

    await fun.fill("20");
    await button.click();

    await expect.element(fun).toHaveValue("20.00");
    expect(savedLimits()).toStrictEqual([
      [{ categoryId: "Food", amount: 4000 }],
      [{ categoryId: "Fun", amount: 2000 }],
    ]);
  });

  it("never shows an old amount next to fresh data", async () => {
    const { arrive, food } = await renderCard(3000);
    const seen = new Set<string>();
    let isWatching = true;

    const look = () => {
      const limit = document.querySelector("output")?.textContent;
      const field = document.querySelector("input")?.value;
      seen.add(`${limit} ${field}`);

      if (isWatching) {
        requestAnimationFrame(look);
      }
    };

    look();
    await arrive(5000);

    await expect.element(food).toHaveValue("50.00");

    isWatching = false;

    expect([...seen]).toStrictEqual(["3000 30.00", "5000 50.00"]);
  });

  it("shows the old amount when someone else put it back right after the save", async () => {
    const { food, button } = await renderCard(3000);
    server.nextSave = travel;
    await food.fill("40");
    await button.click();

    await expect.element(food).toHaveValue("30.00");
    await expect.element(button).toBeDisabled();
  });

  it("shows the saved amount when only the answer of its save got lost", async () => {
    const { food, button, alert } = await renderCard(3000);
    server.nextSave = async (limits) => {
      await travelAndStore(limits);
      throw new Error("No connection.");
    };

    await food.fill("40");
    await button.click();

    await expect.element(food).toHaveValue("40.00");
    await expect.element(alert).not.toBeInTheDocument();

    await food.fill("30");
    await button.click();

    expect(savedLimits().at(-1)).toStrictEqual([
      { categoryId: "Food", amount: 3000 },
    ]);
  });

  it("forgets an amount that someone else saved too", async () => {
    const { arrive, food, fun, button } = await renderCard(3000);
    await food.fill("50");
    await fun.click();
    await arrive(5000);

    await expect.element(food).toHaveValue("50.00");

    await arrive(7700);

    await expect.element(food).toHaveValue("77.00");

    await fun.fill("20");
    await button.click();

    expect(savedLimits()).toStrictEqual([
      [{ categoryId: "Fun", amount: 2000 }],
    ]);
  });

  it("forgets the same amount written in another way during its save", async () => {
    const { arrive, food, fun, button } = await renderCard(3000);
    const held = holdSave();
    await food.fill("50");
    await button.click();
    await food.fill("50.0");
    await fun.click();
    held.succeed();

    await expect.element(food).toHaveValue("50.00");

    await arrive(7700);

    await expect.element(food).toHaveValue("77.00");
    await expect.element(button).toBeDisabled();
  });

  it("keeps the text of a save that failed, and what it started from", async () => {
    const { food, button, alert } = await renderCard(3000);
    const held = holdSave();
    await food.fill("40");
    await button.click();
    held.fail();

    await expect.element(alert).toHaveTextContent("No connection.");
    await expect.element(button).toBeEnabled();
    await expect.element(food).toHaveValue("40");

    await food.fill("30");

    await expect.element(button).toBeDisabled();
  });

  it("keeps text it can't read when fresh data comes", async () => {
    const { arrive, food, fun, button } = await renderCard(3000);
    await food.fill("1,234");
    await fun.click();
    await arrive(null);

    await expect.element(food).toHaveValue("1,234");
    await expect.element(food).toBeInvalid();
    await expect.element(button).toBeDisabled();
  });
});
