import vue from '@vitejs/plugin-vue'
export default {
  plugins: [vue()],
  worker: { format: 'es' },
  build: { rolldownOptions: { input: ['index.html', 'heatmap-preview.html'] } },
}
