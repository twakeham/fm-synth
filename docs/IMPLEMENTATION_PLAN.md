# FM Synth — Implementation Plan

Companion to [DESIGN.md](./DESIGN.md). Work proceeds in phases. Each phase ends with:

1. **Green build:** `pnpm lint && pnpm typecheck && pnpm build`.
2. **Tests relevant to the changed files**, at unit, component and DSP level.
3. **E2E tests for the phase's feature**, written in that phase and passing.
4. **Full suite** (`pnpm test:all`) at the end of each phase, since every phase is a large change.

Legend: 🧪 = unit/component, 🔊 = DSP (OfflineAudioContext), 🌐 = e2e (Playwright).

---

## Phase 0 — Project scaffolding & tooling ✅

- Vite + React + TS (strict) via pnpm. Path aliases (`@/…`).
- ESLint (typescript-eslint, react-hooks, jsx-a11y), Prettier, EditorConfig.
- Vitest configured with two projects:
  - `unit`: jsdom
  - `dsp`: Vitest browser mode with the Playwright provider on Chromium (`*.dsp.test.ts`)
- Playwright configured with Chromium, the `webServer` set to `vite preview`, and the autoplay flag.
- Scripts:
  - `dev`, `build`, `preview`, `lint`, `typecheck`
  - `test` (unit), `test:dsp`, `test:e2e`, `test:all`
  - `test:related <files>` (`vitest related` + mapped e2e specs)
- GitHub Actions CI workflow (see DESIGN §10).
- Placeholder app shell.
- 🧪 Sanity unit test. 🔊 DSP harness check (`src/test/audio/`). 🌐 App loads, has title, and no console errors.

**Exit:** CI passes on an empty shell.

> **Done.** Notes:
>
> - TypeScript 7 (native) provides `tsc`, installed as `@typescript/native`. The `typescript` package is aliased to `@typescript/typescript6`, because `typescript-eslint` still needs the TS 6 JS API. Remove the alias once `typescript-eslint` supports TS 7.
> - E2E specs fail on any console error or page error (`e2e/fixtures.ts`).
> - `e2e/map.json` maps source path prefixes to e2e specs for `test:related`. With no arguments, `test:related` uses the files git reports as changed.

## Phase 1 — Obsidian-style application shell ✅

- Theme tokens (CSS variables), global styles, fonts, Lucide icons.
- Layout components: Ribbon, LeftSidebar, RightSidebar (collapsible and resizable, widths persisted), TabBar (placeholder tabs), bottom panel slot, StatusBar.
- Command palette (Ctrl/Cmd+P) with a command registry (`registerCommand({ id, name, hotkey, run })`).
- `uiStore` (Zustand) for layout state.
- 🧪 Sidebar collapse/resize state. Command registry and fuzzy filtering. Palette keyboard navigation (RTL).
- 🌐 Toggle sidebars via the ribbon and via commands. Resize persists after reload. The palette opens, filters, and runs a command.

> **Done.** Notes:
>
> - Command system lives in `src/commands/` (registry, fuzzy matcher, hotkeys). Core commands are in `src/app/coreCommands.ts`.
> - Placeholder tabs live in `workspaceStore`. Phase 8 attaches a patch document and an undo history to each tab.
> - Resize handles follow the ARIA window-splitter pattern: arrows, Home/End, and double-click to reset.

## Phase 2 — Graph model & node editor (no audio) ✅

- `model/`: types, ID generation, graph ops (add/remove/move node, connect/disconnect, set param), connection validation (port-type matrix), cycle detection with feedback-input exceptions.
- `nodes/registry.ts` with `NodeDefinition`. Register definitions (ports and params only) for every v1 node type, plus Comment.
- `patchStore` with the graph; a React Flow adapter (model ⇄ RF nodes/edges).
- Custom node component: a header with icon and label, typed coloured handles, and inline mini-knobs. Typed coloured edges.
- Palette in the left sidebar: categories and search, drag onto the canvas to add.
- Snap to grid toggle and minimap.
- Invalid-connection feedback (red preview and tooltip).
- 🧪 Graph ops, validation matrix (exhaustive table test), cycle detection, adapter round-trip.
- 🌐 Drag nodes from the palette. Connect operator → output. Invalid connections are refused. Delete nodes and edges. Snap behaviour. The minimap is visible.

> **Done.** Notes:
>
> - **Per-tab patch stores:** each tab gets its own vanilla Zustand store (`state/patchStores.ts`), provided through `PatchStoreContext`. A store is dropped when its tab closes. Phase 8 seeds these stores from the library, and Phase 9 adds `zundo` to each one.
> - **Controlled React Flow v13:** flow nodes are derived from the model plus view-only state (selection, measured size, dragging). Changes arrive as a `NodeChangeset` and are turned into model operations in `useFlowElements`. Untouched nodes keep object identity, so they don't re-render.
> - **Modulation inputs:** a parameter's modulation input uses the param id as its port id. Edges into these sockets get `amount: 1` and are drawn dashed. AM on the Operator is its `level` modulation input.
> - **New patches:** a new patch contains only an Output node. Output and Keyboard are singletons, and the palette disables them once present.
> - **Adding nodes:** clicking a palette item, or running "Add node: …" from the command palette, places the node at the canvas centre in the nearest free spot. Dragging from the palette drops it at the cursor.
> - **Knobs:** drag vertically, with Shift for fine control. Double-click resets, and arrow, Page and Home/End keys work, with ARIA slider semantics. Type-in and the scroll wheel come in Phase 6.
> - **E2E hooks:** `window.__fmTest.getGraph()` is available with `?test` in the URL.
> - **Not yet done:** Comment nodes are basic (plain textarea). Resizing and markdown come in Phase 9.

## Phase 3 — Audio engine core (monophonic, globals only)

Built incrementally: a simple tone first, then the audio core behind it, then nodes one at a time.

### 3a — Simple tone ✅

- AudioContext lifecycle (created on the first click or keypress) and the "enable audio" banner. Status bar shows audio state and sample rate. Ribbon button and command toggle audio.
- Audio factories for Operator and Output (master volume and limiter).
  - Operator ratio mode multiplies the pitch input. When nothing is connected to pitch, it uses a 440 Hz reference.
  - Fixed mode, detune, waveform and level all produce sound.
- `window.__fmTest` hooks: level, peak frequency, spectrum.
- 🔊 Operator frequency (ratio, fixed, detune), level and volume scaling, square-wave harmonics, silence when unconnected, edge amount.
- 🌐 Banner, then enable, then Operator → Output plays 440 Hz. Changing ratio or frequency live moves the peak. Deleting the edge gives silence. Pause and resume.

