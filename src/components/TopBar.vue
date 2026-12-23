<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

const props = defineProps<{
  date: string;
  itemCount: number;
}>();

const emit = defineEmits<{
  'open-history': [];
  'open-settings': [];
}>();

const menuOpen = ref(false);
const menuRoot = ref<HTMLElement | null>(null);

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const dateLabel = computed(() => {
  const [year, month, day] = props.date.split('-').map(Number);
  if (!year || !month || !day) {
    return props.date;
  }
  const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
  return `${month}月${day}日 · ${weekday}`;
});

function toggleMenu() {
  menuOpen.value = !menuOpen.value;
}

function openHistory() {
  menuOpen.value = false;
  emit('open-history');
}

function openSettings() {
  menuOpen.value = false;
  emit('open-settings');
}

function onDocumentClick(event: MouseEvent) {
  if (!menuOpen.value || !menuRoot.value) {
    return;
  }
  if (!menuRoot.value.contains(event.target as Node)) {
    menuOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick);
});

onUnmounted(() => {
  document.removeEventListener('click', onDocumentClick);
});
</script>

<template>
  <header class="today-topbar">
    <div class="today-topbar-row">
      <p class="today-topbar-date">{{ dateLabel }}</p>
      <div ref="menuRoot" class="today-topbar-menu">
        <button
          type="button"
          class="today-topbar-more"
          aria-label="更多"
          :aria-expanded="menuOpen"
          @click.stop="toggleMenu"
        >
          ⋯
        </button>
        <div v-if="menuOpen" class="today-topbar-dropdown">
          <button type="button" @click="openHistory">往期</button>
          <button type="button" @click="openSettings">设置</button>
        </div>
      </div>
    </div>
    <h1 class="today-topbar-title">今日清单</h1>
    <p class="today-topbar-count">{{ itemCount }} 件商品</p>
  </header>
</template>

<style scoped>
.today-topbar {
  padding: max(10px, env(safe-area-inset-top)) 16px 8px;
}

.today-topbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.today-topbar-date,
.today-topbar-count {
  margin: 0;
  font-size: var(--font-sm);
  font-weight: var(--weight-regular);
  color: var(--color-text-secondary);
}

.today-topbar-title {
  margin: 8px 0 0;
  font-size: var(--font-xl);
  font-weight: var(--weight-semibold);
  line-height: 1.2;
  color: var(--color-text);
}

.today-topbar-count {
  margin-top: 4px;
}

.today-topbar-menu {
  position: relative;
}

.today-topbar-more {
  width: 32px;
  height: 32px;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 22px;
  line-height: 1;
}

.today-topbar-dropdown {
  position: absolute;
  top: 36px;
  right: 0;
  z-index: 30;
  min-width: 96px;
  padding: 4px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}

.today-topbar-dropdown button {
  display: block;
  width: 100%;
  padding: 8px 12px;
  border: 0;
  background: transparent;
  color: var(--color-text);
  font-size: var(--font-sm);
  text-align: left;
}
</style>
