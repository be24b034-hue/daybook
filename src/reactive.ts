import { useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import type { PointerEvent } from 'react';

const gentle = { stiffness: 420, damping: 35, mass: 0.48 };
export function useReactive(max = 4, tilt = 0) {
  const reduced = useReducedMotion();
  const rawX = useMotionValue(0), rawY = useMotionValue(0), rawRx = useMotionValue(0), rawRy = useMotionValue(0);
  const x = useSpring(rawX, gentle), y = useSpring(rawY, gentle), rotateX = useSpring(rawRx, gentle), rotateY = useSpring(rawRy, gentle);
  const spotX = useMotionValue(0), spotY = useMotionValue(0);
  const onPointerMove = (event: PointerEvent<Element>) => {
    if (reduced || event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    const px = Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1));
    const py = Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1));
    const length = Math.max(1, Math.hypot(px, py));
    rawX.set(px * max / length); rawY.set(py * max / length); rawRx.set(-py * tilt / length); rawRy.set(px * tilt / length);
    spotX.set(event.clientX - box.left); spotY.set(event.clientY - box.top);
  };
  const onPointerLeave = () => { rawX.set(0); rawY.set(0); rawRx.set(0); rawRy.set(0); };
  return { points: { x, y, rotateX, rotateY }, spot: { x: spotX, y: spotY }, events: { onPointerMove, onPointerLeave } };
}

let audio: AudioContext | undefined;
export function paperTick() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const frames = Math.floor(audio.sampleRate * 0.13);
    const source = audio.createBufferSource(), buffer = audio.createBuffer(1, frames, audio.sampleRate);
    const values = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      const t = i / frames;
      values[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 38) * 0.12 + Math.sin(t * Math.PI) * 0.018);
    }
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 1600; filter.Q.value = 0.5;
    source.connect(filter).connect(audio.destination); source.start();
  } catch { /* Audio is optional. */ }
}

