<script setup lang="ts">
import { formatCny } from '../domain/calculator';
import type { CalculatedProduct } from '../types/models';

const props = defineProps<{
  item: CalculatedProduct;
  checked: boolean;
  readonly?: boolean;
  imageUrl?: string | null;
}>();

const emit = defineEmits<{
  'toggle-check': [id: string];
  edit: [id: string];
}>();

function onToggleCheck() {
  if (props.readonly) {
    return;
  }
  emit('toggle-check', props.item.id);
}

function onEdit() {
  if (props.readonly) {
    return;
  }
  emit('edit', props.item.id);
}

function isUnquoted(item: CalculatedProduct): boolean {
  return item.customerUnitPrice === null || item.customerUnitPrice === '';
}

function formatOriginalPrice(price: string, currency: string): string {
  const negative = price.startsWith('-');
  const raw = negative ? price.slice(1) : price;
  const [integerPart, fractionPart] = raw.split('.');
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const signed = `${negative ? '-' : ''}${grouped}${fractionPart !== undefined ? `.${fractionPart}` : ''}`;
  return `${signed} ${currency}`;
}

function formatSignedDiff(value: string): string {
  const amount = formatCny(value).replace('¥', '');
  if (amount.startsWith('-')) {
    return amount;
  }
  if (amount === '0.00') {
    return amount;
  }
  return `+${amount}`;
}
</script>

<template>
  <article
    class="item-row"
    :class="readonly ? '' : 'item-row-editable'"
    @click="onEdit"
  >
    <div class="item-row-lead">
      <label v-if="!readonly" class="item-row-check" @click.stop>
        <input
          type="checkbox"
          :checked="checked"
          @change="onToggleCheck"
        />
      </label>
      <div class="item-row-media">
        <img
          v-if="imageUrl"
          :src="imageUrl"
          alt=""
          class="item-row-image"
        />
        <div v-else class="item-row-image item-row-image-empty">无图</div>
      </div>
    </div>
    <div class="item-row-info">
      <h2 class="item-row-name">{{ item.name }}</h2>
      <p class="item-row-meta tabular-nums">{{ formatOriginalPrice(item.originalPrice, item.currency) }}</p>
      <p class="item-row-meta tabular-nums">× {{ item.quantity }}</p>
    </div>
    <div class="item-row-amounts">
      <p class="item-row-cost tabular-nums">{{ formatCny(item.unitCost) }}</p>
      <p class="item-row-quote tabular-nums">
        <template v-if="isUnquoted(item)">未报价</template>
        <template v-else>报价 {{ formatCny(item.customerUnitPrice) }}</template>
      </p>
      <p class="item-row-diff tabular-nums">
        <template v-if="isUnquoted(item) || item.unitDifference === null">未报价</template>
        <template v-else>{{ formatSignedDiff(item.unitDifference) }}</template>
      </p>
    </div>
  </article>
</template>

<style scoped>
.item-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 0;
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--color-border);
  border-radius: 0;
  box-shadow: none;
}

.item-row-editable {
  cursor: pointer;
}

.item-row-lead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.item-row-media {
  position: relative;
  width: 56px;
  height: 56px;
  flex-shrink: 0;
}

.item-row-image {
  width: 56px;
  height: 56px;
  border-radius: var(--radius-sm);
  object-fit: cover;
}

.item-row-image-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  color: var(--color-text-secondary);
  font-size: var(--font-xs);
}

.item-row-check {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.item-row-check input {
  appearance: none;
  width: 18px;
  height: 18px;
  margin: 0;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  background: var(--color-surface);
}

.item-row-check input:checked {
  border-color: var(--color-accent);
  background: var(--color-accent);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='none' stroke='%23fff' stroke-width='2' d='M3.5 8.5 6.5 11.5 12.5 4.5'/%3E%3C/svg%3E");
  background-size: 12px 12px;
  background-position: center;
  background-repeat: no-repeat;
}

.item-row-info {
  min-width: 0;
  flex: 1;
}

.item-row-name {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--font-md);
  font-weight: var(--weight-medium);
  color: var(--color-text);
}

.item-row-meta,
.item-row-quote,
.item-row-diff {
  margin: 2px 0 0;
  font-size: var(--font-sm);
  font-weight: var(--weight-regular);
  color: var(--color-text-secondary);
}

.item-row-amounts {
  flex-shrink: 0;
  text-align: right;
}

.item-row-cost {
  margin: 0;
  font-size: var(--font-lg);
  font-weight: var(--weight-semibold);
  color: var(--color-text);
}
</style>
