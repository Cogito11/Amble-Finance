import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, AreaChart, Area
} from "recharts";
import { TOOLTIP_PROPS } from "../common/charts";
import { fmt, fmtCompactMoney } from "../../utils/format";

// The Dashboard's three charts. They live in their own file so the charting library (the biggest single piece
// of the app) is only loaded once the Dashboard actually draws a chart, instead of before the first paint
// (see the lazy() imports in Dashboard.jsx).

export function NetWorthChart({ trend }) {
  const { series, domain, ticks, monthTicks, windowStartTs, todayTs } = trend;
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={series}>
        <defs>
          <linearGradient id="netWorthFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--brass)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--brass)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="t"
          type="number"
          scale="time"
          domain={[windowStartTs, todayTs]}
          ticks={monthTicks}
          interval={0}
          stroke="var(--text-faint)"
          fontSize={12}
          tickLine={false}
          axisLine={{ stroke: "var(--border)" }}
          tickFormatter={(ts) => new Date(ts).toLocaleString("default", { month: "short" })}
        />
        <YAxis domain={domain} ticks={ticks} stroke="var(--text-faint)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={fmtCompactMoney} width={48} />
        <Tooltip
          formatter={(v) => fmt(v)}
          labelFormatter={(ts) => new Date(ts).toLocaleDateString("default", { month: "short", day: "numeric", year: "numeric" })}
          {...TOOLTIP_PROPS}
        />
        <Area type="stepAfter" dataKey="netWorth" stroke="var(--brass)" strokeWidth={2.5} fill="url(#netWorthFill)" dot={false} activeDot={{ r: 5 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function SpendingPieChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="92%" paddingAngle={2}>
          {data.map((d, i) => <Cell key={i} fill={d.color} stroke="var(--surface)" strokeWidth={2} />)}
        </Pie>
        <Tooltip formatter={(v) => fmt(v)} {...TOOLTIP_PROPS} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function IncomeExpenseChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} barGap={2}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="month" stroke="var(--text-faint)" fontSize={12} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
        <YAxis stroke="var(--text-faint)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={fmtCompactMoney} width={44} />
        <Tooltip formatter={(v) => fmt(v)} cursor={{ fill: "var(--brass-soft)" }} {...TOOLTIP_PROPS} />
        <Bar dataKey="income" fill="var(--teal)" radius={[3, 3, 0, 0]} maxBarSize={18} />
        <Bar dataKey="expense" fill="var(--rust)" radius={[3, 3, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}
