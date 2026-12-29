import "react";

/** Lets `style` set CSS custom properties, e.g. style={{ "--bar-width": "40%" }}. */
declare module "react" {
  interface CSSProperties {
    [name: `--${string}`]: string | number | undefined;
  }
}
