// Stands in for Better Auth in tests: whoever signInAs() names is signed in.
let userId: string | null = null;

export function signInAs(id: string | null) {
  userId = id;
}

export const auth = {
  api: { getSession: async () => (userId === null ? null : { user: { id: userId } }) },
};
