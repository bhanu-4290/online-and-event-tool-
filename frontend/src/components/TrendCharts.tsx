import React from 'react';
import { CameraTrendPoint, EventDayTrend } from '../types';

export const EventTrendChart: React.FC<{ days: EventDayTrend[] }> = ({ days }) => {
  const ordered = [...days].reverse();
  if (ordered.length === 0) {
    return <div className="panel-subtitle">No historical event trend data available.</div>;
  }

  const maxTotal = Math.max(1, ...ordered.map((d) => d.totalEvents));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--text-secondary)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span className="dot" style={{ background: '#38bdf8' }} /> ITMS Events
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span className="dot" style={{ background: '#a78bfa' }} /> IVMS Events
        </span>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${ordered.length}, minmax(26px, 1fr))`,
          gap: 6,
          alignItems: 'end',
          height: 180,
          paddingTop: 12,
        }}
      >
        {ordered.map((d) => {
          const itmsH = Math.round((d.itmsTotal / maxTotal) * 140);
          const ivmsH = Math.round((d.ivmsTotal / maxTotal) * 140);
          return (
            <div
              key={d.date}
              title={`${d.relativeLabel} (${d.date})\nTotal: ${d.totalEvents.toLocaleString()}\nITMS: ${d.itmsTotal.toLocaleString()}\nIVMS: ${d.ivmsTotal.toLocaleString()}`}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}
            >
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                {d.totalEvents >= 1000 ? `${(d.totalEvents / 1000).toFixed(1)}k` : d.totalEvents}
              </span>
              <div style={{ width: '100%', maxWidth: 28, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                <div style={{ height: Math.max(ivmsH, d.ivmsTotal > 0 ? 2 : 0), background: '#a78bfa', borderRadius: '4px 4px 0 0' }} />
                <div style={{ height: Math.max(itmsH, d.itmsTotal > 0 ? 2 : 0), background: '#38bdf8', borderRadius: d.ivmsTotal > 0 ? '0 0 4px 4px' : '4px' }} />
              </div>
              <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{d.date.slice(5)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CameraAvailabilityChart: React.FC<{ points: CameraTrendPoint[] }> = ({ points }) => {
  if (points.length === 0) {
    return <div className="panel-subtitle">No historical camera availability data available.</div>;
  }

  const width = 620;
  const height = 180;
  const padX = 36;
  const padY = 20;
  const minVal = Math.max(0, Math.min(90, ...points.map((p) => p.recordingPercentage)) - 2);
  const maxVal = 100;
  const span = Math.max(1, maxVal - minVal);

  const coords = points.map((p, i) => {
    const x = padX + (points.length === 1 ? (width - padX * 2) / 2 : (i / (points.length - 1)) * (width - padX * 2));
    const y = padY + (1 - (p.recordingPercentage - minVal) / span) * (height - padY * 2);
    return { x, y, ...p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const targetY = padY + (1 - (98 - minVal) / span) * (height - padY * 2);

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: 380, height: 180 }}>
        <line x1={padX} y1={targetY} x2={width - padX} y2={targetY} stroke="#10b981" strokeDasharray="4 4" strokeWidth="1" opacity="0.6" />
        <text x={width - padX + 4} y={targetY + 4} fill="#10b981" fontSize="10">98%</text>
        <path d={linePath} fill="none" stroke="#10b981" strokeWidth="2.5" />
        {coords.map((c) => (
          <g key={c.date}>
            <circle cx={c.x} cy={c.y} r="3.5" fill="#10b981" />
            <title>{`${c.date}: ${c.recordingPercentage}%`}</title>
          </g>
        ))}
        <text x={padX} y={height - 4} fill="#94a3b8" fontSize="10">{points[0]?.date}</text>
        <text x={width - padX - 60} y={height - 4} fill="#94a3b8" fontSize="10">{points[points.length - 1]?.date}</text>
      </svg>
    </div>
  );
};
