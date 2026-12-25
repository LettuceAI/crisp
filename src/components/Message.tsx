import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, type PanInfo } from "framer-motion";
import { Brain, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Info, Pin } from "lucide-react";
import { cn } from "../lib/cn";
import { icon } from "../lib/icon";
import { motion as m } from "../lib/motion";
import { Avatar } from "./Avatar";
import { IconButton } from "./IconButton";
import { useOnSurface } from "./Surface";
import { Sheet } from "./Sheet";
import { useLongPress } from "../lib/useLongPress";
import { useCrispStrings } from "../lib/strings";

export type MessageRole = "user" | "assistant" | "scene" | "system";
export type MessageState = "idle" | "streaming" | "typing";

/** User-facing chat appearance settings. Mirrors what the app already exposes. */
export interface MessageAppearance {
  fontSize?: "small" | "medium" | "large" | "xlarge";
  lineSpacing?: "tight" | "normal" | "relaxed";
  radius?: "sharp" | "rounded" | "pill";
  maxWidth?: "compact" | "normal" | "wide";
  padding?: "compact" | "normal" | "spacious";
  /** `filled` is a tinted bubble, `bordered` adds a hairline, `minimal` drops the bubble entirely. */
  style?: "filled" | "bordered" | "minimal";
  avatar?: "circle" | "rounded" | "hidden";
  avatarSize?: "small" | "medium" | "large";
  /** Where the byline sits. `below` puts it under the bubble with the timestamp. */
  headerPlacement?: "below" | "outside" | "inside";
  /** Hide the name without hiding the avatar. */
  showAuthor?: boolean;
  showTimestamp?: boolean;
  /** Space above each run of messages from one author. */
  gap?: "tight" | "normal" | "relaxed";
  /** Bubble tints, any CSS colour. Unset, the user's bubble takes the accent and the other a neutral fill. */
  userColor?: string;
  assistantColor?: string;
  /** Text colours by kind. `message` is the fallback for the rest; `quote` colours dialogue marked by InlineMarkdown's `quotes`. */
  textColors?: { message?: string; plain?: string; italic?: string; quote?: string; code?: string };
  /** Where `details` sits relative to the byline and the bubble. */
  detailsPlacement?: "belowHeader" | "belowHeaderOutside" | "insideBubble" | "belowBubble";
  detailsSize?: "small" | "medium" | "large";
  /** Glass bubbles over a background image: fill strength from 20 to 100, and how much they blur behind. */
  bubbleOpacity?: number;
  bubbleBlur?: "none" | "light" | "medium" | "heavy";
}

export interface MessageVariants {
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}

export interface MessageProps {
  role: MessageRole;
  children?: ReactNode;
  author?: { name: string; avatar?: string | null };
  timestamp?: string;
  state?: MessageState;
  /** The model's visible reasoning, collapsed by default. */
  reasoning?: { text: ReactNode; label?: string };
  /** Images and files sent with the message. */
  attachments?: ReactNode;
  /** Regeneration variants. Swipe the bubble sideways to move between them. */
  variants?: MessageVariants;
  /**
   * Where this message sits in a run from the same author.
   * The avatar is drawn once at the top of the run, the byline once at the bottom —
   * so a three-message reply reads as one block instead of three headed cards.
   */
  group?: "only" | "start" | "middle" | "end";
  pinned?: boolean;
  /**
   * Everything a person can do to this message, shown in a bottom menu on long-press
   * or right-click. It is the only path, so it is the same path on every platform —
   * no row of icons that a phone can never reveal.
   */
  menu?: ReactNode;
  /** Title for that menu. */
  menuTitle?: ReactNode;
  /**
   * Take the gesture instead of the menu: long-press and right-click call this, and the
   * message draws no sheet of its own. For a screen that keeps one menu for every
   * message — richer than a list of rows, and closed from the screen's own state.
   * Pair with `held` so the bubble shows which message it is for.
   */
  onMenu?: () => void;
  /** Force the held look — for a menu you control yourself. */
  held?: boolean;
  appearance?: MessageAppearance;
  /** A quiet line of facts about the reply — model, token counts, speed. */
  details?: ReactNode;
  /** `false` when the message is already known to the reader: history, or a reply that just finished streaming. */
  animateIn?: boolean;
  /** Turns true when a streamed reply ends: the bubble dips once, so the reader sees that it is done. */
  finished?: boolean;
  /** Small controls beside the bubble, shown on hover and on keyboard focus. Absent on touch. */
  actions?: ReactNode;
  /** Keep the controls visible without hover. */
  actionsShown?: boolean;
  /** Previous and next arrows among the controls when there are several versions. */
  versionButtons?: boolean;
  className?: string;
}

