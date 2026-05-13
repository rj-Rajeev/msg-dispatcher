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
import { format } from "date-fns";

type Point = { day: string | Date; delivered: number; failed: number; sent: number };

export function DeliveryChart({ data }: { data: Point[] }) {
  const chartData = data.map((d) => ({
    ...d,
    label: format(new Date(d.day), "MMM d"),
  }));

  if (!chartData.length) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/15 text-sm text-muted-foreground">
        No delivery data yet — launch a campaign to populate this chart.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={chartData} margin={{ left: 0, right: 12, top: 10, bottom: 0 }}>
        <defs>
          <linearGradient id="colorDelivered" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#a855f7" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="colorFailed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#fb7185" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#fb7185" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 6" stroke="rgba(255,255,255,0.06)" vertical={false} />
        <XAxis dataKey="label" stroke="#9ca3af" tickLine={false} axisLine={false} />
        <YAxis stroke="#9ca3af" tickLine={false} axisLine={false} width={32} />
        <Tooltip
          contentStyle={{
            background: "rgba(10,10,14,0.92)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 12,
          }}
          labelStyle={{ color: "#e5e7eb" }}
        />
        <Area
          type="monotone"
          dataKey="delivered"
          stroke="#c084fc"
          fillOpacity={1}
          fill="url(#colorDelivered)"
          strokeWidth={2}
        />
        <Area
          type="monotone"
          dataKey="failed"
          stroke="#fb7185"
          fillOpacity={1}
          fill="url(#colorFailed)"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
