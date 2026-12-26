import type { DashboardSnapshot, EmergencyRequest, WhatIfSimulation } from '../types/resqtrix.ts';

const DB_NAME = 'resqtrix_offline_v1';
const DB_VERSION = 1;

export type SosSyncStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export interface PendingSosItem {
  localId: string;
  payload: {
    emergencyType: string;
    severity: 'low' | 'moderate' | 'high' | 'critical';
    description: string;
    locationText: string;
    sector: string;
    state: string;
    district: string;
    taluka?: string;
    city: string;
    peopleAffected: number;
    contactInfo?: string;
  };
  createdAt: string;
  updatedAt?: string;
  syncStatus: SosSyncStatus | 'pending_local';
  serverRequestCode?: string;
  lastError?: string;
}

export interface SavedReportItem {
  id: string;
  kind: 'ai_analysis' | 'what_if';
  title: string;
  data: Record<string, unknown>;
  savedAt: string;
}

export interface MultilingualGuidance {
  language: 'en' | 'hi' | 'mr';
  label: string;
  updatedAt: string;
  emergencyContacts: Array<{ name: string; number: string; note: string }>;
  safetyGuides: Array<{ hazard: string; steps: string[] }>;
  checklist: string[];
  firstAid: Array<{ condition: string; action: string }>;
}

