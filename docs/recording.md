# Recording a flight

Start `pnpm build && pnpm preview`. With WebGPU Chrome and FFmpeg (libx264) available, run these from a second terminal. Use `CHROME_BIN` to select a browser.

```sh
pnpm playtest
pnpm playtest:fleet
pnpm playtest:clouds high
pnpm record:showcase --base-url http://127.0.0.1:4173 --plan examples/lofoten.json --out exports/lofoten.mp4
```

The [cloud check](../scripts/playtest-clouds.mjs) freezes a cloud bank and measures frame-to-frame flicker. It then repeats an A350 orbit, revealing the aircraft only on the final frame of the second run. Any lingering wing outline increases the difference between those two frames. The check runs at Balanced and Ultra in a 1440 × 810 viewport with remote map requests blocked.

For GPU timings, select `performance`, `balanced`, `high` (default) or `ultra`. On adapters with timestamp queries the check reports median and p95 time from the end of the opaque scene through the last cloud pass over 64 moving frames per weather preset. Composite and bloom run afterwards. Use the same device and quality setting when comparing builds.

## Camera plans

Start with the [An-225 ferry flight](../examples/an225-buran.json), [C-17 relief flight](../examples/c17-airdrop.json), [Lofoten’s coastal orbit](../examples/lofoten.json), [Grand Prismatic Spring in daylight](../examples/yellowstone.json) or [Manhattan’s skyline](../examples/manhattan.json). See `pnpm record:showcase --help` for export options and the [plan validator](../scripts/record-showcase/plan.mjs) for cues.

Use `triggerAircraftAction` to play the selected aircraft’s action once. The An-225 plan calls it twice. The first press starts Buran’s engines and releases it. The second restores the ferry configuration after the tracking shot. Leave autopilot and `setActionCamera` on to follow a launch or airdrop. Set the latter to `false` to frame the action yourself.

Each cut locks the map. A smaller `spanMeters` gives finer detail but less room to move. If the camera leaves the loaded area, widen the span or split the shot. The recorder [checks coverage on every frame](../scripts/record-showcase/flight-capture.mjs) and replaces the output only after a successful encode.

The MP4 contains video only. [Credit any audio you add](third-party.md#sound).
