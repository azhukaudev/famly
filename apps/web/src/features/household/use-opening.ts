import { useMutation, useQueryClient } from "@tanstack/react-query";

/**
 * A mutation that opens another household. It ends with a new page, so nothing of the household
 * before stays on the screen or in memory. Browsers can bring a page back just as it was left, so
 * it loads again then.
 */
export const useOpening = <Input>(open: (input: Input) => Promise<void>) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: open,
    onSuccess: () => {
      queryClient.removeQueries();
      window.addEventListener(
        "pageshow",
        () => {
          window.location.reload();
        },
        { once: true }
      );
      window.location.assign("/");
    },
  });
};
