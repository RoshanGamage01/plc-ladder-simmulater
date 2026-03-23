# Samples

- **`simple_led.lad`** — Minimal example: one rung **I0 → Q0** (button to LED), optional second rung with **NC stop** on **I1** driving **Q1**. Good for learning the `.lad` layout.
- **`elevator_5stop.lad`** — IEC-style ladder specification (human-readable). Timers, compares, MOVE, and full elevator sequencing are documented there; the simulator executes a smaller JSON subset first.
- **`elevator_wiring.dwg`** — Wiring / CAD reference (not consumed by the runtime).
- **`elevator_5stop.io-map.json`** — Tag → address map aligned with the `.lad` header (`I0_0` = IEC `I0.0`).
- **`elevator_5stop.program.v1.json`** — Runnable **program standard v1** subset: emergency stop latch, lamp, reset, `AT_ANY_FLOOR`, in-car floor indicators.

Load the JSON in the UI (**Load elevator sample**) or `PUT /api/program` with the file body. JSON Schema: `schema/program.v1.schema.json`.

Because rungs run top-to-bottom in one scan, outputs that mirror a bit reset later in the same scan (e.g. lamp vs. E-stop reset) may lag by one scan—same as ordering effects on physical PLCs.
