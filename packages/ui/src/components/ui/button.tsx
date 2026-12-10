import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/utils.js";

/**
 * shadcn/ui Button variants layered cleanly onto webGG's Liquid Glass & WCAG AA token bridge.
 */
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "webgg-btn bg-secondary text-secondary-foreground border-border hover:border-primary",
        primary: "webgg-btn bg-primary text-primary-foreground border-primary hover:opacity-95",
        secondary: "bg-secondary text-secondary-foreground border-border hover:border-primary/70",
        outline:
          "bg-transparent text-foreground border-border hover:bg-accent hover:border-primary",
        ghost: "border-transparent bg-transparent text-foreground hover:bg-accent",
        destructive:
          "bg-destructive text-destructive-foreground border-destructive hover:opacity-90",
        glass: "webgg-btn",
      },
      size: {
        xs: "px-2 py-1 text-xs",
        sm: "px-2.5 py-1 text-xs",
        default: "px-3.5 py-1.5 text-xs",
        lg: "px-4 py-2 text-sm",
        icon: "h-8 w-8 p-0",
      },
    },
    defaultVariants: {
      variant: "glass",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return (
    <button
      data-slot="button"
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
