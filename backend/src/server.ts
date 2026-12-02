import { createApp } from './app';
import { config } from './config';
import { directCameraPoller } from './services/directCameraPoller';
import { directEventsEngine } from './services/directEventsEngine';

const app = createApp();

app.listen(config.port, () => {
  console.log(`[SCC Backend] Surveillance Command Center API listening on http://localhost:${config.port}`);
  directEventsEngine.start();
  directCameraPoller.start();
});
