import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Camera,
  CheckCircle2,
  RefreshCw,
  Search,
  Server,
  Shield,
  TrendingUp,
} from 'lucide-react';
import {
  fetchAnalytics,
  fetchDistrictCameras,
  fetchDistricts,
  fetchOverview,
  triggerCameraPoll,
} from './api';
import { CameraAvailabilityChart, EventTrendChart } from './components/TrendCharts';
import { AnalyticsTrendsData, DistrictCameraItem, DistrictUnifiedRow, OverviewData, ServiceStatus } from './types';

type TabKey = 'overview' | 'trends' | 'analytics';

function statusDotClass(status?: ServiceStatus) {
  if (status === 'ONLINE') return 'dot dot-online';
  if (status === 'DEGRADED' || status === 'AUTH_REQUIRED') return 'dot dot-degraded';
  return 'dot dot-offline';
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('overview');
  const [analyticsView, setAnalyticsView] = useState<'summary' | 'daily'>('summary');
  const [days, setDays] = useState(14);
  const [refreshMs, setRefreshMs] = useState(15000);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [pollingCameras, setPollingCameras] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [districts, setDistricts] = useState<DistrictUnifiedRow[]>([]);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsTrendsData | null>(null);

  // District Camera Bifurcation Modal
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictUnifiedRow | null>(null);
  const [districtCams, setDistrictCams] = useState<DistrictCameraItem[]>([]);
  const [loadingCams, setLoadingCams] = useState(false);
  const [camSearch, setCamSearch] = useState('');
  const [camTypeFilter, setCamTypeFilter] = useState<'ALL' | 'VMS' | 'TMS'>('ALL');
  const [camStatusFilter, setCamStatusFilter] = useState<'ALL' | 'Online' | 'Offline' | 'Unknown'>('ALL');

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [ov, dist, an] = await Promise.all([
        fetchOverview(false),
        fetchDistricts(false),
        fetchAnalytics(days, false),
      ]);
      setOverview(ov);
      setDistricts(dist.districts);
      setAnalyticsData(an);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach SCC Backend (:1000)');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    setLoading(true);
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (refreshMs <= 0) return;
    const id = setInterval(() => {
      loadAll();
      if (selectedDistrict) {
        fetchDistrictCameras(selectedDistrict.key, false)
          .then((res) => setDistrictCams(res.cameras || []))
          .catch(() => {});
      }
    }, refreshMs);
    return () => clearInterval(id);
  }, [loadAll, refreshMs, selectedDistrict]);

  const filteredDistricts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return districts;
    return districts.filter(
      (d) =>
        d.districtName.toLowerCase().includes(q) ||
        (d.shortCode && d.shortCode.toLowerCase().includes(q)) ||
        (d.zone && d.zone.toLowerCase().includes(q))
    );
  }, [districts, searchQuery]);

  async function handlePollCameras() {
    setPollingCameras(true);
    try {
      await triggerCameraPoll();
      await loadAll();
    } finally {
      setPollingCameras(false);
    }
  }

  async function openDistrictBifurcation(row: DistrictUnifiedRow) {
    setSelectedDistrict(row);
    setCamSearch('');
    setCamTypeFilter('ALL');
    setCamStatusFilter('ALL');
    setLoadingCams(true);
    try {
      const res = await fetchDistrictCameras(row.key, false);
      setDistrictCams(res.cameras || []);
    } catch {
      setDistrictCams([]);
    } finally {
      setLoadingCams(false);
    }
  }

  const filteredDistrictCams = useMemo(() => {
    const q = camSearch.trim().toLowerCase();
    return districtCams.filter((c) => {
      if (camTypeFilter !== 'ALL' && c.type !== camTypeFilter) return false;
      if (camStatusFilter !== 'ALL' && c.status !== camStatusFilter) return false;
      if (q) {
        const nameMatch = c.name.toLowerCase().includes(q);
        const chMatch = String(c.channelId).toLowerCase().includes(q);
        if (!nameMatch && !chMatch) return false;
      }
      return true;
    });
  }, [districtCams, camSearch, camTypeFilter, camStatusFilter]);

  const cam = overview?.cameras;
  const evt = overview?.events;
  const evtHealth = overview?.sources.events;
  const camHealth = overview?.sources.cameras;

  return (
    <div className="app-shell">
      {/* Top Command Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Shield size={20} />
          </div>
          <div>
            <div className="brand-title">SURVEILLANCE COMMAND CENTER</div>
            <div className="brand-sub">
              Direct 13-District Camera &amp; Event Telemetry
              {overview?.timestamp ? ` · Synced ${new Date(overview.timestamp).toLocaleTimeString()}` : ''}
            </div>
          </div>
        </div>

        <div className="topbar-controls">
          <div className="source-pill" title={evtHealth?.error || evtHealth?.url}>
            <span className={statusDotClass(evtHealth?.status)} />
            <span>STOMP Gateways</span>
            <span style={{ color: 'var(--text-secondary)' }}>
              {evt ? `${evt.activeGateways}/${evt.totalGateways}` : evtHealth?.status || '...'}
            </span>
          </div>

          <div className="source-pill" title={camHealth?.error || camHealth?.url}>
            <span className={statusDotClass(camHealth?.status)} />
            <span>VMS Poller</span>
            <span style={{ color: 'var(--text-secondary)' }}>
              {camHealth?.url || camHealth?.status || '...'}
            </span>
          </div>

          <select
            className="select-input"
            value={refreshMs}
            onChange={(e) => setRefreshMs(Number(e.target.value))}
            aria-label="Auto refresh interval"
          >
            <option value={15000}>Auto: 15s</option>
            <option value={30000}>Auto: 30s</option>
            <option value={60000}>Auto: 1 min</option>
            <option value={0}>Manual</option>
          </select>

          <button className="btn" onClick={handlePollCameras} disabled={pollingCameras}>
            <Camera size={14} />
            {pollingCameras ? 'Polling...' : 'Poll Cameras'}
          </button>

          <button className="btn btn-primary" onClick={loadAll} disabled={loading}>
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </header>

      <main className="main-content">
        {error && (
          <div className="banner banner-warn">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={16} />
              {error}
            </span>
          </div>
        )}

        {/* Primary KPI Strip */}
        <section className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-header">
              <span>Total Cameras</span>
              <Camera size={16} color="#38bdf8" />
            </div>
            <div className="kpi-value">{cam ? cam.totalCameras.toLocaleString() : '—'}</div>
            <div className="kpi-sub">
              <span>VMS: {cam ? cam.vmsTotalCameras.toLocaleString() : '—'}</span>
              <span>·</span>
              <span>TMS: {cam ? cam.tmsTotalCameras.toLocaleString() : '—'}</span>
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-header">
              <span>Online / Offline Cameras</span>
              <CheckCircle2 size={16} color="#10b981" />
            </div>
            <div className="kpi-value" style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <span style={{ color: 'var(--green)' }}>{cam ? cam.onlineCameras.toLocaleString() : '—'}</span>
              <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>/</span>
              <span style={{ color: 'var(--red)', fontSize: 22 }}>{cam ? cam.offlineCameras.toLocaleString() : '—'}</span>
            </div>
            <div className="kpi-sub">
              {cam && cam.unknownCameras > 0 ? (
                <span className="badge badge-amber">{cam.unknownCameras} Unknown / Other</span>
              ) : (
                <span>Live channel status</span>
              )}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-header">
              <span>Camera Availability</span>
              <Activity size={16} color="#10b981" />
            </div>
            <div className="kpi-value" style={{ color: 'var(--green)' }}>
              {cam ? `${cam.availabilityPct.toFixed(2)}%` : '—'}
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.min(100, cam?.availabilityPct || 0)}%`,
                  background: (cam?.availabilityPct || 0) >= 96 ? 'var(--green)' : 'var(--amber)',
                }}
              />
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-header">
              <span>Today&apos;s Events (Timestamp)</span>
              <BarChart3 size={16} color="#38bdf8" />
            </div>
            <div className="kpi-value">{evt ? evt.todayTotal.toLocaleString() : '—'}</div>
            <div className="kpi-sub">
              <span className="badge badge-blue">ITMS {evt ? evt.todayItmsTotal.toLocaleString() : '—'}</span>
              <span className="badge badge-purple">IVMS {evt ? evt.todayIvmsTotal.toLocaleString() : '—'}</span>
            </div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <nav className="tabs-bar">
          <button className={`tab-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
            <Server size={15} /> District Command Table
          </button>
          <button className={`tab-btn ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
            <BarChart3 size={15} /> Analytics-Wise Events
          </button>
          <button className={`tab-btn ${tab === 'trends' ? 'active' : ''}`} onClick={() => setTab('trends')}>
            <TrendingUp size={15} /> Historical Trends
          </button>
        </nav>

        {/* Tab 1: District Command Table */}
        {tab === 'overview' && (
          <section className="panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">District-Wise Camera Status &amp; Event Telemetry</div>
                <div className="panel-subtitle">
                  Direct 13-district VMS camera availability alongside today&apos;s timestamped events · Click any district to inspect camera bifurcation
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Search size={14} color="var(--text-secondary)" />
                <input
                  className="text-input"
                  placeholder="Filter district or code..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>District</th>
                    <th>Total Cams</th>
                    <th>Online</th>
                    <th>Offline</th>
                    <th>Unknown</th>
                    <th>Availability</th>
                    <th>Today&apos;s Events</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDistricts.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 28 }}>
                        {loading ? 'Loading district telemetry...' : 'No district data available.'}
                      </td>
                    </tr>
                  ) : (
                    filteredDistricts.map((row) => (
                      <tr
                        key={row.key}
                        onClick={() => openDistrictBifurcation(row)}
                        style={{ cursor: 'pointer' }}
                        title="Click to view camera bifurcation (Type, Status, Channel ID)"
                      >
                        <td>
                          <strong>{row.districtName}</strong>
                          {row.shortCode && (
                            <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-muted)' }}>
                              {row.shortCode}
                            </span>
                          )}
                        </td>
                        <td>{row.cameras ? row.cameras.total.toLocaleString() : '—'}</td>
                        <td style={{ color: 'var(--green)', fontWeight: 600 }}>
                          {row.cameras ? row.cameras.online.toLocaleString() : '—'}
                        </td>
                        <td style={{ color: row.cameras && row.cameras.offline > 0 ? 'var(--red)' : 'var(--text-secondary)' }}>
                          {row.cameras ? row.cameras.offline.toLocaleString() : '—'}
                        </td>
                        <td style={{ color: row.cameras && row.cameras.unknown > 0 ? 'var(--amber)' : 'var(--text-muted)' }}>
                          {row.cameras ? row.cameras.unknown.toLocaleString() : '—'}
                        </td>
                        <td>
                          {row.cameras ? (
                            <span className={`badge ${row.cameras.availabilityPct >= 96 ? 'badge-green' : 'badge-amber'}`}>
                              {row.cameras.availabilityPct.toFixed(1)}%
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td style={{ fontWeight: 600 }}>
                          {row.events ? row.events.todayCount.toLocaleString() : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 2: Analytics-Wise Breakdown & Daily Count */}
        {tab === 'analytics' && (
          <section className="panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">
                  {analyticsView === 'daily' ? 'Daily Event Count (By Date)' : 'Analytics-Wise Event Breakdown'}
                </div>
                <div className="panel-subtitle">
                  {analyticsView === 'daily'
                    ? `Day-by-day event totals grouped by event timestamp over the last ${days} days`
                    : `Dynamically classified from live STOMP ITMS/IVMS events (Today vs ${days}-Day Cumulative)`}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  className={`btn ${analyticsView === 'summary' ? 'btn-primary' : ''}`}
                  onClick={() => setAnalyticsView('summary')}
                >
                  Analytics Summary
                </button>
                <button
                  className={`btn ${analyticsView === 'daily' ? 'btn-primary' : ''}`}
                  onClick={() => setAnalyticsView('daily')}
                >
                  Daily Count
                </button>
                <select className="select-input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                  <option value={7}>Last 7 Days</option>
                  <option value={14}>Last 14 Days</option>
                  <option value={30}>Last 30 Days</option>
                  <option value={60}>Last 60 Days</option>
                </select>
              </div>
            </div>

            {analyticsView === 'daily' ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Day</th>
                      <th>Total Events</th>
                      <th>ITMS</th>
                      <th>IVMS</th>
                      {(analyticsData?.analytics || []).map((a) => (
                        <th key={a.key}>{a.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {!analyticsData?.eventTrends?.length ? (
                      <tr>
                        <td colSpan={5 + (analyticsData?.analytics?.length || 0)} style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)' }}>
                          No daily event counts recorded yet.
                        </td>
                      </tr>
                    ) : (
                      analyticsData.eventTrends.map((d) => (
                        <tr key={d.date}>
                          <td>
                            <strong>{d.date}</strong>
                            {d.relativeLabel === 'Today' || d.relativeLabel === 'Yesterday' ? (
                              <span className="badge badge-blue" style={{ marginLeft: 8 }}>{d.relativeLabel}</span>
                            ) : null}
                          </td>
                          <td style={{ color: 'var(--text-secondary)' }}>{d.dayName}</td>
                          <td style={{ fontWeight: 700 }}>{d.totalEvents.toLocaleString()}</td>
                          <td style={{ color: 'var(--accent)' }}>{d.itmsTotal.toLocaleString()}</td>
                          <td style={{ color: 'var(--purple)' }}>{d.ivmsTotal.toLocaleString()}</td>
                          {(analyticsData?.analytics || []).map((a) => (
                            <td key={a.key} style={{ color: 'var(--text-secondary)' }}>
                              {(d.breakdown?.[a.key] || 0).toLocaleString()}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : !analyticsData?.analytics?.length ? (
              <div className="panel-subtitle" style={{ padding: 20 }}>
                No analytics events recorded yet. Wait for live STOMP events or enable Demo Mode.
              </div>
            ) : (
              <div className="analytics-grid">
                {analyticsData.analytics.map((item) => (
                  <div className="analytics-card" key={item.key}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>{item.label}</span>
                      <span
                        className={`badge ${
                          item.category === 'ITMS'
                            ? 'badge-blue'
                            : item.category === 'IVMS'
                            ? 'badge-purple'
                            : 'badge-amber'
                        }`}
                      >
                        {item.category}
                      </span>
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 700 }}>{item.todayCount.toLocaleString()}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      Today · {days}d Total: {item.periodTotal.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Historical Trends */}
        {tab === 'trends' && (
          <section className="grid-2">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <div className="panel-title">Historical Event Trends ({days} Days)</div>
                  <div className="panel-subtitle">Daily ITMS &amp; IVMS event volume by event timestamp</div>
                </div>
                <select className="select-input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                  <option value={7}>7 Days</option>
                  <option value={14}>14 Days</option>
                  <option value={30}>30 Days</option>
                </select>
              </div>
              <EventTrendChart days={analyticsData?.eventTrends || []} />
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <div className="panel-title">Historical Camera Availability</div>
                  <div className="panel-subtitle">Daily availability % snapshots (98% target line)</div>
                </div>
              </div>
              <CameraAvailabilityChart points={analyticsData?.cameraTrends || []} />
            </div>
          </section>
        )}
      </main>

      {/* District Camera Bifurcation Modal */}
      {selectedDistrict && (
        <div className="modal-backdrop" onClick={() => setSelectedDistrict(null)}>
          <div
            className="modal"
            style={{ maxWidth: 880, maxHeight: '85vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 700 }}>
                  {selectedDistrict.districtName} ({selectedDistrict.shortCode}) — Camera Bifurcation
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  VMS: {districtCams.filter((c) => c.type === 'VMS').length.toLocaleString()} · TMS:{' '}
                  {districtCams.filter((c) => c.type === 'TMS').length.toLocaleString()} · Online:{' '}
                  {districtCams.filter((c) => c.status === 'Online').length.toLocaleString()} · Offline:{' '}
                  {districtCams.filter((c) => c.status === 'Offline').length.toLocaleString()}
                </div>
              </div>
              <button className="btn" onClick={() => setSelectedDistrict(null)}>
                Close
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                className="text-input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Search camera name or channel ID..."
                value={camSearch}
                onChange={(e) => setCamSearch(e.target.value)}
              />
              <select
                className="select-input"
                value={camTypeFilter}
                onChange={(e) => setCamTypeFilter(e.target.value as 'ALL' | 'VMS' | 'TMS')}
              >
                <option value="ALL">All Types (VMS &amp; TMS)</option>
                <option value="VMS">VMS Only</option>
                <option value="TMS">TMS Only</option>
              </select>
              <select
                className="select-input"
                value={camStatusFilter}
                onChange={(e) => setCamStatusFilter(e.target.value as 'ALL' | 'Online' | 'Offline' | 'Unknown')}
              >
                <option value="ALL">All Statuses</option>
                <option value="Online">Online</option>
                <option value="Offline">Offline</option>
                <option value="Unknown">Unknown</option>
              </select>
            </div>

            <div className="table-wrap" style={{ overflowY: 'auto', flex: 1, border: '1px solid var(--border)', borderRadius: 8 }}>
              <table>
                <thead>
                  <tr>
                    <th>Camera Name</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Channel ID</th>
                    <th>Server</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingCams ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)' }}>
                        Loading cameras...
                      </td>
                    </tr>
                  ) : filteredDistrictCams.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)' }}>
                        No cameras match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredDistrictCams.slice(0, 500).map((c, idx) => (
                      <tr key={`${c.serverName}-${c.channelId}-${idx}`}>
                        <td>{c.name}</td>
                        <td>
                          <span className={`badge ${c.type === 'VMS' ? 'badge-blue' : 'badge-purple'}`}>
                            {c.type}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              c.status === 'Online'
                                ? 'badge-green'
                                : c.status === 'Offline'
                                ? 'badge-red'
                                : 'badge-amber'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td style={{ fontFamily: 'monospace' }}>{c.channelId}</td>
                        <td style={{ color: 'var(--text-secondary)' }}>{c.serverName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {filteredDistrictCams.length > 500 && (
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Showing first 500 of {filteredDistrictCams.length.toLocaleString()} matching cameras — use search or filters to narrow down.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
