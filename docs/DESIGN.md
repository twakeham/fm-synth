# FM Synth — Design Document

A browser-based, node-graph FM synthesis workstation with an Obsidian-inspired dark UI.

## 1. Goals & Non-Goals

**Goals**

- Build synthesised sounds by wiring nodes (operators, envelopes, filters, effects…) in a graph editor.
- Real-time, polyphonic playback from an on-screen keyboard and Web MIDI.
- Live hot-patching: edits apply while sound is playing, without full rebuilds.
- Obsidian (dark mode) look & feel.
- TypeScript throughout, with a comprehensive automated test suite (unit, DSP, e2e).

**Non-Goals (v1)**

- Mobile / touch support.
- Server, accounts, cloud sync.
- Audio recording / export to WAV (possible later).
- Computer-keyboard note input, MIDI CC learn (possible later).

## 2. Decisions Summary

| Area       | Decision                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| UI         | React 19, Vite 8, TypeScript 7 (strict; native `tsc`, with a TS 6 compat alias for typescript-eslint)            |
| Node graph | React Flow v13 (`@xyflow/react`) — view layer only, controlled from the model                                    |
| State      | Zustand + `zundo` (undo/redo)                                                                                    |
| Validation | `zod` for patch schema                                                                                           |
| Storage    | IndexedDB (via `idb`), autosave, JSON import/export, factory presets                                             |
| Audio      | Hybrid: native Web Audio nodes + AudioWorklets where needed                                                      |
| Voices     | Polyphonic, default 8 (configurable), oldest-note stealing                                                       |
| Input      | On-screen piano keyboard, Web MIDI                                                                               |
| Icons      | Lucide (`lucide-react`)                                                                                          |
| Tests      | Vitest + React Testing Library; Vitest browser mode (OfflineAudioContext) for DSP; Playwright (Chromium) for e2e |
| Quality    | ESLint, Prettier, `tsc --noEmit`, GitHub Actions CI                                                              |
| Targets    | Desktop Chromium primary; Firefox/Safari best-effort                                                             |
| Tooling    | pnpm, Node 20+                                                                                                   |

## 3. Architecture

```
┌──────────────────────────── React UI ────────────────────────────┐
│ Ribbon │ Left sidebar │   Tabs + Graph canvas   │ Right sidebar  │
│        │ (palette,    │   (React Flow view)     │ (inspector,    │
│        │  patches)    │                         │  scope/spec)   │
│                    Keyboard panel  /  Status bar                  │
└───────────────▲──────────────────────────────┬───────────────────┘
                │ subscribe                    │ actions
        ┌───────┴──────────────────────────────▼────────┐
        │  Zustand stores (pure, serialisable)          │
        │  patchStore (graph + zundo) · uiStore ·       │
        │  libraryStore · engineStatusStore             │
        └───────┬──────────────────────────────▲────────┘
                │ graph snapshots              │ status (voices, CPU)
        ┌───────▼──────────────────────────────┴────────┐
        │  AudioEngine (framework-free)                 │
        │  Flattener → DomainResolver → Differ →        │
        │  Builder/Patcher → VoiceAllocator             │
        └───────▲───────────────────────────────────────┘
                │ NoteEvents
        ┌───────┴────────┐
        │  NoteBus        │◄── On-screen keyboard, Web MIDI, (future) Sequencer
        └─────────────────┘
```

### 3.1 Layering rules

- `src/model/` — pure TS graph model, schema, migrations. No React, no Web Audio.
- `src/nodes/` — node registry: one module per node type (definition + audio factory + optional custom UI).
- `src/audio/` — AudioEngine, worklets, voice allocation. No React.
- `src/input/` — NoteBus, MIDI, on-screen keyboard logic.
- `src/commands/` — command registry, fuzzy matcher, hotkeys (framework-free; used by the command palette and global hotkeys).
- `src/state/` — Zustand stores; the only bridge between UI and model/engine.
- `src/ui/` — React components, theme.
- `src/persistence/` — IndexedDB, import/export, factory presets.

The model is the source of truth. React Flow renders it; the engine consumes it.

## 4. Graph Model

```ts
type PortType = 'audio' | 'control' | 'gate' | 'pitch';

interface PatchDoc {
  schemaVersion: number;
  id: string;
  name: string;
  settings: { voices: number; tempo?: number }; // master volume lives on the Output node
  graph: Graph;
  meta: { created: string; modified: string; tags?: string[] };
}

interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

interface GraphNode {
  id: string;
  type: string; // registry key, e.g. 'operator'
  position: { x: number; y: number };
  params: Record<string, number | string | boolean>;
  domain?: 'auto' | 'voice' | 'global';
  label?: string;
  subgraph?: Graph; // for 'group' nodes
  data?: Record<string, unknown>; // e.g. comment text, sequencer steps
}

interface GraphEdge {
  id: string;
  source: { node: string; port: string };
  target: { node: string; port: string };
  amount?: number; // modulation depth for param-mod inputs
}
```

