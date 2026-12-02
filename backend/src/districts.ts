export interface DistrictServer {
  sId: number;
  serverName: string;
  type: 'VMS' | 'TMS';
}

export interface DistrictEndpointConfig {
  id: string;
  name: string;
  shortCode: string;
  zone: string;
  urls: string[];
  tmsServerId: number;
  vmsServerId: number;
  servers: DistrictServer[];
}

export const AP_DISTRICT_ENDPOINTS: DistrictEndpointConfig[] = [
  {
    id: 'srikakulam',
    name: 'Srikakulam',
    shortCode: 'SKL',
    zone: 'North Coastal',
    urls: ['https://srikakulam.aprtgsccc.com:7443', 'https://172.30.51.81:7443'],
    tmsServerId: 100,
    vmsServerId: 101,
    servers: [
      { sId: 101, serverName: 'SRI_VMS', type: 'VMS' },
      { sId: 100, serverName: 'SRI_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'vizianagaram',
    name: 'Vizianagaram',
    shortCode: 'VZM',
    zone: 'North Coastal',
    urls: ['https://vizainagaram.aprtgsccc.com:7443', 'https://vizianagaram.aprtgsccc.com:7443', 'https://172.30.48.81:7443'],
    tmsServerId: 1000,
    vmsServerId: 111,
    servers: [
      { sId: 111, serverName: 'VZM_VMS', type: 'VMS' },
      { sId: 1000, serverName: 'VZM_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'visakhapatnam',
    name: 'Visakhapatnam',
    shortCode: 'VSP',
    zone: 'North Coastal',
    urls: ['https://vizag.aprtgsccc.com:7443', 'https://visakhapatnam.aprtgsccc.com:7443', 'https://172.30.48.153:7443'],
    tmsServerId: 10,
    vmsServerId: 1,
    servers: [
      { sId: 1, serverName: 'VIS_VMS', type: 'VMS' },
      { sId: 10, serverName: 'VIS_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'east_godavari',
    name: 'East Godavari',
    shortCode: 'EGD',
    zone: 'Godavari Delta',
    urls: ['https://eastgodavari.aprtgsccc.com:7443', 'https://172.30.48.214:7443'],
    tmsServerId: 10,
    vmsServerId: 1,
    servers: [
      { sId: 1, serverName: 'EGD_VMS', type: 'VMS' },
      { sId: 10, serverName: 'EGD_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'west_godavari',
    name: 'West Godavari',
    shortCode: 'WGD',
    zone: 'Godavari Delta',
    urls: ['https://westgodavari.aprtgsccc.com:7443', 'https://172.30.49.20:7443'],
    tmsServerId: 10,
    vmsServerId: 1,
    servers: [
      { sId: 1, serverName: 'WG_VMS', type: 'VMS' },
      { sId: 10, serverName: 'WG_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'krishna',
    name: 'Krishna',
    shortCode: 'KRI',
    zone: 'Central Andhra',
    urls: ['https://krishna.aprtgsccc.com:7443', 'https://172.30.114.174:7443'],
    tmsServerId: 100,
    vmsServerId: 11,
    servers: [
      { sId: 11, serverName: 'KRI_VMS', type: 'VMS' },
      { sId: 100, serverName: 'KRI_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'guntur',
    name: 'Guntur',
    shortCode: 'GNT',
    zone: 'Central Andhra',
    urls: ['https://guntur.aprtgsccc.com:7443', 'https://172.30.49.150:7443'],
    tmsServerId: 101,
    vmsServerId: 110,
    servers: [
      { sId: 110, serverName: 'GNT_VMS', type: 'VMS' },
      { sId: 101, serverName: 'GNT_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'prakasam',
    name: 'Prakasam',
    shortCode: 'PRK',
    zone: 'South Coastal',
    urls: ['https://prakasam.aprtgsccc.com:7443', 'https://172.30.49.213:7443'],
    tmsServerId: 100,
    vmsServerId: 11,
    servers: [
      { sId: 11, serverName: 'PRA_VMS', type: 'VMS' },
      { sId: 100, serverName: 'PRA_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'nellore',
    name: 'Nellore',
    shortCode: 'NLR',
    zone: 'South Coastal',
    urls: ['https://nellore.aprtgsccc.com:7443', 'https://172.30.50.20:7443'],
    tmsServerId: 100,
    vmsServerId: 11,
    servers: [
      { sId: 11, serverName: 'NEL_VMS', type: 'VMS' },
      { sId: 100, serverName: 'NEL_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'chittoor',
    name: 'Chittoor',
    shortCode: 'CTR',
    zone: 'Rayalaseema',
    urls: ['https://chittoor.aprtgsccc.com:7443', 'https://172.30.50.219:7443'],
    tmsServerId: 10,
    vmsServerId: 1,
    servers: [
      { sId: 1, serverName: 'CTR_VMS', type: 'VMS' },
      { sId: 10, serverName: 'CTR_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'anantapur',
    name: 'Ananthapur',
    shortCode: 'ATP',
    zone: 'Rayalaseema',
    urls: ['https://ananthapur.aprtgsccc.com:7443', 'https://anantapur.aprtgsccc.com:7443', 'https://172.30.51.21:7443'],
    tmsServerId: 10,
    vmsServerId: 1,
    servers: [
      { sId: 1, serverName: 'ATP_VMS', type: 'VMS' },
      { sId: 10, serverName: 'ATP_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'kadapa',
    name: 'Kadapa',
    shortCode: 'KDP',
    zone: 'Rayalaseema',
    urls: ['https://kadapa.aprtgsccc.com:7443', 'https://172.30.50.149:7443'],
    tmsServerId: 10,
    vmsServerId: 1,
    servers: [
      { sId: 1, serverName: 'KDP_VMS', type: 'VMS' },
      { sId: 10, serverName: 'KDP_TMS', type: 'TMS' },
    ],
  },
  {
    id: 'kurnool',
    name: 'Kurnool',
    shortCode: 'KNL',
    zone: 'Rayalaseema',
    urls: ['https://kurnool.aprtgsccc.com:7443', 'https://172.30.50.85:7443'],
    tmsServerId: 10,
    vmsServerId: 1,
    servers: [
      { sId: 1, serverName: 'KNL_VMS', type: 'VMS' },
      { sId: 10, serverName: 'KNL_TMS', type: 'TMS' },
    ],
  },
];
