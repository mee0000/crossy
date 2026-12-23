<script setup lang="ts">
import type { ItemTag } from '../types/models';

export type TagFilterValue = '全部' | ItemTag;

const props = defineProps<{
  modelValue: TagFilterValue;
  counts: Record<TagFilterValue, number>;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: TagFilterValue];
}>();

const options: TagFilterValue[] = ['全部', '自留', '帮带', '已买'];

function selectTag(value: TagFilterValue) {
  emit('update:modelValue', value);
}
</script>

<template>
  <div class="tag-filter-bar">
    <button
      v-for="option in options"
      :key="option"
      type="button"
      class="tag-filter-btn"
      :class="props.modelValue === option ? 'is-selected' : ''"
      @click="selectTag(option)"
    >
      <span>{{ option }}</span>
      <span class="tag-filter-count tabular-nums">
        {{ counts[option] }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.tag-filter-bar {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow-x: hidden;
  padding: 4px 16px 10px;
}

.tag-filter-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  border: 0;
  border-radius: 999px;
  padding: 6px 12px;
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--font-sm);
  box-shadow: 0 1px 2px rgba(26, 26, 26, 0.06);
}

.tag-filter-btn.is-selected {
  background: var(--color-accent);
  color: #fff;
  box-shadow: none;
}

.tag-filter-count {
  margin-left: 6px;
  color: var(--color-text-secondary);
}

.tag-filter-btn.is-selected .tag-filter-count {
  color: rgba(255, 255, 255, 0.8);
}
</style>
