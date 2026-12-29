import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';

interface AnimatedCollapseProps {
  open: boolean;
  children: ComponentChildren;
  className?: string;
}

export const AnimatedCollapse = ({
  open,
  children,
  className = '',
}: AnimatedCollapseProps) => (
  <div
    data-open={open ? 'true' : 'false'}
    aria-hidden={!open}
    className={`sink-collapse-grid ${open ? '' : 'pointer-events-none'} ${className}`}
  >
    <div className='sink-collapse-inner'>
      <div className='sink-collapse-content'>{children}</div>
    </div>
  </div>
);

export function useAnimatedPresence(
  open: boolean,
  exitMs = 150
): { present: boolean; visible: boolean } {
  const [present, setPresent] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setPresent(true);
      let frame2: number | null = null;
      const frame1 =
        typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(() => {
              frame2 = requestAnimationFrame(() => setVisible(true));
            })
          : window.setTimeout(() => setVisible(true), 0);

      return () => {
        if (typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(frame1);
          if (frame2 !== null) cancelAnimationFrame(frame2);
        } else {
          clearTimeout(frame1);
        }
      };
    }

    setVisible(false);
    const timer = setTimeout(() => {
      setPresent(false);
    }, exitMs);
    return () => clearTimeout(timer);
  }, [open, exitMs]);

  return { present, visible };
}
