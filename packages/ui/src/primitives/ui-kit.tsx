import {
  Alert as HeroAlert,
  Button as HeroButton,
  Card as HeroCard,
  Chip as HeroChip,
  Input as HeroInput,
  Label as HeroLabel,
  Surface as HeroSurface,
  Switch as HeroSwitch,
  TextArea as HeroTextArea,
} from "@heroui/react";
import { type ClassValue, clsx } from "clsx";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Info,
  X,
} from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type HTMLAttributes,
  type ReactNode,
  useContext,
} from "react";
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
  Dialog as AriaDialog,
  type DialogProps as AriaDialogProps,
  DialogTrigger as AriaDialogTrigger,
  type DialogTriggerProps as AriaDialogTriggerProps,
  Disclosure as AriaDisclosure,
  DisclosureGroup as AriaDisclosureGroup,
  type DisclosureGroupProps as AriaDisclosureGroupProps,
  DisclosurePanel as AriaDisclosurePanel,
  type DisclosurePanelProps as AriaDisclosurePanelProps,
  type DisclosureProps as AriaDisclosureProps,
  Header as AriaHeader,
  Heading as AriaHeading,
  type HeadingProps as AriaHeadingProps,
  type InputProps as AriaInputProps,
  type LabelProps as AriaLabelProps,
  ListBox as AriaListBox,
  ListBoxItem as AriaListBoxItem,
  type ListBoxItemProps as AriaListBoxItemProps,
  type ListBoxProps as AriaListBoxProps,
  ListBoxSection as AriaListBoxSection,
  type ListBoxSectionProps as AriaListBoxSectionProps,
  Modal as AriaModal,
  ModalOverlay as AriaModalOverlay,
  type ModalOverlayProps as AriaModalOverlayProps,
  Popover as AriaPopover,
  type PopoverProps as AriaPopoverProps,
  Select as AriaSelect,
  type SelectProps as AriaSelectProps,
  SelectValue as AriaSelectValue,
  type SelectValueProps as AriaSelectValueProps,
  Separator as AriaSeparator,
  type SeparatorProps as AriaSeparatorProps,
  Slider as AriaSlider,
  SliderOutput as AriaSliderOutput,
  type SliderOutputProps as AriaSliderOutputProps,
  type SliderProps as AriaSliderProps,
  SliderThumb as AriaSliderThumb,
  type SliderThumbProps as AriaSliderThumbProps,
  SliderTrack as AriaSliderTrack,
  type SliderTrackProps as AriaSliderTrackProps,
  Tab as AriaTab,
  TabList as AriaTabList,
  type TabListProps as AriaTabListProps,
  TabPanel as AriaTabPanel,
  type TabPanelProps as AriaTabPanelProps,
  type TabProps as AriaTabProps,
  Tabs as AriaTabs,
  type TabsProps as AriaTabsProps,
  type TextAreaProps as AriaTextAreaProps,
  type Key,
  SliderStateContext,
} from "react-aria-components";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/* -------------------------------------------------------------------------- */
/* Button                                                                     */
/* -------------------------------------------------------------------------- */

export type UIButtonVariant = "primary" | "secondary" | "tertiary" | "outline" | "danger" | "ghost";
export type UIButtonSize = "sm" | "md" | "lg";

export interface UIButtonProps extends AriaButtonProps {
  readonly variant?: UIButtonVariant | undefined;
  readonly size?: UIButtonSize | undefined;
  readonly isIconOnly?: boolean | undefined;
  readonly fullWidth?: boolean | undefined;
}

