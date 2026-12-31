// The sound of a race: Parc Fermé's engines, as pinned in content/sources.json. The camera is the microphone.
// That code works out gears, revs and the mix. This file starts it in the browser, keeps the volume and feeds it
// each picture. It only reads the timeline, so sound never touches a race. docs/SOUND.md has the rest.
import { Vector3, type PerspectiveCamera } from 'three';
import { sampleCar, type TimelineBuffer } from 'race-manager-3d-engine';
import { readRecordings } from '../../content/generated/parc-ferme-gen4/client/src/audio/cycles.ts';
import type { EngineKind } from '../../content/generated/parc-ferme-gen4/client/src/audio/engines.ts';
import type { MixerMessage } from '../../content/generated/parc-ferme-gen4/client/src/audio/protocol.ts';
import { RaceSound } from '../../content/generated/parc-ferme-gen4/client/src/audio/raceSound.ts';
import { readSettings } from '../../content/generated/parc-ferme-gen4/client/src/audio/settings.ts';
import processorUrl from '../../content/generated/parc-ferme-gen4/client/src/audio/processor.ts?worker&url';
import v12Url from '../../content/generated/parc-ferme-gen4/assets/sounds/v12.wav?url';
import v8Url from '../../content/generated/parc-ferme-gen4/assets/sounds/v8.wav?url';
import { speedLevel } from './soundLevel.ts';
import './sound.css';

const KEY = 'motorsport-world.sound';
/** What the browser counts as a click, for a mouse, a finger and a key. Before one of these it plays nothing. */
const TOUCHES = ['pointerdown', 'pointerup', 'click', 'keydown'];

function saved() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

/** @param engines what each car has, in the order of the field */
export function raceSound(engines: EngineKind[]) {
  const settings = readSettings(saved());
  let context: AudioContext | undefined, node: AudioWorkletNode | undefined, volume: GainNode | undefined;
  let speed = 1;
  const send = (message: MixerMessage) => {
    // While the audio thread sleeps, messages would only pile up.
    if (context?.state === 'running') node?.port.postMessage(message);
  };
  const race = new RaceSound(engines, send);

  const file = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw Error(url + ' returned ' + response.status);
    return response.arrayBuffer();
  };
  const files = Promise.all([file(v12Url), file(v8Url)]);
  // A race without sound is still a race.
  const silent = (error: unknown) => console.warn('No sound.', error);
  files.catch(silent);

  async function open() {
    context = new AudioContext({ latencyHint: 'interactive' });
    const [[v12, v8]] = await Promise.all([files, context.audioWorklet.addModule(processorUrl)]);
    volume = new GainNode(context, { gain: 0 });
    node = new AudioWorkletNode(context, 'race-sound', { numberOfInputs: 0, outputChannelCount: [2] });
    node.connect(volume).connect(context.destination);
    node.port.postMessage({ type: 'recordings', recordings: readRecordings(v12, v8) } satisfies MixerMessage);
    node.port.postMessage({ type: 'grid', engines } satisfies MixerMessage);
    apply();
  }
  function wake() {
    if (document.hidden) return;
    if (!context) open().catch(silent);
    else if (context.state !== 'running') void context.resume().catch(silent);
  }
  for (const type of TOUCHES) window.addEventListener(type, wake);
  // A hidden page shows nothing, so it is silent too.
  document.addEventListener('visibilitychange', () => { if (document.hidden) void context?.suspend(); else if (context) wake(); });

  function apply() {
    // Squared, so that the slider feels even to the ear.
    if (volume && context) volume.gain.setTargetAtTime(settings.on ? settings.volume ** 2 * 1.6 * speedLevel(speed) : 0, context.currentTime, 0.03);
  }

  const control = document.createElement('div');
  control.className = 'sound';
  control.innerHTML = '<button type="button"></button><input type="range" min="0" max="100" aria-label="Volume">';
  const button = control.querySelector('button')!, slider = control.querySelector('input')!;
  function show() {
    button.textContent = settings.on ? 'Sound on' : 'Sound off';
    button.setAttribute('aria-pressed', String(settings.on));
    slider.value = String(settings.on ? Math.round(settings.volume * 100) : 0);
  }
  function change(on: boolean, level = settings.volume) {
    settings.on = on;
    // Switching it on after sliding it to nothing should give some sound.
    settings.volume = on && !level ? 0.6 : level;
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Private windows may not keep it. It still holds for now. */ }
    apply();
    show();
  }
  button.onclick = () => change(!settings.on);
  slider.oninput = () => change(Number(slider.value) > 0, Number(slider.value) / 100);
  // The keys belong to the race again after a slide.
  slider.onpointerup = () => slider.blur();
  show();

  const look = new Vector3();
  return {
    control,
    /** One picture. @param elapsed race seconds since the last one @param shown the car it is about */
    update(tl: TimelineBuffer, t: number, elapsed: number, playback: number, shown: number, camera: PerspectiveCamera) {
      if (playback !== speed) { speed = playback; apply(); }
      if (!settings.on || context?.state !== 'running') return;
      camera.getWorldDirection(look);
      const { x, y, z } = camera.position;
      // The view the lens really has: the camera zooms out for the start and for narrow windows.
      const fov = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) / camera.zoom) * 180 / Math.PI;
      // The camera moves in race time: at 3x its speed next to the cars would otherwise bend every note.
      race.update(tl, t, engines.map((_, i) => sampleCar(tl, t, i)), shown, { x, y, z, fx: look.x, fz: look.z, fov }, elapsed);
    },
  };
}