export const OFFLINE_GUIDANCE_PACKS: Record<'en' | 'hi' | 'mr', MultilingualGuidance> = {
  en: {
    language: 'en',
    label: 'English',
    updatedAt: 'Stored locally for offline access',
    emergencyContacts: [
      { name: 'National Emergency Helpline (India)', number: '112', note: 'Unified police, fire, and ambulance' },
      { name: 'Ambulance / Medical Emergency', number: '108', note: 'Verify local carrier signal before calling' },
      { name: 'Fire & Rescue Service', number: '101', note: 'Immediate fire or smoke hazard' },
      { name: 'Disaster Management Helpline', number: '1078', note: 'National Disaster Response coordination' },
    ],
    safetyGuides: [
      {
        hazard: 'Flooding',
        steps: [
          'Move immediately to higher ground or an upper floor if water is rising.',
          'Never walk or drive through moving floodwater.',
          'Turn off main electrical breakers only if safe and dry to do so.',
          'Keep drinking water sealed and avoid food exposed to floodwater.',
        ],
      },
      {
        hazard: 'Earthquake',
        steps: [
          'Drop, Cover, and Hold On under sturdy furniture away from glass.',
          'Avoid elevators and damaged stairwells during and after shaking.',
          'Move to an open assembly point once shaking stops.',
          'Expect aftershocks and check for gas odors before using flames.',
        ],
      },
      {
        hazard: 'Fire / Smoke',
        steps: [
          'Stay low beneath smoke and cover nose/mouth with a damp cloth.',
          'Use stairwells rather than elevators; test doors for heat before opening.',
          'Move upwind from the fire perimeter and wait at verified staging zones.',
        ],
      },
    ],
    checklist: [
      'Drinking water (at least 3L per person per day)',
      'Prescription medicines and compact first-aid kit',
      'Battery flashlight, spare batteries, and whistle',
      'Copies of IDs in a waterproof pouch',
      'Fully charged phone power bank',
      'Non-perishable ready-to-eat food',
    ],
    firstAid: [
      {
        condition: 'Minor Bleeding',
        action: 'Apply steady direct pressure with a clean cloth for 5–10 minutes and elevate if comfortable.',
      },
      {
        condition: 'Minor Burns',
        action: 'Cool under clean running water for 10–15 minutes. Do not apply ice, oil, or break blisters.',
      },
      {
        condition: 'Heat Exhaustion / Dehydration',
        action: 'Move to shade, loosen clothing, and give small sips of clean water or oral rehydration solution.',
      },
    ],
  },
  hi: {
    language: 'hi',
    label: 'हिंदी (Hindi)',
    updatedAt: 'ऑफ़लाइन उपयोग के लिए डिवाइस पर सहेजा गया',
    emergencyContacts: [
      { name: 'राष्ट्रीय आपातकालीन हेल्पलाइन', number: '112', note: 'पुलिस, अग्निशमन और एम्बुलेंस' },
      { name: 'एम्बुलेंस सेवा', number: '108', note: 'कॉल करने से पहले नेटवर्क सिग्नल जाँचें' },
      { name: 'अग्निशमन सेवा', number: '101', note: 'आग या धुएँ के खतरे के लिए' },
      { name: 'आपदा प्रबंधन हेल्पलाइन', number: '1078', note: 'आपातकालीन सहायता समन्वय' },
    ],
    safetyGuides: [
      {
        hazard: 'बाढ़ (Flood)',
        steps: [
          'पानी बढ़ने पर तुरंत ऊँचे स्थान या ऊपरी मंजिल पर जाएँ।',
          'बहते पानी में पैदल या वाहन से प्रवेश न करें।',
          'सुरक्षित होने पर ही मुख्य बिजली स्विच बंद करें।',
          'पीने का पानी ढक कर रखें और दूषित भोजन से बचें।',
        ],
      },
      {
        hazard: 'भूकंप (Earthquake)',
        steps: [
          'झुके रहें, सुरक्षित मेज़ के नीचे छिपें और कसकर पकड़े रहें।',
          'काँच की खिड़कियों और लिफ्ट से दूर रहें।',
          'कंपन रुकने पर खुले सुरक्षित स्थान पर जाएँ।',
        ],
      },
      {
        hazard: 'आग और धुआँ (Fire)',
        steps: [
          'धुएँ से बचने के लिए नीचे झुककर चलें और गीले कपड़े से मुँह ढकें।',
          'लिफ्ट का उपयोग न करें, सीढ़ियों से बाहर निकलें।',
          'हवा की विपरीत दिशा में सुरक्षित दूरी पर रहें।',
        ],
      },
    ],
    checklist: [
      'पीने का साफ पानी (कम से कम 3 लीटर प्रति व्यक्ति)',
      'जरूरी दवाइयाँ और प्राथमिक उपचार किट',
      'टॉर्च, अतिरिक्त बैटरी और सीटी',
      'पहचान पत्र की प्रतियाँ वाटरप्रूफ थैली में',
      'चार्ज किया हुआ पावर बैंक',
      'सूखा और तुरंत खाने योग्य भोजन',
    ],
    firstAid: [
      {
        condition: 'हल्का रक्तस्राव',
        action: 'साफ कपड़े से 5–10 मिनट तक सीधा दबाव बनाए रखें।',
      },
      {
        condition: 'हल्की जलन',
        action: '10–15 मिनट तक साफ ठंडे पानी से धोएँ; बर्फ या तेल न लगाएँ।',
      },
      {
        condition: 'निर्जलीकरण / गर्मी',
        action: 'छाया में आराम करें और थोड़ा-थोड़ा ORS या साफ पानी पिएँ।',
      },
    ],
  },
  mr: {
    language: 'mr',
    label: 'मराठी (Marathi)',
    updatedAt: 'ऑफलाइन वापरासाठी डिव्हाइसवर जतन केले',
    emergencyContacts: [
      { name: 'राष्ट्रीय आपत्कालीन हेल्पलाइन', number: '112', note: 'पोलीस, अग्निशमन आणि रुग्णवाहिका' },
      { name: 'रुग्णवाहिका सेवा', number: '108', note: 'कॉल करण्यापूर्वी सिग्नल तपासा' },
      { name: 'अग्निशमन दल', number: '101', note: 'आग किंवा धुराच्या धोक्यासाठी' },
      { name: 'आपत्ती व्यवस्थापन हेल्पलाइन', number: '1078', note: 'आपत्कालीन समन्वय' },
    ],
    safetyGuides: [
      {
        hazard: 'पूर (Flood)',
        steps: [
          'पाणी वाढत असल्यास त्वरित उंच जागेवर किंवा वरच्या मजल्यावर जा.',
          'वाहत्या पाण्यातून चालणे किंवा वाहन चालवणे टाळा.',
          'सुरक्षित असल्यासच मुख्य वीजपुरवठा बंद करा.',
          'स्वच्छ पिण्याचे पाणी बंद डब्यात ठेवा.',
        ],
      },
      {
        hazard: 'भूकंप (Earthquake)',
        steps: [
          'मजबूत टेबलखाली आश्रय घ्या आणि काचेपासून दूर राहा.',
          'लिफ्टचा वापर करू नका; कंपन थांबल्यावर मोकळ्या जागेवर या.',
          'नंतरच्या धक्क्यांपासून सावध राहा.',
        ],
      },
      {
        hazard: 'आग व धूर (Fire)',
        steps: [
          'धुरापासून वाचण्यासाठी खाली वाकून चला आणि ओल्या कापडाने नाक-तोंड झाका.',
          'लिफ्टऐवजी जिन्याचा वापर करा.',
          'सुरक्षित अंतरावर वाऱ्याच्या विरुद्ध दिशेला थांबा.',
        ],
      },
    ],
    checklist: [
      'स्वच्छ पिण्याचे पाणी (दिवसाला किमान 3 लिटर प्रति व्यक्ती)',
      'आवश्यक औषधे व प्रथमोपचार पेटी',
      'टॉर्च, अतिरिक्त बॅटरी आणि शिट्टी',
      'ओळखपत्रांच्या प्रती वॉटरप्रूफ पिशवीत',
      'चार्ज केलेला पॉवर बँक',
      'टिकाऊ व तयार अन्न',
    ],
    firstAid: [
      {
        condition: 'किरकोळ रक्तस्राव',
        action: 'स्वच्छ कापडाने 5–10 मिनिटे जखमेवर हलका दाब द्या.',
      },
      {
        condition: 'किरकोळ भाजणे',
        action: '10–15 मिनिटे स्वच्छ थंड पाण्याखाली ठेवा; बर्फ किंवा तेल लावू नका.',
      },
      {
        condition: 'उष्माघात / पाणी कमी होणे',
        action: 'सावलीत बसा आणि थोडे-थोडे ORS किंवा स्वच्छ पाणी प्या.',
      },
    ],
  },
};

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('pendingSos')) {
        db.createObjectStore('pendingSos', { keyPath: 'localId' });
      }
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('savedReports')) {
        db.createObjectStore('savedReports', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction('kv', 'readonly');
      const store = tx.objectStore('kv');
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result?.value as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful fallback if IndexedDB disabled
  }
}

