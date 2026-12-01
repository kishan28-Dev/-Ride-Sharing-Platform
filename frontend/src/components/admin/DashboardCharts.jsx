/**
 * Admin dashboard charts (Recharts). Each chart shows ONE measure, so it uses
 * ONE colour (the brand teal) - the title says what it is, no legend needed.
 *   RidesPerDayChart - vertical bars, last 14 days
 *   CountBarChart    - horizontal bars for a { KEY: count } object (plans, incident types, statuses)
 * Every chart has a hover tooltip and a hidden table for screen readers.
 */
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LabelList } from 'recharts';
import { dayjs, humanize } from '../../utils/format';

const BAR = '#0f766e'; // brand-700
const GRID = '#e2e8f0'; // slate-200
const AXIS = { tickLine: false, axisLine: false, fontSize: 12, stroke: '#64748b' };
const TOOLTIP = { cursor: { fill: '#f0fdfa' }, contentStyle: { borderRadius: 8, borderColor: GRID, fontSize: 13 } };

function SrTable({ caption, rows }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row">{r.label}</th>
            <td>{r.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const NoData = ({ text }) => <p className="flex h-56 items-center justify-center text-sm text-slate-500">{text}</p>;

export function RidesPerDayChart({ days }) {
  const data = days.map((d) => ({ ...d, label: dayjs(d.date).format('D MMM') }));
  if (!data.some((d) => d.rides > 0)) return <NoData text="No rides in the last 14 days." />;
  return (
    <>
      <div className="h-64" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
            <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={12} />
            <YAxis {...AXIS} allowDecimals={false} width={40} />
            <Tooltip {...TOOLTIP} formatter={(v) => [v, 'Rides']} labelFormatter={(_, p) => (p?.[0] ? dayjs(p[0].payload.date).format('ddd, D MMM YYYY') : '')} />
            <Bar dataKey="rides" fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="Rides per day, last 14 days" rows={data.map((d) => ({ label: d.label, value: d.rides }))} />
    </>
  );
}

/** counts = { BASIC: 3, STANDARD: 5 } ; order = optional fixed key order ; labels = optional key -> text */
export function CountBarChart({ counts = {}, order, labels = {}, valueName = 'Count', emptyText = 'Nothing yet.' }) {
  // A fixed order keeps the bars in the same place every time (zero bars included)
  const keys = order || Object.keys(counts);
  const data = keys.map((key) => ({ key, label: labels[key] || humanize(key), value: counts[key] || 0 }));
  if (!data.some((d) => d.value > 0)) return <NoData text={emptyText} />;
  const height = Math.max(160, data.length * 36 + 24);
  return (
    <>
      <div style={{ height }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, left: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={GRID} />
            <XAxis type="number" {...AXIS} allowDecimals={false} hide />
            <YAxis type="category" dataKey="label" {...AXIS} width={120} />
            <Tooltip {...TOOLTIP} formatter={(v) => [v, valueName]} />
            <Bar dataKey="value" fill={BAR} radius={[0, 4, 4, 0]} maxBarSize={22}>
              <LabelList dataKey="value" position="right" fontSize={12} fill="#334155" />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption={valueName} rows={data.map((d) => ({ label: d.label, value: d.value }))} />
    </>
  );
}
