"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { UsdRatePoint } from "@/lib/transactions";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";

interface UsdRateChartProps {
  points: UsdRatePoint[];
  color: string;
}

function formatShortDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  if (!month || !day) return isoDate;
  return `${day}/${month}`;
}

export function UsdRateChart({ points, color }: UsdRateChartProps) {
  const gradientId = `usd-rate-grad-${color.replace("#", "")}`;
  const chartData = points.map((p) => ({
    ...p,
    shortDate: formatShortDate(p.date),
  }));

  return (
    <div className="h-44 w-full min-w-0">
      <ResponsiveContainer width="100%" height={176} minWidth={0}>
        <AreaChart
          data={chartData}
          margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.28} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="4 4"
            vertical={false}
            stroke="var(--border)"
          />
          <XAxis
            dataKey="shortDate"
            tick={{ fontSize: 10, fill: "var(--muted)", fontFamily: "var(--font-mono)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={["dataMin - 20", "dataMax + 20"]}
            tick={{ fontSize: 10, fill: "var(--muted)", fontFamily: "var(--font-mono)" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(val: number) => `$${Math.round(val)}`}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const point = payload[0].payload as UsdRatePoint;
              return (
                <div className="rounded-[var(--radius-md)] bg-glass-strong border border-glass-border backdrop-blur-[18px] backdrop-saturate-[160%] px-3 py-2 shadow-[var(--glass-shadow-md),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] text-xs space-y-0.5">
                  <p className="font-semibold text-foreground">
                    {formatDate(point.date)}
                  </p>
                  <p className="text-muted tabular-nums">
                    Cotización:{" "}
                    <span className="font-mono font-bold text-foreground">
                      {formatCurrency(point.rate)}
                    </span>
                  </p>
                  <p className="font-mono font-semibold text-income tabular-nums">
                    Compra: {formatUsd(point.usd)}
                  </p>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="rate"
            stroke={color}
            strokeWidth={2.5}
            fill={`url(#${gradientId})`}
            dot={{ r: 3.5, fill: color, strokeWidth: 0 }}
            activeDot={{ r: 5, fill: color, stroke: "var(--surface)", strokeWidth: 2.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
