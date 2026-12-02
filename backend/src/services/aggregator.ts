import {
  AnalyticsMetric,
  CameraSummary,
  CameraTrendPoint,
  DistrictUnifiedRow,
  EventDayTrend,
  EventSummary,
  SourceHealth,
} from '../types';
import { dailyStatsStore } from './dailyStatsStore';
import { directCameraPoller } from './directCameraPoller';
import { directEventsEngine } from './directEventsEngine';

const ANALYTICS_METADATA: Record<string, { label: string; category: 'ITMS' | 'IVMS' | 'OTHER' }> = {
  licencePlateRecognition: { label: 'ANPR / LPR', category: 'ITMS' },
  noHelmet: { label: 'No Helmet', category: 'ITMS' },
  tripleRide: { label: 'Triple Riding', category: 'ITMS' },
  speedViolation: { label: 'Speed Violation', category: 'ITMS' },
  redLightViolation: { label: 'RLVD', category: 'ITMS' },
  vehicleWrongWay: { label: 'Wrong Way', category: 'IVMS' },
  noParking: { label: 'No Parking', category: 'IVMS' },
  faceCapture: { label: 'Face Capture', category: 'IVMS' },
  faceRecognition: { label: 'FRS / Face Recognition', category: 'IVMS' },
  crowdGathering: { label: 'Crowd Gathering', category: 'IVMS' },
  perimeterIntrusion: { label: 'Perimeter Intrusion', category: 'IVMS' },
};

function formatAnalyticsKey(key: string): { label: string; category: 'ITMS' | 'IVMS' | 'OTHER' } {
  if (ANALYTICS_METADATA[key]) {
    return ANALYTICS_METADATA[key];
  }
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return { label: spaced, category: 'OTHER' };
}

export interface OverviewResponse {
  timestamp: string;
  demoMode: boolean;
  sources: {
    events: SourceHealth;
    cameras: SourceHealth;
  };
  cameras: CameraSummary | null;
  events: EventSummary | null;
}

export async function getOverview(demoMode = false): Promise<OverviewResponse> {
  if (demoMode) {
    return getDemoOverview();
  }

  const now = new Date().toISOString();
  const camSnapshots = directCameraPoller.getSnapshots();
  const evtGateways = directEventsEngine.getDistrictStatuses();
  const todayStats = dailyStatsStore.getTodayStats();

  const reachableCams = camSnapshots.filter((c) => c.reachable).length;
  const totalCameras = camSnapshots.reduce((s, c) => s + c.total, 0);
  const onlineCameras = camSnapshots.reduce((s, c) => s + c.online, 0);
  const offlineCameras = camSnapshots.reduce((s, c) => s + c.offline, 0);
  const unknownCameras = camSnapshots.reduce((s, c) => s + c.unknown, 0);
  const vmsTotalCameras = camSnapshots.reduce((s, c) => s + c.vmsTotal, 0);
  const tmsTotalCameras = camSnapshots.reduce((s, c) => s + c.tmsTotal, 0);

  const activeGateways = evtGateways.filter((g) => g.status === 'ONLINE').length;
  const stoppedGateways = evtGateways.filter((g) => g.status === 'STOPPED').length;
  const offlineGateways = evtGateways.filter((g) => g.status === 'OFFLINE').length;
  const connectedGateways = evtGateways.filter((g) => g.isConnected).length;
  const gatewayTotalEvents = evtGateways.reduce((s, g) => s + g.eventCount, 0);

  const eventsHealth: SourceHealth = {
    name: '13-District STOMP Event Gateways',
    project: 'Direct (*.aprtgsccc.com:7443)',
    url: `${connectedGateways}/${evtGateways.length} connected`,
    status: connectedGateways > 0 ? (connectedGateways === evtGateways.length ? 'ONLINE' : 'DEGRADED') : 'OFFLINE',
    latencyMs: null,
    lastSuccessAt: evtGateways.find((g) => g.lastPing)?.lastPing || null,
    authenticated: true,
    error: connectedGateways === 0 ? 'No district STOMP gateways connected yet (check VPN/network reachability to *.aprtgsccc.com:7443)' : null,
  };

  const camerasHealth: SourceHealth = {
    name: '13-District VMS Camera Poller',
    project: 'Direct (/V1/REST/.../channel/status)',
    url: `${reachableCams}/${camSnapshots.length} reachable`,
    status: reachableCams > 0 ? (reachableCams === camSnapshots.length ? 'ONLINE' : 'DEGRADED') : 'OFFLINE',
    latencyMs: null,
    lastSuccessAt: directCameraPoller.getLastPollAt(),
    error: reachableCams === 0 ? 'No district VMS endpoints reachable (check VPN/network reachability to *.aprtgsccc.com:7443)' : null,
  };

  return {
    timestamp: now,
    demoMode: false,
    sources: {
      events: eventsHealth,
      cameras: camerasHealth,
    },
    cameras: {
      totalCameras,
      onlineCameras,
      offlineCameras,
      unknownCameras,
      availabilityPct: totalCameras > 0 ? Number(((onlineCameras / totalCameras) * 100).toFixed(2)) : 0,
      recordingCameras: onlineCameras,
      nonRecordingCameras: offlineCameras,
      recordingCompliancePct: totalCameras > 0 ? Number(((onlineCameras / totalCameras) * 100).toFixed(2)) : 0,
      vmsTotalCameras,
      tmsTotalCameras,
      activeExceptions: 0,
      lastRefreshedAt: directCameraPoller.getLastPollAt(),
    },
    events: {
      todayTotal: todayStats.totalEvents,
      todayItmsTotal: todayStats.itmsTotal,
      todayIvmsTotal: todayStats.ivmsTotal,
      todayFaceRecognitionTotal: todayStats.faceRecognitionTotal,
      gatewayTotalEvents,
      activeGateways,
      stoppedGateways,
      offlineGateways,
      totalGateways: evtGateways.length,
    },
  };
}

