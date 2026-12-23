<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import {
  calculateUnitCost,
  calculateUnitDifference,
  formatCny,
  prepareProductForSave,
} from '../domain/calculator';
import { getLocalDateString } from '../domain/dateClock';
import { resolvePlaceholderName, validateProductInput } from '../domain/validator';
import {
  ELASTIC_CURRENCIES,
  getCurrencyConfig,
  isElasticCurrency,
  rateStorageKey,
  type ElasticCurrencyCode,
} from '../domain/currencies';
import { zhCN } from '../i18n/zh-CN';
import { addProduct, deleteProduct, updateProduct } from '../stores/memoStore';
import { getImageBlob } from '../db/indexedDb';
import type { AppSettings, Currency, ItemTag, ProductRecord } from '../types/models';
import { compressImage } from '../utils/imageCompress';

const props = defineProps<{
  visible: boolean;
  editingItem: ProductRecord | null;
  settings: AppSettings;
  nextIndex: number;
}>();

const emit = defineEmits<{
  close: [];
  saved: [id: string];
}>();

const t = zhCN.drawer;
const tags: ItemTag[] = ['自留', '帮带', '已买'];
const elasticPickerOpen = ref(false);

const form = reactive({
  name: '',
  currency: 'KRW' as Currency,
  originalPrice: '',
  exchangeRate: '',
  discountFactor: '1.0',
  rebateFactor: '1.0',
  adjustmentCny: '0',
  quantity: 1,
  customerUnitPrice: '',
  tag: '自留' as ItemTag,
});

const fieldErrors = ref<Record<string, boolean>>({});
const formError = ref('');
const previewUrl = ref<string | null>(null);
const pendingImageBlob = ref<Blob | null>(null);
const saving = ref(false);
const confirmingDelete = ref(false);
const dropExistingImage = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);

const isEditing = computed(() => props.editingItem !== null);
const settingsElastic = computed<ElasticCurrencyCode>(() =>
  isElasticCurrency(props.settings.elasticCurrency) ? props.settings.elasticCurrency : 'KRW',
);
const drawerElastic = computed<ElasticCurrencyCode>(() =>
  isElasticCurrency(form.currency) ? form.currency : settingsElastic.value,
);
const capsuleCurrencies = computed<Currency[]>(() => ['USD', 'CNY', drawerElastic.value]);
const pricePrefix = computed(() => getCurrencyConfig(form.currency).symbol);
const elasticOptions = ELASTIC_CURRENCIES.map((code) => ({
  code,
  label: `${code} ${getCurrencyConfig(code).name}`,
}));

function defaultRate(currency: Currency): string {
  if (currency === 'CNY') {
    return '1';
  }
  const stored = props.settings[rateStorageKey(currency)];
  if (typeof stored === 'string' && stored.trim() !== '') {
    return stored;
  }
  return getCurrencyConfig(currency).defaultRate;
}

function revokePreview() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = null;
  }
}

async function resetForm() {
  fieldErrors.value = {};
  formError.value = '';
  confirmingDelete.value = false;
  dropExistingImage.value = false;
  pendingImageBlob.value = null;
  elasticPickerOpen.value = false;
  revokePreview();

  if (props.editingItem) {
    const item = props.editingItem;
    form.name = item.name;
    form.currency = item.currency;
    form.originalPrice = item.originalPrice;
    form.exchangeRate = item.exchangeRate;
    form.discountFactor = item.discountFactor;
    form.rebateFactor = item.rebateFactor;
    form.adjustmentCny = item.adjustmentCny;
    form.quantity = item.quantity;
    form.customerUnitPrice = item.customerUnitPrice ?? '';
    form.tag = item.tag;

    if (item.imageId) {
      const blob = await getImageBlob(item.imageId);
      if (blob) {
        previewUrl.value = URL.createObjectURL(blob);
      }
    }
    return;
  }

  form.name = '';
  form.currency = settingsElastic.value;
  form.originalPrice = '';
  form.exchangeRate = defaultRate(settingsElastic.value);
  form.discountFactor = '1.0';
  form.rebateFactor = '1.0';
  form.adjustmentCny = '0';
  form.quantity = 1;
  form.customerUnitPrice = '';
  form.tag = '自留';
}