export async function cacheDashboardSnapshot(snapshot: DashboardSnapshot): Promise<void> {
  await kvSet('dashboard_snapshot', snapshot);
  await kvSet('last_sync_at', snapshot.syncedAt || new Date().toISOString());
}

export async function getCachedDashboardSnapshot(): Promise<DashboardSnapshot | null> {
  return kvGet<DashboardSnapshot>('dashboard_snapshot');
}

export async function getLastSyncAt(): Promise<string | null> {
  return kvGet<string>('last_sync_at');
}

export async function setLastSyncAt(iso: string): Promise<void> {
  await kvSet('last_sync_at', iso);
}

export async function cacheGuidancePacks(): Promise<void> {
  await kvSet('guidance_packs', OFFLINE_GUIDANCE_PACKS);
}

export async function getCachedGuidancePacks(): Promise<Record<'en' | 'hi' | 'mr', MultilingualGuidance>> {
  const cached = await kvGet<Record<'en' | 'hi' | 'mr', MultilingualGuidance>>('guidance_packs');
  return cached ?? OFFLINE_GUIDANCE_PACKS;
}

export async function getChecklistProgress(): Promise<Record<string, boolean>> {
  return (await kvGet<Record<string, boolean>>('checklist_progress')) ?? {};
}

export async function setChecklistProgress(progress: Record<string, boolean>): Promise<void> {
  await kvSet('checklist_progress', progress);
}

export async function cacheEmergencyRequests(items: EmergencyRequest[]): Promise<void> {
  await kvSet('cached_requests', items);
}

export async function getCachedEmergencyRequests(): Promise<EmergencyRequest[]> {
  return (await kvGet<EmergencyRequest[]>('cached_requests')) ?? [];
}

export async function cacheSimulations(items: WhatIfSimulation[]): Promise<void> {
  await kvSet('cached_simulations', items);
}

export async function getCachedSimulations(): Promise<WhatIfSimulation[]> {
  return (await kvGet<WhatIfSimulation[]>('cached_simulations')) ?? [];
}

export async function savePendingSos(item: PendingSosItem): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('pendingSos', 'readwrite');
    tx.objectStore('pendingSos').put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listPendingSos(): Promise<PendingSosItem[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<PendingSosItem[]>((resolve, reject) => {
      const tx = db.transaction('pendingSos', 'readonly');
      const req = tx.objectStore('pendingSos').getAll();
      req.onsuccess = () => {
        const rows = (req.result as PendingSosItem[]) ?? [];
        rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removePendingSos(localId: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('pendingSos', 'readwrite');
    tx.objectStore('pendingSos').delete(localId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveLocalReport(report: SavedReportItem): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('savedReports', 'readwrite');
    tx.objectStore('savedReports').put(report);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listLocalReports(): Promise<SavedReportItem[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<SavedReportItem[]>((resolve, reject) => {
      const tx = db.transaction('savedReports', 'readonly');
      const req = tx.objectStore('savedReports').getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedReportItem[]) ?? [];
        rows.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function clearAllOfflineCache(): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['kv', 'savedReports'], 'readwrite');
    tx.objectStore('kv').clear();
    tx.objectStore('savedReports').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
