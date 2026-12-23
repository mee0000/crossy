<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import type { TagFilterValue } from './TagFilterBar.vue';
import type { CalculatedProduct } from '../types/models';
import {
  mapToCostDTO,
  mapToCustomerDTO,
  renderCostExport,
  renderCustomerExport,
} from '../utils/longImageRenderer';

type ExportRange = 'selected' | 'quoted' | 'tag';
type ExportMode = 'cost' | 'customer';

const props = defineProps<{
  visible: boolean;
  items: CalculatedProduct[];
  titleDate: string;
  allItems: CalculatedProduct[];
  currentTag: TagFilterValue;
}>();

const emit = defineEmits<{
  close: [];
}>();

const range = ref<ExportRange>('selected');
const mode = ref<ExportMode>('cost');
const generating = ref(false);
const errorMessage = ref('');
const previewUrls = ref<string[]>([]);
const previewBlobs = ref<Blob[]>([]);

const exportItems = computed(() => {
  if (range.value === 'quoted') {
    return props.items.filter(
      (item) => item.customerUnitPrice !== null && item.customerUnitPrice !== '',
    );
  }
  if (range.value === 'tag') {
    if (props.currentTag === '全部') {
      return props.allItems;
    }
    return props.allItems.filter((item) => item.tag === props.currentTag);
  }
  return props.items;
});

function revokePreviews() {
  for (const url of previewUrls.value) {
    URL.revokeObjectURL(url);
  }
  previewUrls.value = [];
  previewBlobs.value = [];
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      range.value = 'selected';
      mode.value = 'cost';
      errorMessage.value = '';
      revokePreviews();
    } else {
      revokePreviews();
    }
  },
);

onUnmounted(() => {
  revokePreviews();
});

async function generate() {
  generating.value = true;
  errorMessage.value = '';
  revokePreviews();

  try {
    if (exportItems.value.length === 0) {
      throw new Error('当前范围没有可导出的商品');
    }

    const blobs =
      mode.value === 'customer'
        ? await renderCustomerExport(
            await mapToCustomerDTO(exportItems.value),
            props.titleDate,
          )
        : await renderCostExport(await mapToCostDTO(exportItems.value), props.titleDate);

    previewBlobs.value = blobs;
    previewUrls.value = blobs.map((blob) => URL.createObjectURL(blob));
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '导出失败';
  } finally {
    generating.value = false;
  }
}

function downloadAll() {
  previewBlobs.value.forEach((blob, index) => {
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = `price-memo-${props.titleDate}-${index + 1}.jpg`;
    link.click();
    URL.revokeObjectURL(url);
  });
}

async function shareAll() {
  const files = previewBlobs.value.map(
    (blob, index) =>
      new File([blob], `price-memo-${props.titleDate}-${index + 1}.jpg`, {
        type: 'image/jpeg',
      }),
  );

  if (navigator.share && navigator.canShare?.({ files })) {
    await navigator.share({
      files,
      title: '跨境购物随手记',
    });
    return;
  }

  downloadAll();
}
</script>

<template>
  <div
    v-if="visible"
    class="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40"
    @click.self="emit('close')"
  >
    <section
      class="max-h-[92svh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-[#f5f1ea] px-4 pt-4"
      style="padding-bottom: calc(1rem + env(safe-area-inset-bottom))"
    >
      <div class="mb-4 flex items-center justify-between">
        <h2 class="text-lg font-semibold text-stone-900">导出长图</h2>
        <button type="button" class="text-sm text-stone-500" @click="emit('close')">关闭</button>
      </div>

      <div class="space-y-4">
        <section class="rounded-2xl bg-white p-3 shadow-sm">
          <h3 class="mb-3 text-sm font-medium text-stone-900">导出范围</h3>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="rounded-full px-3 py-1.5 text-sm"
              :class="range === 'selected' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'"
              @click="range = 'selected'"
            >
              全部已选
            </button>
            <button
              type="button"
              class="rounded-full px-3 py-1.5 text-sm"
              :class="range === 'quoted' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'"
              @click="range = 'quoted'"
            >
              仅已报价
            </button>
            <button
              type="button"
              class="rounded-full px-3 py-1.5 text-sm"
              :class="range === 'tag' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'"
              @click="range = 'tag'"
            >
              按当前标签筛选
            </button>
          </div>
        </section>

        <section class="rounded-2xl bg-white p-3 shadow-sm">
          <h3 class="mb-3 text-sm font-medium text-stone-900">导出模式</h3>
          <div class="flex gap-2">
            <button
              type="button"
              class="rounded-full px-3 py-1.5 text-sm"
              :class="mode === 'cost' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'"
              @click="mode = 'cost'"
            >
              成本对账版
            </button>
            <button
              type="button"
              class="rounded-full px-3 py-1.5 text-sm"
              :class="mode === 'customer' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'"
              @click="mode = 'customer'"
            >
              客户分享版
            </button>
          </div>
        </section>

        <button
          type="button"
          class="w-full rounded-full bg-stone-900 py-3 text-sm text-white"
          :disabled="generating"
          @click="generate"
        >
          {{ generating ? '生成中…' : '生成长图' }}
        </button>

        <p v-if="errorMessage" class="text-sm text-red-600">{{ errorMessage }}</p>

        <div v-if="previewUrls.length > 0" class="space-y-3">
          <img
            v-for="(url, index) in previewUrls"
            :key="url"
            :src="url"
            :alt="`导出预览 ${index + 1}`"
            class="w-full rounded-2xl bg-white shadow-sm"
          />
          <div class="flex gap-3">
            <button
              type="button"
              class="flex-1 rounded-full bg-amber-600 py-3 text-sm text-white"
              @click="downloadAll"
            >
              保存到相册
            </button>
            <button
              type="button"
              class="flex-1 rounded-full border border-stone-300 py-3 text-sm text-stone-700"
              @click="shareAll"
            >
              分享
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
