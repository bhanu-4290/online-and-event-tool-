import assert from 'node:assert/strict';
import test from 'node:test';
import { getAnalyticsAndTrends, getOverview, getUnifiedDistricts } from './services/aggregator';

test('getOverview returns demo camera and event metrics when demoMode=true', async () => {
  const overview = await getOverview(true);
  assert.equal(overview.demoMode, true);
  assert.ok(overview.cameras);
  assert.ok(overview.events);
  assert.equal(
    overview.cameras.onlineCameras + overview.cameras.offlineCameras + overview.cameras.unknownCameras,
    overview.cameras.totalCameras
  );
  assert.ok(overview.events.todayTotal > 0);
  assert.ok(overview.events.gatewayTotalEvents > 0);
});

test('getUnifiedDistricts merges camera and event telemetry per district', async () => {
  const result = await getUnifiedDistricts(true);
  assert.equal(result.demoMode, true);
  assert.ok(result.districts.length >= 5);
  const first = result.districts[0];
  assert.ok(first.cameras);
  assert.ok(first.events);
  assert.equal(typeof first.events.todayCount, 'number');
  assert.equal(typeof first.events.gatewayCount, 'number');
});

test('getAnalyticsAndTrends dynamically builds analytics metrics and trends', async () => {
  const result = await getAnalyticsAndTrends(7, true);
  assert.equal(result.eventTrends.length, 7);
  assert.equal(result.cameraTrends.length, 7);
  assert.ok(result.analytics.some((a) => a.label === 'ANPR / LPR'));
  assert.ok(result.analytics.some((a) => a.label === 'FRS / Face Recognition'));
});
