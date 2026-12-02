import fs from 'fs';
import path from 'path';
import { CameraTrendPoint, EventDayTrend } from '../types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const EVENTS_FILE = path.join(DATA_DIR, 'daily_stats.json');
const CAMERAS_FILE = path.join(DATA_DIR, 'camera_history.json');

interface DailyEventRecord {
  date: string;
  totalEvents: number;
  itmsTotal: number;
  ivmsTotal: number;
  faceRecognitionTotal: number;
  breakdown: Record<string, number>;
  districtCounts: Record<string, number>;
}

function normalizeEventTime(rawTime?: string | Date): string | Date | undefined {
  if (typeof rawTime !== 'string' || !rawTime.trim()) return rawTime;
  const value = rawTime.trim();
  const local = value.match(/^(\d{2})-(\d{2})-(\d{4})[ T](\d{2}:\d{2}(?::\d{2})?)$/);
  if (!local) return value;
  const time = local[4].length === 5 ? `${local[4]}:00` : local[4];
  return `${local[3]}-${local[2]}-${local[1]}T${time}+05:30`;
}

function istDateString(input?: string | Date): string {
  const normalized = normalizeEventTime(input);
  const d = normalized ? new Date(normalized) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  }
  return new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

class DailyStatsStore {
  private eventDays: Record<string, DailyEventRecord> = {};
  private cameraHistory: Record<string, CameraTrendPoint> = {};
  private dirty = false;

  constructor() {
    this.ensureDir();
    this.load();
    setInterval(() => this.flush(), 5000).unref();
  }

  private ensureDir() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  private load() {
    try {
      if (fs.existsSync(EVENTS_FILE)) {
        this.eventDays = JSON.parse(fs.readFileSync(EVENTS_FILE, 'utf-8')) || {};
      }
    } catch {
      this.eventDays = {};
    }
    try {
      if (fs.existsSync(CAMERAS_FILE)) {
        this.cameraHistory = JSON.parse(fs.readFileSync(CAMERAS_FILE, 'utf-8')) || {};
      }
    } catch {
      this.cameraHistory = {};
    }
  }

  public flush() {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      this.pruneOldDays(60);
      this.ensureDir();
      fs.writeFileSync(EVENTS_FILE, JSON.stringify(this.eventDays, null, 2));
      fs.writeFileSync(CAMERAS_FILE, JSON.stringify(this.cameraHistory, null, 2));
    } catch {
      // ignore write error
    }
  }

  private pruneOldDays(keepDays: number) {
    const cutoff = new Date(Date.now() + 5.5 * 3600 * 1000);
    cutoff.setUTCDate(cutoff.getUTCDate() - keepDays);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    for (const dateKey of Object.keys(this.eventDays)) {
      if (dateKey < cutoffStr) {
        delete this.eventDays[dateKey];
      }
    }
    for (const dateKey of Object.keys(this.cameraHistory)) {
      if (dateKey < cutoffStr) {
        delete this.cameraHistory[dateKey];
      }
    }
  }

  public getCurrentIstDate(): string {
    return istDateString();
  }

  public isTodayEvent(eventTime?: string): boolean {
    if (!eventTime) return true;
    return istDateString(eventTime) === istDateString();
  }

  public recordEvent(params: {
    eventTime?: string;
    districtName: string;
    serverType: 'ITMS' | 'IVMS';
    analyticsKey: string;
  }) {
    const dateKey = istDateString(params.eventTime);
    if (!this.eventDays[dateKey]) {
      this.eventDays[dateKey] = {
        date: dateKey,
        totalEvents: 0,
        itmsTotal: 0,
        ivmsTotal: 0,
        faceRecognitionTotal: 0,
        breakdown: {},
        districtCounts: {},
      };
    }

    const rec = this.eventDays[dateKey];
    rec.totalEvents += 1;
    if (params.serverType === 'ITMS') rec.itmsTotal += 1;
    else rec.ivmsTotal += 1;
    if (params.analyticsKey === 'faceRecognition') rec.faceRecognitionTotal += 1;

    rec.breakdown[params.analyticsKey] = (rec.breakdown[params.analyticsKey] || 0) + 1;
    rec.districtCounts[params.districtName] = (rec.districtCounts[params.districtName] || 0) + 1;
    this.dirty = true;
  }

  public recordCameraSnapshot(availabilityPct: number) {
    const dateKey = istDateString();
    this.cameraHistory[dateKey] = {
      date: dateKey,
      recordingPercentage: Number(availabilityPct.toFixed(2)),
      minTarget: 96.0,
      targetPercentage: 98.0,
    };
    this.dirty = true;
  }

  public getTodayStats() {
    const today = istDateString();
    return (
      this.eventDays[today] || {
        date: today,
        totalEvents: 0,
        itmsTotal: 0,
        ivmsTotal: 0,
        faceRecognitionTotal: 0,
        breakdown: {},
        districtCounts: {},
      }
    );
  }

  public getDayWiseTrends(daysLimit = 14): EventDayTrend[] {
    const limit = Math.min(Math.max(daysLimit, 1), 60);
    const todayStr = istDateString();
    const today = new Date(`${todayStr}T00:00:00Z`);
    const result: EventDayTrend[] = [];

    for (let i = 0; i < limit; i++) {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const stored = this.eventDays[iso];
      const dayName = d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });

      result.push({
        date: iso,
        formattedDate: iso,
        dayName,
        relativeLabel: i === 0 ? 'Today' : i === 1 ? 'Yesterday' : iso,
        totalEvents: stored?.totalEvents || 0,
        itmsTotal: stored?.itmsTotal || 0,
        ivmsTotal: stored?.ivmsTotal || 0,
        faceRecognitionTotal: stored?.faceRecognitionTotal || 0,
        breakdown: stored?.breakdown || {},
      });
    }
    return result;
  }

  public getCameraTrends(daysLimit = 14): CameraTrendPoint[] {
    return Object.values(this.cameraHistory)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-daysLimit);
  }
}

export const dailyStatsStore = new DailyStatsStore();
