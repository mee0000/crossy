<script setup lang="ts">
import { ref } from 'vue';
import HistoryView from './views/HistoryView.vue';
import SettingsView from './views/SettingsView.vue';
import TodayView from './views/TodayView.vue';

type AppView = 'today' | 'history' | 'settings';

const view = ref<AppView>('today');
</script>

<template>
  <TodayView
    v-if="view === 'today'"
    @open-history="view = 'history'"
    @open-settings="view = 'settings'"
  />
  <HistoryView v-else-if="view === 'history'" @back="view = 'today'" />
  <SettingsView v-else @back="view = 'today'" />
</template>
