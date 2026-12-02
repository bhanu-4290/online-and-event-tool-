# Surveillance Command Center (SCC) v1.0.0

Standalone, self-contained surveillance monitoring application that connects **directly** to the 13 district VMS/TMS servers (`https://*.aprtgsccc.com:7443`) using the event-counting and camera-status logic from `360_MOD-and-APK-` and `VMS_reccording-`.

## Ports
- **Backend (`backend/`)**: `http://localhost:1000`
- **Frontend (`frontend/`)**: `http://localhost:2000` (proxies `/api` to `http://localhost:1000`)

## Running Locally

### 1. Backend (Port 1000)
```powershell
cd backend
npm install
npm run dev
```

### 2. Frontend (Port 2000)
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:2000`.
