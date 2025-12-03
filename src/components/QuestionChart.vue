<script setup>
import { ref, onMounted, watch, onUnmounted } from 'vue';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

const props = defineProps({
  question: {
    type: Object,
    required: true
  },
  stats: {
    type: Object,
    required: true
  }
});

const chartCanvas = ref(null);
let chartInstance = null;

const renderChart = () => {
  if (chartInstance) {
    chartInstance.destroy();
  }

  if (!chartCanvas.value) return;

  const ctx = chartCanvas.value.getContext('2d');
  
  // Determine chart type and data based on question type
  let type = 'bar';
  let labels = [];
  let data = [];
  let backgroundColors = [
    'rgba(54, 162, 235, 0.6)',
    'rgba(255, 99, 132, 0.6)',
    'rgba(255, 206, 86, 0.6)',
    'rgba(75, 192, 192, 0.6)',
    'rgba(153, 102, 255, 0.6)',
    'rgba(255, 159, 64, 0.6)'
  ];

  if (['multiple-choice', 'checkbox', 'radio-button', 'dropdown'].includes(props.question.type)) {
    // Choice questions
    labels = Object.keys(props.stats.counts);
    data = Object.values(props.stats.counts);
    type = 'bar';
  } else if (props.question.type === 'scale') {
    // Scale questions
    labels = Object.keys(props.stats.counts).sort((a, b) => Number(a) - Number(b));
    data = labels.map(l => props.stats.counts[l]);
    type = 'bar';
  } else {
    // Other types (just show answered vs blank if no specific data)
    labels = ['Respondido', 'En blanco'];
    data = [props.stats.answered, props.stats.blank];
    type = 'doughnut';
  }

  chartInstance = new Chart(ctx, {
    type: type,
    data: {
      labels: labels,
      datasets: [{
        label: 'Respuestas',
        data: data,
        backgroundColor: backgroundColors,
        borderColor: backgroundColors.map(c => c.replace('0.6', '1')),
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: type === 'doughnut',
          position: 'bottom'
        },
        title: {
          display: false
        }
      },
      scales: type === 'bar' ? {
        y: {
          beginAtZero: true,
          ticks: {
            stepSize: 1
          }
        }
      } : {}
    }
  });
};

onMounted(() => {
  renderChart();
});

watch(() => props.stats, () => {
  renderChart();
}, { deep: true });

onUnmounted(() => {
  if (chartInstance) {
    chartInstance.destroy();
  }
});
</script>

<template>
  <div class="chart-container" style="position: relative; height: 300px; width: 100%;">
    <canvas ref="chartCanvas"></canvas>
  </div>
</template>

<style scoped>
.chart-container {
  margin: auto;
}
</style>
