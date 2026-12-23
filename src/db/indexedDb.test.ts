// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProductRecord } from '../types/models';
import {
  closeDb,
  deleteProductAndOrphanImage,
  exportBackupJson,
  getImageBlob,
  getProductsByDate,
  getSettings,
  initDb,
  restoreBackupJsonAtomic,
  upsertProductWithImage,
} from './indexedDb';

const DB_NAME = 'overseas_price_memo_v1';

function createProduct(overrides: Partial<ProductRecord> = {}): ProductRecord {
  return {
    id: 'product-1',
    createdAt: 1_700_000_000_000,
    recordDate: '2026-12-21',
    imageId: null,
    name: '测试商品',
    currency: 'KRW',
    originalPrice: '10000',
    exchangeRate: '0.0052',
    discountFactor: '1',
    rebateFactor: '1',
    adjustmentCny: '0',
    quantity: 1,
    tag: '自留',
    customerUnitPrice: '80',
    unitCost: '52',
    unitDifference: '28',
    ...overrides,
  };
}

function createImageBlob(content = 'hello-image', type = 'image/png'): Blob {
  return new Blob([content], { type });
}

async function deleteDatabase(): Promise<void> {
  closeDb();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('Failed to delete database'));
    request.onblocked = () => resolve();
  });
}

describe('indexedDb', () => {
  beforeEach(async () => {
    await deleteDatabase();
    await initDb();
  });

  afterEach(async () => {
    await deleteDatabase();
  });

  it('returns default settings on first getSettings call', async () => {
    await expect(getSettings()).resolves.toMatchObject({
      id: 'global',
      defaultRateKRW: '0.0052',
      defaultRateUSD: '7.5',
      defaultRateCNY: '1',
      defaultRateJPY: '0.048',
      elasticCurrency: 'KRW',
      dataVersion: 1,
    });
  });

  it('reads back a product and image blob after upsertProductWithImage', async () => {
    const blob = createImageBlob('photo-bytes');
    const product = createProduct({ imageId: 'image-1' });

    await upsertProductWithImage(product, blob);

    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([product]);
    const storedBlob = await getImageBlob('image-1');
    expect(storedBlob).not.toBeNull();
    expect(storedBlob?.size).toBe(blob.size);
    expect(storedBlob?.type).toBe('image/png');
  });

  it('deletes a product and its orphan image', async () => {
    const product = createProduct({ imageId: 'image-1' });
    await upsertProductWithImage(product, createImageBlob());

    await deleteProductAndOrphanImage(product.id);

    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([]);
    await expect(getImageBlob('image-1')).resolves.toBeNull();
  });

  it('keeps a shared image when another product still references it', async () => {
    const first = createProduct({ id: 'product-1', imageId: 'shared-image' });
    const second = createProduct({
      id: 'product-2',
      createdAt: 1_700_000_000_100,
      imageId: 'shared-image',
    });

    await upsertProductWithImage(first, createImageBlob('shared'));
    await upsertProductWithImage(second);

    await deleteProductAndOrphanImage(first.id);

    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([second]);
    const storedBlob = await getImageBlob('shared-image');
    expect(storedBlob).not.toBeNull();
    expect(storedBlob?.size).toBe(createImageBlob('shared').size);
  });

  it('round-trips backup export and atomic restore', async () => {
    const blob = createImageBlob('backup-bytes');
    const product = createProduct({ imageId: 'image-1' });
    await getSettings();
    await upsertProductWithImage(product, blob);

    const backupJson = await exportBackupJson();

    await deleteProductAndOrphanImage(product.id);
    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([]);
    await expect(getImageBlob('image-1')).resolves.toBeNull();

    await restoreBackupJsonAtomic(backupJson);

    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([product]);
    const restoredBlob = await getImageBlob('image-1');
    expect(restoredBlob).not.toBeNull();
    expect(restoredBlob?.size).toBe(blob.size);
    await expect(getSettings()).resolves.toMatchObject({
      id: 'global',
      defaultRateKRW: '0.0052',
      defaultRateUSD: '7.5',
    });
  });

  it('rejects invalid JSON and leaves existing data unchanged', async () => {
    const product = createProduct();
    await upsertProductWithImage(product);

    await expect(restoreBackupJsonAtomic('{not-json')).rejects.toThrow();
    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([product]);
  });

  it('rejects dataVersion>1 and leaves existing data unchanged', async () => {
    const product = createProduct();
    await upsertProductWithImage(product);

    const newerBackup = JSON.stringify({
      dataVersion: 2,
      settings: await getSettings(),
      products: [product],
      images: [],
    });

    await expect(restoreBackupJsonAtomic(newerBackup)).rejects.toThrow(
      '备份来自更新版本，请升级应用',
    );
    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([product]);
  });

  it('rejects a backup missing required fields and leaves existing data unchanged', async () => {
    const product = createProduct();
    await upsertProductWithImage(product);

    const incompleteBackup = JSON.stringify({
      dataVersion: 1,
      settings: { id: 'global' },
      products: [product],
      images: [],
    });

    await expect(restoreBackupJsonAtomic(incompleteBackup)).rejects.toThrow();
    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([product]);
  });

  it('routes dataVersion<1 through migrateBackup and throws', async () => {
    const product = createProduct();
    await upsertProductWithImage(product);

    const oldBackup = JSON.stringify({
      dataVersion: 0,
      settings: await getSettings(),
      products: [product],
      images: [],
    });

    await expect(restoreBackupJsonAtomic(oldBackup)).rejects.toThrow(
      '暂不支持从版本 0 迁移',
    );
    await expect(getProductsByDate('2026-12-21')).resolves.toEqual([product]);
  });
});