export function Button({
  variant = "primary",
  size = "md",
  isIconOnly = false,
  fullWidth = false,
  className,
  ...rest
}: UIButtonProps) {
  return (
    <HeroButton
      {...rest}
      variant={variant}
      size={size}
      isIconOnly={isIconOnly}
      fullWidth={fullWidth}
      className={(renderProps) =>
        cn(
          "button",
          `button--${variant}`,
          `button--${size}`,
          isIconOnly && "button--icon-only",
          fullWidth && "w-full",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Card & Surface                                                             */
/* -------------------------------------------------------------------------- */

export interface CardProps extends HTMLAttributes<HTMLDivElement> {}

function CardRoot({ className, children, ...rest }: CardProps) {
  return (
    <HeroCard {...rest} className={cn("card", className)}>
      {children}
    </HeroCard>
  );
}

function CardHeader({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <HeroCard.Header {...rest} className={cn("card__header", className)}>
      {children}
    </HeroCard.Header>
  );
}

// HeroUI Card.Title renders an <h3>; the facade heading type follows suit.
function CardTitle({ className, children, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <HeroCard.Title {...rest} className={cn("card__title", className)}>
      {children}
    </HeroCard.Title>
  );
}

function CardDescription({ className, children, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <HeroCard.Description {...rest} className={cn("card__description", className)}>
      {children}
    </HeroCard.Description>
  );
}

function CardContent({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <HeroCard.Content {...rest} className={cn("card__content", className)}>
      {children}
    </HeroCard.Content>
  );
}

function CardFooter({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <HeroCard.Footer {...rest} className={cn("card__footer", className)}>
      {children}
    </HeroCard.Footer>
  );
}

export const Card = Object.assign(CardRoot, {
  Header: CardHeader,
  Title: CardTitle,
  Description: CardDescription,
  Content: CardContent,
  Footer: CardFooter,
});

export interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  readonly variant?: "default" | "secondary" | "tertiary" | undefined;
}

export function Surface({ variant = "default", className, children, ...rest }: SurfaceProps) {
  return (
    <HeroSurface
      {...rest}
      variant={variant}
      className={cn("surface", `surface--${variant}`, className)}
    >
      {children}
    </HeroSurface>
  );
}

/* -------------------------------------------------------------------------- */
/* Chip                                                                       */
/* -------------------------------------------------------------------------- */

export type ChipColor = "default" | "accent" | "success" | "warning" | "danger";
export type ChipVariant = "primary" | "secondary" | "tertiary" | "soft" | "outline";
export type ChipSize = "sm" | "md" | "lg";

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  readonly color?: ChipColor | undefined;
  readonly variant?: ChipVariant | undefined;
  readonly size?: ChipSize | undefined;
}

function ChipRoot({
  color = "default",
  variant = "soft",
  size = "md",
  className,
  children,
  ...rest
}: ChipProps) {
  // HeroUI Chip has no "outline" variant; "secondary" is its bordered equivalent.
  const heroVariant = variant === "outline" ? "secondary" : variant;
  return (
    <HeroChip
      {...rest}
      color={color}
      variant={heroVariant}
      size={size}
      className={cn("chip", `chip--${variant}`, `chip--${color}`, `chip--${size}`, className)}
    >
      {children}
    </HeroChip>
  );
}

function ChipLabel({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <HeroChip.Label {...rest} className={cn("chip__label", className)}>
      {children}
    </HeroChip.Label>
  );
}

export const Chip = Object.assign(ChipRoot, {
  Label: ChipLabel,
});

/* -------------------------------------------------------------------------- */
/* Alert                                                                      */
/* -------------------------------------------------------------------------- */

export type AlertStatus = "default" | "accent" | "success" | "warning" | "danger";

const AlertStatusContext = createContext<AlertStatus>("default");

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  readonly status?: AlertStatus | undefined;
}

function AlertRoot({ status = "default", className, role, children, ...rest }: AlertProps) {
  return (
    <AlertStatusContext.Provider value={status}>
      <HeroAlert
        {...rest}
        role={role ?? (status === "danger" ? "alert" : "status")}
        status={status}
        className={cn("alert", `alert--${status}`, className)}
      >
        {children}
      </HeroAlert>
    </AlertStatusContext.Provider>
  );
}

function AlertIndicator({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  const status = useContext(AlertStatusContext);
  const icon =
    children ??
    (status === "danger" ? (
      <AlertCircle className="h-4 w-4" aria-hidden="true" />
    ) : status === "warning" ? (
      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
    ) : status === "success" ? (
      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
    ) : (
      <Info className="h-4 w-4" aria-hidden="true" />
    ));
  return (
    <HeroAlert.Indicator {...rest} className={cn("alert__indicator", className)}>
      {icon}
    </HeroAlert.Indicator>
  );
}

function AlertContent({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <HeroAlert.Content {...rest} className={cn("alert__content", className)}>
      {children}
    </HeroAlert.Content>
  );
}

// HeroUI Alert.Title renders a <p>; the facade type follows suit.
function AlertTitle({ className, children, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <HeroAlert.Title {...rest} className={cn("alert__title", className)}>
      {children}
    </HeroAlert.Title>
  );
}

// HeroUI Alert.Description renders a <span>; the facade type follows suit.
function AlertDescription({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <HeroAlert.Description {...rest} className={cn("alert__description", className)}>
      {children}
    </HeroAlert.Description>
  );
}

export const Alert = Object.assign(AlertRoot, {
  Indicator: AlertIndicator,
  Content: AlertContent,
  Title: AlertTitle,
  Description: AlertDescription,
});

/* -------------------------------------------------------------------------- */
/* Label, Separator, Header, Input, TextArea                                  */
/* -------------------------------------------------------------------------- */

export function Label({ className, ...rest }: AriaLabelProps) {
  return <HeroLabel {...rest} className={cn("label", className)} />;
}

export function Separator({ className, ...rest }: AriaSeparatorProps) {
  return <AriaSeparator {...rest} className={cn("separator", className)} />;
}

export function Header({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <AriaHeader {...rest} className={cn("listbox__header", className)} />;
}

export interface UIInputProps extends AriaInputProps {
  readonly variant?: "default" | "secondary" | undefined;
  readonly fullWidth?: boolean | undefined;
}

export function Input({
  variant = "default",
  fullWidth = false,
  className,
  ...rest
}: UIInputProps) {
  return (
    <HeroInput
      {...rest}
      variant={variant === "secondary" ? "secondary" : "primary"}
      fullWidth={fullWidth}
      className={(renderProps) =>
        cn(
          "input",
          variant === "secondary" && "input--secondary",
          fullWidth && "w-full",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

export interface UITextAreaProps extends AriaTextAreaProps {
  readonly variant?: "default" | "secondary" | undefined;
  readonly fullWidth?: boolean | undefined;
}

export function TextArea({
  variant = "default",
  fullWidth = false,
  className,
  ...rest
}: UITextAreaProps) {
  return (
    <HeroTextArea
      {...rest}
      variant={variant === "secondary" ? "secondary" : "primary"}
      fullWidth={fullWidth}
      className={(renderProps) =>
        cn(
          "textarea",
          variant === "secondary" && "textarea--secondary",
          fullWidth && "w-full",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Switch                                                                     */
/* -------------------------------------------------------------------------- */

function SwitchRoot({ className, ...rest }: ComponentProps<typeof HeroSwitch>) {
  // HeroUI splits RAC Switch into a field root plus a SwitchButton inside
  // Switch.Content. Aria naming props stay on the root: SwitchField forwards
  // them to the underlying switch input, while SwitchButton ignores them.
  return (
    <HeroSwitch
      {...rest}
      className={(renderProps) =>
        cn("switch", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function SwitchControl({
  className,
  children,
  ...rest
}: Omit<ComponentProps<typeof HeroSwitch.Control>, "className"> & { className?: string }) {
  return (
    <HeroSwitch.Control {...rest} className={cn("switch__control", className)}>
      {children}
    </HeroSwitch.Control>
  );
}

function SwitchThumb({
  className,
  ...rest
}: Omit<ComponentProps<typeof HeroSwitch.Thumb>, "className"> & { className?: string }) {
  return <HeroSwitch.Thumb {...rest} className={cn("switch__thumb", className)} />;
}

function SwitchContent({
  className,
  ...rest
}: Omit<ComponentProps<typeof HeroSwitch.Content>, "className"> & { className?: string }) {
  return <HeroSwitch.Content {...rest} className={cn("switch__content", className)} />;
}

export const Switch = Object.assign(SwitchRoot, {
  Control: SwitchControl,
  Thumb: SwitchThumb,
  Content: SwitchContent,
});

/* -------------------------------------------------------------------------- */
/* Slider                                                                     */
/* -------------------------------------------------------------------------- */

function SliderRoot<T extends number | number[]>({ className, ...rest }: AriaSliderProps<T>) {
  return (
    <AriaSlider
      {...rest}
      className={(renderProps) =>
        cn("slider", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function SliderOutput({ className, ...rest }: AriaSliderOutputProps) {
  return (
    <AriaSliderOutput
      {...rest}
      className={(renderProps) =>
        cn("slider__output", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function SliderTrack({ className, ...rest }: AriaSliderTrackProps) {
  return (
    <AriaSliderTrack
      {...rest}
      className={(renderProps) =>
        cn("slider__track", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

export interface SliderFillProps extends HTMLAttributes<HTMLDivElement> {
  readonly neutralValue?: number | undefined;
}

function SliderFill({ className, style, neutralValue, ...rest }: SliderFillProps) {
  const state = useContext(SliderStateContext);
  const pct = state ? Math.max(0, Math.min(100, state.getThumbPercent(0) * 100)) : 0;
  const isVertical = state?.orientation === "vertical";
  const neutralPct =
    state && neutralValue !== undefined
      ? Math.max(0, Math.min(100, state.getValuePercent(neutralValue) * 100))
      : null;

  const computedStyle =
    neutralPct !== null
      ? isVertical
        ? {
            bottom: `${Math.min(neutralPct, pct)}%`,
            height: `${Math.abs(pct - neutralPct)}%`,
            top: "auto",
            width: "100%",
            ...style,
          }
        : {
            left: `${Math.min(neutralPct, pct)}%`,
            width: `${Math.abs(pct - neutralPct)}%`,
            ...style,
          }
      : isVertical
        ? { height: `${pct}%`, bottom: 0, top: "auto", width: "100%", ...style }
        : { width: `${pct}%`, ...style };

  return (
    <div
      {...rest}
      aria-hidden="true"
      data-bipolar={neutralPct !== null ? "true" : undefined}
      className={cn("slider__fill", className)}
      style={computedStyle}
    />
  );
}

export interface SliderTicksProps {
  readonly ticks?: number | readonly number[] | undefined;
  readonly neutralValue?: number | undefined;
}

function SliderTicks({ ticks, neutralValue }: SliderTicksProps) {
  const state = useContext(SliderStateContext);
  if (!state || (ticks === undefined && neutralValue === undefined)) return null;

  const tickPcts: number[] = [];
  if (typeof ticks === "number" && ticks >= 2) {
    for (let i = 0; i < ticks; i++) {
      tickPcts.push((i / (ticks - 1)) * 100);
    }
  } else if (Array.isArray(ticks)) {
    for (const v of ticks) {
      tickPcts.push(Math.max(0, Math.min(100, state.getValuePercent(v) * 100)));
    }
  }

  const neutralPct =
    neutralValue !== undefined
      ? Math.max(0, Math.min(100, state.getValuePercent(neutralValue) * 100))
      : null;

  return (
    <div className="slider__ticks" aria-hidden="true">
      {tickPcts.map((p) => (
        <span key={`tick-${p.toFixed(3)}`} className="slider__tick" style={{ left: `${p}%` }} />
      ))}
      {neutralPct !== null && (
        <span
          data-slider-neutral-anchor="true"
          className="slider__neutral-anchor"
          style={{ left: `${neutralPct}%` }}
        />
      )}
    </div>
  );
}

function SliderThumb({ className, ...rest }: AriaSliderThumbProps) {
  return (
    <AriaSliderThumb
      {...rest}
      className={(renderProps) =>
        cn("slider__thumb", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

export const Slider = Object.assign(SliderRoot, {
  Output: SliderOutput,
  Track: SliderTrack,
  Fill: SliderFill,
  Ticks: SliderTicks,
  Thumb: SliderThumb,
});

/* -------------------------------------------------------------------------- */
/* Anchored .regular Liquid Glass Popover (WWDC25 Rule 2)                     */
/* -------------------------------------------------------------------------- */

export function DialogTrigger(props: AriaDialogTriggerProps) {
  return <AriaDialogTrigger {...props} />;
}

export function GlassPopover({ className, offset = 8, ...rest }: AriaPopoverProps) {
  return (
    <AriaPopover
      offset={offset}
      {...rest}
      className={(renderProps) =>
        cn(
          "webgg-glass-popover",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* ListBox & Select                                                           */
/* -------------------------------------------------------------------------- */

function ListBoxRoot<T extends object>({ className, ...rest }: AriaListBoxProps<T>) {
  return (
    <AriaListBox
      {...rest}
      className={(renderProps) =>
        cn("listbox", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function ListBoxItem<T extends object>({ className, ...rest }: AriaListBoxItemProps<T>) {
  return (
    <AriaListBoxItem
      {...rest}
      className={(renderProps) =>
        cn("listbox__item", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function ListBoxItemIndicator({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span {...rest} aria-hidden="true" className={cn("listbox__indicator", className)}>
      {children ?? <Check className="h-3.5 w-3.5" />}
    </span>
  );
}

function ListBoxSection<T extends object>({ className, ...rest }: AriaListBoxSectionProps<T>) {
  return <AriaListBoxSection {...rest} className={cn("listbox__section", className)} />;
}

export const ListBox = Object.assign(ListBoxRoot, {
  Item: ListBoxItem,
  ItemIndicator: ListBoxItemIndicator,
  Section: ListBoxSection,
});

export interface UISelectProps<T extends object>
  extends Omit<AriaSelectProps<T, "single">, "selectionMode" | "value" | "onChange"> {
  readonly variant?: "default" | "primary" | "secondary" | undefined;
  readonly fullWidth?: boolean | undefined;
  readonly value?: Key | null | undefined;
  readonly onChange?: ((key: Key | null) => void) | undefined;
}

function SelectRoot<T extends object>({
  variant = "default",
  fullWidth = false,
  value,
  selectedKey,
  onChange,
  onSelectionChange,
  className,
  ...rest
}: UISelectProps<T>) {
  const resolvedKey = selectedKey !== undefined ? selectedKey : value;
  return (
    <AriaSelect<T, "single">
      {...rest}
      {...(resolvedKey !== undefined ? { selectedKey: resolvedKey } : {})}
      onSelectionChange={(key) => {
        onSelectionChange?.(key);
        onChange?.(key);
      }}
      className={(renderProps) =>
        cn(
          "select",
          variant === "secondary" && "select--secondary",
          fullWidth && "w-full",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

function SelectTrigger({ className, ...rest }: AriaButtonProps) {
  return (
    <AriaButton
      {...rest}
      className={(renderProps) =>
        cn("select__trigger", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function SelectValue<T extends object>({ className, ...rest }: AriaSelectValueProps<T>) {
  return (
    <AriaSelectValue
      {...rest}
      className={(renderProps) =>
        cn("select__value", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function SelectIndicator({ className }: { readonly className?: string | undefined }) {
  return (
    <ChevronDown
      className={cn("select__indicator h-3.5 w-3.5 shrink-0 opacity-75", className)}
      aria-hidden="true"
    />
  );
}

function SelectPopover({ className, ...rest }: AriaPopoverProps) {
  return (
    <AriaPopover
      {...rest}
      className={(renderProps) =>
        cn("select__popover", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

export const Select = Object.assign(SelectRoot, {
  Trigger: SelectTrigger,
  Value: SelectValue,
  Indicator: SelectIndicator,
  Popover: SelectPopover,
});

/* -------------------------------------------------------------------------- */
/* Tabs                                                                       */
/* -------------------------------------------------------------------------- */

export interface UITabsProps extends AriaTabsProps {
  readonly variant?: "primary" | "secondary" | undefined;
}

function TabsRoot({ variant = "primary", className, ...rest }: UITabsProps) {
  return (
    <AriaTabs
      {...rest}
      className={(renderProps) =>
        cn(
          "tabs",
          `tabs--${variant}`,
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

function TabsListContainer({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cn("tabs__list-container", className)} />;
}

function TabsList<T extends object>({ className, ...rest }: AriaTabListProps<T>) {
  return (
    <AriaTabList
      {...rest}
      className={(renderProps) =>
        cn("tabs__list", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function TabsTab({ className, ...rest }: AriaTabProps) {
  return (
    <AriaTab
      {...rest}
      className={(renderProps) =>
        cn("tabs__tab", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function TabsIndicator({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span {...rest} aria-hidden="true" className={cn("tabs__indicator", className)} />;
}

function TabsPanel({ className, ...rest }: AriaTabPanelProps) {
  return (
    <AriaTabPanel
      {...rest}
      className={(renderProps) =>
        cn("tabs__panel", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

export const Tabs = Object.assign(TabsRoot, {
  ListContainer: TabsListContainer,
  List: TabsList,
  Tab: TabsTab,
  Indicator: TabsIndicator,
  Panel: TabsPanel,
});

/* -------------------------------------------------------------------------- */
/* Modal & Drawer                                                             */
/* -------------------------------------------------------------------------- */

function OverlayRoot({ children }: { readonly children: ReactNode }) {
  return <>{children}</>;
}

function OverlayBackdrop({ isDismissable = true, className, ...rest }: AriaModalOverlayProps) {
  return (
    <AriaModalOverlay
      {...rest}
      isDismissable={isDismissable}
      className={(renderProps) =>
        cn(
          "overlay__backdrop",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

export interface ModalContainerProps extends AriaModalOverlayProps {
  readonly placement?: "center" | "top" | "right" | "left" | undefined;
  readonly size?: "sm" | "md" | "lg" | undefined;
}

function ModalContainer({
  placement = "center",
  size = "md",
  className,
  ...rest
}: ModalContainerProps) {
  return (
    <AriaModal
      {...rest}
      className={(renderProps) =>
        cn(
          "modal__container",
          `modal__container--${placement}`,
          `modal__container--${size}`,
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

function DrawerContent({
  placement = "right",
  size = "md",
  className,
  ...rest
}: ModalContainerProps) {
  return (
    <AriaModal
      {...rest}
      className={(renderProps) =>
        cn(
          "drawer__content",
          `drawer__content--${placement}`,
          `drawer__content--${size}`,
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

function OverlayDialog({ className, ...rest }: AriaDialogProps) {
  return <AriaDialog {...rest} className={cn("overlay__dialog", className)} />;
}

function OverlayHeader({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cn("overlay__header", className)} />;
}

function OverlayHeading({ className, ...rest }: AriaHeadingProps) {
  return <AriaHeading slot="title" {...rest} className={cn("overlay__heading", className)} />;
}

function OverlayBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cn("overlay__body", className)} />;
}

function OverlayFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cn("overlay__footer", className)} />;
}

function OverlayCloseTrigger({ className, "aria-label": ariaLabel, ...rest }: AriaButtonProps) {
  return (
    <AriaButton
      slot="close"
      aria-label={ariaLabel ?? "Close"}
      {...rest}
      className={(renderProps) =>
        cn(
          "overlay__close-trigger",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </AriaButton>
  );
}

export const Modal = Object.assign(OverlayRoot, {
  Backdrop: OverlayBackdrop,
  Container: ModalContainer,
  Dialog: OverlayDialog,
  Header: OverlayHeader,
  Heading: OverlayHeading,
  Body: OverlayBody,
  Footer: OverlayFooter,
  CloseTrigger: OverlayCloseTrigger,
});

export const Drawer = Object.assign(OverlayRoot, {
  Backdrop: OverlayBackdrop,
  Content: DrawerContent,
  Dialog: OverlayDialog,
  Header: OverlayHeader,
  Heading: OverlayHeading,
  Body: OverlayBody,
  Footer: OverlayFooter,
  CloseTrigger: OverlayCloseTrigger,
});

/* -------------------------------------------------------------------------- */
/* Accordion (React Aria DisclosureGroup)                                     */
/* -------------------------------------------------------------------------- */

export interface UIAccordionProps extends AriaDisclosureGroupProps {
  readonly variant?: "default" | "surface" | undefined;
}

function AccordionRoot({ variant = "default", className, ...rest }: UIAccordionProps) {
  return (
    <AriaDisclosureGroup
      {...rest}
      className={(renderProps) =>
        cn(
          "accordion",
          variant === "surface" && "accordion--surface",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

function AccordionItem({ className, ...rest }: AriaDisclosureProps) {
  return (
    <AriaDisclosure
      {...rest}
      className={(renderProps) =>
        cn("accordion__item", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function AccordionHeading({ className, ...rest }: AriaHeadingProps) {
  return <AriaHeading level={3} {...rest} className={cn("accordion__heading", className)} />;
}

function AccordionTrigger({ className, ...rest }: AriaButtonProps) {
  return (
    <AriaButton
      slot="trigger"
      {...rest}
      className={(renderProps) =>
        cn(
          "accordion__trigger",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

function AccordionIndicator({ className }: { readonly className?: string | undefined }) {
  return (
    <ChevronDown
      className={cn("accordion__indicator h-3.5 w-3.5 shrink-0 opacity-75", className)}
      aria-hidden="true"
    />
  );
}

function AccordionPanel({ className, ...rest }: AriaDisclosurePanelProps) {
  return (
    <AriaDisclosurePanel
      {...rest}
      className={(renderProps) =>
        cn("accordion__panel", typeof className === "function" ? className(renderProps) : className)
      }
    />
  );
}

function AccordionBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cn("accordion__body", className)} />;
}

export const Accordion = Object.assign(AccordionRoot, {
  Item: AccordionItem,
  Heading: AccordionHeading,
  Trigger: AccordionTrigger,
  Indicator: AccordionIndicator,
  Panel: AccordionPanel,
  Body: AccordionBody,
});
