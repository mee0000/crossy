<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import ExportModal from '../components/ExportModal.vue';
import ItemCard from '../components/ItemCard.vue';
import ItemDrawer from '../components/ItemDrawer.vue';
import SummaryBar from '../components/SummaryBar.vue';
import TagFilterBar, { type TagFilterValue } from '../components/TagFilterBar.vue';
import TopBar from '../components/TopBar.vue';
import { summarizeSelectedProducts } from '../domain/calculator';
import { getLocalDateString, startMidnightWatcher } from '../domain/dateClock';
import {
  imageUrls,
  loadToday,
  settings,
  todayProducts,
} from '../stores/memoStore';
import type { ItemTag, ProductRecord } from '../types/models';

const today = ref(getLocalDateString());
const activeTag = ref<'ALL' | ItemTag>('ALL');
const selectedIds = ref<Set<string>>(new Set());
const drawerVisible = ref(false);
const editingItem = ref<ProductRecord | null>(null);
const exportVisible = ref(false);
const loadError = ref('');
let stopMidnightWatcher: (() => void) | null = null;

const emit = defineEmits<{
  'open-history': [];
  'open-settings': [];
}>();

const tagCounts = computed<Record<TagFilterValue, number>>(() => {
  const counts: Record<TagFilterValue, number> = {
    全部: todayProducts.value.length,
    自留: 0,
    帮带: 0,
    已买: 0,
  };

  for (const item of todayProducts.value) {
    counts[item.tag] += 1;
  }

  return counts;
});

const filteredProducts = computed(() => {
  if (activeTag.value === 'ALL') return todayProducts.value;
  return todayProducts.value.filter((p) => p.tag === activeTag.value);
});

const tagFilterValue = computed<TagFilterValue>({
  get: () => (activeTag.value === 'ALL' ? '全部' : activeTag.value),
  set: (value) => {
    activeTag.value = value === '全部' ? 'ALL' : value;
  },
});

const selectedProducts = computed(() =>
  todayProducts.value.filter((item) => selectedIds.value.has(item.id)),
);

const summary = computed(() => summarizeSelectedProducts(selectedProducts.value));
const nextIndex = computed(() => todayProducts.value.length + 1);

function isChecked(id: string) {
  return selectedIds.value.has(id);
}

function toggleCheck(id: string) {
  const next = new Set(selectedIds.value);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  selectedIds.value = next;
}

function openCreate() {
  editingItem.value = null;
  drawerVisible.value = true;
}

function openEdit(id: string) {
  const item = todayProducts.value.find((product) => product.id === id) ?? null;
  editingItem.value = item;
  drawerVisible.value = true;
}

function closeDrawer() {
  drawerVisible.value = false;
  editingItem.value = null;
}

function onSaved(id: string) {
  const next = new Set(selectedIds.value);
  const stillExists = todayProducts.value.some((item) => item.id === id);
  if (stillExists) {
    next.add(id);
  } else {
    next.delete(id);
  }
  selectedIds.value = next;
}

function onExport() {
  exportVisible.value = true;
}

async function reloadTodayList() {
  await loadToday();
  selectedIds.value = new Set(todayProducts.value.map((item) => item.id));
}

onMounted(async () => {
  try {
    await reloadTodayList();
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '加载失败';
  }

  stopMidnightWatcher = startMidnightWatcher(async (newDate) => {
    today.value = newDate;
    activeTag.value = 'ALL';
    drawerVisible.value = false;
    exportVisible.value = false;
    try {
      await reloadTodayList();
    } catch (error) {
      loadError.value = error instanceof Error ? error.message : '加载失败';
    }
  });
});

onUnmounted(() => {
  stopMidnightWatcher?.();
  stopMidnightWatcher = null;
  for (const url of Object.values(imageUrls.value)) {
    URL.revokeObjectURL(url);
  }
});
</script>

