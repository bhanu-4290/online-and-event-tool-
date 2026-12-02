export type ServiceStatus = 'ONLINE' | 'DEGRADED' | 'AUTH_REQUIRED' | 'OFFLINE';

export interface SourceHealth {
  name: string;
  project: string;
  url: string;
  status: ServiceStatus;
  latencyMs: number | null;
  lastSuccessAt: string | null;
  authenticated?: boolean;
  error: string | null;
}

export interface CameraSummary {
  totalCameras: number;
  onlineCameras: number;
  offlineCameras: number;
  unknownCameras: number;
  availabilityPct: number;
  recordingCameras: number;
  nonRecordingCameras: number;
  recordingCompliancePct: number;
  vmsTotalCameras: number;
  tmsTotalCameras: number;
  activeExceptions: number;
  lastRefreshedAt: string | null;
}

export interface EventSummary {
  todayTotal: number;
  todayItmsTotal: number;
  todayIvmsTotal: number;
  todayFaceRecognitionTotal: number;
  gatewayTotalEvents: number;
  activeGateways: number;
  stoppedGateways: number;
  offlineGateways: number;
  totalGateways: number;
}

export interface OverviewData {
  timestamp: string;
  demoMode: boolean;
  sources: {
    events: SourceHealth;
    cameras: SourceHealth;
  };
  cameras: CameraSummary | null;
  events: EventSummary | null;
}

export interface DistrictUnifiedRow {
  key: string;
  districtName: string;
  shortCode: string | null;
  zone: string | null;
  cameras: {
    total: number;
    online: number;
    offline: number;
    unknown: number;
    availabilityPct: number;
    recording: number;
    recordingCompliancePct: number;
    networkIssues: number;
    lowFps: number;
  } | null;
  events: {
    districtId: string;
    todayCount: number;
    gatewayCount: number;
    gatewayStatus: 'ONLINE' | 'STOPPED' | 'OFFLINE' | 'UNKNOWN';
    isConnected: boolean;
    isDataFlowing: boolean;
    secondsSinceLastData: number | null;
    lastPing: string | null;
  } | null;
}

export interface AnalyticsMetric {
  key: string;
  label: string;
  category: 'ITMS' | 'IVMS' | 'OTHER';
  todayCount: number;
  periodTotal: number;
}

export interface EventDayTrend {
  date: string;
  formattedDate: string;
  dayName: string;
  relativeLabel: string;
  totalEvents: number;
  itmsTotal: number;
  ivmsTotal: number;
  faceRecognitionTotal: number;
  breakdown: Record<string, number>;
}

export interface CameraTrendPoint {
  date: string;
  recordingPercentage: number;
  minTarget: number;
  targetPercentage: number;
}

export interface DistrictCameraItem {
  channelId: number | string;
  name: string;
  type: 'VMS' | 'TMS';
  status: 'Online' | 'Offline' | 'Unknown';
  ip: string | null;
  serverName: string;
}

export interface AnalyticsTrendsData {
  timestamp: string;
  demoMode: boolean;
  analytics: AnalyticsMetric[];
  eventTrends: EventDayTrend[];
  cameraTrends: CameraTrendPoint[];
}
