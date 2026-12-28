import firebaseConfig from '../../firebase-applet-config.json';
import type { ComicEpisode, ComicPanel, ComicWork } from '../types';

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

interface FirestoreRestQueryRow {
  document?: FirestoreRestDocument;
}

const REST_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

function decodeRestValue(value: FirestoreRestValue): unknown {
  if ('stringValue' in value) return value.stringValue ?? '';
  if ('integerValue' in value) {
    const num = Number.parseInt(value.integerValue ?? '0', 10);
    return Number.isFinite(num) ? num : 0;
  }
  if ('doubleValue' in value) return value.doubleValue ?? 0;
  if ('booleanValue' in value) return Boolean(value.booleanValue);
  if ('nullValue' in value) return null;
  if ('timestampValue' in value && value.timestampValue) {
    const ms = Date.parse(value.timestampValue);
    return Number.isFinite(ms) ? { seconds: Math.floor(ms / 1000) } : value.timestampValue;
  }
  if ('arrayValue' in value) {
    return (value.arrayValue?.values ?? []).map(decodeRestValue);
  }
  if ('mapValue' in value) {
    return decodeRestFields(value.mapValue?.fields);
  }
  return undefined;
}

function decodeRestFields(
  fields?: Record<string, FirestoreRestValue>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [key, val] of Object.entries(fields)) {
    out[key] = decodeRestValue(val);
  }
  return out;
}

async function runRestQuery(
  parentSubpath: string,
  structuredQuery: Record<string, unknown>,
  timeoutMs = 10000,
): Promise<Record<string, unknown>[]> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = `${REST_BASE}${parentSubpath}:runQuery?key=${encodeURIComponent(
      firebaseConfig.apiKey,
    )}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Firestore REST HTTP ${response.status}`);
    }

    const rows = (await response.json()) as FirestoreRestQueryRow[];
    if (!Array.isArray(rows)) return [];

    return rows
      .filter((row): row is { document: FirestoreRestDocument } => Boolean(row?.document?.fields))
      .map((row) => decodeRestFields(row.document.fields));
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchPublishedComicsRest(maxItems = 30): Promise<ComicWork[]> {
  const docs = await runRestQuery('', {
    from: [{ collectionId: 'comics' }],
    where: {
      fieldFilter: {
        field: { fieldPath: 'status' },
        op: 'EQUAL',
        value: { stringValue: 'published' },
      },
    },
    limit: maxItems,
  });

  return (docs as unknown as ComicWork[]).sort((a, b) => {
    const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
    const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
    return bSec - aSec;
  });
}

export async function fetchComicEpisodesRest(comicId: string): Promise<ComicEpisode[]> {
  const docs = await runRestQuery(`/comics/${encodeURIComponent(comicId)}`, {
    from: [{ collectionId: 'episodes' }],
    orderBy: [{ field: { fieldPath: 'number' }, direction: 'ASCENDING' }],
    limit: 50,
  });

  return docs as unknown as ComicEpisode[];
}

export async function fetchEpisodePanelsRest(
  comicId: string,
  episodeId: string,
  maxPanels: number,
): Promise<ComicPanel[]> {
  const docs = await runRestQuery(
    `/comics/${encodeURIComponent(comicId)}/episodes/${encodeURIComponent(episodeId)}`,
    {
      from: [{ collectionId: 'panels' }],
      orderBy: [{ field: { fieldPath: 'order' }, direction: 'ASCENDING' }],
      limit: maxPanels,
    },
  );

  return docs as unknown as ComicPanel[];
}
