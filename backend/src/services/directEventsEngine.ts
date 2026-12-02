import crypto from 'crypto';
import WebSocket, { RawData } from 'ws';
import { config } from '../config';
import { AP_DISTRICT_ENDPOINTS, DistrictEndpointConfig } from '../districts';
import { dailyStatsStore } from './dailyStatsStore';

interface DistrictGatewayState {
  config: DistrictEndpointConfig;
  ws: WebSocket | null;
  isConnected: boolean;
  eventCount: number;
  lastPing: string | null;
  lastEventTime: number;
  connectionError: string | null;
  reconnectTimer: NodeJS.Timeout | null;
  heartbeatTimer: NodeJS.Timeout | null;
}

function classifyAnalytics(rawName: string, alertType: number | undefined, isItmsHeader: boolean): {
  serverType: 'ITMS' | 'IVMS';
  analyticsKey: string;
} {
  const lower = rawName.toLowerCase();

  if (alertType === 220 || /wrong\s*way/.test(lower)) {
    return { serverType: 'IVMS', analyticsKey: 'vehicleWrongWay' };
  }
  if (alertType === 311 || /no\s*parking|parking/.test(lower)) {
    return { serverType: 'IVMS', analyticsKey: 'noParking' };
  }
  if (/face\s*recog|frs|watchlist/.test(lower)) {
    return { serverType: 'IVMS', analyticsKey: 'faceRecognition' };
  }
  if (/face\s*capt|face/.test(lower)) {
    return { serverType: 'IVMS', analyticsKey: 'faceCapture' };
  }
  if (/crowd/.test(lower)) {
    return { serverType: 'IVMS', analyticsKey: 'crowdGathering' };
  }
  if (/intrusion|perimeter/.test(lower)) {
    return { serverType: 'IVMS', analyticsKey: 'perimeterIntrusion' };
  }
  if (/helmet/.test(lower)) {
    return { serverType: 'ITMS', analyticsKey: 'noHelmet' };
  }
  if (/triple/.test(lower)) {
    return { serverType: 'ITMS', analyticsKey: 'tripleRide' };
  }
  if (/speed/.test(lower)) {
    return { serverType: 'ITMS', analyticsKey: 'speedViolation' };
  }
  if (/red\s*light|rlvd/.test(lower)) {
    return { serverType: 'ITMS', analyticsKey: 'redLightViolation' };
  }
  if (/anpr|lpr|plate|licence|license/.test(lower) || isItmsHeader) {
    return { serverType: 'ITMS', analyticsKey: 'licencePlateRecognition' };
  }

  // Dynamic fallback key for any other configured video analytics
  const dynamicKey = rawName
    .trim()
    .replace(/[^a-zA-Z0-9]+(.)/g, (_m, chr: string) => chr.toUpperCase())
    .replace(/^[A-Z]/, (c) => c.toLowerCase()) || 'unclassifiedAnalytics';

  return {
    serverType: isItmsHeader ? 'ITMS' : 'IVMS',
    analyticsKey: dynamicKey,
  };
}

class DirectEventsEngine {
  private connections = new Map<string, DistrictGatewayState>();
  private seenKeys = new Set<string>();
  private seenQueue: string[] = [];
  private currentIstDate = dailyStatsStore.getCurrentIstDate();
  private started = false;

  private resetIfNewDay() {
    const today = dailyStatsStore.getCurrentIstDate();
    if (today !== this.currentIstDate) {
      dailyStatsStore.flush();
      this.currentIstDate = today;
      this.seenKeys.clear();
      this.seenQueue = [];
      for (const conn of this.connections.values()) {
        conn.eventCount = 0;
      }
      console.log(`[DirectEventsEngine] New IST day (${today}) — saved previous day counts and reset live counters`);
    }
  }

