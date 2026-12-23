import { ref } from 'vue';
import {
  deleteProductAndOrphanImage,
  getImageBlob,
  getProductsByDate,
  getSettings,
  initDb,
  saveSettings,
  upsertProductWithImage,
} from '../db/indexedDb';
import { calculateProductMetrics } from '../domain/calculator';
import { getLocalDateString } from '../domain/dateClock';
import type { AppSettings, CalculatedProduct, ProductRecord } from '../types/models';

export const settings = ref<AppSettings | null>(null);
export const todayProducts = ref<CalculatedProduct[]>([]);
export const imageUrls = ref<Record<string, string>>({});

function revokeImageUrls() {
  for (const url of Object.values(imageUrls.value)) {
    URL.revokeObjectURL(url);
  }
  imageUrls.value = {};
}

async function refreshImageUrls(products: ProductRecord[]) {
  revokeImageUrls();
  const next: Record<string, string> = {};

  for (const product of products) {
    if (!product.imageId || next[product.imageId]) {
      continue;
    }
    const blob = await getImageBlob(product.imageId);
    if (blob) {
      next[product.imageId] = URL.createObjectURL(blob);
    }
  }

  imageUrls.value = next;
}

export async function loadToday(): Promise<void> {
  await initDb();
  settings.value = await getSettings();
  const records = await getProductsByDate(getLocalDateString());
  todayProducts.value = records.map((record) => calculateProductMetrics(record));
  await refreshImageUrls(records);
}

export async function addProduct(
  record: ProductRecord,
  newImageBlob?: Blob | null,
): Promise<void> {
  await upsertProductWithImage(record, newImageBlob);
  await loadToday();
}

export async function updateProduct(
  record: ProductRecord,
  newImageBlob?: Blob | null,
): Promise<void> {
  await upsertProductWithImage(record, newImageBlob);
  await loadToday();
}

export async function deleteProduct(productId: string): Promise<void> {
  await deleteProductAndOrphanImage(productId);
  await loadToday();
}

export async function saveDefaultRates(patch: Partial<AppSettings>): Promise<void> {
  settings.value = await saveSettings(patch);
}
