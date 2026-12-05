import { createContext, type HTMLAttributes, type ReactNode, type Ref, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon, type IconName } from '../Icon';
import { identity } from '../identity';
import { keyboardInset } from '../logic';
import { Pop, SlideIn } from '../motion';
import { Stack } from '../Stack';
import { Text } from '../Text';
import styles from './StepFrame.module.css';

const BLOBS = [
  { size: 320, top: -100, left: -90 },
  { size: 260, bottom: -70, right: -80 },
  { size: 140, top: '38%', right: -40 },
] as const;

/**
 * Where a step's art goes: the side pane (an element) on wide screens, inline above the title (`false`) on phones.
 * `null` = wide but the pane is not mounted yet.
 */
const ArtHost = createContext<HTMLElement | null | false>(false);

export interface StepFrameProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style' | 'children'> {
  /** Header, start side: the progress bar. */
  progress: ReactNode;
  /** Header, end side: an optional action (Skip). `actionHidden` keeps its room but hides it, so the progress bar never changes width. */
  action?: ReactNode;
  actionHidden?: boolean;
  /** Footer: a secondary action (Back) and the primary one, which takes the remaining width (give it a `block` Button). */
  back?: ReactNode;
  primary?: ReactNode;
  /** Re-key to replay the slide-in; `fromEnd` slides in from the left (going back). */
  stepKey: string | number;
  fromEnd?: boolean;
  /** Centre a short step vertically instead of starting at the top. */
  center?: boolean;
  /** Wide screens: steps' art goes into a side pane instead of above the title. */
  pane?: boolean;
  /** Decorative blobs behind the frame. */
  blobs?: boolean;
  /** iOS ignores `interactive-widget`: lift the frame by what the keyboard covers so the footer stays on screen. */
  liftForKeyboard?: boolean;
  /** The step's scroll region (to reset the scroll position and move focus on a new step). */
  scrollRef?: Ref<HTMLDivElement>;
  /** A screen laid over the whole frame (the character editor): its own title, scroll region and primary action; the step underneath goes inert. */
  overlay?: { title: ReactNode; primary: ReactNode; children: ReactNode; scrollRef?: Ref<HTMLDivElement> };
  /** Nothing to show yet (the saved step is still loading): just the frame's background. */
  loading?: boolean;
  children?: ReactNode;
}

/** Footer: Back and the primary action on one wrapping line. */
function Footer({ back, primary }: { back?: ReactNode; primary?: ReactNode }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.actions}>
        {back}
        {primary ? <div className={styles.primary}>{primary}</div> : null}
      </div>
    </footer>
  );
}

/**
 * The frame every onboarding step lives in: header (progress, optional action), one scroll region, footer actions, and on wide screens a
 * fixed card with an art pane. Phone: the frame is the screen. Steps compose `StepPage`.
 */
export function StepFrame({ progress, action, actionHidden, back, primary, stepKey, fromEnd, center, pane, blobs = true, liftForKeyboard = true, scrollRef, overlay, loading, children, ...rest }: StepFrameProps) {
  const root = useRef<HTMLDivElement>(null);
  const [aside, setAside] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    const el = root.current;
    if (!liftForKeyboard || !vv || !el) return;
    const lift = () => el.style.setProperty('--kb', `${vv.scale > 1.01 ? 0 : keyboardInset(window.innerHeight, vv)}px`);
    lift();
    vv.addEventListener('resize', lift);
    vv.addEventListener('scroll', lift);
    return () => {
      vv.removeEventListener('resize', lift);
      vv.removeEventListener('scroll', lift);
    };
  }, [liftForKeyboard]);

  const covered = overlay ? true : undefined;
  return (
    <div ref={root} className={styles.root} {...rest}>
      {blobs ? (
        <div className={styles.blobs} aria-hidden>
          {BLOBS.map((b) => (
            <span key={b.size} className={styles.blob} style={{ width: b.size, height: b.size, ...('top' in b ? { top: b.top } : { bottom: b.bottom }), ...('left' in b ? { left: b.left } : { right: b.right }) }} />
          ))}
        </div>
      ) : null}
      {loading ? null : (
        <div className={styles.card}>
          {pane ? <div ref={setAside} className={styles.aside} inert={covered} /> : null}
          <div className={styles.main} inert={covered}>
            <header className={styles.header}>
              {progress}
              <div className={styles.action} data-hidden={actionHidden ? '' : undefined} aria-hidden={actionHidden || undefined} inert={actionHidden || undefined}>
                {action}
              </div>
            </header>
            <div ref={scrollRef} className={styles.scroll}>
              <div className={center ? `${styles.step} ${styles.center}` : styles.step}>
                <SlideIn key={stepKey} from={fromEnd ? -40 : 40}>
                  <Stack gap="xl">
                    <ArtHost.Provider value={pane ? aside : false}>{children}</ArtHost.Provider>
                  </Stack>
                </SlideIn>
              </div>
            </div>
            <Footer back={back} primary={primary} />
          </div>
          {overlay ? (
            <div className={styles.overlay}>
              <header className={styles.overlayHeader}>{overlay.title}</header>
              <div ref={overlay.scrollRef} className={styles.scroll}>
                <div className={styles.step}>{overlay.children}</div>
              </div>
              <Footer primary={overlay.primary} />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

/**
 * One step: art (side pane or inline), title, a short helper line, then the step's controls.
 * `keepArt`: art that is a control (not decoration) stays on short screens, where decorative art is hidden to save room.
 * `still`: the art animates itself (no pop-in wrapper).
 */
export function StepPage({ art, keepArt, still, title, hint, children }: { art?: ReactNode; keepArt?: boolean; still?: boolean; title: string; hint?: string; children?: ReactNode }) {
  const host = useContext(ArtHost);
  const node = still ? art : <Pop>{art}</Pop>;
  return (
    <>
      {!art || host === null ? null : host ? createPortal(node, host) : <div className={keepArt ? `${styles.art} ${styles.keep}` : styles.art}>{node}</div>}
      <StepHeading title={title} subtitle={hint} />
      {children}
    </>
  );
}

/** A step's title (an `h1` the frame focuses on a new step, so screen readers announce it) with an optional helper line. */
export function StepHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className={styles.heading}>
      <Text as="h1" variant="title" tabIndex={-1}>
        {title}
      </Text>
      {subtitle ? <Text tone="muted">{subtitle}</Text> : null}
    </div>
  );
}

/** Big rounded tile with an icon in an identity hue (`tone` 0..7): the art of a step. */
export function StepHero({ icon, tone }: { icon: IconName; tone: number }) {
  return (
    <span style={identity(tone)} className={styles.hero}>
      <Icon name={icon} size={40} />
    </span>
  );
}
