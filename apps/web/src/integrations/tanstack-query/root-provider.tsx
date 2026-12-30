import { MutationCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { errorText } from "#/lib/errors.ts";

const tellAboutHiddenFailures = () => {
  const shownSomewhere = new WeakSet();

  const cache = new MutationCache({
    onError: (error, _variables, _result, mutation) => {
      if (!shownSomewhere.has(mutation)) {
        toast.error("Your last change failed", {
          description: errorText(error),
          duration: Infinity,
          closeButton: true,
        });
      }
    },
  });

  cache.subscribe((event) => {
    if (event.type === "observerAdded") {
      shownSomewhere.add(event.mutation);
    }

    if (event.type === "observerRemoved") {
      shownSomewhere.delete(event.mutation);
    }
  });

  return cache;
};

export const getContext = () => {
  const queryClient = new QueryClient({
    mutationCache: tellAboutHiddenFailures(),
    defaultOptions: { mutations: { networkMode: "always" } },
  });

  return {
    queryClient,
  };
};