export async function getUnifiedDistricts(demoMode = false): Promise<{
  timestamp: string;
  demoMode: boolean;
  districts: DistrictUnifiedRow[];
}> {
  if (demoMode) {
    return {
      timestamp: new Date().toISOString(),
      demoMode: true,
      districts: DEMO_DISTRICTS,
    };
  }

  const camSnapshots = directCameraPoller.getSnapshots();
  const evtGateways = directEventsEngine.getDistrictStatuses();
  const todayStats = dailyStatsStore.getTodayStats();

  const evtMap = new Map(evtGateways.map((e) => [e.id, e]));

  const districts: DistrictUnifiedRow[] = camSnapshots.map((c) => {
    const e = evtMap.get(c.districtId);
    return {
      key: c.districtId,
      districtName: c.districtName,
      shortCode: c.shortCode,
      zone: c.zone,
      cameras: {
        total: c.total,
        online: c.online,
        offline: c.offline,
        unknown: c.unknown,
        availabilityPct: c.availabilityPct,
        recording: c.online,
        recordingCompliancePct: c.availabilityPct,
        networkIssues: c.offline,
        lowFps: 0,
      },
      events: e
        ? {
            districtId: e.id,
            todayCount: todayStats.districtCounts[c.districtName] || 0,
            gatewayCount: e.eventCount,
            gatewayStatus: e.status,
            isConnected: e.isConnected,
            isDataFlowing: e.isDataFlowing,
            secondsSinceLastData: e.secondsSinceLastData,
            lastPing: e.lastPing,
          }
        : null,
    };
  });

  return {
    timestamp: new Date().toISOString(),
    demoMode: false,
    districts,
  };
}

export async function getAnalyticsAndTrends(
  days = 14,
  demoMode = false
): Promise<{
  timestamp: string;
  demoMode: boolean;
  analytics: AnalyticsMetric[];
  eventTrends: EventDayTrend[];
  cameraTrends: CameraTrendPoint[];
}> {
  if (demoMode) {
    return getDemoAnalyticsAndTrends(days);
  }

  const eventTrends = dailyStatsStore.getDayWiseTrends(days);
  const cameraTrends = dailyStatsStore.getCameraTrends(days);

  const acc = new Map<string, { todayCount: number; periodTotal: number }>();
  eventTrends.forEach((day, idx) => {
    for (const [k, rawVal] of Object.entries(day.breakdown || {})) {
      const val = Number(rawVal || 0);
      const cur = acc.get(k) || { todayCount: 0, periodTotal: 0 };
      if (idx === 0) cur.todayCount += val;
      cur.periodTotal += val;
      acc.set(k, cur);
    }
  });

  const analytics: AnalyticsMetric[] = Array.from(acc.entries())
    .map(([key, counts]) => {
      const meta = formatAnalyticsKey(key);
      return {
        key,
        label: meta.label,
        category: meta.category,
        todayCount: counts.todayCount,
        periodTotal: counts.periodTotal,
      };
    })
    .sort((a, b) => b.periodTotal - a.periodTotal);

  return {
    timestamp: new Date().toISOString(),
    demoMode: false,
    analytics,
    eventTrends,
    cameraTrends,
  };
}