<template>
  <div class="app-shell today-view min-h-svh">
    <div class="sticky top-0 z-20 today-view-header">
      <TopBar
        :date="today"
        :item-count="todayProducts.length"
        @open-history="emit('open-history')"
        @open-settings="emit('open-settings')"
      />
      <TagFilterBar
        v-model="tagFilterValue"
        :counts="tagCounts"
      />
    </div>
    <main
      class="today-view-main"
      style="padding-bottom: calc(19.5rem + 80px + env(safe-area-inset-bottom))"
    >
      <p v-if="loadError" class="today-view-error">{{ loadError }}</p>
      <div
        v-else-if="todayProducts.length === 0"
        class="today-empty"
      >
        <svg class="today-empty-camera" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="8" y="18" width="48" height="34" rx="6" fill="none" stroke="currentColor" stroke-width="2.5" />
          <circle cx="32" cy="35" r="10" fill="none" stroke="currentColor" stroke-width="2.5" />
          <path d="M24 18.5 27.5 12h9L40 18.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" />
        </svg>
        <p class="today-empty-text">拍第一件商品</p>
        <svg class="today-empty-arrow" viewBox="0 0 24 40" aria-hidden="true">
          <path d="M12 2v28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          <path d="M5 24.5 12 33l7-8.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
      <p v-else-if="filteredProducts.length === 0" class="today-filter-empty">
        该标签下暂无商品
      </p>
      <div v-else class="today-list-card">
        <ItemCard
          v-for="item in filteredProducts"
          :key="item.id"
          :item="item"
          :checked="isChecked(item.id)"
          :image-url="item.imageId ? imageUrls[item.imageId] : null"
          @toggle-check="toggleCheck"
          @edit="openEdit"
        />
      </div>
    </main>
    <SummaryBar :summary="summary" @export="onExport" />
    <div
      class="today-fab-wrap"
      style="bottom: calc(15rem + env(safe-area-inset-bottom))"
    >
      <button
        type="button"
        class="today-fab"
        aria-label="新增商品"
        @click="openCreate"
      >
        +
      </button>
    </div>
    <ItemDrawer
      v-if="settings"
      :visible="drawerVisible"
      :editing-item="editingItem"
      :settings="settings"
      :next-index="nextIndex"
      @close="closeDrawer"
      @saved="onSaved"
    />
    <ExportModal
      :visible="exportVisible"
      :items="selectedProducts"
      :all-items="todayProducts"
      :current-tag="tagFilterValue"
      :title-date="today"
      @close="exportVisible = false"
    />
  </div>
</template>

<style scoped>
.today-view,
.today-view-header {
  background: var(--color-bg);
}

.today-view-main {
  padding: 0;
}

.today-list-card {
  margin: 0 16px 12px;
  background: var(--color-surface);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.today-list-card :deep(.item-row) {
  align-items: center;
  gap: 12px;
  padding: 12px;
}

.today-list-card :deep(.item-row:last-child) {
  border-bottom: 0;
}

.today-list-card :deep(.item-row-image-empty) {
  background: #f0ece4;
  color: #b0a898;
  border: none;
}

.today-list-card :deep(.item-row-quote),
.today-list-card :deep(.item-row-diff) {
  font-size: var(--font-xs);
  color: var(--color-text-secondary);
}

.today-view-error {
  margin: 12px 16px;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
}

.today-filter-empty {
  margin: 24px 16px;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  text-align: center;
}

.today-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 48px 16px 24px;
  color: var(--color-text-secondary);
}

.today-empty-camera {
  width: 64px;
  height: 64px;
}

.today-empty-text {
  margin: 16px 0 0;
  font-size: var(--font-md);
  color: var(--color-text-secondary);
}

.today-empty-arrow {
  width: 24px;
  height: 40px;
  margin-top: 20px;
  align-self: flex-end;
  margin-right: 16px;
}

.today-fab-wrap {
  pointer-events: none;
  position: fixed;
  inset-inline: 0;
  z-index: 40;
  display: flex;
  justify-content: flex-end;
  width: 100%;
  max-width: 480px;
  margin: 0 auto;
  padding: 0 16px;
}

.today-fab {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border: 0;
  border-radius: 999px;
  background: var(--color-accent);
  color: #fff;
  font-size: 32px;
  line-height: 1;
  box-shadow: 0 2px 8px rgba(45, 106, 79, 0.25);
}
</style>