### 3b — Audio core ✅

- Pipeline: `compileGraph` → `diffGraphs` → `AudioGraphRuntime.apply`, all in `src/audio/`.
  - **Compile:** keeps nodes with audio and type-valid edges, and drops view data such as positions.
  - **Diff:** produces ordered ops: `removeEdge`, `removeNode`, `addNode`, `setParam`, `addEdge`, `setEdgeAmount`.
- Per-edge `GainNode` carries the modulation `amount`. New connections fade in over 5 ms; removed connections fade out, and the audio nodes are disposed afterwards.
- Param smoothing uses `setTargetAtTime` (τ = 10 ms). Engine syncs are batched to one per animation frame.
- More `window.__fmTest` hooks: engine stats (syncs, ops, last op kinds) and a snapshot of live nodes and edges.
- 🧪 Compile filtering and diff op generation, including ordering and node-type changes.
- 🔊 Hot-patching mid-render through `OfflineAudioContext.suspend()`:
  - param change in place, with the same node instance kept
  - connect and disconnect live
  - node removal and amount change
  - no click on disconnect: per-sample step stays below 0.07, versus above 0.1 for a hard cut
- 🌐 Dragging a node produces zero audio ops. A knob edit becomes one `setParam`. Deleting a node tears down its audio.

> Testing note: engine wiring is verified with real `OfflineAudioContext` renders in Chromium rather than `standardized-audio-context-mock`. Real renders check actual sound, not just which nodes were connected.

### 3c — Nodes, added incrementally

- Each node ships with its audio factory, a 🔊 DSP test and coverage in an e2e flow.
- **Scope / Spectrum ✅** (pulled forward from Phase 6 so signals can be seen while building):
  - Four channels: `In 1`–`In 4`, each passing straight through to its matching `Out 1`–`Out 4`. Each channel has its own analyser (fftSize 8192). Connected channels are overlaid in their own colours (`--scope-1..4`), with a legend under the display.
  - The node body draws a live canvas. Scope view is a waveform with an adjustable time window, triggered on the first channel that has a signal; all channels share that trigger, so phase relationships between them stay visible. Spectrum view is log-frequency (20 Hz–20 kHz, −100 to 0 dB).
  - **Static preview:** while live audio isn't running (before it starts, or while paused), `ScopePreview` (`src/audio/preview.ts`) renders the patch offline. It uses the same runtime on an `OfflineAudioContext` and renders 12288 samples (≈0.26 s). The renders are debounced and never overlap. Scopes draw that snapshot with a "Preview" badge, so the picture follows parameter changes. When audio is running, scopes switch to the live analysers and the preview stops rendering.
  - Drawing runs on requestAnimationFrame and pauses when the scope is off-screen.
  - **Range** (±0.25 to ±8) sets the waveform's vertical scale. When the range is wider than ±1, dashed red lines mark full scale (±1.0).
  - **Clip warning:** a red **CLIP n** badge and a red legend number appear when a channel's peak exceeds ±1.0, which would clip if sent to the output. The warning holds for 1 s. Detection uses time-domain data in both views.
    - Note: modulation adds to the knob value, so Level 1.0 plus a full-depth modulator gives gain 0..2 and peaks of ±2.
  - Node definitions gained `Body` (custom node UI, which receives the connected input ids) and `width`.
  - Node UIs read analysers and preview captures through `audio/probes.ts`, which avoids an import cycle between the registry and the engine.
  - 🧪 Trigger (single and shared), frequency estimate, waveform and spectrum mapping.
  - 🔊 Per-channel analysers are isolated. Pass-through is per channel. The preview captures each channel, follows parameter changes, clears when there are no scopes, and renders automatically (debounced).
  - 🌐 The preview follows a ratio change while audio is paused, and switches to live on resume. A scope that isn't connected to the output still shows live signal. Multiple channels overlay and pass through. Spectrum mode works, and the signal indicator turns off when the input is deleted. Per-channel trace colours are correct. This spec runs at 1600×900.
- **Editor fix:** nodes added by click now prefer free spots inside the visible area, avoiding the minimap and zoom controls. If none fits, the canvas pans just far enough to show the new node.
- **Bottom-panel Scope tab ✅:**
  - The bottom panel now has **Keyboard** and **Scope** tabs. It is resizable vertically (120–600 px, default 200). The active tab and the height persist across reloads.
  - The Scope tab shows any Scope node in the active patch at full panel width, through the same `ScopeDisplay` component the node uses.
    - A **Source** dropdown picks the node. Choosing one selects it on the canvas, and selecting a Scope node on the canvas switches the panel to it.
    - The panel has its own **View / Range / Time** settings, persisted in `uiStore.scopePanel` and independent of the node's own params.
    - Empty state offers "Add Scope node".
  - Commands: "Show scope panel", "Show keyboard panel". The bottom panel toggle is renamed "Toggle bottom panel".
  - 🧪 ScopePanel (empty states, options, both-way selection sync, settings), bottom-height and scope-settings store logic, bottom resize handle.
  - 🌐 Add from the empty state. Choose a source, which highlights it and shows its channels. Panel range is independent of the node. Canvas selection switches the panel. Tab, settings and height persist after reload.
- **Gain / VCA, Mixer, Constant ✅:**
  - **Gain:** out = in × (Gain + modulation). Set Gain to 0 and drive the Gain socket to use it as a VCA.
  - **Mixer:** four channels, each with a level (each level is modulatable), summed.
  - **Constant:** a `ConstantSourceNode`. Its Value socket adds to the knob, and it's useful as an offset or for frequency shifts.
  - 🔊 Gain scaling, VCA, silence at 0. Mixer sum at channel levels, plus level modulation. Constant DC, operator frequency offset, socket addition. DSP graph helpers live in `src/test/audio/graphs.ts`.
  - 🌐 Gain knob silences and restores the tone. Mixer spectrum shows both inputs, and lowering one level removes its peak. Constant shifts an operator's fixed frequency.
- Next: the rest of the nodes as their phases need them. The larger inspector view of the scope arrives with the inspector in Phase 6.
- **Modulation depth on wires ✅** (pulled forward from Phase 6):
  - Each dashed (parameter-modulation) wire shows a depth knob pill at its midpoint.
  - Depth is the edge's `amount`, a raw gain. The knob spans ± the target param's full range in its unit (`modulationAmountSpec`), on a symmetric `cubic` curve for fine control near zero. Negative depths invert the modulation.
  - New modulation edges default to `min(1, span)`. `setEdgeAmount` clamps to the spec and ignores non-modulation edges. Changes hot-patch as a single `setEdgeAmount` op.
  - 🧪 Cubic mapping round-trip, depth spec, registry lookup, store clamp and default, adapter data.
  - 🌐 Ring-mod patch: the depth knob reduces the output level and applies as one `setEdgeAmount`.