### 4.1 Port types & connection rules

| Type    | Colour             | Meaning                                            |
| ------- | ------------------ | -------------------------------------------------- |
| audio   | purple `#7f6df2`   | Audio-rate signal                                  |
| control | teal `#2ec4b6`     | Modulation signal (LFO, envelope, math)            |
| gate    | red/pink `#e5678a` | 0/1 gate or trigger                                |
| pitch   | orange `#f0a35e`   | Frequency in Hz                                    |
| notes   | gold `#e3c44f`     | Note events (Keyboard → Chord → Voices), not audio |

Allowed connections (source → target):

| ↓ source / target → | audio | control           | gate          | pitch | notes |
| ------------------- | ----- | ----------------- | ------------- | ----- | ----- |
| audio               | ✔     | ✔ (enables FM/AM) | ✘             | ✘     | ✘     |
| control             | ✔     | ✔                 | ✔ (threshold) | ✘     | ✘     |
| gate                | ✘     | ✔                 | ✔             | ✘     | ✘     |
| pitch               | ✘     | ✔                 | ✘             | ✔     | ✘     |
| notes               | ✘     | ✘                 | ✘             | ✘     | ✔     |

Also:

- Inputs accept multiple connections, which are summed. Outputs can fan out.
- **Notes inputs take one connection**, so a note chain stays a line: Keyboard → Chord → Arpeggiator → Voices.
  - Note processors (`createNoteProcessor`, which take notes on `noteInput`) run on the main thread before voice allocation.
  - The chain is found by walking upstream from the Voices node's Notes input until it reaches the note source (the Keyboard). Played notes enter there.
  - If the walk doesn't reach a Keyboard, played notes go nowhere. Every patch shows its note source explicitly.
  - Changing the chain's structure, or connecting or breaking it, releases all voices. Param changes keep the processors' memory of held notes.
  - **Note generators** (the Arpeggiator) also implement `tick(now, until)`. The engine's 25 ms scheduler asks them for events due within a 75 ms look-ahead, stamped with exact AudioContext times; downstream processors then see those events. This is the standard look-ahead scheduler.
    - After a key press, the engine waits 10 ms before ticking (the chord window), so a chord's keys start the pattern together.
    - A released arpeggio can run on for up to the look-ahead.
    - Voices re-used before an earlier note's scheduled release cancel that stale release.
  - The future Sequencer will be another note source in the same chain.
- An input can accept extra source types beyond the matrix via `PortSpec.accepts`. For example, Scope inputs also take `gate` so gates can be visualised.
- Cycles are allowed only through feedback-capable inputs (Operator `feedback`, Delay). All other cycles are rejected at connect time.
- **Every numeric parameter has a modulation input socket** (type `control`), unless its spec sets `modulatable: false` (e.g. reverb size, which regenerates the impulse response). The socket's port id is the param id, so input ids and param ids share one namespace per node. The edge carries an `amount` (default `min(1, span)`) that is applied with a per-edge GainNode, so you don't need an explicit Gain node to set the depth.
  - Modulation is added to the knob value. For example, Level 1.0 plus a full-depth ±1 modulator swings the level from 0 to 2.
  - The depth knob on the wire spans ± the target's full range, in the target's unit, on a symmetric cubic curve. Negative values invert the modulation.

### 4.2 Node registry

Each node type is a self-contained `NodeDefinition`:

```ts
interface NodeDefinition<P extends Params = Params> {
  type: string;
  category: 'source' | 'modulator' | 'processor' | 'effect' | 'utility' | 'io' | 'structure';
  label: string;
  icon: LucideIcon;
  defaultDomain: 'voice' | 'global' | 'auto';
  inputs: PortSpec[];
  outputs: PortSpec[];
  params: ParamSpec[]; // min/max/default/curve/unit/modulatable
  createAudio?(build: BuildContext, params: P): AudioNodeHandle; // absent for silent nodes (comments)
  Body?: React.FC<NodeBodyProps<P>>; // optional custom node UI; hideable from the node header
  bodyLabel?: string; // names the Body in its show/hide toggle, e.g. "envelope graph"
}

interface AudioNodeHandle {
  inputs: Record<string, AudioNode | AudioParam>; // port id → connection target
  outputs: Record<string, AudioNode>;
  setParam(id: string, value: ParamValue): void; // smooths numeric changes
  onInputsChanged?(connected: ReadonlySet<string>): void; // e.g. drop a default pitch source
  dispose(): void;
}
```

You add a new node (e.g. the Sequencer) by adding one module and registering it.

## 5. Node Catalogue