watch(
  () => [props.visible, props.editingItem?.id] as const,
  ([visible]) => {
    if (visible) {
      void resetForm();
    } else {
      revokePreview();
    }
  },
);

function onCurrencyChange() {
  form.exchangeRate = defaultRate(form.currency);
}

function changeQuantity(delta: number) {
  form.quantity = Math.max(1, form.quantity + delta);
}

function markErrors(errors: string[]) {
  const next: Record<string, boolean> = {};
  for (const error of errors) {
    if (error.startsWith('originalPrice')) next.originalPrice = true;
    if (error.startsWith('exchangeRate')) next.exchangeRate = true;
    if (error.startsWith('discountFactor')) next.discountFactor = true;
    if (error.startsWith('rebateFactor')) next.rebateFactor = true;
    if (error.startsWith('adjustmentCny')) next.adjustmentCny = true;
    if (error.startsWith('quantity')) next.quantity = true;
    if (error.startsWith('customerUnitPrice')) next.customerUnitPrice = true;
    if (error.startsWith('name')) next.name = true;
  }
  fieldErrors.value = next;
  formError.value = errors[0] ?? t.checkFields;
}

function canPreviewCost(): boolean {
  return (
    form.originalPrice.trim() !== '' &&
    form.exchangeRate.trim() !== '' &&
    form.discountFactor.trim() !== '' &&
    form.rebateFactor.trim() !== '' &&
    form.adjustmentCny.trim() !== ''
  );
}

const unitCostPreview = computed(() => {
  if (!canPreviewCost()) {
    return null;
  }
  try {
    return calculateUnitCost({
      originalPrice: form.originalPrice,
      exchangeRate: form.exchangeRate,
      discountFactor: form.discountFactor,
      rebateFactor: form.rebateFactor,
      adjustmentCny: form.adjustmentCny,
    });
  } catch {
    return null;
  }
});

const totalCostPreview = computed(() => {
  if (unitCostPreview.value === null) {
    return null;
  }
  try {
    return calculateUnitCost({
      originalPrice: unitCostPreview.value,
      exchangeRate: String(form.quantity),
      discountFactor: '1',
      rebateFactor: '1',
      adjustmentCny: '0',
    });
  } catch {
    return null;
  }
});

const unitDifferencePreview = computed(() => {
  if (unitCostPreview.value === null) {
    return null;
  }
  const quote = form.customerUnitPrice.trim();
  return calculateUnitDifference(unitCostPreview.value, quote === '' ? null : quote);
});

async function onPickImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }

  try {
    const compressed = await compressImage(file);
    pendingImageBlob.value = compressed.blob;
    dropExistingImage.value = false;
    revokePreview();
    previewUrl.value = URL.createObjectURL(compressed.blob);
  } catch {
    formError.value = t.imageFailed;
  }
}

async function onSave() {
  const result = validateProductInput({
    name: form.name,
    originalPrice: form.originalPrice,
    exchangeRate: form.exchangeRate,
    discountFactor: form.discountFactor,
    rebateFactor: form.rebateFactor,
    adjustmentCny: form.adjustmentCny,
    quantity: form.quantity,
    customerUnitPrice: form.customerUnitPrice.trim() === '' ? null : form.customerUnitPrice,
    placeHolderName: resolvePlaceholderName(props.nextIndex - 1),
  });

  if (!result.ok) {
    markErrors(result.errors);
    return;
  }

  saving.value = true;
  formError.value = '';
  fieldErrors.value = {};

  try {
    const imageId =
      pendingImageBlob.value !== null
        ? (props.editingItem?.imageId ?? crypto.randomUUID())
        : dropExistingImage.value
          ? null
          : (props.editingItem?.imageId ?? null);

    const draft = {
      id: props.editingItem?.id ?? crypto.randomUUID(),
      createdAt: props.editingItem?.createdAt ?? Date.now(),
      recordDate: props.editingItem?.recordDate ?? getLocalDateString(),
      imageId,
      name: result.value.name,
      currency: form.currency,
      originalPrice: result.value.originalPrice,
      exchangeRate: result.value.exchangeRate,
      discountFactor: result.value.discountFactor,
      rebateFactor: result.value.rebateFactor,
      adjustmentCny: result.value.adjustmentCny,
      quantity: result.value.quantity,
      tag: form.tag,
      customerUnitPrice: result.value.customerUnitPrice,
    };

    const record = prepareProductForSave(draft);
    if (props.editingItem) {
      await updateProduct(record, pendingImageBlob.value);
    } else {
      await addProduct(record, pendingImageBlob.value);
    }
    emit('saved', record.id);
    emit('close');
  } catch (error) {
    formError.value = error instanceof Error ? error.message : t.saveFailed;
  } finally {
    saving.value = false;
  }
}

