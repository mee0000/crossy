<script setup lang="ts">
import Decimal from 'decimal.js';
import { computed, onMounted, ref } from 'vue';
import {
  exportBackupJson,
  getBackupEstimate,
  getSettings,
  restoreBackupJsonAtomic,
} from '../db/indexedDb';
import {
  ELASTIC_CURRENCIES,
  getCurrencyConfig,
  isElasticCurrency,
  rateStorageKey,
  type ElasticCurrencyCode,
} from '../domain/currencies';
import { getLocalDateString } from '../domain/dateClock';
import { zhCN } from '../i18n/zh-CN';
import { loadToday, saveDefaultRates, settings } from '../stores/memoStore';

const FIVE_MB = 5 * 1024 * 1024;
const t = zhCN.settings;

const emit = defineEmits<{
  back: [];
}>();

const usdRate = ref('');
const elasticCurrency = ref<ElasticCurrencyCode>('KRW');
const elasticRate = ref('');
const rateError = ref('');
const rateSaved = ref('');
const savingRates = ref(false);

const productCount = ref(0);
const estimatedTotalBytes = ref(0);
const backupBusy = ref(false);
const backupMessage = ref('');
const backupError = ref('');
const restoreInput = ref<HTMLInputElement | null>(null);

const estimatedSizeLabel = computed(() => formatBytes(estimatedTotalBytes.value));
const showLargeBackupHint = computed(() => estimatedTotalBytes.value > FIVE_MB);
const showProductCountHint = computed(() => productCount.value > 100);
const elasticOptions = ELASTIC_CURRENCIES.map((code) => ({
  code,
  label: `${code} ${getCurrencyConfig(code).name}`,
}));

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parsePositiveRate(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  try {
    const parsed = new Decimal(trimmed);
    if (!parsed.isFinite() || parsed.lte(0)) {
      return null;
    }
    return parsed.isZero() ? '0' : parsed.toString();
  } catch {
    return null;
  }
}

function readElasticRate(code: ElasticCurrencyCode): string {
  const current = settings.value;
  if (!current) {
    return getCurrencyConfig(code).defaultRate;
  }
  const stored = current[rateStorageKey(code)];
  return typeof stored === 'string' ? stored : '';
}

async function refreshBackupEstimate() {
  const estimate = await getBackupEstimate();
  productCount.value = estimate.productCount;
  estimatedTotalBytes.value = estimate.estimatedTotalBytes;
}

async function loadPage() {
  const current = settings.value ?? (await getSettings());
  settings.value = current;
  usdRate.value = current.defaultRateUSD;
  elasticCurrency.value = current.elasticCurrency;
  elasticRate.value = readElasticRate(current.elasticCurrency);
  await refreshBackupEstimate();
}

async function onElasticCurrencyChange() {
  rateError.value = '';
  rateSaved.value = '';
  const nextRate = readElasticRate(elasticCurrency.value);
  elasticRate.value = nextRate;
  if (nextRate.trim() === '') {
    rateError.value = t.rateMissing;
  }
  try {
    await saveDefaultRates({ elasticCurrency: elasticCurrency.value });
  } catch (error) {
    rateError.value = error instanceof Error ? error.message : t.saveFailed;
  }
}

async function saveRates() {
  rateError.value = '';
  rateSaved.value = '';
  const nextUsd = parsePositiveRate(usdRate.value);
  const nextElastic = parsePositiveRate(elasticRate.value);
  if (!nextUsd || !nextElastic) {
    rateError.value = elasticRate.value.trim() === '' ? t.rateMissing : t.rateInvalid;
    return;
  }

  savingRates.value = true;
  try {
    await saveDefaultRates({
      defaultRateUSD: nextUsd,
      elasticCurrency: elasticCurrency.value,
      [rateStorageKey(elasticCurrency.value)]: nextElastic,
    });
    usdRate.value = nextUsd;
    elasticRate.value = nextElastic;
    rateSaved.value = t.rateSaved;
  } catch (error) {
    rateError.value = error instanceof Error ? error.message : t.saveFailed;
  } finally {
    savingRates.value = false;
  }
}