// --- Demo Simulation Data (used when ?demo=true is selected) ---

function getDemoOverview(): OverviewResponse {
  const now = new Date().toISOString();
  return {
    timestamp: now,
    demoMode: true,
    sources: {
      events: {
        name: '13-District STOMP Event Gateways',
        project: 'Direct (*.aprtgsccc.com:7443)',
        url: '13/13 connected (Demo)',
        status: 'ONLINE',
        latencyMs: 14,
        lastSuccessAt: now,
        authenticated: true,
        error: null,
      },
      cameras: {
        name: '13-District VMS Camera Poller',
        project: 'Direct (/V1/REST/.../channel/status)',
        url: '13/13 reachable (Demo)',
        status: 'ONLINE',
        latencyMs: 9,
        lastSuccessAt: now,
        error: null,
      },
    },
    cameras: {
      totalCameras: 9274,
      onlineCameras: 9012,
      offlineCameras: 214,
      unknownCameras: 48,
      availabilityPct: 97.17,
      recordingCameras: 9012,
      nonRecordingCameras: 214,
      recordingCompliancePct: 97.17,
      vmsTotalCameras: 6120,
      tmsTotalCameras: 3154,
      activeExceptions: 0,
      lastRefreshedAt: now,
    },
    events: {
      todayTotal: 48290,
      todayItmsTotal: 34120,
      todayIvmsTotal: 14170,
      todayFaceRecognitionTotal: 3890,
      gatewayTotalEvents: 142850,
      activeGateways: 11,
      stoppedGateways: 1,
      offlineGateways: 1,
      totalGateways: 13,
    },
  };
}

const DEMO_DISTRICTS: DistrictUnifiedRow[] = [
  { name: 'Visakhapatnam', code: 'VSP', zone: 'North Coastal', total: 1120, online: 1094, offline: 22, unknown: 4, today: 8420, gw: 24400, status: 'ONLINE' },
  { name: 'Krishna', code: 'KRI', zone: 'Central Andhra', total: 960, online: 942, offline: 15, unknown: 3, today: 7890, gw: 21300, status: 'ONLINE' },
  { name: 'Guntur', code: 'GNT', zone: 'Central Andhra', total: 840, online: 816, offline: 21, unknown: 3, today: 5920, gw: 16800, status: 'ONLINE' },
  { name: 'Chittoor', code: 'CTR', zone: 'Rayalaseema', total: 790, online: 765, offline: 21, unknown: 4, today: 4910, gw: 14200, status: 'ONLINE' },
  { name: 'Kurnool', code: 'KNL', zone: 'Rayalaseema', total: 760, online: 734, offline: 22, unknown: 4, today: 4380, gw: 12500, status: 'ONLINE' },
  { name: 'Kadapa', code: 'KDP', zone: 'Rayalaseema', total: 720, online: 698, offline: 18, unknown: 4, today: 3960, gw: 11940, status: 'ONLINE' },
  { name: 'Ananthapur', code: 'ATP', zone: 'Rayalaseema', total: 690, online: 668, offline: 18, unknown: 4, today: 3420, gw: 10420, status: 'ONLINE' },
  { name: 'Nellore', code: 'NLR', zone: 'South Coastal', total: 680, online: 660, offline: 16, unknown: 4, today: 3340, gw: 9810, status: 'ONLINE' },
  { name: 'East Godavari', code: 'EGD', zone: 'Godavari Delta', total: 650, online: 632, offline: 15, unknown: 3, today: 2890, gw: 8200, status: 'STOPPED' },
  { name: 'West Godavari', code: 'WGD', zone: 'Godavari Delta', total: 580, online: 564, offline: 12, unknown: 4, today: 1940, gw: 6150, status: 'ONLINE' },
  { name: 'Prakasam', code: 'PRK', zone: 'South Coastal', total: 540, online: 526, offline: 11, unknown: 3, today: 1680, gw: 5120, status: 'ONLINE' },
  { name: 'Vizianagaram', code: 'VZM', zone: 'North Coastal', total: 494, online: 480, offline: 11, unknown: 3, today: 1420, gw: 4310, status: 'ONLINE' },
  { name: 'Srikakulam', code: 'SKL', zone: 'North Coastal', total: 450, online: 433, offline: 12, unknown: 5, today: 1120, gw: 3700, status: 'OFFLINE' },
].map((d) => ({
  key: d.code.toLowerCase(),
  districtName: d.name,
  shortCode: d.code,
  zone: d.zone,
  cameras: {
    total: d.total,
    online: d.online,
    offline: d.offline,
    unknown: d.unknown,
    availabilityPct: Number(((d.online / d.total) * 100).toFixed(2)),
    recording: d.online,
    recordingCompliancePct: Number(((d.online / d.total) * 100).toFixed(2)),
    networkIssues: d.offline,
    lowFps: 0,
  },
  events: {
    districtId: d.code.toLowerCase(),
    todayCount: d.today,
    gatewayCount: d.gw,
    gatewayStatus: d.status as 'ONLINE' | 'STOPPED' | 'OFFLINE',
    isConnected: d.status === 'ONLINE',
    isDataFlowing: d.status === 'ONLINE',
    secondsSinceLastData: d.status === 'ONLINE' ? 2 : d.status === 'STOPPED' ? 48 : null,
    lastPing: new Date().toISOString(),
  },
}));