async function onDelete() {
  if (!props.editingItem) {
    return;
  }
  if (!confirmingDelete.value) {
    confirmingDelete.value = true;
    return;
  }

  saving.value = true;
  try {
    await deleteProduct(props.editingItem.id);
    emit('saved', props.editingItem.id);
    emit('close');
  } catch (error) {
    formError.value = error instanceof Error ? error.message : t.deleteFailed;
  } finally {
    saving.value = false;
    confirmingDelete.value = false;
  }
}

function inputClass(field: string) {
  return fieldErrors.value[field] ? 'drawer-input is-invalid' : 'drawer-input';
}

function selectCurrency(currency: Currency) {
  form.currency = currency;
  onCurrencyChange();
  elasticPickerOpen.value = isElasticCurrency(currency);
}

function onElasticCapsuleClick() {
  if (form.currency === drawerElastic.value) {
    elasticPickerOpen.value = !elasticPickerOpen.value;
    return;
  }
  selectCurrency(drawerElastic.value);
}

function onElasticPick(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (!isElasticCurrency(value)) {
    return;
  }
  selectCurrency(value);
}

function clearImage() {
  pendingImageBlob.value = null;
  dropExistingImage.value = true;
  revokePreview();
}

const differenceTone = computed(() => {
  if (unitDifferencePreview.value === null) {
    return 'is-muted';
  }
  return Number(unitDifferencePreview.value) > 0 ? 'is-positive' : 'is-muted';
});
</script>