function downloadJson(json: string) {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `overseas-price-memo-backup-${getLocalDateString()}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function exportBackup() {
  backupBusy.value = true;
  backupMessage.value = '';
  backupError.value = '';
  try {
    const json = await exportBackupJson();
    downloadJson(json);
    backupMessage.value = t.backupExported;
    await refreshBackupEstimate();
  } catch (error) {
    backupError.value = error instanceof Error ? error.message : t.backupExportFailed;
  } finally {
    backupBusy.value = false;
  }
}

function pickRestoreFile() {
  restoreInput.value?.click();
}

async function onRestoreFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }

  backupBusy.value = true;
  backupMessage.value = '';
  backupError.value = '';

  try {
    const text = await file.text();
    await restoreBackupJsonAtomic(text);
    await loadToday();
    await loadPage();
    backupMessage.value = t.backupRestored;
  } catch (error) {
    const detail = error instanceof Error ? error.message : t.restoreFailed;
    backupError.value = `${detail}。${t.restoreUnchanged}`;
  } finally {
    backupBusy.value = false;
  }
}

function onElasticSelect(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (!isElasticCurrency(value)) {
    return;
  }
  elasticCurrency.value = value;
  void onElasticCurrencyChange();
}

onMounted(async () => {
  try {
    await loadPage();
  } catch (error) {
    backupError.value = error instanceof Error ? error.message : t.loadFailed;
  }
});
</script>

<template>
  <div class="app-shell min-h-svh bg-[#f5f1ea]">
    <header
      class="sticky top-0 z-20 border-b border-stone-200 bg-[#f5f1ea]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur"
    >
      <div class="flex items-center justify-between gap-3">
        <div>
          <p class="text-xs tracking-wide text-stone-500">{{ t.appName }}</p>
          <h1 class="mt-1 text-2xl font-semibold text-stone-900">{{ t.title }}</h1>
        </div>
        <button
          type="button"
          class="rounded-full bg-white px-3 py-1.5 text-sm text-stone-700 shadow-sm"
          @click="emit('back')"
        >
          {{ t.backToday }}
        </button>
      </div>
    </header>

    <main class="space-y-4 px-4 py-4">
      <section class="rounded-2xl bg-white p-4 shadow-sm">
        <h2 class="text-sm font-medium text-stone-900">{{ t.defaultRates }}</h2>
        <p class="mt-1 text-xs text-stone-500">{{ t.ratesHint }}</p>
        <label class="mt-3 block text-sm text-stone-600">
          USD
          <input
            v-model="usdRate"
            class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-stone-900"
            inputmode="decimal"
          />
        </label>
        <label class="mt-3 block text-sm text-stone-600">
          CNY
          <input
            value="1"
            readonly
            class="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-stone-500"
          />
        </label>
        <div class="mt-3">
          <p class="text-sm text-stone-600">{{ t.otherCurrency }}</p>
          <div class="mt-1 flex gap-2">
            <select
              class="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-stone-900"
              :value="elasticCurrency"
              @change="onElasticSelect"
            >
              <option v-for="option in elasticOptions" :key="option.code" :value="option.code">
                {{ option.label }}
              </option>
            </select>
            <input
              v-model="elasticRate"
              class="w-28 rounded-xl border border-stone-200 px-3 py-2 text-stone-900"
              inputmode="decimal"
            />
          </div>
          <p class="mt-1 text-xs text-stone-500">{{ t.rateUnitHint }}</p>
        </div>
        <button
          type="button"
          class="mt-4 w-full rounded-full bg-stone-900 py-3 text-sm text-white"
          :disabled="savingRates"
          @click="saveRates"
        >
          {{ savingRates ? t.savingRates : t.saveRates }}
        </button>
        <p v-if="rateError" class="mt-2 text-sm text-red-600">{{ rateError }}</p>
        <p v-if="rateSaved" class="mt-2 text-sm text-stone-600">{{ rateSaved }}</p>
      </section>

      <section class="rounded-2xl bg-white p-4 shadow-sm">
        <h2 class="text-sm font-medium text-stone-900">{{ t.backupRestore }}</h2>
        <p class="mt-2 text-sm text-stone-700">{{ t.estimatedSize }} {{ estimatedSizeLabel }}</p>
        <p class="mt-1 text-xs text-stone-500">{{ t.productCount }} {{ productCount }} {{ t.productCountUnit }}</p>
        <p v-if="showLargeBackupHint" class="mt-2 text-sm text-amber-700">{{ t.largeBackup }}</p>
        <p v-if="showProductCountHint" class="mt-2 text-sm text-amber-700">{{ t.checkCount }}</p>
        <button
          type="button"
          class="mt-4 w-full rounded-full bg-stone-900 py-3 text-sm text-white"
          :disabled="backupBusy"
          @click="exportBackup"
        >
          {{ t.exportBackup }}
        </button>
        <button
          type="button"
          class="mt-3 w-full rounded-full border border-stone-300 py-3 text-sm text-stone-700"
          :disabled="backupBusy"
          @click="pickRestoreFile"
        >
          {{ t.restoreBackup }}
        </button>
        <input
          ref="restoreInput"
          type="file"
          accept="application/json,.json"
          class="hidden"
          @change="onRestoreFile"
        />
        <p v-if="backupMessage" class="mt-2 text-sm text-stone-600">{{ backupMessage }}</p>
        <p v-if="backupError" class="mt-2 text-sm text-red-600">{{ backupError }}</p>
      </section>

      <section class="rounded-2xl bg-white p-4 shadow-sm">
        <h2 class="text-sm font-medium text-stone-900">{{ t.language }}</h2>
        <p class="mt-2 text-sm text-stone-600">{{ t.languageValue }}</p>
      </section>
    </main>
  </div>
</template>
