import type { AudioGraph } from './engine-synth';

export function pulse(t: number, length: number) {
  return t < 0 ? 0 : (1 - Math.exp(-t * 115)) * Math.exp(-t / length);
}

export function proximity(metres: number, range: number) {
  return 1 / Math.hypot(1, metres / range);
}

export function createActionBus(graph: AudioGraph) {
  const { ctx, compressor } = graph;
  const output = ctx.createGain();
  output.gain.value = 0;
  output.connect(compressor);
  const image = ctx.createStereoPanner();
  image.connect(output);
  const sources: AudioBufferSourceNode[] = [];
  function layer(buffer: AudioBuffer, hz: number, q: number, to: AudioNode = output) {
    const generator = ctx.createBufferSource();
    generator.buffer = buffer;
    generator.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    generator.connect(filter).connect(gain).connect(to);
    generator.start(0, 0.43 + sources.length * 1.32);
    sources.push(generator);
    return { gain: gain.gain, pitch: filter.frequency };
  }
  return {
    layer,
    image,
    setPaused(paused: boolean) {
      output.gain.setTargetAtTime(paused ? 0 : 1, ctx.currentTime, 0.014);
    },
    send(param: AudioParam, value: number, tau = 0.037) {
      param.setTargetAtTime(value, ctx.currentTime, tau);
    },
    dispose() {
      const now = ctx.currentTime;
      output.gain.setTargetAtTime(0, now, 0.01);
      for (const source of sources) source.stop(now + 0.09);
      sources[0]!.addEventListener('ended', () => output.disconnect(), { once: true });
    },
  };
}