const fontSize = { small: "text-sm", medium: "text-base", large: "text-lg", xlarge: "text-xl" };
const lineSpacing = { tight: "leading-snug", normal: "leading-normal", relaxed: "leading-relaxed" };
const radiusClass = { sharp: "rounded-md", rounded: "rounded-xl", pill: "rounded-2xl" };
/*
 * How wide a bubble may grow: the column minus a gutter, capped at a reading measure.
 *
 * A percentage did one of those jobs and wasted the other. 82% keeps a desktop line
 * readable, but a phone's column is already narrow — there it left a third of the
 * screen empty beside every message. Now the gutter decides on a phone (the gap on the
 * far side is what says whose message it is) and the cap decides on a desktop, where
 * 36rem lands within a few pixels of the old 82%.
 */
const maxWidth = {
  compact: "max-w-[min(calc(100%-3rem),30rem)]",
  normal: "max-w-[min(calc(100%-1.5rem),36rem)]",
  wide: "max-w-[min(100%,44rem)]",
};
const padding = { compact: "px-3 py-2", normal: "px-4 py-2.5", spacious: "px-5 py-3.5" };
const avatarSize = { small: "xs", medium: "sm", large: "md" } as const;
const runGap = { tight: "mt-2", normal: "mt-3.5", relaxed: "mt-5" };
const detailsSize = { small: "text-2xs", medium: "text-xs", large: "text-sm" };
const blurClass = { none: null, light: "backdrop-blur-sm", medium: "backdrop-blur-md", heavy: "backdrop-blur-xl" };
const tintMix = (color: string, pct: number) => `color-mix(in oklab, ${color} ${pct}%, transparent)`;

const DEFAULTS: Required<Omit<MessageAppearance, "userColor" | "assistantColor" | "textColors">> = {
  fontSize: "medium",
  lineSpacing: "relaxed",
  radius: "rounded",
  maxWidth: "normal",
  padding: "normal",
  style: "filled",
  avatar: "circle",
  avatarSize: "medium",
  headerPlacement: "below",
  showAuthor: true,
  showTimestamp: true,
  gap: "relaxed",
  detailsPlacement: "belowBubble",
  detailsSize: "small",
  bubbleOpacity: 35,
  bubbleBlur: "medium",
};

