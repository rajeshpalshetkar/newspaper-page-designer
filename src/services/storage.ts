import type { NewspaperProject } from '../types/newspaper';

const DB_NAME = 'newspaper_dtp_studio_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_ASSETS = 'assets';
const STORE_META = 'meta';

export interface StoredAsset {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  width: number;
  height: number;
  createdAt: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  newspaperTitle: string;
  pageSize: NewspaperProject['pageSize'];
  orientation: NewspaperProject['orientation'];
  pageCount: number;
  updatedAt: string;
  createdAt: string;
}

/**
 * Storage provider interface designed so a future Cloud Backup sync provider
 * can implement the exact same async contract alongside IndexedDB.
 */
export interface ProjectStorageAdapter {
  listProjects(): Promise<ProjectSummary[]>;
  getProject(id: string): Promise<NewspaperProject | null>;
  saveProject(project: NewspaperProject): Promise<void>;
  deleteProject(id: string): Promise<void>;
  getActiveProjectId(): Promise<string | null>;
  setActiveProjectId(id: string): Promise<void>;
  saveAsset(asset: StoredAsset): Promise<void>;
  getAsset(id: string): Promise<StoredAsset | null>;
  getProjectAssets(projectId: string): Promise<StoredAsset[]>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        const assetStore = db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
        assetStore.createIndex('byProject', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class IndexedDbStorageAdapter implements ProjectStorageAdapter {
  async listProjects(): Promise<ProjectSummary[]> {
    const db = await openDb();
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const all = await idbReq<NewspaperProject[]>(tx.objectStore(STORE_PROJECTS).getAll());
    db.close();
    return all
      .map((p) => ({
        id: p.id,
        name: p.name,
        newspaperTitle: p.newspaperTitle,
        pageSize: p.pageSize,
        orientation: p.orientation,
        pageCount: p.pages.length,
        updatedAt: p.updatedAt,
        createdAt: p.createdAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getProject(id: string): Promise<NewspaperProject | null> {
    const db = await openDb();
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const found = await idbReq<NewspaperProject | undefined>(tx.objectStore(STORE_PROJECTS).get(id));
    db.close();
    return found ?? null;
  }

  async saveProject(project: NewspaperProject): Promise<void> {
    const db = await openDb();
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    await idbReq(tx.objectStore(STORE_PROJECTS).put(project));
    db.close();
  }

  async deleteProject(id: string): Promise<void> {
    const db = await openDb();
    const tx = db.transaction([STORE_PROJECTS, STORE_ASSETS], 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    const assetIdx = tx.objectStore(STORE_ASSETS).index('byProject');
    const assets = await idbReq<StoredAsset[]>(assetIdx.getAll(id));
    for (const asset of assets) {
      tx.objectStore(STORE_ASSETS).delete(asset.id);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }

  async getActiveProjectId(): Promise<string | null> {
    const db = await openDb();
    const tx = db.transaction(STORE_META, 'readonly');
    const row = await idbReq<{ key: string; value: string } | undefined>(
      tx.objectStore(STORE_META).get('activeProjectId')
    );
    db.close();
    return row?.value ?? null;
  }

  async setActiveProjectId(id: string): Promise<void> {
    const db = await openDb();
    const tx = db.transaction(STORE_META, 'readwrite');
    await idbReq(tx.objectStore(STORE_META).put({ key: 'activeProjectId', value: id }));
    db.close();
  }

  async saveAsset(asset: StoredAsset): Promise<void> {
    const db = await openDb();
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    await idbReq(tx.objectStore(STORE_ASSETS).put(asset));
    db.close();
  }

  async getAsset(id: string): Promise<StoredAsset | null> {
    const db = await openDb();
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const found = await idbReq<StoredAsset | undefined>(tx.objectStore(STORE_ASSETS).get(id));
    db.close();
    return found ?? null;
  }

  async getProjectAssets(projectId: string): Promise<StoredAsset[]> {
    const db = await openDb();
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const idx = tx.objectStore(STORE_ASSETS).index('byProject');
    const list = await idbReq<StoredAsset[]>(idx.getAll(projectId));
    db.close();
    return list;
  }
}

export const storage = new IndexedDbStorageAdapter();

export interface ProjectJsonBundle {
  format: 'newspaper-dtp-studio-backup';
  schemaVersion: number;
  exportedAt: string;
  project: NewspaperProject;
  assets: StoredAsset[];
}

export async function exportProjectBundle(project: NewspaperProject): Promise<string> {
  const assets = await storage.getProjectAssets(project.id);
  const bundle: ProjectJsonBundle = {
    format: 'newspaper-dtp-studio-backup',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    project,
    assets,
  };
  return JSON.stringify(bundle, null, 2);
}

export async function importProjectBundle(rawJson: string): Promise<NewspaperProject> {
  const parsed = JSON.parse(rawJson);
  let project: NewspaperProject | null = null;
  let assets: StoredAsset[] = [];

  if (parsed?.format === 'newspaper-dtp-studio-backup' && parsed.project) {
    project = parsed.project as NewspaperProject;
    assets = Array.isArray(parsed.assets) ? (parsed.assets as StoredAsset[]) : [];
  } else if (parsed?.pages && Array.isArray(parsed.pages)) {
    project = parsed as NewspaperProject;
  }

  if (!project || !Array.isArray(project.pages) || project.pages.length === 0) {
    throw new Error('अवैध Newspaper Project JSON फाइल.');
  }

  // Assign a fresh ID if a project with same ID already exists so we never silently overwrite
  const existing = await storage.getProject(project.id);
  const importedId = existing ? `proj-${Date.now().toString(36)}` : project.id;
  const normalizedProject: NewspaperProject = {
    ...project,
    id: importedId,
    name: existing ? `${project.name} (Restored)` : project.name,
    updatedAt: new Date().toISOString(),
  };

  await storage.saveProject(normalizedProject);
  for (const asset of assets) {
    await storage.saveAsset({
      ...asset,
      projectId: importedId,
    });
  }
  await storage.setActiveProjectId(importedId);
  return normalizedProject;
}
