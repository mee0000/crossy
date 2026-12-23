<script setup lang="ts">
import { computed } from 'vue';
import { formatCny } from '../domain/calculator';
import type { SummaryMetrics } from '../types/models';

const props = defineProps<{
  summary: SummaryMetrics;
}>();

const emit = defineEmits<{
  export: [];
}>();

const diffIsPositive = computed(() => {
  const value = Number(props.summary.totalEstimatedDiff);
  return Number.isFinite(value) && value > 0;
});

function formatSummaryAmount(value: string): string {
  const formatted = formatCny(value);
  const negative = formatted.startsWith('¥-');
  const raw = formatted.replace('¥-', '').replace('¥', '');
  const [integerPart, fractionPart] = raw.split('.');
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}¥${grouped}.${fractionPart ?? '00'}`;
}

function formatSignedSummaryDiff(value: string): string {
  const formatted = formatSummaryAmount(value);
  if (formatted.startsWith('-') || formatted === '¥0.00') {
    return formatted;
  }
  return `+${formatted}`;
}
</script>

<template>
  <section class="summary-bar">
    <div
      class="summary-bar-inner"
      style="padding-bottom: calc(12px + env(safe-area-inset-bottom))"
    >
      <p class="summary-bar-count">
        已选 {{ summary.selectedCount }} 条 · 共 {{ summary.totalQuantity }} 件
      </p>
      <div class="summary-bar-row">
        <span>总采购成本</span>
        <span class="tabular-nums">{{ formatSummaryAmount(summary.totalPurchaseCost) }}</span>
      </div>
      <div class="summary-bar-row">
        <span>已报价商品总额</span>
        <span class="tabular-nums">{{ formatSummaryAmount(summary.totalCustomerQuote) }}</span>
      </div>
      <div class="summary-bar-row summary-bar-diff">
        <span>预估差价（仅已报价）</span>
        <span
          class="tabular-nums summary-bar-diff-amount"
          :class="diffIsPositive ? 'is-positive' : 'is-non-positive'"
        >
          {{ formatSignedSummaryDiff(summary.totalEstimatedDiff) }}
        </span>
      </div>
      <p v-if="summary.unquotedCount > 0" class="summary-bar-unquoted">
        还有 {{ summary.unquotedCount }} 件商品未报价
      </p>
      <button type="button" class="summary-bar-export" @click="emit('export')">
        导出
      </button>
    </div>
  </section>
</template>

<style scoped>
.summary-bar {
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  z-index: 30;
}

.summary-bar-inner {
  width: 100%;
  max-width: 480px;
  margin: 0 auto;
  padding: 12px 16px 0;
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  border-radius: 16px 16px 0 0;
  box-shadow: 0 -4px 12px rgba(0, 0, 0, 0.04);
}

.summary-bar-count,
.summary-bar-unquoted {
  margin: 0;
  font-size: var(--font-xs);
  color: var(--color-text-secondary);
}

.summary-bar-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 8px;
  font-size: var(--font-md);
  color: var(--color-text);
}

.summary-bar-row span:last-child {
  text-align: right;
}

.summary-bar-diff-amount {
  font-size: var(--font-lg);
  font-weight: var(--weight-semibold);
}

.summary-bar-diff-amount.is-positive {
  color: var(--color-accent);
}

.summary-bar-diff-amount.is-non-positive {
  color: var(--color-text-secondary);
}

.summary-bar-unquoted {
  margin-top: 8px;
}

.summary-bar-export {
  display: block;
  width: 100%;
  margin-top: 12px;
  padding: 10px 16px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--color-accent);
  color: #fff;
  font-size: var(--font-sm);
}
</style>