## Phase 4 — Note input & polyphony

- NoteBus. VoiceAllocator (N voices, stealing policy, release detection).
- Keyboard/MIDI In node (pitch, gate, velocity outputs per voice).
- Domain resolution (voice vs global, voice-mix boundaries, global fan-out). Operator ratio mode.
- ADSR envelope AudioWorklet (gate-edge detection, velocity, idle reporting).
- On-screen piano keyboard panel: mouse play and glissando, octave shift, velocity from vertical click position.
- Web MIDI: device selection in settings, hot-plug, status bar indicator. Feature-detected.
- Voice count setting and status bar voices display.
- 🧪 Allocator (free / steal-oldest-released / steal-oldest-held), NoteBus, domain resolution cases, MIDI message parsing (with a mocked `navigator.requestMIDIAccess`).
- 🔊 ADSR timing (attack/decay/sustain/release within tolerance). Voice pitch matches the MIDI note. Two voices produce both frequencies.
- 🌐 Click a piano key: sound plays at the expected pitch and stops after release. A chord gives 3 voices in the status bar. Voice stealing at the limit. A mocked MIDI device plays notes.

Built in steps: 4a mono keyboard, 4b ADSR, 4c polyphony ✅, 4d Web MIDI and preview with a held note.

### 4a — Monophonic keyboard ✅

- `src/input/`:
  - `notes.ts` holds the `NoteEvent` types and note maths.
  - `noteBus.ts` is the `NoteBus` hub. It tracks held notes and exposes a stable snapshot for UIs.
  - `monoStack.ts` is the last-note-priority stack with legato fallback.
- **Keyboard / MIDI In audio:** `ConstantSourceNode`s for pitch, gate, trig (added later), velocity and aftertouch.
  - Pitch starts at A4 (440 Hz). Transpose is in semitones.
  - Releasing the top note returns to the previous held one, and the gate stays open.
- **Engine:** handles can implement `onNote`. `AudioGraphRuntime.dispatchNote` delivers events, and `bindAudio` forwards NoteBus → engine.
- **On-screen piano** in the bottom panel's Keyboard tab:
  - 4 octaves plus a top C. Octave shift is persisted (`uiStore.keyboardOctave`).
  - Click and drag to glide between keys. Velocity runs 0.25–1 by strike height.
  - Enter or Space plays the focused key. Keys light up for notes from any source.
  - Pressing a key resumes audio if it isn't running.
- **Extras:** the "All notes off (panic)" command, and test hooks `noteOn`, `noteOff` and `getActiveNotes`.
- 🧪 Note maths, NoteBus, mono stack, piano maths and component behaviour (press and release, Enter, octave limits, external highlight, release on unmount).
- 🔊 Pitch follows notes, starting at A4. Legato fallback, transpose, gate open while held, velocity output.
- 🌐 Hold, glide and release with silence. Octave shift changes range and pitch. Strike position sets velocity (more than 6 dB apart). Panic releases a stuck note.

### 4b — ADSR envelope ✅

- **`EnvelopeCore`** (`src/nodes/envelope/envelopeCore.ts`) is a pure, per-sample state machine shared by the worklet and unit tests.
  - Gate threshold 0.5. A rising gate, or a rising Retrig while the gate is high, restarts the attack from the current output, so there are no clicks.
  - **Exp curve:** a concave attack towards an overshoot target that reaches 1.0 in exactly the attack time. Decay and release fall 60 dB in their set times.
  - **Linear curve:** constant-rate segments. Decay and release rates are fixed when the stage starts.
  - **Velocity:** gain = 1 − sens·(1 − velocity), captured at note onset. A softer note over a louder tail decays smoothly to the new level instead of jumping down.
  - Goes idle (output exactly 0) once the release falls below −80 dB.
- **`adsr-envelope` AudioWorklet:**
  - Gate, retrigger and velocity arrive as 3 channels through a `ChannelMergerNode`.
  - All settings are k-rate AudioParams, so changes land at deterministic render times. Port messages can arrive late, which raced note onsets in offline renders.
  - Attack, decay, sustain and release are modulatable sockets. Curve, Vel. sens and "velocity connected" are internal params.
  - It posts idle transitions; these will free voices in 4c.
- **Velocity input:** an unconnected Velocity input counts as full velocity, so Vel. sens only applies when wired.
- **Worklet loading:**
  - Node definitions declare `worklets` (Vite `?worker&url`).
  - `loadWorklets(ctx)` adds each module once per context. The engine awaits it before building, and so do the offline scope preview and the DSP helpers.
  - The runtime skips (with a warning) any node whose audio fails to build.
- 🧪 Timing for both curves, concave attack, release to idle, release mid-attack, re-gate and retrigger continuity, velocity scaling, soft-over-loud continuity, zero-time clamping.
- 🔊 The real worklet in Chromium: ADSR shape, silence before a note, velocity when connected or ignored, socket modulation of sustain.
- 🌐 Keyboard → ADSR → VCA in the production build: the held note sits at the sustain level, then goes silent after release. This also proves worklets load from the built assets.

### Node displays: hideable, and an editable envelope graph ✅

- **Hide/show toggle:** any node with a `Body` (Scope display, envelope graph) has a chevron in its header that hides or shows it.
  - The state is saved per node as `node.data.bodyHidden`, so it's stored with the patch.
  - A hidden body unmounts, so a hidden scope stops drawing. The bottom-panel Scope tab is unaffected.
- **Envelope graph** (`EnvelopeBody`, with geometry in `graph.ts`):
  - Each timed segment has its own slot. Its width follows the knob's exponential mapping, so 1 ms and 10 s are both usable.
  - Segment shapes match the worklet's Exp or Linear curves.
  - Handles:
    - **Attack** sets the attack time.
    - **Decay/Sustain** sets decay horizontally and sustain vertically.
    - **Release** sets the release time.
  - Drags are incremental, so Shift (fine control) can be pressed mid-drag. Pressing Shift before the drag starts hands the pointer to React Flow's selection box.
  - Double-click resets a handle's params. A readout shows values while hovering or dragging.
  - The envelope param specs now live in `envelope/params.ts`, shared by the definition and the graph.
