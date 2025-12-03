<script setup>
import { onMounted } from 'vue';
import { initAuthMonitoring } from './utils/auth';

onMounted(() => {
  initAuthMonitoring();
});
</script>

<template>
  <div id="app">
    <router-view />
  </div>
</template>

<style>
/* Global app styles */
#app {
  min-height: 100vh;
}
</style>