function getDemoAnalyticsAndTrends(days: number) {
  const now = new Date();
  const eventTrends: EventDayTrend[] = [];
  const cameraTrends: CameraTrendPoint[] = [];

  for (let i = 0; i < days; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const factor = 0.85 + ((i * 7) % 30) / 100;
    const lpr = Math.round(18400 * factor);
    const noHelmet = Math.round(7800 * factor);
    const tripleRide = Math.round(3100 * factor);
    const speedViolation = Math.round(2900 * factor);
    const redLightViolation = Math.round(1920 * factor);
    const vehicleWrongWay = Math.round(2400 * factor);
    const noParking = Math.round(3650 * factor);
    const faceCapture = Math.round(3200 * factor);
    const faceRecognition = Math.round(3890 * factor);
    const crowdGathering = Math.round(620 * factor);
    const perimeterIntrusion = Math.round(410 * factor);

    const itmsTotal = lpr + noHelmet + tripleRide + speedViolation + redLightViolation;
    const ivmsTotal = vehicleWrongWay + noParking + faceCapture + faceRecognition + crowdGathering + perimeterIntrusion;

    eventTrends.push({
      date: iso,
      formattedDate: iso,
      dayName: d.toLocaleDateString('en-US', { weekday: 'long' }),
      relativeLabel: i === 0 ? 'Today' : i === 1 ? 'Yesterday' : iso,
      totalEvents: itmsTotal + ivmsTotal,
      itmsTotal,
      ivmsTotal,
      faceRecognitionTotal: faceRecognition,
      breakdown: {
        licencePlateRecognition: lpr,
        noHelmet,
        tripleRide,
        speedViolation,
        redLightViolation,
        vehicleWrongWay,
        noParking,
        faceCapture,
        faceRecognition,
        crowdGathering,
        perimeterIntrusion,
      },
    });
  }

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    cameraTrends.push({
      date: d.toISOString().slice(0, 10),
      recordingPercentage: Number((96.4 + ((days - i) % 5) * 0.25).toFixed(2)),
      minTarget: 96.0,
      targetPercentage: 98.0,
    });
  }

  const acc = new Map<string, { todayCount: number; periodTotal: number }>();
  eventTrends.forEach((day, idx) => {
    Object.entries(day.breakdown).forEach(([k, val]) => {
      const cur = acc.get(k) || { todayCount: 0, periodTotal: 0 };
      if (idx === 0) cur.todayCount += val;
      cur.periodTotal += val;
      acc.set(k, cur);
    });
  });

  const analytics: AnalyticsMetric[] = Array.from(acc.entries())
    .map(([key, counts]) => {
      const meta = formatAnalyticsKey(key);
      return {
        key,
        label: meta.label,
        category: meta.category,
        todayCount: counts.todayCount,
        periodTotal: counts.periodTotal,
      };
    })
    .sort((a, b) => b.periodTotal - a.periodTotal);

  return {
    timestamp: now.toISOString(),
    demoMode: true,
    analytics,
    eventTrends,
    cameraTrends,
  };
}
