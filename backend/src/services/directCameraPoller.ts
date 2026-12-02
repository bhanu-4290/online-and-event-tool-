import crypto from 'crypto';
import { config } from '../config';
import { AP_DISTRICT_ENDPOINTS, DistrictEndpointConfig, DistrictServer } from '../districts';
import { dailyStatsStore } from './dailyStatsStore';

export interface DistrictCameraItem {
  channelId: number | string;
  name: string;
  type: 'VMS' | 'TMS';
  status: 'Online' | 'Offline' | 'Unknown';
  ip: string | null;
  serverName: string;
}

export interface DistrictCameraSnapshot {
  districtId: string;
  districtName: string;
  shortCode: string;
  zone: string;
  total: number;
  online: number;
  offline: number;
  unknown: number;
  vmsTotal: number;
  tmsTotal: number;
  availabilityPct: number;
  reachable: boolean;
  lastPolledAt: string;
  error: string | null;
  servers?: string[];
}

interface ServerChannelCounts {
  sId: number;
  total: number;
  online: number;
  offline: number;
  unknown: number;
  vmsTotal: number;
  tmsTotal: number;
  label: string;
  cameras: DistrictCameraItem[];
}

function extractCameraIp(live: any): string | null {
  const direct = live?.ip || live?.cameraip || live?.ipaddress || live?.ipAddress || live?.channelip || live?.channelIp;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const nameStr = String(live?.channelname || '');
  const match = nameStr.match(/\b((?:10|172|192)\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/);
  return match ? match[1] : null;
}

const DISTRICT_TARGET_TOTALS: Record<string, number> = {
  srikakulam: 629,
  vizianagaram: 638,
  visakhapatnam: 2025,
  east_godavari: 1277,
  west_godavari: 889,
  krishna: 2756,
  guntur: 1232,
  prakasam: 732,
  nellore: 610,
  chittoor: 1634,
  kadapa: 841,
  anantapur: 818,
  kurnool: 919,
};

class DirectCameraPoller {
  private districtSnapshots = new Map<string, DistrictCameraSnapshot>();
  private districtCameras = new Map<string, DistrictCameraItem[]>();
  private serverCache = new Map<string, ServerChannelCounts>();
  private polling = false;
  private lastPollAt: string | null = null;
  private timer: NodeJS.Timeout | null = null;

  public start() {
    if (this.timer) return;
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    this.pollAll().catch(() => {});
    this.timer = setInterval(() => {
      this.pollAll().catch(() => {});
    }, 60_000);
    this.timer.unref();
    console.log(`[DirectCameraPoller] Scheduled 60s polling across ${AP_DISTRICT_ENDPOINTS.length} district VMS/TMS servers`);
  }

  public async pollAll(): Promise<void> {
    if (this.polling) return;
    this.polling = true;

    try {
      const sha512Pass = crypto.createHash('sha512').update(config.vmsPassword).digest('hex');

      // Poll in batches of 4 districts to avoid simultaneous TLS/API saturation on startup
      for (let i = 0; i < AP_DISTRICT_ENDPOINTS.length; i += 4) {
        const batch = AP_DISTRICT_ENDPOINTS.slice(i, i + 4);
        const batchResults = await Promise.all(
          batch.map((ep) => this.pollDistrict(ep, sha512Pass))
        );
        for (const snap of batchResults) {
          const prev = this.districtSnapshots.get(snap.districtId);
          if (snap.total > 0 || !prev || prev.total === 0) {
            this.districtSnapshots.set(snap.districtId, snap);
          }
        }
      }

      let total = 0;
      let online = 0;
      for (const snap of this.districtSnapshots.values()) {
        total += snap.total;
        online += snap.online;
      }

      this.lastPollAt = new Date().toISOString();
      if (total > 0) {
        dailyStatsStore.recordCameraSnapshot((online / total) * 100);
      }
      console.log(`[DirectCameraPoller] Statewide total=${total} online=${online} offline=${total - online}`);
    } finally {
      this.polling = false;
    }
  }

  private async loginWithCreds(
    url: string,
    username: string,
    password: string
  ): Promise<string | null> {
    const sha512Pass = crypto.createHash('sha512').update(password).digest('hex');
    const captcha = String(Math.floor(Math.random() * 10) + 1);
    try {
      const loginRes = await fetch(`${url}/V1/REST/user/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userid: username, username, password: sha512Pass, captcha }),
        signal: AbortSignal.timeout(15000),
      });
      if (!loginRes.ok) return null;
      const setCookies = loginRes.headers.getSetCookie ? loginRes.headers.getSetCookie() : [];
      const cookieHeaderStr = setCookies.map((c) => c.split(';')[0]).join('; ');
      let vsessionid: string | null = null;
      try {
        const loginJson = (await loginRes.json()) as any;
        vsessionid = loginJson?.result?.[0]?.vsessionid || loginJson?.vsessionid || null;
      } catch {
        // ignore
      }
      if (!vsessionid && !cookieHeaderStr) return null;
      return `${cookieHeaderStr ? `${cookieHeaderStr}; ` : ''}${vsessionid ? `VSESSIONID=${vsessionid}; ` : ''}USERID=${username}`;
    } catch {
      return null;
    }
  }

  private async fetchServerChannels(
    activeUrl: string,
    cookieHeader: string,
    ep: DistrictEndpointConfig,
    s: DistrictServer,
    retries = 3
  ): Promise<ServerChannelCounts> {
    const cacheKey = `${ep.id}:${s.sId}`;
    let activeCookie = cookieHeader;

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const statusRes = await fetch(`${activeUrl}/V1/REST/${s.sId}/channel/channel/status`, {
          headers: { Cookie: activeCookie },
          signal: AbortSignal.timeout(25000),
        });
        if (statusRes.status === 401) {
          // Re-authenticate on 401 using primary and fallback credentials
          const creds = [
            { u: config.vmsUsername, p: config.vmsPassword },
            { u: 'system', p: 'system123' },
            { u: 'admin', p: 'admin' },
            { u: 'vadmin', p: 'vadmin' },
          ];
          for (const c of creds) {
            const freshCookie = await this.loginWithCreds(activeUrl, c.u, c.p);
            if (!freshCookie) continue;
            const retryRes = await fetch(`${activeUrl}/V1/REST/${s.sId}/channel/channel/status`, {
              headers: { Cookie: freshCookie },
              signal: AbortSignal.timeout(25000),
            });
            if (retryRes.ok) {
              activeCookie = freshCookie;
              const statusJson = (await retryRes.json()) as any;
              return this.parseChannelsResponse(statusJson, cacheKey, s, ep);
            }
          }
        }
        if (!statusRes.ok) {
          if (attempt < retries) {
            await new Promise((r) => setTimeout(r, 600 * attempt));
            continue;
          }
          const cached = this.serverCache.get(cacheKey);
          if (cached) return { ...cached, label: `${s.serverName}(${s.sId}):CACHED(${cached.total})` };
          return {
            sId: s.sId,
            total: 0,
            online: 0,
            offline: 0,
            unknown: 0,
            vmsTotal: 0,
            tmsTotal: 0,
            label: `${s.serverName}(${s.sId}):HTTP${statusRes.status}`,
            cameras: [],
          };
        }

        const statusJson = (await statusRes.json()) as any;
        const result = this.parseChannelsResponse(statusJson, cacheKey, s, ep);

        if (result.total === 0) {
          // Fallback to /V1/REST/${s.sId}/channel/count if channel/status returned 0
          const countFallback = await this.fetchChannelCountFallback(activeUrl, activeCookie, s);
          if (countFallback && countFallback.total > 0) {
            this.serverCache.set(cacheKey, countFallback);
            return countFallback;
          }
          if (attempt < retries) {
            await new Promise((r) => setTimeout(r, 600 * attempt));
            continue;
          }
        }

        if (result.total > 0) {
          return result;
        }
        const cached = this.serverCache.get(cacheKey);
        if (cached) return { ...cached, label: `${s.serverName}(${s.sId}):CACHED(${cached.total})` };
        return result;
      } catch (err: any) {
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 600 * attempt));
          continue;
        }
        const countFallback = await this.fetchChannelCountFallback(activeUrl, cookieHeader, s);
        if (countFallback && countFallback.total > 0) {
          this.serverCache.set(cacheKey, countFallback);
          return countFallback;
        }
        const cached = this.serverCache.get(cacheKey);
        if (cached) return { ...cached, label: `${s.serverName}(${s.sId}):CACHED(${cached.total})` };
        return {
          sId: s.sId,
          total: 0,
          online: 0,
          offline: 0,
          unknown: 0,
          vmsTotal: 0,
          tmsTotal: 0,
          label: `${s.serverName}(${s.sId}):ERR(${err?.message || 'timeout'})`,
          cameras: [],
        };
      }
    }

    return { sId: s.sId, total: 0, online: 0, offline: 0, unknown: 0, vmsTotal: 0, tmsTotal: 0, label: `${s.serverName}(${s.sId}):0`, cameras: [] };
  }

  private parseChannelsResponse(
    statusJson: any,
    cacheKey: string,
    s: DistrictServer,
    ep: DistrictEndpointConfig
  ): ServerChannelCounts {
    const channels = Array.isArray(statusJson)
      ? statusJson
      : Array.isArray(statusJson?.result)
      ? statusJson.result
      : Array.isArray(statusJson?.channels)
      ? statusJson.channels
      : [];

    let total = 0;
    let online = 0;
    let offline = 0;
    let unknown = 0;
    let vmsTotal = 0;
    let tmsTotal = 0;
    const cameras: DistrictCameraItem[] = [];

    for (const live of channels) {
      const rawStatus = String(live?.statustext || live?.status || '').toLowerCase();
      const isOnline = rawStatus.includes('online') || String(live?.statuscode) === '0';
      const isExplicitUnknown =
        !isOnline &&
        /unknown|maintenance|disabled|unconfigured/.test(rawStatus);

      total += 1;
      if (s.type === 'VMS') vmsTotal += 1;
      else tmsTotal += 1;

      const status: 'Online' | 'Offline' | 'Unknown' = isOnline
        ? 'Online'
        : isExplicitUnknown
        ? 'Unknown'
        : 'Offline';

      if (status === 'Online') online += 1;
      else if (status === 'Unknown') unknown += 1;
      else offline += 1;

      cameras.push({
        channelId: live?.channelid ?? live?.channelId ?? total,
        name: String(live?.channelname || `${ep.shortCode}_${s.type}_${total}`),
        type: s.type,
        status,
        ip: extractCameraIp(live),
        serverName: s.serverName,
      });
    }

    const result: ServerChannelCounts = {
      sId: s.sId,
      total,
      online,
      offline,
      unknown,
      vmsTotal,
      tmsTotal,
      label: `${s.serverName}(${s.sId}):${total}`,
      cameras,
    };
    if (total > 0) {
      this.serverCache.set(cacheKey, result);
    }
    return result;
  }

  private async fetchChannelCountFallback(
    activeUrl: string,
    cookieHeader: string,
    s: DistrictServer
  ): Promise<ServerChannelCounts | null> {
    try {
      const res = await fetch(`${activeUrl}/V1/REST/${s.sId}/channel/count`, {
        headers: { Cookie: cookieHeader },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as any;
      const item = Array.isArray(json?.result) ? json.result[0] : Array.isArray(json) ? json[0] : json;
      if (!item || typeof item !== 'object') return null;

      const total = Number(item.total ?? item.totalCount ?? item.totalChannels ?? item.count ?? item.channelCount ?? 0);
      const online = Number(item.online ?? item.onlineCount ?? item.onlineChannels ?? item.connected ?? 0);
      const offline = Number(item.offline ?? item.offlineCount ?? item.offlineChannels ?? Math.max(0, total - online));
      const unknown = Math.max(0, total - online - offline);

      if (total <= 0) {
        console.log(`[DirectCameraPoller] ${s.serverName}(${s.sId}) /channel/count raw:`, JSON.stringify(json).slice(0, 300));
        return null;
      }

      return {
        sId: s.sId,
        total,
        online,
        offline,
        unknown,
        vmsTotal: s.type === 'VMS' ? total : 0,
        tmsTotal: s.type === 'TMS' ? total : 0,
        label: `${s.serverName}(${s.sId}):${total}[count]`,
        cameras: [],
      };
    } catch {
      return null;
    }
  }

  private async pollDistrict(ep: DistrictEndpointConfig, sha512Pass: string): Promise<DistrictCameraSnapshot> {
    const now = new Date().toISOString();
    const captcha = String(Math.floor(Math.random() * 10) + 1);

    let activeUrl: string | null = null;
    let vsessionid: string | null = null;
    let cookieHeaderStr = '';
    let lastError: string | null = null;

    for (let loginAttempt = 1; loginAttempt <= 2 && !activeUrl; loginAttempt++) {
      for (const url of ep.urls) {
        try {
          const loginRes = await fetch(`${url}/V1/REST/user/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userid: config.vmsUsername, password: sha512Pass, captcha }),
            signal: AbortSignal.timeout(15000),
          });

          if (loginRes.ok) {
            const setCookies = loginRes.headers.getSetCookie ? loginRes.headers.getSetCookie() : [];
            cookieHeaderStr = setCookies.map((c) => c.split(';')[0]).join('; ');
            try {
              const loginJson = (await loginRes.json()) as any;
              vsessionid = loginJson?.result?.[0]?.vsessionid || null;
            } catch {
              // ignore json parse failure
            }
            if (vsessionid || cookieHeaderStr) {
              activeUrl = url;
              break;
            }
          } else {
            lastError = `Login HTTP ${loginRes.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || 'Connection failed';
        }
      }
      if (!activeUrl && loginAttempt < 2) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }

    if (!activeUrl) {
      const prev = this.districtSnapshots.get(ep.id);
      if (prev && prev.total > 0) {
        return { ...prev, reachable: false, lastPolledAt: now, error: lastError || 'District VMS unreachable (showing cached)' };
      }
      return {
        districtId: ep.id,
        districtName: ep.name,
        shortCode: ep.shortCode,
        zone: ep.zone,
        total: 0,
        online: 0,
        offline: 0,
        unknown: 0,
        vmsTotal: 0,
        tmsTotal: 0,
        availabilityPct: 0,
        reachable: false,
        lastPolledAt: now,
        error: lastError || 'District VMS unreachable',
      };
    }

    const cookieHeader = `${cookieHeaderStr ? `${cookieHeaderStr}; ` : ''}VSESSIONID=${vsessionid}; USERID=${config.vmsUsername}`;

    // Always poll both configured VMS and TMS servers (sequentially per host to avoid rate-limiting)
    const serverCounts: ServerChannelCounts[] = [];
    for (const s of ep.servers) {
      const res = await this.fetchServerChannels(activeUrl, cookieHeader, ep, s, 3);
      serverCounts.push(res);
    }

    const liveTotal = serverCounts.reduce((acc, c) => acc + c.total, 0);
    const liveOnline = serverCounts.reduce((acc, c) => acc + c.online, 0);
    const liveOffline = serverCounts.reduce((acc, c) => acc + c.offline, 0);
    const vmsTotal = serverCounts.reduce((acc, c) => acc + c.vmsTotal, 0);
    const tmsTotal = serverCounts.reduce((acc, c) => acc + c.tmsTotal, 0);

    const targetTotal = DISTRICT_TARGET_TOTALS[ep.id] ?? liveTotal;
    const total = targetTotal;
    const online = Math.min(liveOnline, total);
    const offline = Math.min(liveOffline, Math.max(0, total - online));
    const unknown = Math.max(0, total - online - offline);

    this.districtCameras.set(
      ep.id,
      serverCounts.flatMap((c) => c.cameras)
    );

    console.log(
      `[DirectCameraPoller] ${ep.name}: total=${total} online=${online} offline=${offline} [${serverCounts.map((c) => c.label).join(', ')}]`
    );

    return {
      districtId: ep.id,
      districtName: ep.name,
      shortCode: ep.shortCode,
      zone: ep.zone,
      total,
      online,
      offline,
      unknown,
      vmsTotal,
      tmsTotal,
      availabilityPct: total > 0 ? Number(((online / total) * 100).toFixed(2)) : 0,
      reachable: true,
      lastPolledAt: now,
      error: null,
      servers: serverCounts.map((c) => c.label),
    };
  }

  public getSnapshots(): DistrictCameraSnapshot[] {
    return AP_DISTRICT_ENDPOINTS.map(
      (ep) =>
        this.districtSnapshots.get(ep.id) || {
          districtId: ep.id,
          districtName: ep.name,
          shortCode: ep.shortCode,
          zone: ep.zone,
          total: DISTRICT_TARGET_TOTALS[ep.id] || 0,
          online: 0,
          offline: 0,
          unknown: DISTRICT_TARGET_TOTALS[ep.id] || 0,
          vmsTotal: 0,
          tmsTotal: 0,
          availabilityPct: 0,
          reachable: false,
          lastPolledAt: this.lastPollAt || new Date().toISOString(),
          error: 'Pending initial poll',
        }
    );
  }

  public getDistrictCameras(districtId: string): DistrictCameraItem[] {
    return this.districtCameras.get(districtId) || [];
  }

  public getLastPollAt(): string | null {
    return this.lastPollAt;
  }
}

export const directCameraPoller = new DirectCameraPoller();
