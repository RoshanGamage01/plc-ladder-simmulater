/** Scenario JSON aligned with samples/elevator_5stop.program.v1.json */
export const ELEVATOR_TEST_SCENARIO = `{
  "name": "E-stop lamp (elevator subset)",
  "description": "Use after loading elevator_5stop.program.v1.json on the PLC.",
  "steps": [
    {
      "label": "Healthy inputs",
      "set": { "I0_0": true, "I3_0": false },
      "afterScans": 3,
      "expect": { "M0_0": false, "Q0_3": false }
    },
    {
      "label": "Trip E-stop",
      "set": { "I0_0": false },
      "afterScans": 3,
      "expect": { "M0_0": true, "Q0_3": true }
    },
    {
      "label": "Reset",
      "set": { "I0_0": true, "I3_0": true },
      "afterScans": 6,
      "expect": { "M0_0": false, "Q0_3": false }
    }
  ]
}
`;
