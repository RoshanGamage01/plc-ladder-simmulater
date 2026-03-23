/**
 * IEC 61131-3 style ladder symbols (LD) as SVG fragments for use inside <svg>.
 * Colors follow energized = conductor / active path.
 */

const STROKE = "var(--ladder-stroke, #e8ecf4)";
const STROKE_DIM = "var(--ladder-stroke-dim, #5c6575)";
const ACCENT = "var(--ladder-accent, #38bdf8)";
const WARN = "var(--ladder-warn, #eab308)";

export function ladderWireColor(energized) {
  return energized ? "var(--ladder-energized, #00e676)" : "var(--ladder-wire-off, #5c6575)";
}

/** Normally open: --| |-- */
export function SvgContactNO({ cx, cy, address, conducting }) {
  const col = conducting ? ACCENT : STROKE;
  return (
    <g transform={`translate(${cx},${cy})`}>
      <line x1="0" y1="0" x2="10" y2="0" stroke={col} strokeWidth="2" />
      <line x1="10" y1="-12" x2="10" y2="12" stroke={col} strokeWidth="2.5" strokeLinecap="square" />
      <line x1="22" y1="-12" x2="22" y2="12" stroke={col} strokeWidth="2.5" strokeLinecap="square" />
      <line x1="22" y1="0" x2="32" y2="0" stroke={col} strokeWidth="2" />
      <text x="16" y="22" textAnchor="middle" fill="var(--ds-fg-muted)" fontSize="10" fontFamily="var(--ds-font-mono)">
        {address}
      </text>
    </g>
  );
}

/** Normally closed: --|/|-- */
export function SvgContactNC({ cx, cy, address, conducting }) {
  const col = conducting ? ACCENT : WARN;
  return (
    <g transform={`translate(${cx},${cy})`}>
      <line x1="0" y1="0" x2="10" y2="0" stroke={col} strokeWidth="2" />
      <line x1="10" y1="-12" x2="10" y2="12" stroke={col} strokeWidth="2.5" strokeLinecap="square" />
      <line x1="22" y1="-12" x2="22" y2="12" stroke={col} strokeWidth="2.5" strokeLinecap="square" />
      <line x1="12" y1="-10" x2="22" y2="10" stroke={col} strokeWidth="2" />
      <line x1="22" y1="0" x2="32" y2="0" stroke={col} strokeWidth="2" />
      <text x="16" y="22" textAnchor="middle" fill="var(--ds-fg-muted)" fontSize="10" fontFamily="var(--ds-font-mono)">
        {address}
      </text>
    </g>
  );
}

function SvgCoilParen({ cx, cy, label, energized, fillLabel }) {
  const col = energized ? ACCENT : STROKE;
  return (
    <g transform={`translate(${cx},${cy})`}>
      <line x1="0" y1="0" x2="8" y2="0" stroke={col} strokeWidth="2" />
      <path
        d="M 8 -14 A 10 14 0 0 0 8 14"
        fill="none"
        stroke={col}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M 28 -14 A 10 14 0 0 1 28 14"
        fill="none"
        stroke={col}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <line x1="28" y1="0" x2="36" y2="0" stroke={col} strokeWidth="2" />
      <text x="18" y="5" textAnchor="middle" fill={fillLabel || "var(--ds-fg-muted)"} fontSize="11" fontWeight="600" fontFamily="var(--ds-font-mono)">
        {label}
      </text>
    </g>
  );
}

export function SvgCoilOut({ cx, cy, address, energized }) {
  return <SvgCoilParen cx={cx} cy={cy} label={address} energized={energized} />;
}

export function SvgCoilSet({ cx, cy, address, energized }) {
  return <SvgCoilParen cx={cx} cy={cy} label={`S ${address}`} energized={energized} fillLabel="#c4b5fd" />;
}

export function SvgCoilReset({ cx, cy, address, energized }) {
  return <SvgCoilParen cx={cx} cy={cy} label={`R ${address}`} energized={energized} fillLabel="#fcd34d" />;
}

export function SvgPowerRail({ x, y1, y2, side }) {
  const col = "var(--ladder-rail, var(--ladder-stroke, #e8ecf4))";
  return (
    <line
      className="ladder-rail"
      x1={x}
      y1={y1}
      x2={x}
      y2={y2}
      stroke={col}
      strokeWidth="5"
      strokeLinecap="square"
    />
  );
}

export function SvgHorizontalWire({ x1, x2, y, energized }) {
  return (
    <line
      className={`ladder-wire ${energized ? "ladder-wire--hot" : "ladder-wire--cold"}`.trim()}
      x1={x1}
      y1={y}
      x2={x2}
      y2={y}
      stroke={ladderWireColor(energized)}
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  );
}

/** Compare contact: --| OP |-- with operands as subtitle */
export function SvgCompareContact({ cx, cy, op, label, conducting }) {
  const col = conducting ? ACCENT : STROKE;
  const w = 36;
  return (
    <g transform={`translate(${cx},${cy})`}>
      <line x1="0" y1="0" x2="6" y2="0" stroke={col} strokeWidth="2" />
      <rect x="6" y="-14" width={w} height="28" rx="3" fill="none" stroke={col} strokeWidth="2" />
      <line x1={6 + w} y1="0" x2={6 + w + 6} y2="0" stroke={col} strokeWidth="2" />
      <text x={6 + w / 2} y="4" textAnchor="middle" fill={conducting ? ACCENT : "var(--ds-fg-muted)"} fontSize="11" fontWeight="700" fontFamily="var(--ds-font-mono)">
        {op}
      </text>
      {label ? (
        <text x={6 + w / 2} y="20" textAnchor="middle" fill="var(--ds-fg-muted)" fontSize="8" fontFamily="var(--ds-font-mono)">
          {label}
        </text>
      ) : null}
    </g>
  );
}

/** Word / function destination on right rail (math, move) */
export function SvgWordDestBox({ cx, cy, address, highlight }) {
  const col = highlight ? ACCENT : STROKE_DIM;
  const w = 44;
  return (
    <g transform={`translate(${cx},${cy})`}>
      <line x1="0" y1="0" x2="6" y2="0" stroke={col} strokeWidth="2" />
      <rect x="6" y="-14" width={w} height="28" rx="4" fill="rgba(56, 189, 248, 0.08)" stroke={col} strokeWidth="2" />
      <line x1={6 + w} y1="0" x2={6 + w + 6} y2="0" stroke={col} strokeWidth="2" />
      <text x={6 + w / 2} y="5" textAnchor="middle" fill="var(--ds-fg-muted)" fontSize="10" fontWeight="600" fontFamily="var(--ds-font-mono)">
        {address}
      </text>
    </g>
  );
}

export function SvgCtuBlock({ x, yTop, yBot, counterId, preset }) {
  const col = STROKE_DIM;
  const w = 52;
  const h = yBot - yTop + 8;
  const y = yTop - 4;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="4" fill="var(--ds-bg-muted)" stroke={col} strokeWidth="2" />
      <text x={x + w / 2} y={y + 16} textAnchor="middle" fill="var(--ds-fg-muted)" fontSize="9" fontWeight="700" fontFamily="var(--ds-font-mono)">
        CTU
      </text>
      <text x={x + w / 2} y={y + 28} textAnchor="middle" fill="var(--ds-fg-muted)" fontSize="8" fontFamily="var(--ds-font-mono)">
        {counterId}
      </text>
      <text x={x + w / 2} y={y + h - 6} textAnchor="middle" fill="var(--ds-fg-muted)" fontSize="8" fontFamily="var(--ds-font-mono)">
        PV {preset}
      </text>
    </g>
  );
}
