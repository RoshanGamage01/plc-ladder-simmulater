import { Button } from "../design-system/index.js";

const STEPS = [
  {
    title: "Welcome",
    body: "This is your ladder studio. The center is the canvas—each horizontal row is a rung of logic.",
    pos: "tl",
  },
  {
    title: "Tags & palette",
    body: "The left panel lists addresses as friendly tags. Use the I/O palette to drop contacts when a rung is selected.",
    pos: "tl",
  },
  {
    title: "Properties",
    body: "Select a rung strip or a symbol on the canvas. The right dock shows timers, counters, branches, and operands.",
    pos: "tl",
  },
  {
    title: "Simulate",
    body: "Press RUN to watch power flow animate on the rails. PAUSE freezes the view; STEP advances one scan tick.",
    pos: "tl",
  },
];

export function TutorialOverlay({ step, onNext, onDismiss }) {
  const s = STEPS[Math.min(step, STEPS.length - 1)];
  const last = step >= STEPS.length - 1;
  return (
    <div className="studio-tutorial studio-tutorial--backdrop" role="dialog" aria-label="Tutorial" onClick={onDismiss}>
      <div className={`studio-tutorial__card studio-tutorial__card--${s.pos}`.trim()} onClick={(e) => e.stopPropagation()}>
        <strong>{s.title}</strong>
        <p style={{ margin: "0.5rem 0 0", lineHeight: 1.5 }}>{s.body}</p>
        <div className="studio-tutorial__actions">
          <Button type="button" variant="ghost" onClick={onDismiss}>
            Dismiss
          </Button>
          <Button type="button" onClick={last ? onDismiss : onNext}>
            {last ? "Done" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}
