// A short, rounded G3 pickup followed by a brighter D4 and B3 harmony.
export function correctChime(sampleRate) {
  const samples = new Float32Array(Math.ceil(sampleRate * 0.55))
  function note(start, frequency, volume, decay, glide) {
    const offset = Math.round(start * sampleRate)
    for (let i = offset; i < samples.length; i++) {
      const t = (i - offset) / sampleRate
      // Ease into pitch over the first few milliseconds of each strike.
      const phase = 2 * Math.PI * frequency * (t + glide * 0.025 * (1 - Math.exp(-t / 0.025)))
      const attack = 1 - Math.exp(-t / 0.0035)
      const release = Math.min(1, (samples.length - i - 1) / (0.05 * sampleRate))
      const tone = Math.sin(phase) + 0.24 * Math.exp(-18 * t) * Math.sin(2 * phase)
      samples[i] += volume * attack * Math.exp(-t / decay) * release * tone
    }
  }
  note(0, 196, 0.15, 0.036, 0.09)
  note(0.15, 293.66, 0.13, 0.095, -0.06)
  note(0.154, 246.94, 0.044, 0.075, 0)
  note(0.157, 392, 0.036, 0.115, 0)
  return samples
}
