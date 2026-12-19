import { useEffect, useRef, useState } from 'react';

const MOBILE_BREAKPOINT_QUERY = '(max-width: 860px)';
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Shared accessible drawer behavior for mobile viewports:
 * - Tracks <= 860px breakpoint cleanly with listener cleanup
 * - Moves focus into the drawer on open without locking/trapping Tab order
 * - Closes on Escape and restores focus to the trigger button
 */
export function useMobileDrawerA11y({
  isOpen,
  onClose,
  drawerRef,
  triggerRef,
}) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
      : false
  );
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
    const handleMediaChange = (event) => {
      setIsMobile(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleMediaChange);
      return () => mediaQuery.removeEventListener('change', handleMediaChange);
    }

    mediaQuery.addListener(handleMediaChange);
    return () => mediaQuery.removeListener(handleMediaChange);
  }, []);

  useEffect(() => {
    const active = isMobile && isOpen;

    if (active) {
      wasOpenRef.current = true;

      let innerFrameId = 0;
      const outerFrameId = requestAnimationFrame(() => {
        const drawerEl = drawerRef?.current;
        if (!drawerEl) return;

        // Flush computed visibility/inert styles before focusing on repeated opens.
        void drawerEl.getBoundingClientRect();

        const target = drawerEl.querySelector(FOCUSABLE_SELECTOR);
        if (target && typeof target.focus === 'function') {
          target.focus();
          if (document.activeElement !== target) {
            innerFrameId = requestAnimationFrame(() => {
              target.focus();
            });
          }
        }
      });

      const handleKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onCloseRef.current?.();
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        cancelAnimationFrame(outerFrameId);
        if (innerFrameId) {
          cancelAnimationFrame(innerFrameId);
        }
        document.removeEventListener('keydown', handleKeyDown);
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      if (isMobile && triggerRef?.current && typeof triggerRef.current.focus === 'function') {
        triggerRef.current.focus();
      }
    }

    return undefined;
  }, [isMobile, isOpen, drawerRef, triggerRef]);

  return { isMobile };
}
