// All sound is synthesized with WebAudio: no audio files, no network. The engine is created
// lazily on the first user gesture (browsers block audio before one) and every call is safe
// when there is no audio device or the context never starts, so headless screenshot runs
// never fail on sound.

export function createSound() {
  let context = null;
  let master = null;
  let muted = false;
  let crowdNodes = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  /** A short filtered noise burst, the building block of kicks, thuds and cheers. */
  function noiseBurst({ seconds, type = 'bandpass', frequency = 800, gain = 0.5, when = 0 }) {
    const ctx = ensure();
    if (!ctx) return;
    const start = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter).connect(envelope).connect(master);
    source.start(start);
    source.stop(start + seconds);
  }

  /** A pitched blip that slides from `from` to `to` hertz. */
  function tone({ from = 440, to = 440, seconds = 0.1, type = 'sine', gain = 0.3, when = 0 }) {
    const ctx = ensure();
    if (!ctx) return;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(envelope).connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    /** Call from any user gesture so later sounds are allowed to play. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    click() {
      tone({ from: 660, to: 520, seconds: 0.06, type: 'triangle', gain: 0.18 });
    },
    kick(power = 1) {
      noiseBurst({ seconds: 0.09, type: 'lowpass', frequency: 500, gain: 0.35 * power });
      tone({ from: 150, to: 55, seconds: 0.12, type: 'sine', gain: 0.4 * power });
    },
    bounce() {
      tone({ from: 110, to: 70, seconds: 0.07, type: 'sine', gain: 0.2 });
    },
    tackle() {
      noiseBurst({ seconds: 0.07, type: 'bandpass', frequency: 1200, gain: 0.22 });
    },
    whistle(blasts = 1) {
      // A referee whistle: a bright tone with a fast tremolo, one blast per call.
      for (let b = 0; b < blasts; b += 1) {
        const when = b * 0.35;
        tone({ from: 2350, to: 2250, seconds: 0.28, type: 'square', gain: 0.08, when });
        tone({ from: 2450, to: 2350, seconds: 0.28, type: 'square', gain: 0.08, when: when + 0.02 });
      }
    },
    goalCheer() {
      // The crowd rises: filtered noise swelling up, then settling over two seconds.
      noiseBurst({ seconds: 1.8, type: 'bandpass', frequency: 900, gain: 0.5 });
      noiseBurst({ seconds: 1.2, type: 'highpass', frequency: 1400, gain: 0.22, when: 0.15 });
      tone({ from: 520, to: 780, seconds: 0.35, type: 'triangle', gain: 0.12, when: 0.05 });
    },
    /** A low crowd bed under play; started once, kept quiet, swells on a goal. */
    startCrowd() {
      const ctx = ensure();
      if (!ctx || crowdNodes) return;
      try {
        const length = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 600;
        filter.Q.value = 0.6;
        const gain = ctx.createGain();
        gain.gain.value = 0.035;
        source.connect(filter).connect(gain).connect(master);
        source.start();
        crowdNodes = { gain };
      } catch {
        crowdNodes = null;
      }
    },
    crowdSwell() {
      if (!crowdNodes || !context) return;
      const gain = crowdNodes.gain.gain;
      const now = context.currentTime;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0.16, now + 0.25);
      gain.linearRampToValueAtTime(0.035, now + 2.4);
    },
  };
}