- 🧪 Layout ordering and bounds, handle positions, curve paths, pointer-tracking drags, sustain from vertical drags, clamping, fine factor, reset values.
- 🌐 Attack and release drags, decay/sustain drag, Shift fine drag, double-click reset, readout, no node movement while dragging, redraw on knob or curve change, and the hide/show toggles for scope and envelope.

### Keyboard Trig output ✅

- **Trig** is a gate output on the Keyboard node. It pulses high for 5 ms on every note-on, including legato notes where Gate stays high. It doesn't fire on release or on the fallback to a held note.
- Wire Keyboard Trig → ADSR Retrig to re-attack every note while playing legato.
- If a note-on arrives while the previous pulse is still high, Trig drops for one sample so each note gets its own rising edge.
- 🔊 Pulse width and one edge per note (legato included, none on release). Two notes inside one pulse give two edges; the test fails without the dip. Trig → Retrig re-attacks a legato note, and without it the note stays silent.
- 🌐 With sustain at 0, a held note dies away and the next legato note is heard again through Trig → Retrig.
- e2e note: patch-building helpers now assert their wire count, and wire the Output before adding the tall envelope node, whose placement can cover sockets.

### 4c — Polyphony ✅

- **Domains** (`compileGraph` → `resolveVoiceNodes`): each compiled node is `voice` or `global`.
  - The Keyboard (`voiceSource`) and nodes pinned `voice` are per-voice. So is everything downstream of them, unless it's global: pinned via `node.domain`, or by default (Output, Scope, LFO, Delay, Reverb).
  - `defaultDomain: 'voice'` on other nodes is only descriptive. Without a Keyboard upstream, an Operator stays global, so a drone patch isn't built 8 times.
  - `voiceCount` comes from the Keyboard's new **Voices** param (1–16, default 8). 1 = mono: legato, last-note priority, Trig on legato.
- **Runtime:** voice nodes are built once per voice. Each edge has one link per voice it spans:
  - voice → voice pairs voice _i_ with voice _i_;
  - global → voice fans out to every voice;
  - voice → global sums every voice, each through an **activity gate** (a GainNode driven by a per-voice 0/1 `ConstantSourceNode`), so free voices are silent and don't add up.
- **Diff:** a node is rebuilt, with its edges, when its domain changes, or when it's a voice node and the voice count changes.
- **`VoiceAllocator`** (pure):
  - Poly: same note → retrigger its voice; else the least recently used free voice, then the oldest released, then the oldest held.
  - Mono: voice 0 stays held while any note is down.
- **`VoicePool`:**
  - Sends note events to one voice's Keyboard instance. A steal or retrigger drops that voice's gate for 5 ms (`STEAL_GAP`), so its envelopes re-attack from their current level.
  - Activity turns on at note-on. On release, the voice is freed when every envelope in it reports idle for at least 50 ms, or immediately if it has no envelope (organ-style 5 ms fade).
  - The engine collects idle voices every 25 ms. The DSP helper collects them at each step.
- **UI:** the status bar shows `Voices active/total` for patches with a Keyboard. The `getVoices()` test hook is available.
- Keyboard patches are now silent until a note plays (the old A4 drone came from a voice that is never active before a note).
- 🧪 Allocator (free/LRU, steal released before held, retrigger, mono, releaseAll), domain resolution (downstream propagation, global pins, explicit domains, voice count), diff rebuilds on domain or voice-count change.
- 🔊 Chord (3 notes at once, 3 voices), silence before notes and after an organ-style release, stealing at the voice limit, independent per-voice envelopes, a voice kept through its release and then freed, mono legato. Mono-specific Keyboard/Trig/Retrig tests now use Voices = 1.
- 🌐 Chord with `Voices 3/8` in the status bar, then back to `0/8`. The Voices knob at 2 steals the oldest note. Envelope voices stay active through their release, then free up.

### Chord node and Notes sockets ✅

- **New `notes` port type** (gold): event streams, not signals. It only connects to `notes`, and a Notes input takes one connection (`occupied` validation error).
- **Keyboard** gained a **Notes** input. When it's connected, the Keyboard plays what arrives there instead of the raw piano/MIDI notes.
- **Note chain:**
  - `compileNoteChain` walks upstream from the Keyboard through note processors (`noteInput` and `createNoteProcessor` on definitions). The runtime runs each played note through the chain, then hands the result to the VoicePool.
  - Changing the chain's structure releases all voices. Param changes keep the processors' state.
- **Chord node** (new "Notes" palette category):
  - Settings: Shape (17: triads, sevenths, 6ths, 9ths, sus, dim/aug, power, octave), Inversion 0–3, Voicing (Close / Open / Drop 2), Octave ±2.
  - A preview line shows what it plays for C4.
  - The processor remembers what each key started, so releases are right after a settings change. It counts notes shared by overlapping chords.
  - Chord nodes can be chained, e.g. Power → Octave.
- Integer-step knobs (Voices, Transpose, Inversion, Octave) now display whole numbers.
- The Arpeggiator is planned as a separate note node.
- 🧪 Shapes, inversions, voicings (open, drop 2, after inversion), octave and MIDI-range clipping. Processor: time and velocity pass-through, shared-note counting, release after a settings change, re-press, all-notes-off. Chain compilation (order, unconnected, loops). Notes connection rules. Integer formatting.
- 🔊 Minor chord on 3 voices, then silence on release; chained Power → Octave gives 4 voices; no chord when the Notes input is unconnected.
- 🌐 Preview follows Shape, Inversion and Voicing. A held key sounds C-E-G (`Voices 3/8`) and still releases after a shape change; the next key plays 4 voices for 7. A second connection into the Keyboard's Notes input is refused.

### Arpeggiator node ✅

- **Note generators:** `NoteProcessor` gains `tick(now, until)`, and `process` receives `now`.
  - The runtime's `tickNotes()` collects due events from each generator and runs them through the processors after it in the chain. Chord → Arp arpeggiates chords; Arp → Chord plays a chord on each step.
  - The engine's 25 ms scheduler (which also collects idle voices) ticks with a 75 ms look-ahead (`NOTE_LOOKAHEAD`).
  - **Chord window:** after a played note, the engine ticks 10 ms later, so a chord's keys all join the first step.
- **Arp node** ("Notes" category):
  - **Mode:** Up, Down, Up/Down, Down/Up (turn around without repeating the ends), As played, Random, Chord (all notes each step).
  - **Timing:** Tempo 30–300 bpm, and Rate 1/4, 1/8, 1/8 T, 1/16, 1/16 T, 1/32.
  - **Shape:** Octaves 1–4, Gate 5–100 %, Latch.
  - A preview line shows the pattern for a held C-E-G.
