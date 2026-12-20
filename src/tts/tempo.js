// Waveform-similarity overlap-add. Align each 40 ms frame with the previous
// frame's tail, then crossfade. Only the frame spacing changes, not the pitch.
export function stretch(samples, rate, speed) {
  const hop = Math.round(rate * 0.02)
  const radius = Math.round(rate * 0.01)
  if (speed === 1 || samples.length < 2 * hop) return samples
  if (!(speed >= 0.5 && speed <= 2)) throw Error('Unsupported speech speed')
  const output = new Float32Array(Math.round(samples.length / speed))
  output.set(samples.subarray(0, Math.min(2 * hop, output.length)))
  for (let dest = hop; dest < output.length; dest += hop) {
    const center = Math.round(dest * speed)
    const limit = Math.min(samples.length - hop, center + radius)
    const overlap = Math.min(hop, output.length - dest)
    let best = Math.min(center, limit),
      score = -Infinity
    for (let start = Math.max(0, center - radius); start <= limit; start += 2) {
      let dot = 0,
        power = 1e-8
      for (let j = 0; j < overlap; j += 4) {
        const x = samples[start + j]
        dot += x * output[dest + j]
        power += x * x
      }
      const similarity = dot / Math.sqrt(power)
      if (similarity > score) {
        score = similarity
        best = start
      }
    }
    const length = Math.min(2 * hop, output.length - dest, samples.length - best)
    for (let j = 0; j < length; j++) {
      const weight = Math.min(1, j / hop)
      output[dest + j] += weight * (samples[best + j] - output[dest + j])
    }
  }
  return output
}