  public start() {
    if (this.started) return;
    this.started = true;

    for (const d of AP_DISTRICT_ENDPOINTS) {
      this.connections.set(d.id, {
        config: d,
        ws: null,
        isConnected: false,
        eventCount: 0,
        lastPing: null,
        lastEventTime: 0,
        connectionError: null,
        reconnectTimer: null,
        heartbeatTimer: null,
      });
      this.connectDistrict(d.id, 0);
    }
    console.log(`[DirectEventsEngine] Initialized STOMP gateways for ${AP_DISTRICT_ENDPOINTS.length} districts`);
  }

  private connectDistrict(distId: string, urlIndex: number) {
    const conn = this.connections.get(distId);
    if (!conn) return;
    const d = conn.config;
    const targetUrl = d.urls[urlIndex % d.urls.length];
    let hostname = '';
    let port = '7443';
    try {
      const parsed = new URL(targetUrl);
      hostname = parsed.hostname;
      port = parsed.port || '7443';
    } catch {
      return;
    }

    const serverId = String(Math.floor(Math.random() * 900) + 100);
    const sessionId = crypto.randomBytes(4).toString('hex');
    const stompUrl = `wss://${hostname}:${port}/notification/${serverId}/${sessionId}/websocket`;

    try {
      const ws = new WebSocket(stompUrl, {
        rejectUnauthorized: false,
        maxPayload: 12 * 1024 * 1024,
        handshakeTimeout: 8000,
      });
      conn.ws = ws;

      const handshakeTimer = setTimeout(() => {
        conn.connectionError = 'Handshake timeout';
        ws.terminate();
      }, 10_000);

      let connectSent = false;
      const sendConnect = () => {
        if (connectSent) return;
        connectSent = true;
        const user = config.vmsUsername || 'apiuser';
        const pass = config.vmsPassword || 'apiuser';
        const frame = [
          'CONNECT',
          `login:${user}`,
          `passcode:${pass}`,
          'accept-version:1.2,1.1,1.0',
          'heart-beat:10000,10000',
          '',
          '\0',
        ].join('\n');
        ws.send(JSON.stringify([frame]));
      };

      ws.on('message', (data: RawData) => {
        const rawStr = data.toString();
        if (rawStr === 'o') return sendConnect();
        if (rawStr === 'h') return;
        if (rawStr.startsWith('c[')) return ws.close();

        if (rawStr.startsWith('a[')) {
          try {
            const arr = JSON.parse(rawStr.substring(1));
            if (!Array.isArray(arr)) return;
            for (const frame of arr) {
              if (typeof frame !== 'string') continue;

              if (frame.startsWith('CONNECTED') && connectSent && !conn.isConnected) {
                clearTimeout(handshakeTimer);
                conn.isConnected = true;
                conn.connectionError = null;
                conn.lastPing = new Date().toISOString();
                conn.heartbeatTimer = setInterval(() => {
                  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(['\n']));
                }, 10_000);

                ['/event/ivms', '/event/itms'].forEach((topic, idx) => {
                  const subFrame = `SUBSCRIBE\nid:sub-${d.id}-${idx}\ndestination:${topic}\n\n\0`;
                  ws.send(JSON.stringify([subFrame]));
                });
              } else if (frame.startsWith('ERROR')) {
                conn.connectionError = 'STOMP auth/protocol error';
                ws.close();
              } else if (conn.isConnected && frame.startsWith('MESSAGE')) {
                const sep = /\r?\n\r?\n/.exec(frame);
                if (!sep) continue;
                const headers = frame.slice(0, sep.index);
                const isItmsHeader = headers.split(/\r?\n/).includes('destination:/event/itms');
                const body = frame.slice(sep.index + sep[0].length).replace(/\0$/, '');
                this.processMessage(body, isItmsHeader, d, conn);
              }
            }
          } catch {
            // ignore malformed frame
          }
        }
      });

      ws.on('close', () => {
        clearTimeout(handshakeTimer);
        conn.isConnected = false;
        if (conn.heartbeatTimer) {
          clearInterval(conn.heartbeatTimer);
          conn.heartbeatTimer = null;
        }
        this.scheduleReconnect(distId, urlIndex + 1);
      });

      ws.on('error', (err: Error) => {
        conn.isConnected = false;
        conn.connectionError = err.message;
      });
    } catch (err: any) {
      conn.connectionError = err?.message || 'WebSocket error';
      this.scheduleReconnect(distId, urlIndex + 1);
    }
  }

  private scheduleReconnect(distId: string, nextUrlIndex: number) {
    const conn = this.connections.get(distId);
    if (!conn || conn.reconnectTimer) return;
    conn.reconnectTimer = setTimeout(() => {
      conn.reconnectTimer = null;
      this.connectDistrict(distId, nextUrlIndex);
    }, 5000);
    conn.reconnectTimer.unref();
  }

  private processMessage(body: string, isItmsHeader: boolean, d: DistrictEndpointConfig, conn: DistrictGatewayState) {
    this.resetIfNewDay();
    try {
      const parsed = JSON.parse(body);
      const list = parsed?.result ?? parsed?.data ?? parsed?.events ?? parsed;
      const items = Array.isArray(list) ? list : [list];

      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const rawId = item.eventid ?? item.eventId ?? item.id;
        if (!/^[1-9][0-9]{0,15}$/.test(String(rawId))) continue;

        const rawTime = item.eventtime || item.eventTimestamp;

        const srvId = Number(item.serverid || item.server?.serverid || (isItmsHeader ? d.tmsServerId : d.vmsServerId));
        const rawAlertName = String(item.alertname || item.type || '');
        const rawAlertType = item.alerttype ?? item.alertType;
        const alertTypeNum = typeof rawAlertType === 'number' || /^\d+$/.test(String(rawAlertType)) ? Number(rawAlertType) : undefined;

        const { serverType, analyticsKey } = classifyAnalytics(rawAlertName, alertTypeNum, isItmsHeader);
        const eventKey = `${d.id}:${serverType}:${srvId}:${rawId}`;

        if (this.seenKeys.has(eventKey)) continue;
        this.seenKeys.add(eventKey);
        this.seenQueue.push(eventKey);
        if (this.seenQueue.length > 50000) {
          const oldest = this.seenQueue.shift();
          if (oldest) this.seenKeys.delete(oldest);
        }

        conn.eventCount += 1;
        conn.lastPing = new Date().toISOString();
        conn.lastEventTime = Date.now();

        dailyStatsStore.recordEvent({
          eventTime: item.eventtime || item.eventTimestamp,
          districtName: d.name,
          serverType,
          analyticsKey,
        });
      }
    } catch {
      // ignore non-JSON payload
    }
  }

  public getDistrictStatuses() {
    const now = Date.now();
    return AP_DISTRICT_ENDPOINTS.map((d) => {
      const conn = this.connections.get(d.id);
      const isConnected = Boolean(conn?.isConnected);
      const lastEventMs = conn?.lastEventTime || (conn?.lastPing ? new Date(conn.lastPing).getTime() : 0);
      const secondsSinceLastData = lastEventMs > 0 ? Math.floor((now - lastEventMs) / 1000) : null;
      const isDataFlowing = isConnected && secondsSinceLastData !== null && secondsSinceLastData <= 15;
      const status: 'ONLINE' | 'STOPPED' | 'OFFLINE' = !isConnected
        ? 'OFFLINE'
        : isDataFlowing
        ? 'ONLINE'
        : 'STOPPED';

      return {
        id: d.id,
        name: d.name,
        shortCode: d.shortCode,
        zone: d.zone,
        status,
        isConnected,
        isDataFlowing,
        secondsSinceLastData,
        eventCount: conn?.eventCount || 0,
        lastPing: conn?.lastPing || null,
        error: conn?.connectionError || null,
      };
    });
  }
}

export const directEventsEngine = new DirectEventsEngine();
