"use client";

import { useSyncExternalStore } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatInr } from "@/company/analytics/format";
import type { PerformancePoint, ProfitMarginPoint } from "./performance-charts";

const revenueColor = "var(--color-primary)";
const profitColor = "#425e9e";
const paisePerCrore = 1_000_000_000;
const tick = { fill: "var(--color-muted-foreground)", fontSize: 11 };
const initialDimension = { width: 320, height: 220 };
const formatValue = (value: unknown) => typeof value === "number" ? formatInr(value * paisePerCrore) : "Unavailable";
const formatYear = (year: string) => year.length === 7 ? year.slice(2) : year;
const touchInput = "(hover: none) and (pointer: coarse)";

function subscribeToInput(change: () => void) {
  const query = window.matchMedia(touchInput);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

function useChartTooltipTrigger() {
  const touch = useSyncExternalStore(subscribeToInput, () => window.matchMedia(touchInput).matches, () => false);
  return touch ? "click" : "hover";
}

export function MarginPlot({ points }: { points: ProfitMarginPoint[] }) {
  const trigger = useChartTooltipTrigger();

  return (
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={initialDimension}>
        <LineChart data={points} margin={{ top: 10, right: 12, bottom: 0, left: 0 }} aria-label="Profit margin by financial year">
          <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="3 4" />
          <XAxis dataKey="year" axisLine={false} tickLine={false} tick={tick} tickFormatter={formatYear} minTickGap={9} />
          <YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={(value) => `${value}%`} width="auto" />
          <ReferenceLine y={0} stroke="var(--color-muted-foreground)" />
          <Tooltip trigger={trigger} formatter={(value) => typeof value === "number" ? `${value.toFixed(2)}%` : "Unavailable"} labelFormatter={(label) => `FY ${label}`} />
          <Line type="linear" name="Profit margin" dataKey="margin" stroke={profitColor} strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} animationDuration={1050} animationEasing="ease-out" />
          {points.map(({ year, margin, review }) => review && margin !== null && (
            <ReferenceDot key={year} x={year} y={margin} r={5} fill="#a45615" stroke="white" zIndex={900} />
          ))}
        </LineChart>
      </ResponsiveContainer>
  );
}

export function RevenuePlot({ points, animate }: { points: PerformancePoint[]; animate: boolean }) {
  const trigger = useChartTooltipTrigger();

  return (
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={initialDimension}>
        <LineChart data={points} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="3 4" />
          <XAxis dataKey="year" axisLine={false} tickLine={false} tick={tick} tickFormatter={formatYear} minTickGap={9} />
          <YAxis tick={tick} axisLine={false} tickLine={false} width={32} />
          <Tooltip trigger={trigger} formatter={formatValue} labelFormatter={(label) => `FY ${label}`} />
        <Line type="linear" name="Revenue" dataKey="revenue" stroke={revenueColor} strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} isAnimationActive={animate ? "auto" : false} animationDuration={1050} animationEasing="ease-out" />
          {points.map(({ year, revenue, review }) => review && revenue !== null && (
            <ReferenceDot key={year} x={year} y={revenue} r={5} fill="#a45615" stroke="white" zIndex={900} />
          ))}
        </LineChart>
      </ResponsiveContainer>
  );
}

export function ProfitPlot({ points, animate }: { points: PerformancePoint[]; animate: boolean }) {
  const trigger = useChartTooltipTrigger();

  return (
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={initialDimension}>
        <BarChart data={points} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="3 4" />
          <XAxis dataKey="year" axisLine={false} tickLine={false} tick={tick} tickFormatter={formatYear} minTickGap={9} />
          <YAxis tick={tick} axisLine={false} tickLine={false} width={32} />
          <ReferenceLine y={0} stroke="var(--color-muted-foreground)" />
          <Tooltip trigger={trigger} formatter={formatValue} labelFormatter={(label) => `FY ${label}`} cursor={{ fill: "var(--color-muted)" }} />
        <Bar name="Profit / loss" dataKey="profit" fill={profitColor} maxBarSize={26} isAnimationActive={animate ? "auto" : false} animationDuration={950} animationEasing="ease-out" />
        </BarChart>
      </ResponsiveContainer>
  );
}
