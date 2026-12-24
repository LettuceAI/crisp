import { forwardRef, useId, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { cn } from "../lib/cn";
import { motion as m } from "../lib/motion";
import { ChoiceMark } from "./ChoiceCard";

const groupFrame = "divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface-1";
const groupHeading = "px-1 text-sm font-medium text-fg-2";

export interface ListGroupProps extends HTMLAttributes<HTMLDivElement> {
  /** Sentence-case heading above the group, in the same style as a form label. */
  label?: ReactNode;
}

export function ListGroup({ label, className, children, ...rest }: ListGroupProps) {
  return (
    <section className={cn("space-y-2", className)} {...rest}>
      {label && (
        <h3 className={groupHeading}>{label}</h3>
      )}
      <div className={groupFrame}>{children}</div>
    </section>
  );
}

type Tone = "neutral" | "accent" | "danger" | "warning" | "info" | "secondary";

/* One frame, one icon colour. The tint used to be carried by a filled square behind each
   icon, which read as decoration applied by rote rather than as meaning. */
const iconTone: Record<Tone, string> = {
  neutral: "border-line text-fg-3",
  accent: "border-line text-accent",
  danger: "border-line text-danger",
  warning: "border-line text-warning",
  info: "border-line text-info",
  secondary: "border-line text-secondary",
};

interface RowContentProps {
  icon?: ReactNode;
  tone?: Tone;
  title: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
}

function RowContent({ icon, tone = "neutral", title, description, trailing, chevron, wrapTitle }: RowContentProps & { wrapTitle?: boolean }) {
  return (
    <>
      {icon && (
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
            iconTone[tone],
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("block text-base font-medium text-fg", wrapTitle ? "break-words" : "truncate")}>{title}</span>
        {description && <span className="mt-0.5 block text-sm text-fg-3">{description}</span>}
      </span>
      {trailing && <span className="shrink-0 text-sm text-fg-3">{trailing}</span>}
      {chevron && <ChevronRight size={16} className="shrink-0 text-fg-4 transition-colors group-hover:text-fg-2" />}
    </>
  );
}

const rowBase = "group row-py flex w-full items-center gap-3 px-4 text-left";

/** Static row (shows a value, hosts a switch, etc.). */
export interface ListRowProps extends Omit<HTMLAttributes<HTMLDivElement>, "title">, RowContentProps {}

export function ListRow({ icon, tone, title, description, trailing, chevron, className, ...rest }: ListRowProps) {
  return (
    <div className={cn(rowBase, className)} {...rest}>
      <RowContent icon={icon} tone={tone} title={title} description={description} trailing={trailing} chevron={chevron} />
    </div>
  );
}

/** Navigational / action row. Chevron on by default. */
export interface ListRowButtonProps extends Omit<HTMLMotionProps<"button">, "title">, RowContentProps {}

export const ListRowButton = forwardRef<HTMLButtonElement, ListRowButtonProps>(function ListRowButton(
  { icon, tone, title, description, trailing, chevron = true, className, type = "button", ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      whileTap={{ scale: 0.995 }}
      transition={m.instant}
      className={cn(
        rowBase,
        "touch-target transition-colors motion-instant hover:bg-fill-2 disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...rest}
    >
      <RowContent icon={icon} tone={tone} title={title} description={description} trailing={trailing} chevron={chevron} />
    </motion.button>
  );
});

ListRowButton.displayName = "ListRowButton";

export interface ListChoiceGroupProps extends Omit<HTMLAttributes<HTMLElement>, "role"> {
  /** Heading above the group; it also names the group for assistive technology. */
  label?: ReactNode;
}

const enabledRows = '[data-choice-row]:not(:disabled)';

/**
 * A ListGroup whose ListChoiceRow children pick exactly one option. Arrow keys, Home and End
 * move focus between the rows; Enter or Space picks, so a list that closes on a pick is safe to browse.
 */
export function ListChoiceGroup({ label, className, children, onKeyDown, "aria-label": ariaLabel, "aria-labelledby": labelledBy, ...rest }: ListChoiceGroupProps) {
  const headingId = useId();
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(enabledRows)];
    const at = rows.findIndex((row) => row === document.activeElement);
    if (at < 0) return;
    const next =
      event.key === "ArrowDown" || event.key === "ArrowRight" ? (at + 1) % rows.length
      : event.key === "ArrowUp" || event.key === "ArrowLeft" ? (at - 1 + rows.length) % rows.length
      : event.key === "Home" ? 0
      : event.key === "End" ? rows.length - 1
      : null;
    if (next === null) return;
    event.preventDefault();
    rows[next]?.focus();
  };
  return (
    <section className={cn("space-y-2", className)} onKeyDown={onKeyDown} {...rest}>
      {label && (
        <h3 id={headingId} className={groupHeading}>{label}</h3>
      )}
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        aria-labelledby={labelledBy ?? (label && !ariaLabel ? headingId : undefined)}
        onKeyDown={moveFocus}
        className={groupFrame}
      >
        {children}
      </div>
    </section>
  );
}

export interface ListChoiceRowProps extends Omit<HTMLMotionProps<"button">, "title" | "role"> {
  selected: boolean;
  icon?: ReactNode;
  /** Wraps instead of truncating, since the title is what tells the options apart. */
  title: ReactNode;
  description?: ReactNode;
  /** Before the mark: a badge, a size. */
  trailing?: ReactNode;
  /** `checkbox` for a list where any number of rows can be picked; use a plain ListGroup around those. */
  indicator?: "radio" | "checkbox";
}

/** One option in a ListChoiceGroup, with a mark that is visible before anything is picked. */
export const ListChoiceRow = forwardRef<HTMLButtonElement, ListChoiceRowProps>(function ListChoiceRow(
  { selected, icon, title, description, trailing, indicator = "radio", className, type = "button", ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      role={indicator}
      data-choice-row=""
      aria-checked={selected}
      whileTap={{ scale: 0.995 }}
      transition={m.instant}
      className={cn(
        rowBase,
        "touch-target transition-colors motion-instant hover:bg-fill-2 disabled:pointer-events-none disabled:opacity-40",
        "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
        selected && "bg-fill",
        className,
      )}
      {...rest}
    >
      <RowContent
        icon={icon}
        tone={selected ? "accent" : "neutral"}
        title={title}
        wrapTitle
        description={description}
        trailing={
          <span className="flex items-center gap-3">
            {trailing}
            <ChoiceMark selected={selected} indicator={indicator} />
          </span>
        }
      />
    </motion.button>
  );
});

ListChoiceRow.displayName = "ListChoiceRow";
