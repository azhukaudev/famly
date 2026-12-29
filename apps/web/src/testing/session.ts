let userId: string | null = null;

export const signInAs = (id: string | null) => {
  userId = id;
};

export const signedInUser = () => userId;

export const auth = {
  api: {
    getSession: async () =>
      await Promise.resolve(userId === null ? null : { user: { id: userId } }),
  },
};

export const getRequestHeaders = () => new Headers();