<template>
  <div
    v-if="visible"
    class="drawer-overlay"
    @click.self="emit('close')"
  >
    <section
      class="drawer-sheet"
      style="padding-bottom: calc(16px + env(safe-area-inset-bottom))"
    >
      <div class="drawer-head">
        <h2 class="drawer-title">
          {{ isEditing ? t.editTitle : t.createTitle }}
        </h2>
        <button type="button" class="drawer-close" @click="emit('close')">{{ t.close }}</button>
      </div>

      <section class="drawer-section drawer-info">
        <h3 class="drawer-section-title">{{ t.productInfo }}</h3>
        <div class="drawer-photo">
          <button
            type="button"
            class="drawer-photo-box"
            @click="fileInput?.click()"
          >
            <img v-if="previewUrl" :src="previewUrl" :alt="t.photoAlt" class="drawer-photo-image" />
            <span v-else>{{ t.pickPhoto }}</span>
          </button>
          <button
            v-if="previewUrl"
            type="button"
            class="drawer-photo-remove"
            :aria-label="t.removePhoto"
            @click.stop="clearImage"
          >
            ×
          </button>
        </div>
        <input
          ref="fileInput"
          type="file"
          accept="image/*"
          capture="environment"
          class="drawer-file"
          @change="onPickImage"
        />

        <div class="drawer-field">
          <label class="drawer-label">{{ t.name }}</label>
          <input v-model="form.name" :class="inputClass('name')" :placeholder="t.namePlaceholder" />
        </div>

        <div class="drawer-field">
          <label class="drawer-label">{{ t.currency }}</label>
          <div class="drawer-segments">
            <button
              v-for="currency in capsuleCurrencies"
              :key="currency"
              type="button"
              class="drawer-segment"
              :class="form.currency === currency ? 'is-selected' : ''"
              @click="currency === drawerElastic ? onElasticCapsuleClick() : selectCurrency(currency)"
            >
              {{ currency }}{{ currency === drawerElastic ? ' ▾' : '' }}
            </button>
          </div>
          <select
            v-if="elasticPickerOpen"
            class="drawer-elastic-select"
            :aria-label="t.switchElastic"
            :value="drawerElastic"
            @change="onElasticPick"
          >
            <option v-for="option in elasticOptions" :key="option.code" :value="option.code">
              {{ option.label }}
            </option>
          </select>
        </div>

        <div class="drawer-field">
          <label class="drawer-label">{{ t.originalPrice }}</label>
          <div class="drawer-price-wrap">
            <span class="drawer-price-prefix" aria-hidden="true">{{ pricePrefix }}</span>
            <input
              v-model="form.originalPrice"
              :class="[inputClass('originalPrice'), 'drawer-price-input']"
              placeholder="请输入原价"
              inputmode="decimal"
            />
          </div>
        </div>

        <div class="drawer-field">
          <label class="drawer-label">{{ t.tags }}</label>
          <div class="drawer-tags">
            <button
              v-for="tag in tags"
              :key="tag"
              type="button"
              class="drawer-tag"
              :class="form.tag === tag ? 'is-selected' : ''"
              @click="form.tag = tag"
            >
              {{ tag }}
            </button>
          </div>
        </div>
      </section>

      <section class="drawer-section">
        <h3 class="drawer-section-title">{{ t.costCalc }}</h3>
        <div class="drawer-grid">
          <div>
            <label class="drawer-label">{{ t.exchangeRate }}</label>
            <input v-model="form.exchangeRate" :class="inputClass('exchangeRate')" inputmode="decimal" />
          </div>
          <div>
            <label class="drawer-label">{{ t.discountFactor }}</label>
            <input v-model="form.discountFactor" :class="inputClass('discountFactor')" inputmode="decimal" />
          </div>
          <div>
            <label class="drawer-label">{{ t.rebateFactor }}</label>
            <input v-model="form.rebateFactor" :class="inputClass('rebateFactor')" inputmode="decimal" />
          </div>
          <div>
            <label class="drawer-label">{{ t.adjustment }}</label>
            <input v-model="form.adjustmentCny" :class="inputClass('adjustmentCny')" inputmode="decimal" />
          </div>
        </div>
        <p class="drawer-hint">
          {{ t.adjustmentHint }}
        </p>

        <div class="drawer-qty">
          <label class="drawer-label">{{ t.quantity }}</label>
          <div class="drawer-qty-row">
            <button type="button" class="drawer-qty-btn" @click="changeQuantity(-1)">-</button>
            <input v-model.number="form.quantity" :class="inputClass('quantity')" inputmode="numeric" />
            <button type="button" class="drawer-qty-btn" @click="changeQuantity(1)">+</button>
          </div>
        </div>

        <div class="drawer-preview">
          <p class="drawer-preview-line">
            <span>{{ t.unitCost }}</span>
            <span class="drawer-preview-amount tabular-nums">{{ formatCny(unitCostPreview) }}</span>
          </p>
          <p class="drawer-preview-line">
            <span>{{ t.totalCost }}</span>
            <span class="drawer-preview-amount tabular-nums">{{ formatCny(totalCostPreview) }}</span>
          </p>
        </div>
      </section>

      <section class="drawer-section">
        <h3 class="drawer-section-title">{{ t.customerQuote }}</h3>
        <label class="drawer-label">{{ t.customerQuoteOptional }}</label>
        <input v-model="form.customerUnitPrice" :class="inputClass('customerUnitPrice')" inputmode="decimal" />
        <div class="drawer-preview">
          <p class="drawer-preview-line">
            <span>{{ t.estimatedDiff }}</span>
            <span
              class="drawer-preview-amount tabular-nums"
              :class="differenceTone"
            >
              {{ unitDifferencePreview === null ? '--' : formatCny(unitDifferencePreview) }}
            </span>
          </p>
        </div>
      </section>

      <p v-if="formError" class="drawer-error">{{ formError }}</p>

      <div class="drawer-actions">
        <button
          v-if="isEditing"
          type="button"
          class="drawer-delete"
          :disabled="saving"
          @click="onDelete"
        >
          {{ confirmingDelete ? t.confirmDelete : t.delete }}
        </button>
        <button
          type="button"
          class="drawer-save"
          :disabled="saving"
          @click="onSave"
        >
          {{ t.save }}
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(26, 26, 26, 0.4);
}

