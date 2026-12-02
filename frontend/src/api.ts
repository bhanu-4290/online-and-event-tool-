import { AnalyticsTrendsData, DistrictCameraItem, DistrictUnifiedRow, OverviewData } from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });
  const body = await res.json();
  if (!res.ok || body.success === false) {
    throw new Error(body?.message || `HTTP ${res.status}`);
  }
  return body.data as T;
}

export function fetchOverview(demo: boolean): Promise<OverviewData> {
  return requestJson<OverviewData>(`/api/scc/overview?demo=${demo}`);
}

export function fetchDistricts(demo: boolean): Promise<{ timestamp: string; demoMode: boolean; districts: DistrictUnifiedRow[] }> {
  return requestJson(`/api/scc/districts?demo=${demo}`);
}

export function fetchAnalytics(days: number, demo: boolean): Promise<AnalyticsTrendsData> {
  return requestJson<AnalyticsTrendsData>(`/api/scc/analytics?days=${days}&demo=${demo}`);
}

export function fetchDistrictCameras(
  districtId: string,
  demo: boolean
): Promise<{ districtId: string; cameras: DistrictCameraItem[] }> {
  return requestJson(`/api/scc/districts/${encodeURIComponent(districtId)}/cameras?demo=${demo}`);
}

export function triggerCameraPoll() {
  return fetch(`${API_BASE}/api/scc/cameras/poll`, { method: 'POST' }).then((r) => r.json());
}
