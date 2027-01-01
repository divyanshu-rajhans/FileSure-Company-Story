"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function OverviewReveals({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!content.current || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.setAttribute("data-overview-reveal", "visible");
        observer.unobserve(target);
      }
    }, { threshold: 0, rootMargin: "0px 0px 24px 0px" });

    content.current.querySelectorAll("[data-overview-reveal]").forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return <div ref={content}>{children}</div>;
}
