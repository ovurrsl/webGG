import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils.js";

/**
 * Strict-CSP shadcn/ui Tabs powered by Base UI (`@base-ui/react/tabs`).
 * Deliberately omits `Tabs.Indicator` to avoid runtime inline style positioning.
 */
export interface TabsProps extends Omit<ComponentProps<typeof TabsPrimitive.Root>, "className"> {
  readonly className?: string | undefined;
}

export function Tabs({ className, ...props }: TabsProps) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-3", className)}
      {...props}
    />
  );
}

export interface TabsListProps
  extends Omit<ComponentProps<typeof TabsPrimitive.List>, "className"> {
  readonly className?: string | undefined;
}

export function TabsList({ className, ...props }: TabsListProps) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("webgg-tablist", className)}
      {...props}
    />
  );
}

export interface TabsTriggerProps
  extends Omit<ComponentProps<typeof TabsPrimitive.Tab>, "className"> {
  readonly className?: string | undefined;
}

export function TabsTrigger({ className, ...props }: TabsTriggerProps) {
  return (
    <TabsPrimitive.Tab data-slot="tabs-trigger" className={cn("webgg-tab", className)} {...props} />
  );
}

export interface TabsContentProps
  extends Omit<ComponentProps<typeof TabsPrimitive.Panel>, "className"> {
  readonly className?: string | undefined;
}

export function TabsContent({ className, ...props }: TabsContentProps) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("outline-none focus-visible:outline-2 focus-visible:outline-ring", className)}
      {...props}
    />
  );
}
