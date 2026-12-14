import { useEffect, useRef, useState } from 'react';
import type { SimulationSnapshot } from './domain/types';

function makeStage() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.22;
  master.connect(ctx.destination);
  const bed = ctx.createGain();
  bed.gain.value = 0;
  bed.connect(master);
  const wind = ctx.createGain();
  wind.gain.value = 0;
  wind.connect(master);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const channel = noise.getChannelData(0);
  for (let n = 0; n < channel.length; n++) channel[n] = Math.random() * 2 - 1;
  for (const [output, freq] of [
    [wind, 680],
    [bed, 165],
  ] as const) {
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    src.buffer = noise;
    src.loop = true;
    src.connect(filter).connect(output);
    src.start();
  }
  function note(
    hz: number,
    to: number,
    duration: number,
    pan = 0,
    delay = 0,
    type: OscillatorType = 'sine',
    volume = 0.35
  ) {
    const wave = ctx.createOscillator(),
      env = ctx.createGain(),
      position = ctx.createStereoPanner();
    const t = ctx.currentTime + delay;
    position.pan.value = pan;
    wave.type = type;
    wave.frequency.setValueAtTime(hz, t);
    wave.frequency.exponentialRampToValueAtTime(to, t + duration);
    env.gain.setValueAtTime(0.00001, t);
    env.gain.linearRampToValueAtTime(volume, t + 0.009);
    env.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    wave.connect(env).connect(position).connect(master);
    wave.start(t);
    wave.stop(t + duration + 0.02);
  }
  let lastTick = 0;
  function motion(a: SimulationSnapshot, b: SimulationSnapshot | undefined, playing: boolean, speed: number) {
    const now = ctx.currentTime;
    bed.gain.setTargetAtTime(playing && !a.powerOut ? 0.6 : 0, now, 0.08);
    wind.gain.setTargetAtTime(playing && a.snowing ? 0.62 : 0, now, 0.12);
    if (!playing || a.powerOut || now - lastTick < 0.65 / Math.min(2, Math.sqrt(speed))) return;
    lastTick = now;
    for (const [i, side] of [a, b].entries()) {
      if (!side || !side.inSystemCount) continue;
      const pan = b ? (i === 0 ? -0.62 : 0.62) : -0.2;
      note(160, 55, 0.1, pan, i * 0.12, 'triangle', 0.24);
      note(630, 180, 0.055, pan, i * 0.12 + 0.074, 'triangle', 0.1);
    }
  }
  return { ctx, note, motion, master };
}

export function useSoundstage(
  a: SimulationSnapshot,
  b: SimulationSnapshot | undefined,
  playing: boolean,
  speed: number,
  split: boolean,
  ended: boolean
) {
  const audio = useRef<ReturnType<typeof makeStage> | null>(null);
  const [enabled, setEnabled] = useState(false);
  const prev = useRef({ time: 0, ended: false, split: false, events: '', power: false });
  const toggle = () => {
    if (!enabled) {
      const stage = (audio.current ??= makeStage());
      void stage.ctx.resume();
      stage.master.gain.setTargetAtTime(0.22, stage.ctx.currentTime, 0.02);
      stage.note(440, 660, 0.17);
      stage.note(880, 880, 0.25, 0.3, 0.1);
    } else if (audio.current) {
      audio.current.master.gain.setTargetAtTime(0, audio.current.ctx.currentTime, 0.01);
    }
    setEnabled(!enabled);
  };
  useEffect(
    () => () => {
      void audio.current?.ctx.close();
      audio.current = null;
    },
    []
  );
  useEffect(() => {
    const events = a.activeDisasters.map((d) => d.id).join('|');
    const old = prev.current;
    prev.current = { time: a.simSec, events, split, ended, power: a.powerOut };
    if (!enabled || !audio.current) return;
    const { note, motion } = audio.current;
    motion(a, b, playing && !split, speed);
    if (split && !old.split) {
      note(570, 100, 0.62, -0.8);
      note(164, 1160, 0.68, 0.8, 0.13, 'triangle');
    } else if (ended && !old.ended) {
      note(156, 128, 0.38, -0.3, 0, 'triangle', 0.4);
      note(195, 160, 0.42, 0.3, 0, 'triangle', 0.22);
      [392, 493.88, 587.33, 784].forEach((hz, i) =>
        note(hz, hz, 0.86, (i - 1.5) * 0.28, i * 0.135, 'sine', 0.36)
      );
    } else if (!old.power && a.powerOut) {
      note(300, 37, 0.7, 0, 0, 'sawtooth', 0.13);
    } else if (old.power && !a.powerOut && a.simSec >= old.time) {
      note(93, 420, 0.62, 0, 0, 'triangle');
    } else if (events !== old.events && events) {
      if (a.powerOut) note(300, 37, 0.7, 0, 0, 'sawtooth', 0.13);
      else if (a.snowing) note(810, 1040, 0.46, -0.25);
      else {
        note(493, 392, 0.21, -0.4);
        note(493, 392, 0.21, 0.4, 0.23);
      }
    } else if (playing && b && !ended && a.simSec > old.time) {
      const cutoff = Math.max(a.effectiveCutoffSec, b.effectiveCutoffSec);
      const countdown = Math.ceil((cutoff - a.simSec) / 180);
      if (countdown > 0 && countdown <= 3 && countdown !== Math.ceil((cutoff - old.time) / 180))
        note(560, 530, 0.16, 0, 0, 'sine', 0.22);
    }
  }, [enabled, a, b, playing, speed, ended, split]);
  return { enabled, toggle };
}
