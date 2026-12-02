import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { getAnalyticsAndTrends, getOverview, getUnifiedDistricts } from './services/aggregator';
import { directCameraPoller } from './services/directCameraPoller';
import { directEventsEngine } from './services/directEventsEngine';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/scc/health', async (_req, res) => {
    const overview = await getOverview(false);
    res.json({
      success: true,
      service: 'Surveillance Command Center (SCC)',
      version: '1.0.0',
      status: 'UP',
      timestamp: new Date().toISOString(),
      sources: overview.sources,
      gateways: directEventsEngine.getDistrictStatuses(),
      camerasPolledAt: directCameraPoller.getLastPollAt(),
    });
  });

  app.get('/api/scc/overview', async (req, res) => {
    try {
      const demo = req.query.demo === 'true';
      const data = await getOverview(demo);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load overview' });
    }
  });

  app.get('/api/scc/districts', async (req, res) => {
    try {
      const demo = req.query.demo === 'true';
      const data = await getUnifiedDistricts(demo);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load districts' });
    }
  });

  app.get('/api/scc/analytics', async (req, res) => {
    try {
      const demo = req.query.demo === 'true';
      const days = Math.min(Math.max(Number(req.query.days) || 14, 1), 60);
      const data = await getAnalyticsAndTrends(days, demo);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Failed to load analytics' });
    }
  });

  app.get('/api/scc/districts/:id/cameras', (req, res) => {
    const id = req.params.id;
    const demo = req.query.demo === 'true';
    if (demo) {
      return res.json({
        success: true,
        data: {
          districtId: id,
          cameras: [
            { channelId: 1, name: `${id.toUpperCase()}_CAM_001`, type: 'VMS', status: 'Online', ip: '10.245.10.11', serverName: `${id.toUpperCase()}_VMS` },
            { channelId: 2, name: `${id.toUpperCase()}_CAM_002`, type: 'TMS', status: 'Online', ip: '10.245.10.12', serverName: `${id.toUpperCase()}_TMS` },
            { channelId: 3, name: `${id.toUpperCase()}_CAM_003`, type: 'VMS', status: 'Offline', ip: '10.245.10.13', serverName: `${id.toUpperCase()}_VMS` },
          ],
        },
      });
    }
    const cameras = directCameraPoller.getDistrictCameras(id);
    return res.json({
      success: true,
      data: {
        districtId: id,
        cameras,
      },
    });
  });

  app.post('/api/scc/cameras/poll', async (_req, res) => {
    try {
      await directCameraPoller.pollAll();
      res.json({ success: true, message: 'Camera poll completed', lastPollAt: directCameraPoller.getLastPollAt() });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Camera poll failed' });
    }
  });

  app.get('/api/scc/cameras/debug', (_req, res) => {
    res.json({
      success: true,
      lastPollAt: directCameraPoller.getLastPollAt(),
      districts: directCameraPoller.getSnapshots(),
    });
  });

  return app;
}
