import { type ButtonHTMLAttributes, useState } from "react";
import { cn } from "../../lib/utils.js";

export interface SwitchProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "role" | "onChange"> {
  readonly checked?: boolean | undefined;
  readonly defaultChecked?: boolean | undefined;
  readonly onCheckedChange?: ((checked: boolean) => void) | undefined;
  readonly className?: string | undefined;
}

/**
 * Strict-CSP shadcn/ui Switch built on a native accessible `<button role="switch">`
 * (zero hidden-input inline `style` attributes while keeping shadcn `data-[checked]` styling).
 */
export function Switch({
  checked,
  defaultChecked = false,
  onCheckedChange,
  disabled,
  className,
  onClick,
  ...props
}: SwitchProps) {
  const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked);
  const isControlled = checked !== undefined;
  const isChecked = isControlled ? checked : uncontrolledChecked;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isChecked}
      data-slot="switch"
      data-checked={isChecked ? "" : undefined}
      disabled={disabled}
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-border bg-secondary p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[checked]:border-primary data-[checked]:bg-primary",
        className,
      )}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || disabled) return;
        const next = !isChecked;
        if (!isControlled) {
          setUncontrolledChecked(next);
        }
        onCheckedChange?.(next);
      }}
      {...props}
    >
      <span
        data-slot="switch-thumb"
        data-checked={isChecked ? "" : undefined}
        className="pointer-events-none block h-3.5 w-3.5 rounded-full bg-foreground shadow-sm transition-transform data-[checked]:translate-x-4 data-[checked]:bg-primary-foreground"
      />
    </button>
  );
}
