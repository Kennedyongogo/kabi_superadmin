import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, mediaUrl } from "../auth.js";
import "./pages.css";
import "./Dashboard.css";

const RANGES = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
];

const ROLE_COLORS = ["#e23d12", "#1b7a4a", "#c98512", "#3f3a34", "#6b8f71", "#8a8175"];
const STATUS_COLORS = {
  pending: "#c98512",
  confirmed: "#b86b1c",
  preparing: "#e23d12",
  ready_for_pickup: "#d4551a",
  picked_up: "#3f3a34",
  delivered: "#1b7a4a",
  cancelled: "#d7263d",
  searching: "#c98512",
  coming: "#e23d12",
  arrived: "#b86b1c",
  on_trip: "#3f3a34",
  completed: "#1b7a4a",
  approved: "#1b7a4a",
  rejected: "#d7263d",
  cash: "#1b7a4a",
  mpesa: "#3f3a34",
  card: "#c98512",
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function money(value) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function compact(value) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(Number(value || 0));
}

function dayLabel(iso, range) {
  const date = new Date(`${iso}T12:00:00`);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(range === "90d" ? {} : { weekday: "short" }),
  });
}

function titleCase(value) {
  return String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function ChartTooltip({ active, payload, label, moneyKeys = [] }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="dash-tip">
      <strong>{label}</strong>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="dash-tip__row">
          <span style={{ background: entry.color }} />
          <em>{entry.name}</em>
          <b>{moneyKeys.includes(entry.dataKey) ? money(entry.value) : compact(entry.value)}</b>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const { user, token } = useOutletContext();
  const [range, setRange] = useState("30d");
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ status: "loading", data: prev.data }));
    api(`/api/analytics/overview?range=${range}`, { token })
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch((error) => {
        if (!cancelled) setState({ status: "error", error: error.message });
      });
    return () => {
      cancelled = true;
    };
  }, [token, range, reloadKey]);

  const firstName = user.full_name?.split(" ")[0] || "there";
  const data = state.data;
  const kpis = data?.kpis;

  const orderSeries = useMemo(
    () =>
      (data?.series.orders || []).map((row) => ({
        ...row,
        label: dayLabel(row.day, range),
      })),
    [data, range]
  );
  const rideSeries = useMemo(
    () =>
      (data?.series.rides || []).map((row) => ({
        ...row,
        label: dayLabel(row.day, range),
      })),
    [data, range]
  );
  const userSeries = useMemo(
    () =>
      (data?.series.users || []).map((row) => ({
        ...row,
        label: dayLabel(row.day, range),
      })),
    [data, range]
  );

  return (
    <section className="page dash">
      <header className="dash__head">
        <div>
          <p className="dash__eyebrow">
            <span className="dash__dot" aria-hidden="true" />
            {greeting()} · Platform overview
          </p>
          <h1 className="dash__title">
            Karibu, <em>{firstName}</em>
          </h1>
          <p className="dash__lead">Live picture of shops, orders, riders and growth across Kabi.</p>
        </div>
        <div className="dash__ranges" role="tablist" aria-label="Date range">
          {RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={range === item.id}
              className={range === item.id ? "is-on" : ""}
              onClick={() => setRange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {state.status === "error" && !data && (
        <div className="dash-empty" role="alert">
          <h2>Couldn't load the dashboard</h2>
          <p>{state.error}</p>
          <button type="button" className="dash-btn" onClick={() => setReloadKey((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}

      {state.status === "loading" && !data && <DashboardSkeleton />}

      {data && (
        <div className={`dash__body${state.status === "loading" ? " is-refreshing" : ""}`}>
          <div className="dash-kpis">
            <Kpi
              label="Order revenue"
              value={money(kpis.orders.revenue)}
              hint={`${compact(kpis.orders.count)} orders · avg ${money(kpis.orders.avgOrderValue)}`}
              change={kpis.orders.revenueChangePct}
            />
            <Kpi
              label="Orders"
              value={compact(kpis.orders.count)}
              hint={`${compact(kpis.orders.delivered)} delivered · ${compact(kpis.orders.open)} open`}
              change={kpis.orders.countChangePct}
            />
            <Kpi
              label="Rotejo rides"
              value={compact(kpis.rides.count)}
              hint={`${money(kpis.rides.fare)} fare · ${compact(kpis.rides.live)} live`}
              change={kpis.rides.countChangePct}
            />
            <Kpi
              label="Users"
              value={compact(kpis.users.total)}
              hint={`${compact(kpis.users.newInRange)} new · ${compact(kpis.users.active)} active`}
              change={kpis.users.changePct}
            />
            <Kpi
              label="Shops"
              value={compact(kpis.shops.total)}
              hint={`${compact(kpis.shops.products)} products · ${compact(kpis.shops.newInRange)} new`}
              change={kpis.shops.changePct}
            />
            <Kpi
              label="Reviews"
              value={kpis.reviews.average ? `${kpis.reviews.average}★` : "—"}
              hint={`${compact(kpis.reviews.count)} in range · ${compact(kpis.riders.pending)} riders waiting`}
            />
          </div>

          <div className="dash-grid">
            <Panel title="Orders & revenue" subtitle="Daily volume across the selected range" className="dash-panel--wide">
              <div className="dash-chart dash-chart--lg">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={orderSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#e23d12" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#e23d12" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="ordFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1b7a4a" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#1b7a4a" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#ebe4d8" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} tick={{ fill: "#8a8175", fontSize: 12 }} />
                    <YAxis yAxisId="left" tickLine={false} axisLine={false} width={36} tick={{ fill: "#8a8175", fontSize: 12 }} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tick={{ fill: "#8a8175", fontSize: 12 }}
                      tickFormatter={(v) => compact(v)}
                    />
                    <Tooltip content={<ChartTooltip moneyKeys={["revenue"]} />} />
                    <Area
                      yAxisId="right"
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke="#e23d12"
                      fill="url(#revFill)"
                      strokeWidth={2.4}
                    />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="count"
                      name="Orders"
                      stroke="#1b7a4a"
                      fill="url(#ordFill)"
                      strokeWidth={2.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Users by role" subtitle="Everyone on the platform right now">
              <div className="dash-split">
                <div className="dash-chart dash-chart--sm">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.usersByRole}
                        dataKey="count"
                        nameKey="label"
                        innerRadius="58%"
                        outerRadius="82%"
                        paddingAngle={3}
                        stroke="none"
                      >
                        {data.usersByRole.map((entry, index) => (
                          <Cell key={entry.key} fill={ROLE_COLORS[index % ROLE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="dash-legend">
                  {data.usersByRole.map((row, index) => (
                    <li key={row.key}>
                      <span style={{ background: ROLE_COLORS[index % ROLE_COLORS.length] }} />
                      <em>{row.label}</em>
                      <b>{compact(row.count)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>

            <Panel title="Rotejo rides" subtitle="Trip volume and fare earned">
              <div className="dash-chart dash-chart--md">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={rideSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rideFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3f3a34" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#3f3a34" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#ebe4d8" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: "#8a8175", fontSize: 12 }} />
                    <YAxis tickLine={false} axisLine={false} width={32} tick={{ fill: "#8a8175", fontSize: 12 }} />
                    <Tooltip content={<ChartTooltip moneyKeys={["fare"]} />} />
                    <Area type="monotone" dataKey="count" name="Rides" stroke="#3f3a34" fill="url(#rideFill)" strokeWidth={2.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="dash-mini">
                <span>
                  <em>Completed</em>
                  <b>{compact(kpis.rides.completed)}</b>
                </span>
                <span>
                  <em>Cancelled</em>
                  <b>{compact(kpis.rides.cancelled)}</b>
                </span>
                <span>
                  <em>Online riders</em>
                  <b>{compact(kpis.rides.onlineRiders)}</b>
                </span>
              </div>
            </Panel>

            <Panel title="Order status" subtitle="Where orders sit in this range">
              <div className="dash-chart dash-chart--md">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.ordersByStatus.map((row) => ({ ...row, label: titleCase(row.key) }))}>
                    <CartesianGrid stroke="#ebe4d8" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} angle={-18} textAnchor="end" height={56} tick={{ fill: "#8a8175", fontSize: 11 }} />
                    <YAxis tickLine={false} axisLine={false} width={28} tick={{ fill: "#8a8175", fontSize: 12 }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="count" name="Orders" radius={[8, 8, 4, 4]}>
                      {data.ordersByStatus.map((row) => (
                        <Cell key={row.key} fill={STATUS_COLORS[row.key] || "#8a8175"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="New users" subtitle="Sign-ups day by day">
              <div className="dash-chart dash-chart--md">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={userSeries}>
                    <CartesianGrid stroke="#ebe4d8" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} tick={{ fill: "#8a8175", fontSize: 12 }} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} tick={{ fill: "#8a8175", fontSize: 12 }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="count" name="New users" fill="#c98512" radius={[8, 8, 4, 4]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel
              title="Top shops"
              subtitle="Most orders in this range"
              action={
                <Link to="/shops" className="dash-link">
                  View shops
                </Link>
              }
            >
              <ul className="dash-list">
                {data.topShops.length === 0 && <li className="dash-list__empty">No shop orders yet in this range.</li>}
                {data.topShops.map((shop, index) => (
                  <li key={shop.id}>
                    <span className="dash-list__rank">{index + 1}</span>
                    <span className="dash-list__avatar">
                      {shop.logoUrl ? <img src={mediaUrl(shop.logoUrl)} alt="" /> : shop.name.slice(0, 1)}
                    </span>
                    <div className="dash-list__copy">
                      <strong>{shop.name}</strong>
                      <em>{compact(shop.orders)} orders</em>
                    </div>
                    <b>{money(shop.revenue)}</b>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel
              title="Rotejo riders"
              subtitle="Applications waiting on review"
              action={
                <Link to="/riders" className="dash-link">
                  Review riders
                </Link>
              }
            >
              <div className="dash-rider-grid">
                {[
                  { key: "pending", label: "Waiting review", value: kpis.riders.pending },
                  { key: "approved", label: "Approved", value: kpis.riders.approved },
                  { key: "rejected", label: "Rejected", value: kpis.riders.rejected },
                ].map((item) => (
                  <div key={item.key} className={`dash-rider-card is-${item.key}`}>
                    <em>{item.label}</em>
                    <b>{compact(item.value)}</b>
                  </div>
                ))}
              </div>
              <div className="dash-pay">
                <h3>Payments on orders</h3>
                <ul>
                  {data.ordersByPayment.length === 0 && <li>No payments recorded yet.</li>}
                  {data.ordersByPayment.map((row) => (
                    <li key={row.key}>
                      <span style={{ background: STATUS_COLORS[row.key] || "#8a8175" }} />
                      <em>{titleCase(row.key)}</em>
                      <b>{compact(row.count)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>

            <Panel title="Latest reviews" subtitle="What customers are saying" className="dash-panel--wide">
              <ul className="dash-reviews">
                {data.recentReviews.length === 0 && <li className="dash-list__empty">No reviews yet.</li>}
                {data.recentReviews.map((review) => (
                  <li key={review.id}>
                    <div className="dash-reviews__top">
                      <strong>{review.shop}</strong>
                      <span>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                    </div>
                    <p>{review.comment || "No written comment."}</p>
                    <em>
                      {review.author} ·{" "}
                      {new Date(review.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </em>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </div>
      )}
    </section>
  );
}

function Kpi({ label, value, hint, change }) {
  const up = typeof change === "number" && change > 0;
  const down = typeof change === "number" && change < 0;
  return (
    <article className="dash-kpi">
      <div className="dash-kpi__top">
        <span>{label}</span>
        {typeof change === "number" && (
          <em className={up ? "is-up" : down ? "is-down" : ""}>
            {up ? "+" : ""}
            {change}%
          </em>
        )}
      </div>
      <strong>{value}</strong>
      <p>{hint}</p>
    </article>
  );
}

function Panel({ title, subtitle, action, className = "", children }) {
  return (
    <section className={`dash-panel ${className}`.trim()}>
      <header className="dash-panel__head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div className="dash__body" aria-hidden="true">
      <div className="dash-kpis">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="dash-kpi dash-skel" />
        ))}
      </div>
      <div className="dash-grid">
        <div className="dash-panel dash-panel--wide dash-skel" style={{ minHeight: 320 }} />
        <div className="dash-panel dash-skel" style={{ minHeight: 280 }} />
        <div className="dash-panel dash-skel" style={{ minHeight: 280 }} />
        <div className="dash-panel dash-skel" style={{ minHeight: 280 }} />
      </div>
    </div>
  );
}
