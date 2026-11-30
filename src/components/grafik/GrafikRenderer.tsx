import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartDatasetPayload } from '@/src/config/chartRegistry';

interface GrafikRendererProps {
  payload: ChartDatasetPayload;
  hiddenKeys: Record<string, boolean>;
  onToggleSeries: (key: string) => void;
}

function heatCellColor(r: number): { bg: string; text: string } {
  const abs = Math.min(1, Math.abs(r));
  if (r >= 0) {
    return {
      bg: `rgba(0, 87, 184, ${(0.1 + abs * 0.72).toFixed(2)})`,
      text: abs > 0.45 ? '#FFFFFF' : '#12304A',
    };
  }
  return {
    bg: `rgba(220, 38, 38, ${(0.1 + abs * 0.68).toFixed(2)})`,
    text: abs > 0.45 ? '#FFFFFF' : '#12304A',
  };
}

export function GrafikRenderer({
  payload,
  hiddenKeys,
  onToggleSeries,
}: GrafikRendererProps) {
  const visibleSeries = payload.series.filter((s) => !hiddenKeys[s.key]);

  return (
    <div className="space-y-4">
      <div className="w-full">
        {payload.kind === 'bar' && (
          <div className="h-[360px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={payload.rows}
                margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey={payload.xKey}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <YAxis
                  domain={payload.yDomain ?? [0, 'auto']}
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                {visibleSeries.map((s) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label}
                    fill={s.color}
                    stackId={payload.stacked ? 'stack' : undefined}
                    radius={payload.stacked ? [0, 0, 0, 0] : [6, 6, 0, 0]}
                  >
                    {payload.rows.some((r) => typeof r.color === 'string') &&
                      payload.rows.map((entry, idx) => (
                        <Cell
                          key={`cell-${idx}`}
                          fill={
                            typeof entry.color === 'string'
                              ? entry.color
                              : s.color
                          }
                        />
                      ))}
                  </Bar>
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {payload.kind === 'line' && (
          <div className="h-[360px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={payload.rows}
                margin={{ top: 14, right: 20, left: 4, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey={payload.xKey}
                  tick={{ fontSize: 10, fill: '#64748B' }}
                />
                <YAxis
                  domain={payload.yDomain ?? ['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                {payload.referenceLines?.map((ref) => (
                  <ReferenceLine
                    key={ref.label}
                    y={ref.y}
                    stroke={ref.color}
                    strokeDasharray="5 4"
                    strokeWidth={1.8}
                    label={{
                      value: ref.label,
                      position: 'insideTopRight',
                      fill: ref.color,
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                ))}
                {visibleSeries.map((s) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={s.color}
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    activeDot={{ r: 5 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {payload.kind === 'area' && (
          <div className="h-[360px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={payload.rows}
                margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey={payload.xKey}
                  tick={{ fontSize: 10, fill: '#64748B' }}
                />
                <YAxis
                  domain={payload.yDomain ?? ['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                {visibleSeries.map((s) => (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={s.color}
                    fill={s.color}
                    fillOpacity={0.16}
                    strokeWidth={2.5}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {payload.kind === 'donut' && (
          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={payload.rows.filter(
                    (r) => !hiddenKeys[String(r[payload.xKey])]
                  )}
                  dataKey="jumlah"
                  nameKey={payload.xKey}
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={116}
                  paddingAngle={3}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {payload.rows
                    .filter((r) => !hiddenKeys[String(r[payload.xKey])])
                    .map((entry, idx) => (
                      <Cell
                        key={`pie-${idx}`}
                        fill={
                          typeof entry.color === 'string'
                            ? entry.color
                            : '#0057B8'
                        }
                      />
                    ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        {payload.kind === 'radar' && (
          <div className="h-[370px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="74%" data={payload.rows}>
                <PolarGrid stroke="#CBD5E1" />
                <PolarAngleAxis
                  dataKey={payload.xKey}
                  tick={{ fontSize: 12, fill: '#12304A', fontWeight: 600 }}
                />
                <PolarRadiusAxis
                  angle={30}
                  tick={{ fontSize: 10, fill: '#64748B' }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                {visibleSeries.map((s) => (
                  <Radar
                    key={s.key}
                    name={s.label}
                    dataKey={s.key}
                    stroke={s.color}
                    fill={s.color}
                    fillOpacity={0.22}
                    strokeWidth={2}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        )}

        {payload.kind === 'scatter' && payload.scatterGroups && (
          <div className="h-[360px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart
                margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name={payload.xUnit ?? 'X'}
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name={payload.yUnit ?? 'Y'}
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                {payload.scatterGroups
                  .filter((g) => !hiddenKeys[g.name])
                  .map((g) => (
                    <Scatter
                      key={g.name}
                      name={g.name}
                      data={g.points}
                      fill={g.color}
                    />
                  ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        )}

        {payload.kind === 'boxplot' && payload.boxplotItems && (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 760 330"
              className="w-full min-w-[540px] h-[330px]"
              role="img"
              aria-label="Boxplot Sebaran Variabel RASON"
            >
              <rect x="0" y="0" width="760" height="330" fill="#FFFFFF" />
              {payload.boxplotItems.map((item, idx) => {
                const y = 32 + idx * 58;
                const plotX = 185;
                const plotW = 470;
                const span = item.max - item.min || 1;
                const toX = (val: number) =>
                  plotX + ((val - item.min) / span) * plotW;
                const xMin = toX(item.min);
                const xQ1 = toX(item.q1);
                const xMed = toX(item.median);
                const xMean = toX(item.mean);
                const xQ3 = toX(item.q3);
                const xMax = toX(item.max);

                return (
                  <g key={item.key}>
                    <text
                      x="12"
                      y={y + 4}
                      fontSize="12"
                      fontWeight="700"
                      fill="#12304A"
                    >
                      {item.label} ({item.satuan})
                    </text>
                    <text
                      x="12"
                      y={y + 20}
                      fontSize="10"
                      fill="#64748B"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      Min {item.min} · Med {item.median} · Max {item.max}
                    </text>
                    <line
                      x1={xMin}
                      y1={y + 6}
                      x2={xMax}
                      y2={y + 6}
                      stroke="#94A3B8"
                      strokeWidth="2"
                    />
                    <line
                      x1={xMin}
                      y1={y - 3}
                      x2={xMin}
                      y2={y + 15}
                      stroke="#64748B"
                      strokeWidth="2"
                    />
                    <line
                      x1={xMax}
                      y1={y - 3}
                      x2={xMax}
                      y2={y + 15}
                      stroke="#64748B"
                      strokeWidth="2"
                    />
                    <rect
                      x={xQ1}
                      y={y - 7}
                      width={Math.max(8, xQ3 - xQ1)}
                      height={26}
                      rx="5"
                      fill="rgba(0, 87, 184, 0.18)"
                      stroke="#0057B8"
                      strokeWidth="2"
                    />
                    <line
                      x1={xMed}
                      y1={y - 9}
                      x2={xMed}
                      y2={y + 21}
                      stroke="#12304A"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx={xMean}
                      cy={y + 6}
                      r="4.5"
                      fill="#F59E0B"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <text
                      x="672"
                      y={y + 10}
                      fontSize="10.5"
                      fill="#0057B8"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      Q1:{item.q1} | Q3:{item.q3}
                    </text>
                  </g>
                );
              })}
              <g transform="translate(185, 314)">
                <rect x="0" y="-10" width="16" height="10" rx="2" fill="rgba(0,87,184,0.18)" stroke="#0057B8" strokeWidth="1.5" />
                <text x="22" y="-1" fontSize="11" fill="#64748B">Kotak IQR (Q1–Q3)</text>
                <line x1="150" y1="-11" x2="150" y2="1" stroke="#12304A" strokeWidth="2.5" />
                <text x="158" y="-1" fontSize="11" fill="#64748B">Median</text>
                <circle cx="222" cy="-5" r="4" fill="#F59E0B" />
                <text x="232" y="-1" fontSize="11" fill="#64748B">Mean</text>
              </g>
            </svg>
          </div>
        )}

        {payload.kind === 'heatmap' &&
          payload.heatmapVariables &&
          payload.heatmapRows && (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 720 340"
                className="w-full min-w-[520px] h-[340px]"
                role="img"
                aria-label="Correlation Matrix Heatmap RASON"
              >
                <rect x="0" y="0" width="720" height="340" fill="#FFFFFF" />
                {payload.heatmapVariables.map((colName, cIdx) => {
                  const x = 180 + cIdx * 104 + 52;
                  return (
                    <text
                      key={colName}
                      x={x}
                      y={24}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="#12304A"
                    >
                      {colName.split(' ')[0]}
                    </text>
                  );
                })}
                {payload.heatmapRows.map((row, rIdx) => {
                  const y = 38 + rIdx * 54;
                  return (
                    <g key={row.label}>
                      <text
                        x="12"
                        y={y + 30}
                        fontSize="11.5"
                        fontWeight="700"
                        fill="#12304A"
                      >
                        {row.label}
                      </text>
                      {row.values.map((cell, cIdx) => {
                        const x = 180 + cIdx * 104;
                        const style = heatCellColor(cell.r);
                        return (
                          <g key={cell.col}>
                            <rect
                              x={x + 2}
                              y={y + 2}
                              width={98}
                              height={48}
                              rx="8"
                              fill={style.bg}
                              stroke="#E2E8F0"
                            />
                            <text
                              x={x + 51}
                              y={y + 31}
                              textAnchor="middle"
                              fontSize="12.5"
                              fontWeight="700"
                              fontFamily="JetBrains Mono, monospace"
                              fill={style.text}
                            >
                              {cell.r.toFixed(2)}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
                <text x="180" y="326" fontSize="11" fill="#64748B">
                  Skala Korelasi Pearson r: Merah (-1.0 negatif) hingga Biru (+1.0 positif)
                </text>
              </svg>
            </div>
          )}
      </div>

      {payload.series.length > 0 &&
        payload.kind !== 'boxplot' &&
        payload.kind !== 'heatmap' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-[#E2E8F0]">
            {payload.series.map((s) => {
              const hidden = Boolean(hiddenKeys[s.key]);
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => onToggleSeries(s.key)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    hidden
                      ? 'border-[#E2E8F0] bg-[#F5F7FA] text-[#94A3B8] line-through'
                      : 'border-[#E2E8F0] bg-white text-[#12304A] hover:bg-[#EAF4FF]/60'
                  }`}
                  title="Klik untuk menyembunyikan/menampilkan seri"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: hidden ? '#CBD5E1' : s.color,
                    }}
                  />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        )}
    </div>
  );
}
