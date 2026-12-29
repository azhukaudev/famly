import { HOUSEHOLD_HEADER } from "#/lib/shown-household.ts";

let userId: string | null = null;

let household: string | null = null;

export const signInAs = (id: string | null) => {
  userId = id;
  household = null;
};

/** Requests come from a page that shows this household. Without it, from a page that's loading. */
export const showHousehold = (id: string) => {
  household = id;
};

export const signedInUser = () => userId;

export const auth = {
  api: {
    getSession: async () =>
      await Promise.resolve(userId === null ? null : { user: { id: userId } }),
  },
};

let page: Request | null = null;

/** Loads a page: all server functions that `action` calls are part of one request. */
export const loadPage = async <Output>(action: () => Promise<Output>) => {
  page = getRequest();

  try {
    return await action();
  } finally {
    page = null;
  }
};

export const getRequest = () =>
  page ??
  new Request("http://localhost", {
    headers: household === null ? {} : { [HOUSEHOLD_HEADER]: household },
  });

export const getRequestHeaders = () => getRequest().headers;
