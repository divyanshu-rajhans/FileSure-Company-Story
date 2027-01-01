"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export interface PerformancePoint {
  year: string;
  revenue: number | null;
  profit: number | null;
  review: boolean;
}

export interface ProfitMarginPoint {
  year: string;
  margin: number | null;
  review: boolean;
}

const loadPlots = () => import("./financial-chart-plots");
type PlotModule = Awaited<ReturnType<typeof loadPlots>>;

function ChartEntrance({ children }: { children: (plots: PlotModule) => ReactNode }) {
  const plot = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [plots, setPlots] = useState<PlotModule>();

  useEffect(() => {
    if (!plot.current) return;
    let cancelled = false;
    const prepare = () => loadPlots().then((module) => {
      if (!cancelled) setPlots(module);
    }).catch(() => {});
    if (!("IntersectionObserver" in window)) {
      setReady(true);
      void prepare();
      return () => { cancelled = true; };
    }

    const preload = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      preload.disconnect();
      void prepare();
    }, { rootMargin: "800px 0px", threshold: 0 });

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setReady(true);
      void prepare();
    }, { threshold: 0 });

    preload.observe(plot.current);
    observer.observe(plot.current);
    return () => {
      cancelled = true;
      preload.disconnect();
      observer.disconnect();
    };
  }, []);

  return <div ref={plot} className="h-[220px] min-w-0 [touch-action:pan-y_pinch-zoom]">{ready && plots && children(plots)}</div>;
}

export function ProfitMarginChart({ points }: { points: ProfitMarginPoint[] }) {
  return (
    <ChartEntrance>
      {({ MarginPlot }) => <MarginPlot points={points} />}
    </ChartEntrance>
  );
}

export function PerformanceCharts({ points, stacked = false, animate = true, revenueInsight, profitInsight }: {
  points: PerformancePoint[];
  stacked?: boolean;
  animate?: boolean;
  revenueInsight?: string;
  profitInsight?: string;
}) {
  return (
    <div className={stacked ? "grid gap-4" : "grid gap-4 md:grid-cols-2"}>
      <section aria-label="Reported revenue chart" className="min-w-0 rounded-xl border border-border px-3 pt-4 sm:px-4">
        <h3 className="font-semibold">Reported revenue</h3>
        <p className="mb-2 text-xs text-muted-foreground">₹ crore</p>
        <ChartEntrance>
          {({ RevenuePlot }) => <RevenuePlot points={points} animate={animate} />}
        </ChartEntrance>
        {revenueInsight && <p className="border-t border-border py-3 text-sm leading-snug text-foreground">{revenueInsight}</p>}
      </section>
      <section aria-label="Reported profit and loss chart" className="min-w-0 rounded-xl border border-border px-3 pt-4 sm:px-4">
        <h3 className="font-semibold">Reported profit and loss</h3>
        <p className="mb-2 text-xs text-muted-foreground">₹ crore</p>
        <ChartEntrance>
          {({ ProfitPlot }) => <ProfitPlot points={points} animate={animate} />}
        </ChartEntrance>
        {profitInsight && <p className="border-t border-border py-3 text-sm leading-snug text-foreground">{profitInsight}</p>}
      </section>
    </div>
  );
}
