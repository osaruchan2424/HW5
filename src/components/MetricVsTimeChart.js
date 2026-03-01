import { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import './MetricVsTimeChart.css';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const metricKey = payload[0]?.dataKey;
  return (
    <div className="metric-vs-time-tooltip">
      <p className="metric-vs-time-tooltip-label">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ margin: 0, color: p.fill }}>
          {metricKey}: <strong>{Number(p.value).toLocaleString()}</strong>
        </p>
      ))}
    </div>
  );
}

export default function MetricVsTimeChart({ data, metricField, timeField, onDownload }) {
  const [enlarged, setEnlarged] = useState(false);

  if (!data?.length) return null;

  const dataKey = metricField || Object.keys(data[0]).find((k) => k !== 'time' && k !== 'label');

  return (
    <>
      <div className="metric-vs-time-wrap">
        <p className="metric-vs-time-label">
          {metricField || 'Metric'} vs time
        </p>
        <div className="metric-vs-time-chart" role="button" tabIndex={0} onClick={() => setEnlarged(true)} onKeyDown={(e) => e.key === 'Enter' && setEnlarged(true)}>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart
              data={data}
              margin={{ top: 8, right: 16, left: 0, bottom: 24 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={55}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Line
                type="monotone"
                dataKey={dataKey}
                stroke="#818cf8"
                strokeWidth={2}
                dot={{ fill: '#818cf8', r: 3 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="metric-vs-time-actions">
          <button type="button" className="metric-vs-time-btn" onClick={() => setEnlarged(true)}>
            Enlarge
          </button>
          {onDownload && (
            <button type="button" className="metric-vs-time-btn" onClick={onDownload}>
              Download
            </button>
          )}
        </div>
      </div>

      {enlarged && (
        <div className="metric-vs-time-modal" onClick={() => setEnlarged(false)} role="dialog" aria-modal="true">
          <div className="metric-vs-time-modal-inner" onClick={(e) => e.stopPropagation()}>
            <div className="metric-vs-time-modal-header">
              <span>{metricField || 'Metric'} vs time</span>
              <button type="button" className="metric-vs-time-close" onClick={() => setEnlarged(false)} aria-label="Close">×</button>
            </div>
            <div className="metric-vs-time-modal-chart">
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={data} margin={{ top: 16, right: 24, left: 8, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'rgba(255,255,255,0.7)', fontSize: 12 }} axisLine={{ stroke: 'rgba(255,255,255,0.12)' }} tickLine={false} />
                  <YAxis tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 12 }} axisLine={false} tickLine={false} width={60} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                  <Line type="monotone" dataKey={dataKey} stroke="#818cf8" strokeWidth={2} dot={{ fill: '#818cf8', r: 4 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="metric-vs-time-modal-actions">
              {onDownload && (
                <button type="button" className="metric-vs-time-btn" onClick={onDownload}>
                  Download chart data
                </button>
              )}
              <button type="button" className="metric-vs-time-btn" onClick={() => setEnlarged(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
