import { makeEncoder, prompts } from './frontend.js'

const product = (shape) => shape.reduce((a, b) => a * b, 1)
const storage = { float32: Float32Array, int64: BigInt64Array, bool: Uint8Array }

// PTVB1 stores compact key/value caches. Only the first predefined voice
// is needed. The two attention planes must be expanded separately.
export function readVoice(buffer) {
  const view = new DataView(buffer)
  const decoder = new TextDecoder()
  let cursor = 0
  function uint(bytes) {
    cursor += bytes
    return view['getUint' + bytes * 8](cursor - bytes, true)
  }
  function string(size = uint(2)) {
    const text = decoder.decode(new Uint8Array(buffer, cursor, size))
    cursor += size
    return text
  }
  if (string(5) !== 'PTVB1' || !uint(4)) throw new Error('Invalid Pocket TTS voice')
  const voice = string()
  const entries = uint(2)
  const state = new Map()
  for (let i = 0; i < entries; i++) {
    const key = string()
    const dtype = uint(1) === 0 ? 'float32' : 'int64'
    const shape = Array.from({ length: uint(1) }, () => uint(4))
    const bytes = uint(4)
    if (bytes !== product(shape) * storage[dtype].BYTES_PER_ELEMENT || cursor + bytes > buffer.byteLength)
      throw new Error('Truncated Pocket TTS voice')
    state.set(key, new Uint8Array(buffer, cursor, bytes))
    cursor += bytes
  }
  return { voice, state }
}

function initialState(ort, manifest, voice) {
  const state = {}
  for (const spec of manifest) {
    const data = new storage[spec.dtype](product(spec.shape))
    if (spec.fill === 'ones') data.fill(1)
    if (voice) {
      const bytes = voice.state.get(spec.module + '/' + spec.key)
      const target = new Uint8Array(data.buffer)
      if (spec.key === 'cache') {
        target.set(bytes.subarray(0, bytes.length / 2))
        target.set(bytes.subarray(bytes.length / 2), target.length / 2)
      } else target.set(bytes)
    }
    state[spec.input_name] = new ort.Tensor(spec.dtype, data, spec.shape)
  }
  return state
}

function noise(size, temperature) {
  const data = new Float32Array(size)
  for (let i = 0; i < size; i += 2) {
    const radius = Math.sqrt(-2 * temperature * Math.log(1 - Math.random()))
    const angle = 2 * Math.PI * Math.random()
    data[i] = radius * Math.cos(angle)
    data[i + 1] = radius * Math.sin(angle)
  }
  return data
}

export async function createEngine(ort, asset, lang, backend) {
  const config = await (await asset(lang, 'bundle.json')).json()
  if (config.schema_version !== 3 || config.language !== lang || config.sampler_decode_steps !== 1)
    throw new Error('Unsupported Pocket TTS bundle')
  const encode = makeEncoder(await (await asset(lang, 'tokenizer.json')).json())
  const voice = readVoice(await (await asset(lang, 'voices.bin')).arrayBuffer())
  const sessions = []
  const close = () => Promise.all(sessions.map((session) => session.release()))
  async function load(name) {
    const response = await asset(lang, name + '_int8.onnx')
    const session = await ort.InferenceSession.create(await response.arrayBuffer(), {
      executionProviders: backend === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'],
      enableCpuMemArena: false,
      enableMemPattern: false,
    })
    sessions.push(session)
    return session
  }
  // Serialize initialization to avoid holding four model buffers at once.
  try {
    await load('flow_lm_main')
    await load('flow_lm_flow')
    await load('text_conditioner')
    await load('mimi_decoder')
  } catch (error) {
    await close()
    throw error
  }
  const [main, flow, conditioner, decoder] = sessions
  const float = (data, shape) => new ort.Tensor('float32', data, shape)
  const dim = config.latent_dim
  const emptyText = float(new Float32Array(), [1, 0, config.conditioning_dim])
  const s = float(Float32Array.of(0), [1, 1])
  const t = float(Float32Array.of(1), [1, 1])

  async function generate({ ids, tail }) {
    const token_ids = new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length])
    const { text_embeddings } = await conditioner.run({ token_ids })
    const state = initialState(ort, config.flow_lm_state_manifest, voice)
    async function step(sequence, embeddings) {
      const output = await main.run({ sequence, text_embeddings: embeddings, ...state })
      for (const { input_name, output_name } of config.flow_lm_state_manifest)
        state[input_name] = output[output_name]
      return output
    }
    await step(float(new Float32Array(), [1, 0, dim]), text_embeddings)
    // The exported model uses a NaN frame as the start-of-speech sentinel.
    let previous = new Float32Array(dim).fill(NaN)
    const capacity = Math.ceil(((ids.length / 3 + 2) * config.sample_rate) / config.samples_per_frame)
    const frames = new Float32Array(capacity * dim)
    let stop = capacity
    let index = 0
    for (; index < stop; index++) {
      const { conditioning, eos_logit } = await step(float(previous, [1, 1, dim]), emptyText)
      if (index >= config.min_frames_before_eos && eos_logit.data[0] > config.eos_threshold)
        stop = Math.min(stop, index + tail)
      const latent = noise(dim, config.temperature)
      const { flow_dir } = await flow.run({ c: conditioning, s, t, x: float(latent, [1, dim]) })
      for (let i = 0; i < dim; i++) latent[i] += flow_dir.data[i]
      frames.set(latent, index * dim)
      previous = latent
    }
    return float(frames.subarray(0, index * dim), [1, index, dim])
  }

  async function speak(input) {
    const chunks = []
    for (const prompt of prompts(input, config, encode)) {
      const latent = await generate(prompt)
      // One decoder pass per utterance avoids copying 72 MiB of recurrent
      // decoder state back to JS on every 80 ms frame.
      const { audio } = await decoder.run({ latent, ...initialState(ort, config.mimi_state_manifest) }, [
        'audio',
      ])
      if (!audio.data.length || !audio.data.every(Number.isFinite))
        throw new Error('Invalid Pocket TTS output')
      chunks.push(audio.data)
    }
    const samples =
      chunks.length === 1 ? chunks[0] : new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
    if (chunks.length > 1) {
      let offset = 0
      for (const chunk of chunks) {
        samples.set(chunk, offset)
        offset += chunk.length
      }
    }
    return { samples, sampleRate: config.sample_rate, frames: samples.length / config.samples_per_frame }
  }
  return { close, speak, voice: voice.voice }
}