| Node                                        | Ports (in → out)                                                                                | Implementation                                                                                                                                                                                                                                                                                  | Default domain                           |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **Operator**                                | pitch, fm(audio, index depth) + mod inputs (frequency Hz, detune, level = AM, feedback) → audio | `fm-operator` AudioWorklet: phase accumulator with phase modulation, two-sample-averaged self-feedback and PolyBLEP saw/square. Ratio mode: pitch × ratio. Fixed mode: Hz                                                                                                                       | voice                                    |
| **ADSR Envelope**                           | gate, retrigger, velocity → control                                                             | AudioWorklet (sample-accurate gate-edge detection, curve shapes, velocity scaling)                                                                                                                                                                                                              | voice                                    |
| **Gain / VCA**                              | audio, gain(control) → audio                                                                    | `GainNode`                                                                                                                                                                                                                                                                                      | auto                                     |
| **Mixer**                                   | 4–8 audio ins → audio                                                                           | `GainNode` per channel → sum                                                                                                                                                                                                                                                                    | auto                                     |
| **Filter**                                  | audio, cutoff (Hz), Q → audio                                                                   | `fm-filter` AudioWorklet: Simper TPT state-variable filter (`Svf`), LP/HP 12 dB/oct, unity-peak BP, notch; one linear Q for every type; stable with a-rate cutoff/Q modulation. (`BiquadFilterNode` was rejected: its Q is in dB for LP/HP, so a Q socket would change meaning per type.)       | auto                                     |
| **Output**                                  | audio → (speakers)                                                                              | Master `GainNode` → limiter (`DynamicsCompressorNode`) → destination                                                                                                                                                                                                                            | global (singleton)                       |
| **Keyboard / MIDI In**                      | → notes                                                                                         | Note source: where played notes (on-screen piano, MIDI) enter the patch. No audio                                                                                                                                                                                                               | — (singleton)                            |
| **Voices**                                  | notes → pitch, gate, trig, velocity, aftertouch                                                 | Per-voice `ConstantSourceNode`s driven by VoiceAllocator. Trig: 5 ms pulse on every note-on (legato too), for envelope Retrig. Adding it brings a wired Keyboard if there's none                                                                                                                | voice (singleton)                        |
| **Chord**                                   | notes → notes                                                                                   | Note processor: shape (17), inversion 0–3, voicing (close/open/drop 2), octave. Ref-counts shared notes                                                                                                                                                                                         | —                                        |
| **Arpeggiator**                             | notes → notes                                                                                   | Note generator: Up/Down/Up-Down/Down-Up/As played/Random/Chord, tempo + division (incl. triplets), octaves 1–4, gate %, latch                                                                                                                                                                   | —                                        |
| **Constant / Value**                        | → control                                                                                       | `ConstantSourceNode`                                                                                                                                                                                                                                                                            | auto                                     |
| **Scope / Spectrum**                        | audio → audio (pass-through)                                                                    | `AnalyserNode`; canvas rendering in the node body and the bottom Scope panel (the Inspector links to it)                                                                                                                                                                                        | global                                   |
| **LFO**                                     | rate, depth, sync(gate) → control                                                               | `fm-lfo` AudioWorklet (`LfoCore`): sine/triangle/saw/square/S&H, bipolar or 0…depth, a rising Sync edge restarts the cycle (and draws a new S&H value)                                                                                                                                          | Mode param: Shared (global) or Per voice |
| **Delay**                                   | audio, time, feedback, tone, mix → audio (stereo)                                               | Two echo lines (`DelayNode` → Butterworth `BiquadFilterNode` tone → feedback gain → soft limiter). Mono: one loop, stereo-transparent. Ping-pong: mono input, lines cross-fed left ↔ right. Time/Feedback/Tone each drive both lines via one `controlSource`; wet/dry via `createWetDry` (§5.2) | global                                   |
| **Reverb**                                  | audio, mix → audio (stereo)                                                                     | `ConvolverNode` with a generated, decorrelated stereo impulse (`generateImpulse`: size → pre-delay, early reflections and build-up; decay = RT60; damping → time-falling low-pass), unit energy; Size/Decay/Damping regenerate it (debounced) into a new convolver crossfaded in over 50 ms     | global                                   |
| **Distortion**                              | audio, drive, mix → audio                                                                       | Drive gain (`drive / 100`, modulatable) → 4× oversampled `WaveShaperNode` with fixed soft (tanh) / hard / fold curves spanning ±100; wet/dry                                                                                                                                                    | auto (per voice after Voices)            |
| **Noise**                                   | level → audio                                                                                   | Looping 4 s `AudioBufferSourceNode` per colour (white; pink by Kellet's filter; brown by a leaky integrator), DC-removed and peak-normalised, cached per context; each instance starts at a random offset so voices don't sum coherently                                                        | auto                                     |
| **Math**                                    | a, b, scale, offset → control                                                                   | `fm-math` AudioWorklet: `op(A, B) × scale + offset` per sample (add/sub/mul/min/max/abs); unconnected inputs are 0; works on audio too (A × B = ring modulation)                                                                                                                                | auto                                     |
| **Comment**                                 | —                                                                                               | UI-only sticky note; ignored by engine                                                                                                                                                                                                                                                          | —                                        |
| **Group (Subpatch)**                        | dynamic (from Inlet/Outlet)                                                                     | Flattened by compiler                                                                                                                                                                                                                                                                           | —                                        |
| **Inlet / Outlet**                          | used inside groups                                                                              | Flattened by compiler                                                                                                                                                                                                                                                                           | —                                        |
| **Sequencer** _(designed now, built later)_ | clock/gate in → NoteEvents (and pitch/gate outs)                                                | Look-ahead scheduler on the main thread emitting to NoteBus                                                                                                                                                                                                                                     | global                                   |

### 5.1 FM specifics

- Every operator is an `fm-operator` AudioWorklet (`src/nodes/operator/`). The DSP lives in a framework-free `OperatorCore` that the worklet and unit tests share.
  - Input 0 is pitch in Hz. While nothing is wired to Pitch, a 440 Hz `ConstantSourceNode` feeds it (dropped via `onInputsChanged`). Input 1 is phase modulation in radians.
  - Frequency = `(pitch × ratio + frequency) × 2^(detune/1200)`. The `frequency` param is the knob value in Fixed mode and 0 in Ratio mode; its socket adds Hz in both (vibrato, sweeps). Ratio, frequency, detune and feedback are a-rate params; `fixed` and `waveform` are k-rate.
- **FM is phase modulation**, as on the DX7: the FM input is added to the operator's phase. The FM wire's amount is the **modulation index** (`PortSpec.amount`, "FM index", −16…16, cubic, default 1), so a modulator at level 1 through an index-I wire gives sidebands at `fc ± k·fm` with amplitudes `J_k(I)`, at every pitch. A modulator's Level (often enveloped) scales the index of all its FM wires.
- **Feedback** 0–1 maps to 0–2 radians of self-modulation, averaged over the last two output samples (which damps the period-2 oscillation of one-sample feedback). Above about 2.2 radians the loop turns chaotic, so the knob stops at a bright, saw-like tone.
- Saw and square are PolyBLEP-corrected, using the sample's actual total phase step (frequency plus modulation) as `dt`. Triangle is naive (its harmonics fall as 1/n²). All waveforms rise through zero at phase 0.
- **Port depth specs:** a port can declare `amount: NumberParamSpec`. `registry.getAmountSpec` returns it ahead of the param-derived `modulationAmountSpec`, so the wire pill, the stored edge amount and Help all pick it up.

### 5.2 Effects and stereo

- Every signal is mono until an effect makes it stereo: Delay (Ping-pong) and Reverb output 2 channels. Stereo passes through GainNodes, edges, voice summing, the Output and its limiter; nodes with explicit mono inputs (operator, filter, LFO and Math worklets) sum it back to mono.
- **Modulatable effect settings:** `src/audio/controls.ts` provides `controlSource` (one ConstantSource whose offset is the socket, fanned out, optionally scaled, to AudioParams whose own value is 0) and `createWetDry` (`out = dry × (1 − mix) + wet × mix` with `mix` one modulatable param). Every effect's Mix is a socket; Delay Time/Feedback/Tone and Distortion Drive are too. Reverb Size/Decay/Damping are knob-only because they rebuild the impulse.
- The Delay's loop limiter is linear below 0.9 and soft-limits towards 1, so modulation that pushes Feedback above 1 self-oscillates instead of running away.

## 6. Audio Engine

### 6.1 Compile pipeline

1. **Flatten** — expand Group nodes recursively into a flat graph, rewriting Inlet/Outlet edges and namespacing node IDs (`group1/op2`). Drop Comment nodes.
2. **Validate** — check port types, reject illegal cycles, and check there's exactly one Output node.
3. **Resolve domains** — work out whether each node is _voice_ or _global_:
   - The voice source (the Voices node) is `voice`, and so is every node downstream of it, except nodes that are global.
   - Global means pinned `global` on the node, or a `global` default domain (Output, Scope, LFO, Delay, Reverb). `defaultDomain: 'voice'` elsewhere is descriptive only: a node with no voice source upstream is global, so a drone isn't built once per voice.
   - A definition's `domainParam` names a choice param whose `voice`/`global` value pins the domain while the node's own `domain` is `auto` (the LFO's Mode: Shared/Per voice). A per-voice LFO makes everything it feeds per voice; with no notes playing, that is silent.
   - Domain is set explicitly when `domain` ≠ `auto`.
   - The voice count is the Voices node's **Voices** param (1–16, default 8; 1 = mono legato).
   - At a **voice → global** edge, every voice's output is summed into the global input. Each voice passes through an activity gate (0/1), so free voices are silent.
   - At a **global → voice** edge, one global signal fans out to every voice instance (e.g. a shared LFO).
4. **Diff** — compare the new flattened graph with the previously built one by node ID and edge ID. The result is a set of ops: `addNode`, `removeNode`, `setParam`, `connect`, `disconnect`, `changeDomain`.
5. **Patch** — apply the ops to the live Web Audio graph. Global nodes are built once. Voice nodes are built × N voices.

### 6.2 Hot-patching rules

- **Param change:** `smoothParam` ramps linearly over 30 ms from the param's current value: `cancelScheduledValues(now)`, `setValueAtTime(current, now)`, `linearRampToValueAtTime(value, now + 30 ms)`. This smooths changes and avoids clicks. The current value is worked out from the last ramp it scheduled (a `WeakMap`), not read from `param.value` or held with `cancelAndHoldAtTime`. Chromium doesn't evaluate automation on nodes it isn't rendering (parked voices): those reads are stale, and an in-progress ramp or `setTargetAtTime` restarts from the stale value when rendering resumes. Only events already in the past apply exactly. So when a voice is unparked, `resyncRamps` re-anchors every ramp still in progress at its true current value. DSP tests compare a parked voice with a never-parked reference.
- **Add/remove node or edge:** every edge has its own GainNode, which also carries the modulation `amount`.
  - Edges into feedback-capable inputs (Delay In, Operator Feedback) also carry a 0 s `DelayNode`: the Web Audio spec mutes cycles without one (Firefox does; Chromium doesn't), and inside a cycle it becomes one render quantum (2.7 ms at 48 kHz).
  - New edges fade in with a 5 ms linear ramp, anchored with `setValueAtTime(0, now)`.
  - Removed edges fade out with the same linear ramp to exactly 0; the nodes are disconnected and disposed afterwards.
  - Never `linearRampToValueAtTime` from an old automation state: the ramp starts at the _previous event's_ time, which produces an instant jump. A DSP test guards against this.
- **Domain change or voice-count change:** rebuild only the affected nodes. Ringing voices are released first.
- Structural ops are batched per animation frame so dragging doesn't thrash the engine. Compiled graphs exclude positions, so dragging produces no ops at all.

### 6.3 Voices & NoteBus

```ts
type NoteEvent =
  | { kind: 'noteOn'; note: number; velocity: number; time?: number; source: string }
  | { kind: 'noteOff'; note: number; time?: number; source: string }
  | { kind: 'allNotesOff' };
```

- **NoteBus:** an event emitter. On-screen keyboard, Web MIDI and the future Sequencer publish to it. Events carry an optional `time` (AudioContext time), so the sequencer can schedule notes with look-ahead.
- **VoiceAllocator:** a fixed pool of N voices.
  - It picks a free voice first (least recently used). When none are free, it steals the oldest _released_ voice, then the oldest held voice. A note that is still sounding retriggers its own voice.
  - On steal or retrigger, the voice's gate drops for 5 ms, then the new note starts. Envelopes re-attack from their current level, so there's no click.
  - With 1 voice, every note plays on voice 0 and the Voices node does legato and last-note priority.
- On noteOn, a voice's pitch `ConstantSourceNode.offset` is set to `440·2^((n−69)/12)`, gate is set to 1 and velocity is set. On noteOff, gate is set to 0.
- **Activity:** a voice is active from note-on until it is freed. Its activity gate opens at note-on, and fades out over ~5 ms when the voice is freed.
- **Parking:** about 20 ms after a voice is freed (once its gate is fully closed), its gated links into global nodes are disconnected. The browser only renders nodes that can reach the destination, so a parked voice's worklets and native nodes cost nothing. The voice reconnects as soon as it's allocated, before its note starts. All voices start parked.
- **Freeing:** a released voice is freed once every envelope in it reports idle (output below −80 dB) and at least 50 ms have passed since release. A voice with no envelope is freed at release. The ADSR worklet reports idle via `port.postMessage`, and the engine checks every 25 ms.

### 6.4 AudioContext lifecycle

- The AudioContext is created lazily on the first user gesture. Until then a "Click to enable audio" banner is shown.
- Worklet modules are declared by node definitions (`worklets`) and loaded once per context (`loadWorklets`, using `audioWorklet.addModule`) before the first build. The offline scope preview loads them into each offline context.
- Worklet settings that must line up with note events are k-rate AudioParams, not port messages; port messages arrive asynchronously. The port is used only for dispose and status, such as envelope idle.
- **Status bar:** shows sample rate and active voices, and warns **Audio overloaded** when the audio thread can't keep up. Browsers don't expose audio-thread load (`renderCapacity` and `playoutStats` are unavailable), but under overload `currentTime` falls behind the wall clock. `OverloadMonitor` compares them over 1 s windows: overloaded below 95%, recovered above 99%.

### 6.5 Performance

- Measured in headless Chromium with `pnpm bench` (`src/audio/performance.bench.ts`, a vitest project enabled only by `scripts/bench.mjs`). Results are in "× realtime" (seconds of audio rendered per second; 1× = a whole core), best of 3. The run fails if a budget is missed.
- What costs CPU: each AudioWorkletNode has a fixed cost of about 2.4 ms per second of audio, whatever it does; then the DSP itself; native nodes are cheap (about 0.3 ms/s each). Nodes that can't reach the destination aren't rendered at all, which is what voice parking (§6.3) relies on.
- Inner loops: the operator and LFO use an 8192-point interpolated sine table (error < 1e-7) instead of `Math.sin`, multiply by 1/sample rate, and compute the PolyBLEP step only for saw/square. An idle envelope with a low gate fills its block without stepping.
- **Budgets** sit at ~60% of quiet dev-machine results, so desktop load doesn't trip them but real regressions do (a busy desktop can cost 30%+; run `pnpm bench` on an idle machine). The run starts with a warm-up render and takes the best of 5. The benchmark patch is a DX7-style 6-op voice with an envelope per operator, a per-voice Filter and Distortion, and a shared LFO, Ping-pong Delay and Reverb, at 8 voices.

| Case                            | Measured             | Budget             |
| ------------------------------- | -------------------- | ------------------ |
| 6-op + FX, idle                 | ≈ 20×                | ≥ 8×               |
| 6-op + FX, 1 note               | ≈ 8.4×               | ≥ 3.5×             |
| 6-op + FX, 4 notes              | ≈ 3.4×               | ≥ 1.5×             |
| 6-op + FX, 8 notes              | ≈ 1.7×               | ≥ 1× (realtime)    |
| 6-op, 8 notes, no FX            | ≈ 2.6×               | ≥ 1.3×             |
| 100 × Operator / Envelope / LFO | ≈ 3.2× / 3.9× / 4.5× | ≥ 1.5× / 2× / 2.5× |
| 100 × Filter / Math             | ≈ 9.8× / 5.2×        | ≥ 3× / 2.5×        |

- Before Phase 7b the 6-op patch with effects rendered at about 0.6× realtime with 8 notes and 1.2× with none: every voice ran all the time.
- The DSP suite checks parking without absolute timings: idle voices must render at least 8× faster than busy ones (measured ≈ 60×), and a parked voice plays again identically.

### 6.6 Test hooks

In test mode (`?test` in the URL, or `import.meta.env.MODE === 'test'`), the app exposes `window.__fmTest` (`src/app/testHooks.ts`):

- `getGraph()` returns the active patch's model graph.
- `getAudioState()` returns the engine status and sample rate.
- `getLevel()` returns RMS and peak dB at the master bus.
- `getPeakFrequency()` returns the dominant frequency from an FFT on an analyser tap (interpolated between bins).
- `getSpectrum()`
- `getEngineStats()` returns sync and op counters, plus the op kinds of the last sync that changed something.
- `getEngineSnapshot()` returns the node and edge ids live in the audio graph.
- `getVoices()` returns `{ active, total }`; total is 0 without a Voices node. `noteOn(n, v)` / `noteOff(n)` play notes.

e2e tests use these to check behaviour instead of pixels. Playwright runs Chromium with `--mute-audio`: audio is still rendered and analysed, but nothing plays out loud.

## 7. UI / UX

### 7.1 Layout (Obsidian-inspired)

```
┌──┬──────────────┬──────────────────────────────────┬──────────────┐
│R │ Left sidebar │ [Tab: E.Piano] [Tab: Bell] [+]   │ Right sidebar│
│i │ ▸ Nodes      │                                  │ Inspector    │
│b │   (search,   │        Node graph canvas         │  params      │
│b │   categories)│        (minimap bottom-right)    │  scope       │
│o │ ▸ Patches    │                                  │  spectrum    │
│n │   (library)  │                                  │              │
├──┴──────────────┴──────────────────────────────────┴──────────────┤
│                 On-screen piano keyboard (collapsible)            │
├───────────────────────────────────────────────────────────────────┤
│ Status: ● Audio on · 48 kHz · Voices 3/8 · CPU 7% · MIDI: Arturia │
└───────────────────────────────────────────────────────────────────┘
```

- **Ribbon (far left):** toggle left sidebar, command palette, new patch, audio on/off (panic), settings.
- **Sidebars:** collapsible and resizable. Their widths are saved to localStorage.
- **Right sidebar tabs:**
  - **Inspector** (the default tab; `src/ui/inspector/`): edits the selected node or wire.
    - **Header:** the node's name, editable (blank restores the type name; the canvas title follows) and its type.
    - **Polyphony:** Auto / Shared / Per voice, pinning `node.domain`. Auto shows what it resolves to (from `compileGraph`). Hidden for nodes with their own choice (LFO Mode via `domainParam`), `domainLocked` nodes (Output, Scope) and the Voices node.
    - **Settings** in the definition's `paramGroups` sections (e.g. Operator: Tuning / Tone / Output), or one "Settings" section. Numbers get a knob plus a typed field (`parseParamInput`: `2k`, `440 Hz`, `300 ms`, `50%`; Enter or leaving applies, Escape cancels, clamped to range). Enums get a select, booleans a checkbox. A **?** per setting shows its Help text inline.
    - **Modulation:** under each setting, the wires into its socket: the source (click to select it and centre the canvas on it via `EditorApi.revealNode`), a depth knob and field, and disconnect.
    - Hovering or focusing a wire highlights the node at its other end on the canvas (`uiStore.highlightedNodeId` → `.synth-node.is-highlighted`, a blue `--node-highlight` border and glow, distinct from the purple selection and every port colour).
    - **Connections:** every signal socket with its wires, the same way. FM wires show their FM index there.
    - Scope nodes get an "Open in Scope panel" button. A selected wire shows both ends and its depth. Several selected nodes ask for one.
    - Inspector knobs respond to the scroll wheel (Shift for fine) with a non-passive listener, so the sidebar doesn't scroll; canvas knobs don't (the wheel zooms the canvas).
  - **Help:** follows the selection. It explains the node's purpose, each socket (with live connections), each setting (value, range, default, options, modulation), and tips. A selected wire gets its own explanation; with nothing selected it shows a patching guide and socket-colour legend. Each node's text is its definition's `help` field (`src/nodes/<type>/help.ts`), checked for completeness by tests.
- **Tabs:** several open patches, each with its own undo history. Only the active tab drives the audio engine.
- **Command palette (Ctrl/Cmd+P):** fuzzy search over commands (add node X, new patch, export, toggle sidebars, panic…).

### 7.2 Theme

CSS custom properties mirror Obsidian's dark theme variable names:

```css
--background-primary: #1e1e1e;
--background-secondary: #262626;
--background-modifier-border: #363636;
--background-modifier-hover: rgba(255, 255, 255, 0.075);
--text-normal: #dadada;
--text-muted: #a3a3a3;
--text-faint: #666666;
--interactive-accent: #7f6df2;
--interactive-accent-hover: #8875ff;
--font-interface: 'Inter', -apple-system, 'Segoe UI', sans-serif;
--font-monospace: 'JetBrains Mono', Menlo, monospace;
--radius-s: 4px;
--radius-m: 8px;
```

- Nodes are rounded cards on `--background-secondary`, with a 1px border. The header shows the category icon and the label. When selected, the node gets an accent outline.
- Edges are coloured by port type. Edges in a modulation path are drawn dashed.
- Knobs and sliders are custom components: drag vertically, Shift+drag for fine control, double-click to reset, and click the value to type it in.

### 7.3 Editor interactions

- Drag from the palette to add a node. Right-click the canvas to open a searchable add-node menu at the cursor.
- Drag a wire into empty space to open the add-node menu, filtered to compatible nodes. Picking one connects it automatically.
- Box-select (drag on empty canvas). Shift-click adds to the selection.
- Ctrl+C / Ctrl+V / Ctrl+D copy, paste and duplicate, keeping edges inside the selection. Delete/Backspace removes nodes or edges.
- Ctrl+Z / Ctrl+Shift+Z undo and redo. Param drags are coalesced into one history step.
- Snap to grid (toggle; 16px grid). Minimap.
- Ctrl+G groups the selection into a subpatch. Double-click a group to enter it (breadcrumb navigation). Ctrl+Shift+G ungroups.
- Comments are resizable sticky notes with markdown text.
- An invalid connection attempt shows a red wire preview and a tooltip explaining why.

## 8. Persistence

- **Format:** `PatchDoc` JSON, validated with `zod`. `schemaVersion` is currently 2. An ordered `migrations[]` array (`src/persistence/migrations.ts`) upgrades old documents on load, one version at a time.
  - **v1 → v2:** the old Keyboard node (note input and voice node in one) becomes a Voices node, keeping its id, wires and settings. A new Keyboard is wired to the start of its note chain.
- **Library:** IndexedDB database `fm-synth`, with stores `patches` (keyed by id) and `session`.
- **Saving is explicit** (Save / Save As in the patch toolbar, Ctrl+S). Tabs with changes since their last save show a dirty dot. Instead of autosaving into the library, the **session** (open tabs, unsaved edits, active tab) is written to IndexedDB shortly after every change and restored on the next load.
- **Import/export:** `.fmpatch.json` files via file picker or drag-and-drop onto the window.
- **Factory presets:** bundled under `src/persistence/presets/*.json` and read-only. Use "Save As" to copy one into your library. Planned presets: DX E.Piano, Tubular Bell, FM Bass, Brass, Metallic Pad, Kick/Perc. These double as test fixtures.

## 9. Sequencer (future — design provisions)

- **Global Transport** (in the engine): tempo and play/stop, with a look-ahead scheduler (25 ms tick, 100 ms horizon) that uses `AudioContext.currentTime`. `PatchDoc.settings.tempo` is reserved for it.
- **Sequencer node:** global domain. Steps live in `GraphNode.data`. It publishes timed `NoteEvent`s to the NoteBus, so it drives polyphony exactly like the keyboard. It can also output raw pitch/gate/control signals for modulation use.
- **Clock/gate ports:** clock and gate port types are designed in now, so no model changes are needed later.

## 10. Testing Strategy

| Layer              | Tool                                                                            | Scope                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit               | Vitest (jsdom)                                                                  | Model ops, connection validation, cycle detection, flattening, domain resolution, differ ops, migrations, voice allocator, NoteBus, stores, undo/redo |
| Component          | Vitest + React Testing Library                                                  | Knobs, inspector, palette, command palette, tabs, sidebars                                                                                            |
| Engine integration | Vitest browser mode + real `OfflineAudioContext` (`*.dsp.test.ts`)              | Runtime wiring and hot-patching verified by rendered output; mid-render changes via `OfflineAudioContext.suspend()`                                   |
| DSP                | Vitest browser mode (Playwright provider, Chromium) using `OfflineAudioContext` | Rendered output: operator frequency, FM sideband positions vs. index, ADSR timing, filter response, worklet correctness, no NaN/denormals             |
| E2E                | Playwright (Chromium)                                                           | User flows via the real UI + `window.__fmTest` audio assertions                                                                                       |

Rules:

- Each phase in the implementation plan ends with **e2e tests covering that feature**, run alongside the tests relevant to the changed files. The full suite runs after large changes.
- e2e uses `data-testid` attributes on interactive elements. It launches Chromium with `--autoplay-policy=no-user-gesture-required`.
- **Coverage targets:** ≥ 90% for `model/`, `audio/` compiler and `input/`. UI coverage comes from component and e2e tests.
- **CI:** lint → typecheck → unit/component → DSP (browser) → build → e2e. Playwright traces are uploaded on failure.

## 11. Project Structure

```
fm-synth/
├─ docs/                     DESIGN.md, IMPLEMENTATION_PLAN.md
├─ e2e/                      Playwright specs + fixtures/helpers
├─ public/
├─ src/
│  ├─ app/                   App root, providers
│  ├─ ui/                    layout/, graph/, inspector/, keyboard/, controls/, theme/
│  ├─ state/                 patchStore, uiStore, libraryStore, engineStore
│  ├─ model/                 types, schema (zod), migrations, graph ops, validation
│  ├─ nodes/                 registry.ts + one folder per node type
│  ├─ audio/                 engine, compiler/ (flatten, domains, diff, patch), voices, worklets/
│  ├─ input/                 noteBus, midi, keyboard
│  ├─ commands/              command registry, fuzzy matching, hotkeys
│  ├─ persistence/           idb, importExport, presets/
│  └─ test/                  shared test utils, audio test helpers
├─ .github/workflows/ci.yml
├─ playwright.config.ts, vitest.config.ts, vite.config.ts, tsconfig*.json
└─ package.json (pnpm)
```

## 12. Risks & Mitigations

| Risk                                                  | Mitigation                                                                                                                                                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web Audio graph cost × voices (8 voices × many nodes) | Domain resolution keeps effects global; free voices are parked (disconnected, so not rendered); render-speed budgets via `pnpm bench`; an overload warning in the status bar (§6.4–6.5) |
| Clicks on hot-patch                                   | Param smoothing, crossfaded structural changes, batching                                                                                                                                |
| Worklet + Vite bundling                               | Use the `?worker&url` / `new URL(..., import.meta.url)` pattern; covered by an e2e smoke test of the production build                                                                   |
| Audio assertions being flaky in e2e                   | Assert with tolerances via analyser (frequency bins, dB thresholds), not exact samples; precise checks live in OfflineAudioContext DSP tests                                            |
| Firefox/Safari gaps (Web MIDI, render capacity)       | Feature-detect; hide or disable affected UI with an explanatory tooltip                                                                                                                 |