export function Message({
  role, children, author, timestamp, state = "idle", reasoning, attachments,
  variants, group = "only", pinned, held, menu, menuTitle, onMenu, appearance, details, animateIn = true, finished = false, actions, actionsShown = false, versionButtons = true, className,
}: MessageProps) {
  const { strings: t } = useCrispStrings();
  const a = { ...DEFAULTS, ...appearance };
  const mine = role === "user";
  /* On a background image the flat theme fill disappears into the art, so bubbles
     become glass: a stronger translucent fill that blurs what is behind it. */
  const { hasBackground: glass, tone: surfaceTone } = useOnSurface();
  const showsAvatar = group === "only" || group === "start";
  /* The byline is drawn once per run, at whichever end it sits: below the last bubble
     when it trails the message, above the first when it heads it. Tying it to the last
     message either way put the name over the middle of a block. */
  const showsByline = group === "only" || group === (a.headerPlacement === "below" ? "end" : "start");
  const [menuOpen, setMenuOpen] = useState(false);
  const isHeld = held || menuOpen;
  const openMenu = onMenu ?? (menu ? () => setMenuOpen(true) : undefined);
  const longPress = useLongPress(openMenu, { enabled: Boolean(openMenu) });

  /* Regenerations are moved through by throwing the bubble sideways — left for the next
     one, right for the previous — with the count in its corner. With a mouse, arrows
     among the actions do the same. */
  const swipeable = Boolean(variants && variants.total > 1);
  /* How far the card can travel. Inside this range it tracks the pointer exactly; past
     it the rubber band takes over and it goes almost nowhere. At either end of the run
     the travel is short, so a swipe with nothing behind it says so before you let go. */
  const swipeReach = 176;
  const swipeEdge = 56;
  const x = useMotionValue(0);
  const opacity = useMotionValue(animateIn && state !== "typing" ? 0 : 1);
  const reduced = useReducedMotion();
  const leaving = useRef(0);
  const fallback = useRef(0);
  const settle = () => {
    leaving.current = 0;
    window.clearTimeout(fallback.current);
    animate(x, 0, m.sheetSettle);
    animate(opacity, 1, m.quick);
  };
  /* The bubble leaves the way it was thrown and the next version follows from the other
     side, so the swipe and its result are one movement. */
  const turn = (step: -1 | 1) => {
    if (!variants || leaving.current) return;
    const change = step === 1 ? variants.onNext : variants.onPrev;
    if (reduced) return change();
    leaving.current = step;
    animate(x, x.get() - step * 72, m.instant);
    void animate(opacity, 0, m.instant).finished.then(() => {
      change();
      fallback.current = window.setTimeout(settle, 900);
    });
  };
  const shownIndex = variants?.index;
  useLayoutEffect(() => {
    if (!leaving.current) return;
    x.jump(leaving.current * 72);
    settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownIndex]);
  useEffect(() => () => window.clearTimeout(fallback.current), []);
  useEffect(() => {
    if (finished) animate(opacity, [1, 0.3, 1], m.dip);
  }, [finished, opacity]);
  const rowRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [lifted, setLifted] = useState(false);
  /* Beside the bubble when the column has room there, otherwise above its outer corner. */
  const placeActions = () => {
    const bar = actionsRef.current;
    const box = bar?.parentElement?.getBoundingClientRect();
    const line = rowRef.current?.getBoundingClientRect();
    if (bar && box && line) setLifted(bar.offsetWidth + 8 > (mine ? box.left - line.left : line.right - box.right));
  };
  const actionsKey = actionsShown ? actions : null;
  useLayoutEffect(() => {
    if (actionsShown) placeActions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionsShown, actionsKey]);
  const onVariantDragEnd = (_: unknown, info: PanInfo) => {
    if (!variants) return;
    const far = Math.abs(info.offset.x) > 40;
    const fast = Math.abs(info.velocity.x) > 320;
    const step = info.offset.x < 0 ? 1 : -1;
    const target = variants.index + step;
    if ((far || fast) && target >= 0 && target < variants.total) turn(step);
    else animate(x, 0, m.rebound);
  };

  /* Scene and system are narrated rather than spoken, but they are still messages:
     same row, same bubble, same menu and variants. Only the byline changes. */
  const narration = role === "scene" || role === "system";
  const byline = a.showAuthor ? author?.name ?? (role === "scene" ? t.messageScene : role === "system" ? t.messageSystem : undefined) : undefined;
  const time = a.showTimestamp ? timestamp : undefined;

  const tint = mine ? a.userColor : a.assistantColor;
  const op = Math.min(100, Math.max(0, a.bubbleOpacity));
  const tc = a.textColors ?? {};
  const italic = tc.italic ?? tc.message;
  const quote = tc.quote ?? tc.message;
  const code = tc.code ?? tc.message;
  const bubbleStyle: CSSProperties = {
    ...(tc.plain ?? tc.message ? { color: tc.plain ?? tc.message } : undefined),
    ...(italic ? { "--message-italic": italic } : undefined),
    ...(quote ? { "--message-quote": quote } : undefined),
    ...(code ? { "--message-code": code } : undefined),
    ...(!narration && a.style === "filled"
      ? glass
        ? {
            backgroundColor: mine || tint
              ? tintMix(tint ?? "var(--color-accent)", surfaceTone === "light" ? Math.min(100, op + 5) : op)
              : surfaceTone === "light" ? `rgb(255 255 255 / ${Math.min(100, op + 20) / 100})` : `rgb(0 0 0 / ${op / 100})`,
          }
        : tint ? { backgroundColor: tintMix(tint, 22) } : undefined
      : undefined),
    ...(!narration && a.style === "bordered" && tint ? { borderColor: tintMix(tint, 40) } : undefined),
  } as CSSProperties;

  const showAvatar = a.avatar !== "hidden" && Boolean(author) && !narration && showsAvatar;
  /* An empty meta line still costs the column gap, so only draw it when it holds something. */
  const hasMeta =
    (showsByline && a.headerPlacement === "below" && Boolean(byline || time)) ||
    (Boolean(pinned) && a.headerPlacement === "below");
  const header = showsByline && (byline || time) && (
    <div className={cn("flex items-baseline gap-2", mine && "flex-row-reverse")}>
      {byline && (
        <span className={cn("truncate text-sm font-medium", narration && !author ? "text-fg-3" : "text-fg-2")}>
          {byline}
        </span>
      )}
      {time && <span className="shrink-0 text-2xs tabular-nums text-fg-3">{time}</span>}
      {pinned && (
        <span className="inline-flex shrink-0 items-center gap-1 text-2xs text-info" aria-label={t.messagePinned}>
          <Pin size={12} />
          {t.messagePinned}
        </span>
      )}
    </div>
  );

  const detailsLine = details && (
    <div className={cn("flex flex-wrap gap-x-2 tabular-nums text-fg-3", detailsSize[a.detailsSize], mine && "justify-end")}>{details}</div>
  );

  const bubble = (
    <motion.div
      initial={!animateIn || state === "typing" ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={m.quick}
      {...(swipeable
        ? {
            /* The constraints are the travel limit, not a brake: inside them the card
               tracks the pointer one to one. Elasticity only applies past the edge, so
               it stops where it should instead of crawling the whole way. */
            drag: "x" as const,
            dragDirectionLock: true,
            dragConstraints: {
              left: variants!.index >= variants!.total - 1 ? -swipeEdge : -swipeReach,
              right: variants!.index <= 0 ? swipeEdge : swipeReach,
            },
            dragElastic: 0.08,
            dragMomentum: false,
            whileDrag: { cursor: "grabbing" },
            onDragEnd: onVariantDragEnd,
          }
        : {})}
      className={cn(
        "relative min-w-0",
        fontSize[a.fontSize],
        lineSpacing[a.lineSpacing],
        /* Narration is a note dropped into the story, not something anybody says: full
           width to its own measure, and a step quieter. It still answers to the bubble
           style — a minimal chat is minimal everywhere, or the setting is a lie. */
        narration
          ? cn(
              /* Sized like a reply, not stretched across the column: a card twice
                 the width of the bubbles around it reads as a different kind of page. */
              "w-fit text-fg-2",
              maxWidth[a.maxWidth],
              a.style !== "minimal" && padding[a.padding],
              /* A system note is bookkeeping — "three days pass" — not a line of the
                 story. One step down in size and padding, so it marks time without
                 taking the room a reply would. A scene keeps body size: it is prose. */
              role === "system" && "text-sm leading-normal",
              role === "system" && a.style !== "minimal" && "px-3 py-2",
              a.style !== "minimal" && radiusClass[a.radius],
              glass && a.style !== "minimal" && blurClass[a.bubbleBlur],
              a.style === "filled" &&
                (glass
                  ? surfaceTone === "light"
                    ? "border border-black/10 bg-white/45"
                    : "border border-white/10 bg-black/45"
                  : "border border-line bg-fill"),
              a.style === "bordered" && "border border-line-2",
            )
          : cn(
              "w-fit",
              maxWidth[a.maxWidth],
              a.style !== "minimal" && padding[a.padding],
              a.style !== "minimal" && radiusClass[a.radius],
              a.style === "minimal" && "text-fg",
              a.style === "filled" && (mine ? "bg-accent/22 text-fg" : "bg-fill-2 text-fg"),
              glass && a.style !== "minimal" && blurClass[a.bubbleBlur],
              glass && a.style === "filled" && !mine && (surfaceTone === "dark" ? "border border-white/10" : "border border-black/10"),
              a.style === "bordered" && (mine ? "border border-accent/40 text-fg" : "border border-line-2 text-fg"),
              mine && "ml-auto",
            ),
        /* Room in the corner for the counter, so it never lands on the last line.
           Last in the list so it wins over the padding preset. */
        swipeable && "pb-6",
        isHeld && "ring-2 ring-accent/50",
        italic && "[&_em]:[color:var(--message-italic)]",
        quote && "[&_[data-quote]]:[color:var(--message-quote)]",
        code && "[&_code]:[color:var(--message-code)]",
      )}
      style={{ ...bubbleStyle, x, opacity }}
    >
      {a.headerPlacement === "inside" && header && <div className="mb-1.5">{header}</div>}
      {a.detailsPlacement === "belowHeader" && detailsLine && <div className="mb-1.5">{detailsLine}</div>}
      {attachments && <div className="mb-2">{attachments}</div>}

      {state === "typing" ? <TypingDots /> : children}
      {state === "streaming" && (
        <span aria-hidden="true" className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.15em] animate-pulse bg-accent" />
      )}
      {a.detailsPlacement === "insideBubble" && detailsLine && <div className="mt-1.5">{detailsLine}</div>}

      {swipeable && (
        <span
          className="pointer-events-none absolute bottom-1.5 right-3 text-2xs tabular-nums text-fg-3 select-none"
          aria-live="polite"
        >
          {variants!.index + 1}/{variants!.total}
        </span>
      )}
      {(actions || (swipeable && versionButtons)) && (
        <div
          ref={actionsRef}
          onPointerDown={(event) => event.stopPropagation()}
          className={cn(
            "absolute z-10 flex w-max items-center gap-0.5 opacity-0 empty:hidden transition-opacity motion-instant [@media(hover:none)]:hidden",
            "group-hover/message:opacity-100 focus-within:opacity-100",
            (isHeld || actionsShown) && "opacity-100",
            lifted
              ? cn("bottom-full -mb-2 rounded-lg border border-line bg-surface-2 p-0.5 shadow-raised", mine ? "left-0" : "right-0")
              : cn("bottom-0", mine ? "right-full mr-1.5" : "left-full ml-1.5"),
          )}
        >
          {swipeable && versionButtons && (
            <>
              <IconButton size="sm" label={t.messagePreviousVersion} disabled={variants!.index === 0} onClick={() => turn(-1)}><ChevronLeft size={icon.sm} /></IconButton>
              <IconButton size="sm" label={t.messageNextVersion} disabled={variants!.index === variants!.total - 1} onClick={() => turn(1)}><ChevronRight size={icon.sm} /></IconButton>
            </>
          )}
          {actions}
        </div>
      )}
    </motion.div>
  );

  const row = (
    <div
      ref={rowRef}
      onPointerEnter={placeActions}
      onFocusCapture={placeActions}
      /* The gesture sits on the row itself. A wrapper around it — even `display:contents`
         — makes every message the first child of its own wrapper, and `first:mt-0` then
         strips the leading margin from all of them. */
      {...(openMenu ? longPress.handlers : {})}
      className={cn(
        "group/message flex w-full gap-2",
        group === "start" || group === "only" ? cn(runGap[a.gap], "first:mt-0") : "mt-1",
        mine ? "flex-row-reverse" : "flex-row",
        className,
      )}
    >
      {showAvatar ? (
        <Avatar
          name={author!.name}
          src={author!.avatar}
          size={avatarSize[a.avatarSize]}
          className={cn("mt-0.5", a.avatar === "rounded" && "rounded-lg")}
        />
      ) : narration && a.avatar !== "hidden" && showsAvatar ? (
        /* A mark, not a face — narration is not a person, but it still holds the lane so
           the column of avatars stays unbroken. */
        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 flex shrink-0 items-center justify-center border border-line bg-fill text-fg-3",
            a.avatar === "rounded" ? "rounded-lg" : "rounded-full",
            a.avatarSize === "small" ? "h-6 w-6" : a.avatarSize === "large" ? "h-10 w-10" : "h-8 w-8",
          )}
        >
          {role === "scene" ? <Clapperboard size={14} /> : <Info size={14} />}
        </span>
      ) : (
        a.avatar !== "hidden" && (
          <span className={cn("shrink-0", a.avatarSize === "small" ? "w-6" : a.avatarSize === "large" ? "w-10" : "w-8")} aria-hidden="true" />
        )
      )}

      <div className={cn("flex min-w-0 flex-1 flex-col gap-0.5", mine && "items-end")}>
        {a.headerPlacement === "outside" && header}
        {a.detailsPlacement === "belowHeaderOutside" && detailsLine}
        {reasoning && (
          <Reasoning label={reasoning.label} align={mine ? "end" : "start"}>
            {reasoning.text}
          </Reasoning>
        )}
        {bubble}
        {a.detailsPlacement === "belowBubble" && detailsLine}

        {/* Byline, pin and version counter, on one quiet line under the bubble. Nothing
            else lives here — the actions are in the bottom menu, one gesture away. */}
        {hasMeta && (
          <div className={cn("flex items-center gap-2", mine && !narration && "flex-row-reverse")}>
            {showsByline && a.headerPlacement === "below" && (byline || time) && (
              <span className="truncate text-2xs text-fg-3">
                {byline}
                {time && <span className={cn("tabular-nums text-fg-3", byline && "ml-1.5")}>{time}</span>}
              </span>
            )}
            {pinned && (
              <span className="inline-flex shrink-0 items-center gap-1 text-2xs text-info" aria-label={t.messagePinned}>
                <Pin size={12} />
                {t.messagePinned}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (!menu || onMenu) return row;
  return (
    <>
      {row}
      {/* Portals to the body, so it takes no place in the message flow. */}
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={menuTitle ?? t.messageMenuTitle} size="sm">
        <div className="pb-2">{menu}</div>
      </Sheet>
    </>
  );
}

/**
 * The model's reasoning. It sits above the bubble, unboxed: a quiet toggle, and when
 * open, an aside marked by a single rule. A bordered panel here would be a card inside
 * a card, and the reasoning is not the reply.
 */
function Reasoning({
  label,
  align = "start",
  children,
}: {
  label?: string;
  align?: "start" | "end";
  children: ReactNode;
}) {
  const { strings: t } = useCrispStrings();
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("flex w-full flex-col", align === "end" ? "items-end" : "items-start")}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="-mx-1 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-sm text-fg-3 transition-colors hover:text-fg-2"
      >
        <Brain size={14} className="shrink-0 text-secondary" />
        {label ?? t.messageReasoning}
        <ChevronDown size={14} className={cn("shrink-0 transition-transform motion-quick", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={m.collapse}
            className="w-full overflow-hidden"
          >
            <div
              className={cn(
                "mt-1 max-w-[min(calc(100%-1.5rem),36rem)] py-0.5 text-sm leading-relaxed text-fg-3",
                align === "end" ? "ml-auto border-r border-line-2 pr-3 text-right" : "border-l border-line-2 pl-3",
              )}
            >
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function TypingDots({ className }: { className?: string }) {
  const { strings: t } = useCrispStrings();
  return (
    <span className={cn("flex items-center gap-1 py-1", className)} role="status" aria-label={t.messageTyping}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-fg-3"
          animate={{ opacity: [0.25, 1, 0.25], scale: [0.85, 1.1, 0.85] }}
          transition={{ ...m.pulse, delay: i * 0.18 }}
        />
      ))}
    </span>
  );
}

/** Date separator between days of conversation. */
export function MessageDivider({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="h-px flex-1 bg-line" />
      <span className="shrink-0 text-2xs font-medium text-fg-3">{children}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
