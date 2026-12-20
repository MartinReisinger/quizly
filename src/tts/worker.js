import { stretch } from './tempo.js'
import { asset } from '../packs.js'
import { createEngine } from './engine.js'

let engine
let loadedKey
async function runtime(backend) {
  const gpu = backend === 'webgpu'
  if (gpu && !(await navigator.gpu?.requestAdapter())) throw new Error('WebGPU unavailable')
  const ort = gpu ? await import('onnxruntime-web/webgpu') : await import('onnxruntime-web/wasm')
  // The ESM bundle resolves its own WASM binary through import.meta.url.
  // WebGPU and CPU builds require different bindings.
  ort.env.wasm.numThreads = 1
  return ort
}

async function render({ id, text, lang, backend = 'wasm', audio, speed }) {
  if (audio) {
    const samples = stretch(audio.samples, audio.sampleRate, speed)
    self.postMessage({ id, samples, sampleRate: audio.sampleRate }, [samples.buffer])
    return
  }
  const start = performance.now()
  const key = lang + '/' + backend
  if (loadedKey !== key) {
    await engine?.close()
    engine = null
    loadedKey = null
    const ort = await runtime(backend)
    engine = await createEngine(ort, asset, lang, backend)
    loadedKey = key
  }
  const ready = performance.now()
  const { samples, sampleRate, frames } = await engine.speak(text)
  const end = performance.now()
  const metrics = {
    backend: backend === 'webgpu' ? 'webgpu+wasm' : 'wasm',
    voice: engine.voice,
    loadMs: ready - start,
    inferenceMs: end - ready,
    totalMs: end - start,
    audioSeconds: samples.length / sampleRate,
    frames,
  }
  self.postMessage({ id, samples, sampleRate, metrics }, [samples.buffer])
}

let jobs = Promise.resolve()
self.onmessage = ({ data }) => {
  jobs = jobs
    .then(() => render(data))
    .catch((error) => {
      self.postMessage({ id: data.id, error: error.message || String(error) })
    })
}
