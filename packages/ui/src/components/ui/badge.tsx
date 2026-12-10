import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils.js";

/**
 * shadcn/ui Badge variants synced with webGG status tones (`ok`, `warn`, `local`, `danger`, `neutral`).
 */
export const badgeVariants = cva(
  "webgg-pill inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground border-primary",
        secondary: "bg-secondary text-secondary-foreground border-border",
        outline: "bg-transparent text-foreground border-border",
        neutral: "text-foreground border-border",
        ok: "text-foreground",
        warn: "text-foreground",
        local: "text-foreground",
        danger: "text-foreground",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  const toneAttr =
    variant === "ok" ||
    variant === "warn" ||
    variant === "local" ||
    variant === "danger" ||
    variant === "neutral"
      ? variant
      : undefined;

  return (
    <span
      data-slot="badge"
      data-tone={toneAttr}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}