- **Behaviour:**
  - The first step starts at the key press time; steps keep each held note's velocity.
  - Keys added while running join without resetting the timing. Releasing every key stops the arp, unless latched; with Latch, the next key starts a new pattern.
  - Tempo changes apply from the next step. After a stall (e.g. audio paused), it carries on from now instead of bursting.
- **Voice fixes for scheduled notes:**
  - The 5 ms steal gap only applies when the voice's gate is still up at the new note's time.
  - The Keyboard cancels stale scheduled values (pitch, velocity, gate) when it takes a new note, so an earlier note's future release can't cut it.
- The DSP helper ticks generators about every 27 ms during renders, and treats each script step's events as one chord.
- 🧪 Every mode (including octave spreading and the two-note turnaround), MIDI-range clipping, velocities, division lengths. Processor: start time, exact step and gate times without duplicates, adding notes mid-run, stop and restart, latch (keep going, new pattern, turning it off), tempo changes, chord mode, random with an injected RNG, stall recovery, all-notes-off.
- 🔊 Up mode plays C-E-G-C on the 1/16 grid with gate gaps; release stops within the look-ahead; Chord (minor) → Arp (down) plays G-E♭-C; an envelope re-attacks on every step of a repeated note.
- 🌐 The preview follows Mode and Octaves; one held key plays C4 and C5 and goes silent on release; Latch keeps playing after release and stops when turned off.

### Keyboard → … → Voices split ✅

- The old Keyboard node did two jobs: note input, and per-voice signal source. That forced note processors to sit in front of it (Chord → Keyboard), which read backwards. It is now two nodes, so the wiring follows the flow:
  - **Keyboard / MIDI In** (`noteSource`): one **Notes** output, from the on-screen piano and later MIDI. No audio.
  - **Voices** (`voiceSource`, new, in the Notes category): **Notes** in, then Pitch / Gate / Trig / Velocity / Aftertouch per voice, plus the Voices and Transpose settings.
- **Note chain:** `compileNoteChain` walks upstream from the Voices node's Notes input and must reach a note source. Otherwise it returns null and played notes go nowhere. Connecting or breaking the chain releases all voices.
- **Companion nodes:** `NodeDefinition.companion` lets Voices bring a Keyboard, already wired, when the patch has none.
  - `patchStore.addNode` adds and wires both, and returns `companionId`.
  - Add-at-centre places and reveals both as one block.
- **Format v2:** the `splitKeyboardIntoVoices` migration turns a v1 Keyboard into Voices (same id, wires and settings) and wires a new Keyboard into the start of its note chain (Chord/Arp). Library records, session tabs and imported files upgrade automatically on load.
- 🧪 Chain compilation (direct, through processors, unconnected/broken, loops). Companion add with and without an existing Keyboard. Migration (plain, with an existing chain, untouched docs, automatic on parse).
- 🔊 The DSP helpers build Keyboard → [processors] → Voices (`noteInput`). A broken chain plays nothing.
- 🌐 Adding Voices brings a wired Keyboard; the chord and arp patches are wired Keyboard → Chord/Arp → Voices; an old v1 patch file imports as Keyboard → Voices and plays 440 Hz.

### Right sidebar tabs and node Help ✅

- The right sidebar has **Inspector** (placeholder until Phase 6) and **Help** tabs. The tab is remembered (`uiStore.rightSidebarView`); Help is the default for now.
- **Help follows the selection** in the active patch:
  - **One node:** its summary; every input and output with its socket colour and type, and what it's connected to (with modulation depth).
  - **Every setting:** its current value, range and default; whether it's modulatable (with the maximum depth) and what modulates it; and enum options with explanations and the current one marked.
  - **Badges and tips:** "Per voice" or "Shared" (from domain resolution), "No sound yet" for nodes whose audio isn't built, and tips.
  - **One wire:** what it connects and, for modulation wires, what the depth means.
  - **Several nodes:** asks you to pick one.
  - **Nothing selected:** a patching guide with a socket-colour legend and what connects to what.
