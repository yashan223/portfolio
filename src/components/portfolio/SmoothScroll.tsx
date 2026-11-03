import React, { useEffect } from "react";
import { ReactLenis, useLenis } from "lenis/react";

function SmoothScrollAnchorHandler() {
  const lenis = useLenis();

  useEffect(() => {
    if (!lenis) return;

    const handleAnchorClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[href*='#']");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href) return;

      try {
        const url = new URL(anchor.href, window.location.href);
        if (
          url.origin === window.location.origin &&
          url.pathname === window.location.pathname &&
          url.hash
        ) {
          const hash = decodeURIComponent(url.hash);
          const targetElement = hash === "#" || hash === "#home" ? 0 : document.querySelector(hash);

          if (targetElement !== null) {
            e.preventDefault();
            lenis.scrollTo(targetElement, {
              duration: 1.2,
            });

            if (window.location.hash !== hash) {
              window.history.pushState(null, "", hash);
            }
          }
        }
      } catch (err) {
        void err;
      }
    };

    const handlePopState = () => {
      const hash = window.location.hash;
      const target = !hash || hash === "#home" ? 0 : document.querySelector(hash);
      if (target !== null) {
        lenis.scrollTo(target, { duration: 1.2 });
      }
    };

    const initialHash = window.location.hash;
    if (initialHash) {
      const target = initialHash === "#home" ? 0 : document.querySelector(initialHash);
      if (target !== null) {
        requestAnimationFrame(() => {
          lenis.scrollTo(target, { immediate: true });
        });
      }
    }

    document.addEventListener("click", handleAnchorClick);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleAnchorClick);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [lenis]);

  return null;
}

export function SmoothScroll({ children }: { children: React.ReactNode }) {
  return (
    <ReactLenis
      root
      options={{
        lerp: 0.1,
        duration: 1.2,
        smoothWheel: true,
        syncTouch: false,
      }}
    >
      <SmoothScrollAnchorHandler />
      {children}
    </ReactLenis>
  );
}

export default SmoothScroll;