.drawer-sheet {
  width: 100%;
  max-width: 480px;
  max-height: 92svh;
  overflow-y: auto;
  padding: 16px 16px 0;
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  border-radius: var(--radius-md) var(--radius-md) 0 0;
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.drawer-title {
  margin: 0;
  font-size: var(--font-lg);
  font-weight: var(--weight-semibold);
  color: var(--color-text);
}

.drawer-close {
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
}

.drawer-section {
  padding: 16px 0;
}

.drawer-section + .drawer-section {
  border-top: 1px solid var(--color-border);
}

.drawer-section-title {
  margin: 0 0 12px;
  font-size: var(--font-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text-secondary);
}

.drawer-info {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.drawer-info .drawer-section-title {
  margin-bottom: 0;
}

.drawer-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.drawer-info .drawer-label {
  margin: 0;
}

.drawer-label {
  display: block;
  margin: 12px 0 6px;
  font-size: var(--font-xs);
  color: var(--color-text-secondary);
}

.drawer-input {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg);
  color: var(--color-text);
  font-size: var(--font-md);
  outline: none;
}

.drawer-input:focus {
  border-color: var(--color-accent);
  outline: none;
}

.drawer-input.is-invalid {
  border-color: var(--color-text-secondary);
}

.drawer-price-wrap {
  display: flex;
  align-items: center;
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 0 12px;
}

.drawer-price-wrap:focus-within {
  border-color: var(--color-accent);
}

.drawer-price-wrap:has(.is-invalid) {
  border-color: var(--color-text-secondary);
}

.drawer-price-prefix {
  flex-shrink: 0;
  min-width: 2.5em;
  margin-right: 8px;
  color: var(--color-text-secondary);
  font-size: 16px;
  line-height: 1;
  white-space: nowrap;
}

.drawer-price-wrap .drawer-price-input {
  flex: 1;
  width: auto;
  min-width: 0;
  border: none;
  border-radius: 0;
  background: transparent;
  outline: none;
  font-size: 16px;
  color: var(--color-text);
  padding: 10px 0;
}

.drawer-price-wrap .drawer-price-input:focus {
  border: none;
  outline: none;
}

.drawer-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.drawer-segments,
.drawer-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.drawer-segment,
.drawer-tag {
  border: 0;
  border-radius: 999px;
  padding: 8px 12px;
  background: var(--color-bg);
  color: var(--color-text);
  font-size: var(--font-sm);
}

.drawer-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  box-sizing: border-box;
}

.drawer-segment.is-selected,
.drawer-tag.is-selected {
  background: var(--color-accent);
  color: #fff;
}

.drawer-elastic-select {
  width: 100%;
  margin-top: 8px;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg);
  color: var(--color-text);
  font-size: var(--font-md);
}

.drawer-hint {
  margin: 8px 0 0;
  font-size: var(--font-xs);
  line-height: 1.5;
  color: var(--color-text-secondary);
}

.drawer-qty {
  margin-top: 4px;
}

.drawer-qty-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.drawer-qty-btn {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--font-lg);
  line-height: 1;
  touch-action: manipulation;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.drawer-preview {
  margin-top: 12px;
  padding: 12px;
  border-radius: var(--radius-sm);
  background: var(--color-bg);
}

.drawer-preview-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  font-size: var(--font-sm);
  color: var(--color-text-secondary);
}

.drawer-preview-line + .drawer-preview-line {
  margin-top: 8px;
}

.drawer-preview-amount {
  font-size: var(--font-lg);
  font-weight: var(--weight-semibold);
  color: var(--color-text);
}

.drawer-preview-amount.is-positive {
  color: var(--color-accent);
}

.drawer-preview-amount.is-muted {
  color: var(--color-text-secondary);
}

.drawer-photo {
  position: relative;
  width: 96px;
  height: 96px;
}

.drawer-photo-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 96px;
  height: 96px;
  overflow: hidden;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg);
  color: var(--color-text-secondary);
  font-size: var(--font-xs);
}

.drawer-photo-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.drawer-photo-remove {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 22px;
  height: 22px;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: 14px;
  line-height: 1;
}

.drawer-file {
  display: none;
}

.drawer-error {
  margin: 0 0 12px;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
}

.drawer-actions {
  display: flex;
  gap: 12px;
  margin-top: 8px;
}

.drawer-delete {
  height: 48px;
  padding: 0 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
}

.drawer-save {
  flex: 1;
  height: 48px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--color-accent);
  color: #fff;
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
}
</style>