- **Content:** each node's `help` (`NodeHelp`: summary, inputs, outputs, params, options, tips) lives in its folder's `help.ts`. `help` is required on `NodeDefinition`, and a registry test checks that every port, param and enum option is covered, with no stale entries. Help text reflects current behaviour (e.g. it says which nodes don't make sound yet).
- 🧪 Help completeness for all node types; HelpPanel: guide, node help with live connections/values/options and the domain badge, unbuilt badge, wire help, multiple selection.
- 🌐 Help is the default tab and follows the selection (new nodes, canvas clicks, deselecting); the tab choice survives a reload.

## Phase 5 — FM essentials & modulation sources ✅

- Operator: ratio/fixed modes, detune, waveform, FM input with index semantics (pitch-tracked depth), AM input.
- `fm-operator` worklet for self-feedback.
- LFO (shapes, rate, voice/global toggle, gate sync), Filter (types, cutoff/Q modulation), Noise (white/pink/brown), Math (add/sub/mul/scale/offset/abs/min/max).
- Distortion is moved to Phase 7 with the other effects.
- 🧪 Math node wiring, LFO domain switching, filter param mapping.
- 🔊 2-op FM: sidebands at `fc ± k·fm` with amplitudes following Bessel functions within tolerance. Feedback raises harmonic content. Filter attenuates above the cutoff. Noise spectral slope per colour.
- 🌐 Build a 2-op FM patch in the UI, play a note, and check the spectrum has sidebands. Changing the index live changes the sideband energy.

### 5a — Operator worklet: phase modulation, FM index and feedback ✅

- Every operator is now the `fm-operator` AudioWorklet (`OperatorCore` + `operator.worklet.ts`), replacing the native `OscillatorNode` (DESIGN §5.1).
  - The FM input is phase modulation. Its wire pill is the **FM index** (−16…16, default 1), declared with the new `PortSpec.amount`, which `getAmountSpec` prefers over param-derived depths.
  - Feedback works: 0–1 → 0–2 radians, two-sample averaged, so the top of the knob is a bright saw rather than chaos.
  - PolyBLEP saw and square; the triangle now rises through zero at phase 0 like the other shapes.
  - The 440 Hz reference is a `ConstantSourceNode` that is disconnected once Pitch is wired.
- The 3-Op FM Bell example now uses FM-input wires (index 1.5 and 3) instead of Hz depth into Freq sockets. Old FM wires (which stored no amount) load at index 1.
- 🧪 `OperatorCore`: waveform alignment, PolyBLEP, PM in radians, Bessel sidebands, feedback harmonics staying clean and bounded, reduced saw aliasing. Registry: port-declared depth specs.
- 🔊 Operator through the runtime: Bessel sidebands from the wire index, the same timbre at 110 Hz and 880 Hz, connected pitch replaces the reference, Feedback knob adds harmonics. The existing runtime and Scope DSP tests now load worklets.
- 🌐 Wire modulator → carrier FM, check sidebands, raise the index on the pill and check upper sidebands grow with only a `setEdgeAmount` op.

### 5b — LFO ✅

- `fm-lfo` AudioWorklet around a pure `LfoCore`: sine, triangle, saw and square (shared with the operator, all starting at 0 and rising) and sample & hold. Bipolar (±depth) or unipolar (0…depth). Rate and Depth are modulatable a-rate params.
- **Sync** (gate): a rising edge restarts the cycle and draws a new S&H value.
- **Mode: Shared / Per voice** through the new `NodeDefinition.domainParam`, which the compiler treats as a domain pin while the node's domain is `auto`. Switching it rebuilds the LFO and everything downstream in the new domain.
- Help covers sync behaviour in each mode and the new Mode param. The HelpPanel "no sound yet" test now uses Delay.
- 🧪 `LfoCore`: rate, phase alignment, rising-edge-only sync, S&H per cycle and on sync, rate ≤ 0 stands still. Compiler: domain param, explicit pin wins, per-voice LFO makes its targets per voice.
- 🔊 Rate and depth, unipolar range, Sync from a note's gate restarts the cycle, per-voice LFOs are silent until notes play and sum per voice.
- 🌐 LFO tremolo on an operator gives sidebands at 440 ± rate; Mode → Per voice (no notes) goes silent; back to Shared is audible again.

### 5c — Filter and Noise ✅

- **Filter** is an `fm-filter` AudioWorklet around a Simper TPT state-variable filter (`Svf`), not `BiquadFilterNode`, because the native node's Q is in dB for low/high-pass, so a Q socket would mean different things per type.
  - Low/high-pass at 12 dB/octave, unity-peak band-pass, notch; Q means the same for every type.
  - Cutoff and Q are a-rate (modulatable in Hz / Q) and stay stable under audio-rate modulation. Cutoff is clamped to 10 Hz…0.49 × sample rate.
- **Noise**: looping 4 s buffers per colour (white, Kellet pink, leaky-integrator brown), DC-removed, peak-normalised and cached per context. Each instance starts at a random offset. Changing colour swaps the source.
- Help: Cutoff socket in Hz, Q per type, a subtractive tip; Noise level and normalisation.
- 🧪 `Svf`: LP/HP −3 dB at cutoff and −24 dB two octaves out, BP unity peak, notch null, resonance gain = Q, stability under wild modulation. `generateNoise`: 0 / −6 / −12 dB over two octaves for white / pink / brown; peak 1 and no DC.
- 🔊 Filter passes/attenuates through the runtime, type switching, Constant → Cutoff socket opens it by the right Hz. Noise level and finiteness; brown has far less energy above 4 kHz than white.
- 🌐 Filter cutoff knob to minimum drops a loud 440 Hz tone below −45 dB; Noise is audible.

### 5d — Math ✅

- `fm-math` AudioWorklet: `op(A, B) × scale + offset` per sample (add, subtract, multiply, min, max, abs). Unconnected inputs read 0; Scale and Offset are modulatable a-rate params. Because it runs per sample it also processes audio (A × B = ring modulation).
- Help: Scale/Offset sockets, ring-mod and vibrato-combining tips.
- 🔊 Every op on constant inputs, scale then offset with an unconnected input, Scale socket modulation.
- 🌐 Two operators through Math A × B: sum and difference tones present, 440 Hz gone.

Phase 5 is complete: every source, modulator and utility node now makes sound. Effects (Delay, Reverb, Distortion) remain "No sound yet" until Phase 7.

## Phase 6 — Inspector, controls & visualisers ✅

- Decisions: the Inspector is the default right-dock tab (one-time UI-settings migration, then the choice is remembered); settings in **named sections** per node; knob + **typed value** field, with the scroll wheel on Inspector knobs only (canvas wheel stays zoom); sections for **modulation**, **connections**, **polyphony** and **rename**; Scope nodes **link to the Scope panel** rather than embedding a second large view.
- **Inspector** (`src/ui/inspector/InspectorPanel.tsx`, DESIGN §7.1): editable name; Polyphony (Auto shows what it resolves to); settings by section with a **?** for each setting's help; modulation wires under each setting with depth knob/field, jump and disconnect; Connections for every signal socket (FM wires show their index); wire view; multiple-selection message.
- **Model/registry:** `NodeDefinition.paramGroups` (Operator, Envelope, LFO, Arpeggiator, Delay, Reverb, Distortion; the rest use one section) and `domainLocked` (Output, Scope); `parseParamInput`; graph ops and store actions `setNodeLabel` / `setNodeDomain`; `EditorApi.revealNode`.
- **Connection highlight** (follow-up): hovering or focusing a wire in the Inspector highlights the node at its other end on the canvas with a blue border and glow.
- **Controls:** `NumberField` (typed entry, invalid input flagged); `Knob` gets an opt-in `wheel` (non-passive native listener via `useEffectEvent`).
- **Audio fix (from the full e2e run):** a knob change less than 30 ms before a parked voice played still started that voice at the old value, because Chromium restarts in-progress automation from a stale value when a node starts rendering again. `smoothParam` is now a linear ramp anchored at a value it tracks itself, and unparking re-anchors ramps in progress (`resyncRamps`). A DSP test compares a parked voice against a never-parked reference, window by window.
- Scope/Spectrum in the node body and the bottom Scope panel were already built (rAF-throttled, paused when hidden).
- 🧪 `parseParamInput` (units, k, %, clamping, rejects); label/domain graph ops; UI-settings migration; NumberField (Enter, invalid, blur, Escape); Knob wheel; Inspector sections, editing, help toggle, modulation depth/jump/disconnect, connections and FM index, polyphony pin and where it's hidden, rename, wire view, Scope button. Registry: every param in exactly one section.
- 🌐 Typed Ratio 2 moves the canvas knob and the sound to 880 Hz; wheel adjusts an Inspector knob; rename updates the canvas title; modulation depth edited in the Inspector moves the canvas pill with only a `setEdgeAmount` op, and its source link jumps to the LFO; Per voice silences a drone and Auto restores it; Scope opens in the Scope panel. Help spec updated for the new default tab.

## Phase 7 — Effects & global processing ✅

- Delay (time/feedback/wet), Reverb (generated IR: size/decay/damping/wet), Distortion (curves, drive, oversampling).
- Voice → global summing verified with effects. The engine's pooled-node optimisations.
- Performance pass: profile 8 voices with a 6-op patch and effects. Set budgets.
- 🔊 Delay echo at the expected offset. Reverb tail length grows with decay. Distortion adds harmonics as drive increases.
- 🌐 Add a delay after the voice section. Release the note and check the echo level is still above the threshold after the release. Toggling wet to 0 removes it.

### 7a — Delay, Reverb and Distortion ✅

- Decisions: effects are **stereo** (Ping-pong delay, decorrelated stereo reverb; the rest of the graph stays mono and sums stereo back to mono where needed), Delay gets a **Tone** control, and effect settings are **modulatable** (DESIGN §5.2).
- **Delay:** Mode (Mono / Ping-pong), Time, Feedback, Tone (low-pass on every repeat) and Mix. A soft limiter in the loop keeps modulated feedback above 1 bounded.
- **Reverb:** generated stereo impulse (Size, Decay as RT60, Damping), unit energy, regenerated on knob changes (debounced) with a 50 ms crossfade. Mix is modulatable.
- **Distortion:** soft / hard / fold curves, Drive 1–100 as a modulatable pre-gain into fixed curves, 4× oversampling, Mix.
- Shared helpers `controlSource` and `createWetDry` (`src/audio/controls.ts`).
- Runtime: edges into feedback inputs carry a 0 s `DelayNode`, so patch-level loops through Delay In or Operator Feedback aren't muted in browsers that follow the spec.
- New example: `examples/fm-ep-effects.fmpatch.json` (2-op e-piano → Warmth → Ping-pong echo → Room).
- Help for all three; the HelpPanel "No sound yet" test now uses a temporary silent node type, since every shipped node makes sound.
- 🧪 Impulse: 60 dB over Decay, unit energy, pre-delay grows with Size, Damping loses highs, decorrelated channels. Curves: soft/hard/fold shapes and curve scaling.
- 🔊 Delay: echoes at Time with Feedback ratio, silent between, Mix 0 and the Mix socket, ping-pong alternation, Tone darkening per repeat, bounded with Feedback > 1, a patch-level loop through its input. Reverb: tail grows with Decay, decorrelated stereo, dry at Mix 0. Distortion: harmonics grow with Drive, clean hard clip at Drive 1 and at Mix 0, Drive socket in drive units. The new example plays and dies away.
- 🌐 Delay echoes continue after the note's voice is free, Mix 0 silences them. Reverb rings on after release. Hard-clip Drive from 1 to 100 raises the 3rd harmonic.

### 7b — Performance pass ✅

- **Measured first** (`pnpm bench`, DESIGN §6.5). The 6-op × 8-voice benchmark patch with effects rendered at only ~0.6× realtime with 8 notes and ~1.2× with none, because every voice ran all the time. Each AudioWorkletNode has a fixed cost of ~2.4 ms per second of audio; the operator, envelope and LFO inner loops were 3–4× slower than needed.
- **Voice parking:** freed voices are disconnected from global nodes once their activity gate closes, and reconnected when allocated. Chromium doesn't render nodes that can't reach the destination, so idle voices cost nothing. Idle went from ~1.2× to ~21×, 1 note from ~0.9× to ~7.6×.
- **Inner loops:** an interpolated sine table in the operator and LFO, no per-sample division, PolyBLEP step only for saw/square, and an idle fast path in the envelope. Per-sample operator cost went from 63 to 17 ns; 100 LFOs from 0.9× to 4.4×.
- **Budgets:** `pnpm bench` prints a table and fails if a budget is missed. Budgets are ~60% of quiet-machine results, because a busy desktop moved results by 30%+. The key one: all 8 voices busy with 6 ops and effects must render faster than realtime (measured ~1.7×).
- **Overload warning:** browsers don't expose audio-thread load, so a true CPU meter isn't possible. The engine instead detects the audio clock falling behind the wall clock and the status bar shows **Audio overloaded**. Checked by hand with a 400-operator patch (warning) and a 20-operator one (none).
- Found by e2e: Chromium doesn't evaluate AudioParam automation on nodes it isn't rendering, so a knob change made while voices were parked played at the old value when they reconnected. Fixed in Phase 6 (it was still flaky under load): `smoothParam` uses an anchored linear ramp whose start value it tracks itself, and unparking calls `resyncRamps` to re-anchor ramps in progress. The e2e theme test also now waits for the shell to render.
- Tried and dropped: an `activity` param that made free voices' worklets output zeros. Parking makes it redundant (a free voice is rendered for only ~20 ms).
- 🧪 `OverloadMonitor` windows and hysteresis; StatusBar warning.
- 🔊 Idle voices render ≥ 8× faster than busy ones (ratio, so machine-independent); a parked voice plays again identically; a param changed while parked applies from the voice's first sample. Existing polyphony, note-chain and example tests unchanged.
- Remaining ideas, if 8 busy voices of 6-op patches need more headroom: fewer nodes per voice, e.g. one multi-voice worklet per node with a channel per voice, which would remove most per-worklet overhead.

## Phase 8 — Persistence & patch library

- `zod` schema, `schemaVersion`, migration framework (with a test v0→v1 migration fixture).
- IndexedDB library (`idb`): list, save, save as, rename, delete, duplicate.
- Autosave (debounced) with dirty indicators. Multi-patch tabs, each with its own store instance and undo history.
- Import/export `.fmpatch.json` (file picker and drag-drop). Error toast on invalid files.
- Factory presets (E.Piano, Bell, Bass, Brass, Pad, Perc), read-only, with Save As.
- Patch browser in the left sidebar.
- 🧪 Schema validation, migrations, IDB repository (`fake-indexeddb`), import/export round-trip.
- 🔊 Each factory preset renders non-silent, finite audio for a test note. This is a preset regression test.
- 🌐 Create a patch, reload, and check it persists. Export, then import, gives an identical graph. Open a preset in a new tab and switch tabs, and the engine follows. An invalid import shows an error.

### 8a — Patch toolbar, library, import/export and session restore ✅ (brought forward)

- **Toolbar** above the canvas, sharing the active tab's background so the tab and the toolbar read as one surface. The tab bar's line is an inset shadow that the active tab covers.
  - Buttons: New, Open, Save, Save As, Duplicate, Import, Export.
  - The patch name on the right is clickable to rename, with a status of Saved, Unsaved changes or Not saved.
  - Tabs show their patch's name, and a dot when it has unsaved changes.
- **Commands and hotkeys:** New patch, Open patch… (Ctrl+O), Save patch (Ctrl+S), Save patch as… (Ctrl+Shift+S), Duplicate, Rename, Import patch file…, Export patch file. Closing a tab with unsaved changes asks first.
- **Format:** `src/persistence/schema.ts` holds the `zod` schema, `parsePatch` with readable `PatchFormatError`s, and step-by-step `MIGRATIONS` (none needed yet; the v0→v1 path is covered by a test fixture). `.fmpatch.json` export and file names live here too.
- **Library:** `PatchLibrary` stores patches in IndexedDB (`fm-synth` database: `patches` and `session` stores).
  - Save writes the current name, and saving again updates the same record. Save As writes a copy with a new id, and the tab switches to it.
  - Open is a searchable dialog. It switches to a tab that already shows the patch, flags open patches, and deletes with a two-click confirm; a deleted patch's open tab becomes "Not saved".
  - Import opens a copy with a fresh id in a new tab, so saving it never overwrites the original.
- **Dirty tracking:** each patch store keeps a `baseline` snapshot (name, settings and graph) and an `inLibrary` flag. `markSaved` keeps edits made while a save was in flight.
- **Session restore** (instead of autosaving to the library):
  - Open tabs, their documents (including unsaved edits), save state and the active tab are written to IndexedDB 500 ms after any change, and when the page is hidden.
  - They're restored before the first render. Damaged tabs are skipped.
- Notices (top-right toasts) and modal prompt/confirm dialogs.
- Still to do in Phase 8: drag-and-drop import, factory presets, and the patch browser in the left sidebar.
- **Examples:** `examples/*.fmpatch.json` hold importable example patches, starting with a 3-operator FM bell. `src/persistence/examples.dsp.test.ts` checks that every example parses, is fully wired (every edge compiles; notes reach the voices) and plays an audible, finite note that dies away after release. For the bell it also checks that the FM sidebands fade with the brightness envelope. These become the seed of the factory presets.
- 🧪 Schema round trip, readable errors, damaged-field paths, newer-format refusal, migrations, file names. Library CRUD and ordering (`fake-indexeddb`). Session capture/restore and damaged tabs. Store dirty/baseline behaviour. Patch store registry (open by doc, find by patch id, change listeners). Actions: save, Save As (and cancel), open/switch, delete, duplicate, import (good and bad), confirm on close.
- 🌐 The active tab joins the toolbar. Edits, Ctrl+S, the dirty dot, and rename. Open lists, switches to, reopens and deletes patches. Save As. Export → import round trip, plus a bad-file notice. Duplicate. Reload restores tabs with unsaved edits. Closing a dirty tab asks first.
- The keyboard e2e spec now uses a 1600×1000 viewport, since the toolbar takes 38 px from the canvas.

## Phase 9 — Editor power features

- Undo/redo with `zundo` per tab (coalesce drags and knob gestures; exclude UI-only state).
- Copy/paste/duplicate (internal clipboard plus system clipboard as JSON). ID remapping.
- Box select and multi-drag.
- Right-click searchable add-node menu at the cursor.
- Drag a wire into empty space to open a filtered add-node menu that auto-connects the new node.
- Comment/sticky-note nodes (resizable, markdown).
- Command palette entries for all of the above, with hotkey hints.
- 🧪 History coalescing, paste ID remapping and edge preservation, compatible-node filtering.
- 🌐 Add, then undo, then redo, and the graph and audio follow. Copy and paste a sub-network. Drag a wire into space, pick a filter, and it gets connected. Create and edit a comment.

## Phase 10 — Subpatches (Groups / Macros)

- Group node with a nested `subgraph`, plus Inlet/Outlet nodes whose ports define the group's ports.
- Group selection (Ctrl+G) and ungroup (Ctrl+Shift+G). Double-click to enter, with breadcrumb navigation.
- Compiler flattening (recursive, namespaced IDs). The differ is stable across group/ungroup.
- Optional: exposed macro params on the group (promote an inner param to the group face).
- 🧪 Flatten correctness (nested groups, edge rewriting), group/ungroup inverse property.
- 🔊 A grouped patch renders identically to its ungrouped equivalent (sample-level diff within epsilon).
- 🌐 Select nodes, group them, enter the group, edit a param, and hear the change. Ungroup restores the layout.

## Phase 11 — Polish & release hardening

- Accessibility pass (focus order, keyboard canvas navigation basics, contrast).
- Firefox/Safari smoke run (manual + optional Playwright projects, non-blocking).
- Error boundaries, engine crash recovery (rebuild on worklet error), panic / all-notes-off.
- Onboarding: an empty-canvas hint and a "load a preset" call to action.
- 🌐 Full regression suite. Production-build smoke test (worklets load from the built assets).

## Phase 12 — Sequencer _(future)_

- Global Transport (tempo, play/stop, look-ahead scheduler) and transport controls in the status bar.
- Sequencer node: step grid UI in the node body and inspector, emitting timed NoteEvents to the NoteBus, plus raw pitch/gate/control outputs.
- 🧪 Scheduler timing with a fake clock. 🔊 Step timing accuracy. 🌐 Program 4 steps, press play, and check the expected voice activity and pitches.

---

## Testing workflow conventions

- `pnpm test:related <changed files>` after each build cycle. This runs `vitest related` plus the e2e specs mapped from feature folders (a `e2e/map.json` from `src/<area>` to `e2e/<spec>`).
- `pnpm test:all` at the end of each phase, after large changes, or on request.
- `pnpm bench` after changes to worklets, the runtime or voice handling: render-speed budgets (not part of `test:all`).
- E2E specs live in `e2e/<phase-feature>.spec.ts`. Shared helpers live in `e2e/helpers/` (`addNode`, `connect`, `playNote`, `expectPeakNear`, …).
- Each new node type ships with: a definition test, a wiring test (mock), a DSP test (offline render), and inclusion in at least one e2e flow.

## Suggested milestones

| Milestone              | Phases | Outcome                                             |
| ---------------------- | ------ | --------------------------------------------------- |
| M1 "Looks right"       | 0–2    | Obsidian-style editor, nodes and wires, no sound    |
| M2 "Makes sound"       | 3–5    | Polyphonic FM synth playable from keyboard and MIDI |
| M3 "Usable instrument" | 6–8    | Inspector, effects, save/load, presets              |
| M4 "Power user"        | 9–11   | Undo, clipboard, subpatches, polish                 |
| M5 "Sequenced"         | 12     | Step sequencer                                      |
