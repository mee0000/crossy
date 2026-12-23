<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import ExportModal from '../components/ExportModal.vue';
import ItemCard from '../components/ItemCard.vue';
import {
  calculateProductMetrics,
  formatCny,
  summarizeSelectedProducts,
} from '../domain/calculator';
import { getLocalDateString } from '../domain/dateClock';
import {
  getHistoryDates,
  getImageBlob,
  getProductsByDate,
  initDb,
} from '../db/indexedDb';
import type { CalculatedProduct } from '../types/models';

interface HistoryRow {
  recordDate: string;
  count: number;
  totalPurchaseCost: string;
}

const emit = defineEmits<{
  back: [];
}>();

const today = getLocalDateString();
const rows = ref<HistoryRow[]>([]);
const loadError = ref('');
const selectedDate = ref<string | null>(null);
const dayProducts = ref<CalculatedProduct[]>([]);
const imageUrls = ref<Record<string, string>>({});
const exportVisible = ref(false);

const daySummary = computed(() => summarizeSelectedProducts(dayProducts.value));

function revokeImageUrls() {
  for (const url of Object.values(imageUrls.value)) {
    URL.revokeObjectURL(url);
  }
  imageUrls.value = {};
}

async function loadImageUrls(products: CalculatedProduct[]) {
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

async function loadHistory() {
  await initDb();
  const dates = await getHistoryDates(today);
  const nextRows: HistoryRow[] = [];

  for (const entry of dates) {
    const products = (await getProductsByDate(entry.recordDate)).map((record) =>
      calculateProductMetrics(record),
    );
    nextRows.push({
      recordDate: entry.recordDate,
      count: entry.count,
      totalPurchaseCost: summarizeSelectedProducts(products).totalPurchaseCost,
    });
  }

  rows.value = nextRows;
}

async function openDate(recordDate: string) {
  const products = (await getProductsByDate(recordDate)).map((record) =>
    calculateProductMetrics(record),
  );
  selectedDate.value = recordDate;
  dayProducts.value = products;
  await loadImageUrls(products);
}

function backToList() {
  selectedDate.value = null;
  dayProducts.value = [];
  exportVisible.value = false;
  revokeImageUrls();
}

onMounted(async () => {
  try {
    await loadHistory();
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '加载失败';
  }
});

onUnmounted(() => {
  revokeImageUrls();
});
</script>

<template>
  <div class="app-shell min-h-svh bg-[#f5f1ea]">
    <header
      class="sticky top-0 z-20 border-b border-stone-200 bg-[#f5f1ea]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur"
    >
      <div class="flex items-center justify-between gap-3">
        <div>
          <p class="text-xs tracking-wide text-stone-500">跨境购物随手记</p>
          <h1 class="mt-1 text-2xl font-semibold text-stone-900">
            {{ selectedDate ?? '往期' }}
          </h1>
        </div>
        <button
          type="button"
          class="rounded-full bg-white px-3 py-1.5 text-sm text-stone-700 shadow-sm"
          @click="selectedDate ? backToList() : emit('back')"
        >
          {{ selectedDate ? '返回列表' : '返回今日' }}
        </button>
      </div>
    </header>

    <main v-if="!selectedDate" class="space-y-2.5 px-4 py-4">
      <p v-if="loadError" class="rounded-2xl bg-white p-3 text-sm text-red-600">{{ loadError }}</p>
      <p
        v-else-if="rows.length === 0"
        class="rounded-2xl bg-white p-4 text-sm text-stone-500"
      >
        暂无往期记录。
      </p>
      <button
        v-for="row in rows"
        :key="row.recordDate"
        type="button"
        class="flex w-full items-center justify-between rounded-2xl bg-white p-4 text-left shadow-sm"
        @click="openDate(row.recordDate)"
      >
        <div>
          <p class="text-base font-medium text-stone-900">{{ row.recordDate }}</p>
          <p class="mt-1 text-sm text-stone-500">{{ row.count }} 条商品</p>
        </div>
        <p class="text-sm text-stone-900">{{ formatCny(row.totalPurchaseCost) }}</p>
      </button>
    </main>

    <main
      v-else
      class="space-y-2.5 px-4 pt-4"
      style="padding-bottom: calc(6.5rem + env(safe-area-inset-bottom))"
    >
      <p class="rounded-2xl bg-white p-3 text-sm text-stone-600">
        共 {{ dayProducts.length }} 条 · 当日总采购成本 {{ formatCny(daySummary.totalPurchaseCost) }}
      </p>
      <ItemCard
        v-for="item in dayProducts"
        :key="item.id"
        :item="item"
        :checked="false"
        readonly
        :image-url="item.imageId ? imageUrls[item.imageId] : null"
      />
    </main>

    <div
      v-if="selectedDate"
      class="fixed inset-x-0 bottom-0 z-30"
    >
      <div
        class="mx-auto w-full max-w-[480px] border-t border-stone-200 bg-white px-4 pt-3"
        style="padding-bottom: calc(0.75rem + env(safe-area-inset-bottom))"
      >
        <button
          type="button"
          class="w-full rounded-full bg-stone-900 py-3 text-sm text-white"
          @click="exportVisible = true"
        >
          重新导出长图
        </button>
      </div>
    </div>

    <ExportModal
      v-if="selectedDate"
      :visible="exportVisible"
      :items="dayProducts"
      :all-items="dayProducts"
      current-tag="全部"
      :title-date="selectedDate"
      @close="exportVisible = false"
    />
  </div>
</template>
