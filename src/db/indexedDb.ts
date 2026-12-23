import Decimal from 'decimal.js';
import {
  ALL_CURRENCY_CODES,
  createDefaultRateMap,
  DEFAULT_ELASTIC_CURRENCY,
  isCurrencyCode,
  isElasticCurrency,
  rateStorageKey,
} from '../domain/currencies';
import { validateProductInput } from '../domain/validator';
import type {
  AppSettings,
  BackupImage,
  BackupV1,
  ImageRecord,
  ProductRecord,
} from '../types/models';

const DB_NAME = 'overseas_price_memo_v1';
const DB_VERSION = 1;
const SETTINGS_ID = 'global';

const DEFAULT_SETTINGS: AppSettings = {
  id: SETTINGS_ID,
  ...createDefaultRateMap(),
  defaultRateCNY: '1',
  elasticCurrency: DEFAULT_ELASTIC_CURRENCY,
  dataVersion: 1,
};

const CURRENCIES = new Set<string>(ALL_CURRENCY_CODES);
const TAGS = new Set(['自留', '帮带', '已买']);

let dbInstance: IDBDatabase | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseFiniteDecimal(value: unknown): Decimal | null {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return null;
  }
  const text = typeof value === 'number' ? String(value) : value.trim();
  if (text === '') {
    return null;
  }
  try {
    const parsed = new Decimal(text);
    return parsed.isFinite() ? parsed : null;
  } catch {
    return null;
  }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const mimeType = blob.type || 'application/octet-stream';
  return `data:${mimeType};base64,${btoa(binary)}`;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || commaIndex < 0) {
    throw new Error('图片 dataUrl 非法');
  }

  const header = dataUrl.slice(0, commaIndex);
  const payload = dataUrl.slice(commaIndex + 1);
  const mimeMatch = header.match(/^data:([^;,]*)/);
  const mimeType = mimeMatch?.[1] || 'application/octet-stream';

  if (header.includes(';base64')) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  return new Blob([decodeURIComponent(payload)], { type: mimeType });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('products')) {
        const products = db.createObjectStore('products', { keyPath: 'id' });
        products.createIndex('idx_recordDate', 'recordDate', { unique: false });
        products.createIndex('idx_createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('images')) {
        db.createObjectStore('images', { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        if (dbInstance === db) {
          dbInstance = null;
          dbPromise = null;
        }
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export function initDb(): Promise<IDBDatabase> {
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }
  if (!dbPromise) {
    dbPromise = openDatabase()
      .then((db) => {
        dbInstance = db;
        return db;
      })
      .catch((error: unknown) => {
        dbPromise = null;
        throw error;
      });
  }
  return dbPromise;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  dbPromise = null;
}

function readRate(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const parsed = parseFiniteDecimal(value);
  if (parsed === null || parsed.lte(0)) {
    return fallback;
  }
  return value;
}

export function normalizeAppSettings(value: unknown): AppSettings {
  const source = isRecord(value) ? value : {};
  const defaults = createDefaultRateMap();
  const next: AppSettings = {
    ...DEFAULT_SETTINGS,
    id: SETTINGS_ID,
    defaultRateCNY: '1',
    elasticCurrency: isElasticCurrency(String(source.elasticCurrency ?? ''))
      ? (source.elasticCurrency as AppSettings['elasticCurrency'])
      : DEFAULT_ELASTIC_CURRENCY,
    dataVersion:
      typeof source.dataVersion === 'number' && Number.isFinite(source.dataVersion)
        ? source.dataVersion
        : 1,
  };

  for (const code of ALL_CURRENCY_CODES) {
    if (code === 'CNY') {
      continue;
    }
    const key = rateStorageKey(code);
    if (key === 'defaultRateCNY') {
      continue;
    }
    next[key] = readRate(source[key], defaults[key]);
  }

  return next;
}

function settingsNeedPersist(existing: unknown, normalized: AppSettings): boolean {
  if (!isRecord(existing)) {
    return true;
  }
  return JSON.stringify(normalizeAppSettings(existing)) !== JSON.stringify(existing)
    || existing.elasticCurrency !== normalized.elasticCurrency;
}

export async function getSettings(): Promise<AppSettings> {
  const db = await initDb();
  const tx = db.transaction('settings', 'readwrite');
  const store = tx.objectStore('settings');
  const existing = await requestToPromise(store.get(SETTINGS_ID) as IDBRequest<unknown>);
  if (existing) {
    const normalized = normalizeAppSettings(existing);
    if (settingsNeedPersist(existing, normalized)) {
      store.put(normalized);
    }
    await transactionDone(tx);
    return normalized;
  }

  store.put(DEFAULT_SETTINGS);
  await transactionDone(tx);
  return { ...DEFAULT_SETTINGS };
}

export async function saveSettings(
  patch: Partial<AppSettings>,
): Promise<AppSettings> {
  const current = await getSettings();
  const next = normalizeAppSettings({
    ...current,
    ...patch,
    defaultRateCNY: '1',
    id: SETTINGS_ID,
  });

  const db = await initDb();
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put(next);
  await transactionDone(tx);
  return next;
}

export async function getProductsByDate(recordDate: string): Promise<ProductRecord[]> {
  const db = await initDb();
  const tx = db.transaction('products', 'readonly');
  const products = await requestToPromise(
    tx.objectStore('products').index('idx_recordDate').getAll(recordDate) as IDBRequest<
      ProductRecord[]
    >,
  );
  await transactionDone(tx);
  return products.slice().sort((a, b) => a.createdAt - b.createdAt);
}

export async function getHistoryDates(
  todayDate: string,
): Promise<Array<{ recordDate: string; count: number }>> {
  const db = await initDb();
  const tx = db.transaction('products', 'readonly');
  const products = await requestToPromise(
    tx.objectStore('products').getAll() as IDBRequest<ProductRecord[]>,
  );
  await transactionDone(tx);

  const counts = new Map<string, number>();
  for (const product of products) {
    if (product.recordDate < todayDate) {
      counts.set(product.recordDate, (counts.get(product.recordDate) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([recordDate, count]) => ({ recordDate, count }));
}

export async function getImageBlob(imageId: string): Promise<Blob | null> {
  const db = await initDb();
  const tx = db.transaction('images', 'readonly');
  const image = await requestToPromise(
    tx.objectStore('images').get(imageId) as IDBRequest<ImageRecord | undefined>,
  );
  await transactionDone(tx);
  return image?.blob ?? null;
}

export async function upsertProductWithImage(
  record: ProductRecord,
  newImageBlob?: Blob | null,
): Promise<void> {
  if (newImageBlob && !record.imageId) {
    throw new Error('写入图片时 imageId 必须非空');
  }

  const db = await initDb();
  const tx = db.transaction(['products', 'images'], 'readwrite');
  tx.objectStore('products').put(record);

  if (newImageBlob && record.imageId) {
    const image: ImageRecord = {
      id: record.imageId,
      blob: newImageBlob,
      mimeType: newImageBlob.type || 'application/octet-stream',
      size: newImageBlob.size,
      createdAt: Date.now(),
    };
    tx.objectStore('images').put(image);
  }

  await transactionDone(tx);
}

export async function deleteProductAndOrphanImage(productId: string): Promise<void> {
  const db = await initDb();
  const tx = db.transaction(['products', 'images'], 'readwrite');
  const productStore = tx.objectStore('products');
  const product = await requestToPromise(
    productStore.get(productId) as IDBRequest<ProductRecord | undefined>,
  );

  if (!product) {
    await transactionDone(tx);
    return;
  }

  await requestToPromise(productStore.delete(productId));

  if (product.imageId) {
    const remaining = await requestToPromise(
      productStore.getAll() as IDBRequest<ProductRecord[]>,
    );
    const stillReferenced = remaining.some((item) => item.imageId === product.imageId);
    if (!stillReferenced) {
      tx.objectStore('images').delete(product.imageId);
    }
  }

  await transactionDone(tx);
}

export async function exportBackupJson(): Promise<string> {
  const settings = await getSettings();
  const db = await initDb();
  const tx = db.transaction(['products', 'images'], 'readonly');
  const products = await requestToPromise(
    tx.objectStore('products').getAll() as IDBRequest<ProductRecord[]>,
  );
  const images = await requestToPromise(
    tx.objectStore('images').getAll() as IDBRequest<ImageRecord[]>,
  );
  await transactionDone(tx);

  const backupImages: BackupImage[] = [];
  for (const image of images) {
    backupImages.push({
      id: image.id,
      mimeType: image.mimeType,
      size: image.size,
      createdAt: image.createdAt,
      dataUrl: await blobToDataUrl(image.blob),
    });
  }

  const backup: BackupV1 = {
    dataVersion: 1,
    settings,
    products,
    images: backupImages,
  };
  return JSON.stringify(backup);
}

export async function getBackupEstimate(): Promise<{
  productCount: number;
  imageBytes: number;
  estimatedJsonBytes: number;
  estimatedTotalBytes: number;
}> {
  const settings = await getSettings();
  const db = await initDb();
  const tx = db.transaction(['products', 'images'], 'readonly');
  const products = await requestToPromise(
    tx.objectStore('products').getAll() as IDBRequest<ProductRecord[]>,
  );
  const images = await requestToPromise(
    tx.objectStore('images').getAll() as IDBRequest<ImageRecord[]>,
  );
  await transactionDone(tx);

  const imageBytes = images.reduce((sum, image) => sum + image.size, 0);
  const imageMeta = images.map((image) => ({
    id: image.id,
    mimeType: image.mimeType,
    size: image.size,
    createdAt: image.createdAt,
    dataUrl: '',
  }));
  const jsonWithoutPayload = JSON.stringify({
    dataVersion: 1,
    settings,
    products,
    images: imageMeta,
  });
  const dataUrlBytes = images.reduce((sum, image) => {
    const prefix = `data:${image.mimeType || 'application/octet-stream'};base64,`;
    return sum + prefix.length + Math.ceil(image.size / 3) * 4;
  }, 0);
  const estimatedJsonBytes = new Blob([jsonWithoutPayload]).size + dataUrlBytes;

  return {
    productCount: products.length,
    imageBytes,
    estimatedJsonBytes,
    estimatedTotalBytes: imageBytes + estimatedJsonBytes,
  };
}

export async function migrateBackup(
  data: unknown,
  fromVersion: number,
  toVersion: number,
): Promise<unknown> {
  void data;
  void toVersion;
  throw new Error(`暂不支持从版本 ${fromVersion} 迁移`);
}

function validateSettings(value: unknown): AppSettings {
  if (!isRecord(value)) {
    throw new Error('备份 settings 结构非法');
  }
  if (value.id !== SETTINGS_ID) {
    throw new Error('备份 settings.id 必须为 global');
  }
  if (typeof value.defaultRateKRW !== 'string' || typeof value.defaultRateUSD !== 'string') {
    throw new Error('备份 settings 缺字段');
  }
  if (value.defaultRateCNY !== '1') {
    throw new Error('备份 settings.defaultRateCNY 必须为 1');
  }
  if (typeof value.dataVersion !== 'number' || !Number.isFinite(value.dataVersion)) {
    throw new Error('备份 settings.dataVersion 非法');
  }
  if (parseFiniteDecimal(value.defaultRateKRW) === null || parseFiniteDecimal(value.defaultRateUSD) === null) {
    throw new Error('备份 settings 汇率非法');
  }

  for (const code of ALL_CURRENCY_CODES) {
    if (code === 'CNY' || code === 'KRW' || code === 'USD') {
      continue;
    }
    const key = rateStorageKey(code);
    if (value[key] !== undefined && parseFiniteDecimal(value[key]) === null) {
      throw new Error('备份 settings 汇率非法');
    }
  }

  if (value.elasticCurrency !== undefined && !isElasticCurrency(String(value.elasticCurrency))) {
    throw new Error('备份 settings.elasticCurrency 非法');
  }

  return normalizeAppSettings(value);
}

function validateProductRecord(value: unknown): ProductRecord {
  if (!isRecord(value)) {
    throw new Error('备份 products 条目结构非法');
  }

  const requiredStrings = [
    'id',
    'recordDate',
    'name',
    'originalPrice',
    'exchangeRate',
    'discountFactor',
    'rebateFactor',
    'adjustmentCny',
    'unitCost',
  ] as const;

  for (const key of requiredStrings) {
    if (typeof value[key] !== 'string') {
      throw new Error(`备份商品缺字段 ${key}`);
    }
  }

  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)) {
    throw new Error('备份商品 createdAt 非法');
  }
  if (typeof value.quantity !== 'number') {
    throw new Error('备份商品 quantity 非法');
  }
  if (value.imageId !== null && typeof value.imageId !== 'string') {
    throw new Error('备份商品 imageId 非法');
  }
  if (typeof value.currency !== 'string' || !CURRENCIES.has(value.currency) || !isCurrencyCode(value.currency)) {
    throw new Error('备份商品 currency 非法');
  }
  if (typeof value.tag !== 'string' || !TAGS.has(value.tag)) {
    throw new Error('备份商品 tag 非法');
  }
  if (value.customerUnitPrice !== null && typeof value.customerUnitPrice !== 'string') {
    throw new Error('备份商品 customerUnitPrice 非法');
  }
  if (value.unitDifference !== null && typeof value.unitDifference !== 'string') {
    throw new Error('备份商品 unitDifference 非法');
  }
  if ((value.id as string).trim() === '' || (value.name as string).trim() === '') {
    throw new Error('备份商品 id/name 不能为空');
  }

  const validated = validateProductInput({
    name: value.name as string,
    originalPrice: value.originalPrice as string,
    exchangeRate: value.exchangeRate as string,
    discountFactor: value.discountFactor as string,
    rebateFactor: value.rebateFactor as string,
    adjustmentCny: value.adjustmentCny as string,
    quantity: value.quantity,
    customerUnitPrice: value.customerUnitPrice as string | null,
    placeHolderName: value.name as string,
  });
  if (!validated.ok) {
    throw new Error(`备份商品数值非法: ${validated.errors.join('; ')}`);
  }

  const unitCost = parseFiniteDecimal(value.unitCost);
  if (unitCost === null || unitCost.lt(0)) {
    throw new Error('备份商品 unitCost 非法');
  }
  if (value.unitDifference !== null) {
    const unitDifference = parseFiniteDecimal(value.unitDifference);
    if (unitDifference === null) {
      throw new Error('备份商品 unitDifference 非法');
    }
  }

  return {
    id: value.id as string,
    createdAt: value.createdAt,
    recordDate: value.recordDate as string,
    imageId: value.imageId as string | null,
    name: validated.value.name,
    currency: value.currency as ProductRecord['currency'],
    originalPrice: value.originalPrice as string,
    exchangeRate: value.exchangeRate as string,
    discountFactor: value.discountFactor as string,
    rebateFactor: value.rebateFactor as string,
    adjustmentCny: value.adjustmentCny as string,
    quantity: value.quantity,
    tag: value.tag as ProductRecord['tag'],
    customerUnitPrice: value.customerUnitPrice as string | null,
    unitCost: value.unitCost as string,
    unitDifference: value.unitDifference as string | null,
  };
}

function validateBackupImage(value: unknown): ImageRecord {
  if (!isRecord(value)) {
    throw new Error('备份 images 条目结构非法');
  }
  if (typeof value.id !== 'string' || value.id.trim() === '') {
    throw new Error('备份图片 id 非法');
  }
  if (typeof value.mimeType !== 'string') {
    throw new Error('备份图片 mimeType 非法');
  }
  if (typeof value.size !== 'number' || !Number.isFinite(value.size)) {
    throw new Error('备份图片 size 非法');
  }
  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)) {
    throw new Error('备份图片 createdAt 非法');
  }
  if (typeof value.dataUrl !== 'string') {
    throw new Error('备份图片 dataUrl 非法');
  }

  const blob = dataUrlToBlob(value.dataUrl);
  return {
    id: value.id,
    blob,
    mimeType: value.mimeType,
    size: blob.size,
    createdAt: value.createdAt,
  };
}

async function parseAndValidateBackup(rawJsonText: string): Promise<{
  settings: AppSettings;
  products: ProductRecord[];
  images: ImageRecord[];
}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    throw new Error('备份 JSON 无法解析');
  }

  if (!isRecord(parsed)) {
    throw new Error('备份结构非法');
  }

  const { dataVersion } = parsed;
  if (typeof dataVersion !== 'number' || !Number.isFinite(dataVersion)) {
    throw new Error('备份 dataVersion 缺失或非法');
  }
  if (dataVersion > 1) {
    throw new Error('备份来自更新版本，请升级应用');
  }
  if (dataVersion < 1) {
    await migrateBackup(parsed, dataVersion, 1);
  }
  if (dataVersion !== 1) {
    throw new Error('备份 dataVersion 缺失或非法');
  }

  if (!Array.isArray(parsed.products) || !Array.isArray(parsed.images)) {
    throw new Error('备份缺字段');
  }

  const settings = validateSettings(parsed.settings);
  const products = parsed.products.map((item) => validateProductRecord(item));
  const images = parsed.images.map((item) => validateBackupImage(item));

  return { settings, products, images };
}

export async function restoreBackupJsonAtomic(rawJsonText: string): Promise<void> {
  const backup = await parseAndValidateBackup(rawJsonText);
  const db = await initDb();
  const tx = db.transaction(['settings', 'products', 'images'], 'readwrite');

  try {
    tx.objectStore('settings').clear();
    tx.objectStore('products').clear();
    tx.objectStore('images').clear();
    tx.objectStore('settings').put(backup.settings);
    for (const product of backup.products) {
      tx.objectStore('products').put(product);
    }
    for (const image of backup.images) {
      tx.objectStore('images').put(image);
    }
  } catch (error) {
    tx.abort();
    throw error;
  }

  await transactionDone(tx);
}
