import {
  SvgContactNO,
  SvgContactNC,
  SvgCoilOut,
  SvgCoilSet,
  SvgCoilReset,
  SvgPowerRail,
  SvgHorizontalWire,
  ladderWireColor,
  SvgCompareContact,
  SvgWordDestBox,
  SvgCtuBlock,
} from "./iecSymbols.jsx";
import {
  RAIL_X,
  ROW_H,
  TOP_PAD,
  branchConducting,
  rungInputActive,
  contactConducts,
  ctuCuActive,
} from "./ladderDiagram.js";
import { isCompareContact } from "./compareEval.js";

const SLOT = 48;
const COIL_W = 40;
const LEFT_GAP = 14;
const MERGE_TO_COIL = 22;
const RIGHT_MARGIN = 52;

function layoutWidth(widthMin, branchEndX) {
  let w = Math.max(widthMin || 720, branchEndX + MERGE_TO_COIL + COIL_W + RIGHT_MARGIN);
  let rightRailX = w - 6;
  let coilX = rightRailX - COIL_W - 14;
  let mergeStubX = coilX - MERGE_TO_COIL;
  if (mergeStubX < branchEndX + 12) {
    w = branchEndX + 12 + MERGE_TO_COIL + COIL_W + RIGHT_MARGIN + 6;
    rightRailX = w - 6;
    coilX = rightRailX - COIL_W - 14;
    mergeStubX = coilX - MERGE_TO_COIL;
  }
  return { w, rightRailX, coilX, mergeStubX };
}

function cmpShortLabel(c) {
  const a = String(c.a ?? c.left ?? "?");
  const b = c.bConst != null ? String(c.bConst) : String(c.b ?? c.right ?? "?");
  const s = `${a},${b}`;
  return s.length > 14 ? `${s.slice(0, 12)}…` : s;
}

function selHit(selected, rungIndex, detail) {
  if (!selected || selected.rungIndex !== rungIndex) return false;
  return Object.entries(detail).every(([k, v]) => selected[k] === v);
}

function SvgHitRect({ x, y, width, height, active, onPick, label }) {
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      fill={active ? "rgba(56, 189, 248, 0.14)" : "rgba(255,255,255,0.02)"}
      stroke={active ? "var(--ladder-accent, #38bdf8)" : "rgba(148, 163, 184, 0.25)"}
      strokeWidth={active ? 2 : 1}
      rx={3}
      style={{ cursor: onPick ? "pointer" : "default" }}
      onClick={(e) => {
        e.stopPropagation();
        onPick?.(e);
      }}
      {...(label ? { "aria-label": label } : {})}
    />
  );
}

function renderCoil(coilType, address, cx, y, energized) {
  if (coilType === "set") return <SvgCoilSet cx={cx} cy={y} address={address} energized={energized} />;
  if (coilType === "reset") return <SvgCoilReset cx={cx} cy={y} address={address} energized={energized} />;
  return <SvgCoilOut cx={cx} cy={y} address={address} energized={energized} />;
}

function BranchSvg({
  contacts,
  state,
  y,
  x0,
  mergeStubX,
  interactive,
  rungIndex,
  branchIndex,
  contactKind,
  selected,
  onSelectElement,
}) {
  const els = [];
  let x = x0;
  let chain = true;
  els.push(<SvgHorizontalWire key="in" x1={RAIL_X + 4} x2={x} y={y} energized={true} />);
  (contacts || []).forEach((c, i) => {
    const conducts = chain && contactConducts(state, c);
    if (isCompareContact(c)) {
      els.push(
        <SvgCompareContact
          key={i}
          cx={x}
          cy={y}
          op={String(c.op).toUpperCase()}
          label={cmpShortLabel(c)}
          conducting={conducts}
        />,
      );
    } else if (c.nc) {
      els.push(<SvgContactNC key={i} cx={x} cy={y} address={c.address} conducting={conducts} />);
    } else {
      els.push(<SvgContactNO key={i} cx={x} cy={y} address={c.address} conducting={conducts} />);
    }
    if (!conducts) chain = false;
    x += SLOT;
  });
  const branchHot = branchConducting(state, contacts);
  els.push(
    <SvgHorizontalWire key="out" x1={x0 + (contacts?.length || 0) * SLOT} x2={mergeStubX} y={y} energized={branchHot} />,
  );

  if (interactive && onSelectElement) {
    x = x0;
    (contacts || []).forEach((c, i) => {
      const detail =
        contactKind === "cu"
          ? { kind: "cuContact", index: i }
          : contactKind === "r"
            ? { kind: "rContact", index: i }
            : { kind: "contact", branch: branchIndex, index: i };
      const active = selHit(selected, rungIndex, detail);
      els.push(
        <SvgHitRect
          key={`hit-${i}`}
          x={x - 2}
          y={y - 22}
          width={SLOT + 2}
          height={44}
          active={active}
          onPick={() => onSelectElement(detail)}
          label={isCompareContact(c) ? `Compare ${i + 1}` : `Contact ${c.address || i + 1}`}
        />,
      );
      x += SLOT;
    });
  }

  return els;
}

function RungSeriesParallelSvg({ rung, state, width, interactive, rungIndex, selected, onSelectElement }) {
  const branches = rung.branches?.length ? rung.branches : [{ contacts: rung.contacts || [] }];
  const n = branches.length;
  const height = TOP_PAD + Math.max(1, n) * ROW_H + 20;
  const coilType = rung.coilType || "out";
  const outEn = Boolean(state?.[rung.output]);
  const rungHot = rungInputActive(state, rung);

  const maxC = Math.max(1, ...branches.map((b) => b.contacts?.length || 0));
  const x0 = LEFT_GAP;
  const branchEndX = x0 + maxC * SLOT;
  const { w, rightRailX, coilX, mergeStubX } = layoutWidth(width, branchEndX);

  const ys = branches.map((_, bi) => TOP_PAD + bi * ROW_H + 8);
  const parts = [];
  branches.forEach((b, bi) => {
    parts.push(
      ...BranchSvg({
        contacts: b.contacts,
        state,
        y: ys[bi],
        x0,
        mergeStubX,
        interactive,
        rungIndex,
        branchIndex: bi,
        contactKind: "ladder",
        selected,
        onSelectElement,
      }),
    );
  });

  if (ys.length > 1) {
    parts.push(
      <line
        key="or-bus"
        className={`ladder-wire ${rungHot ? "ladder-wire--hot" : "ladder-wire--cold"}`.trim()}
        x1={mergeStubX}
        y1={ys[0]}
        x2={mergeStubX}
        y2={ys[ys.length - 1]}
        stroke={ladderWireColor(rungHot)}
        strokeWidth="2.5"
        strokeLinecap="round"
      />,
    );
  }

  const coilY = ys.length === 1 ? ys[0] : (ys[0] + ys[ys.length - 1]) / 2;
  parts.push(<SvgHorizontalWire key="to-coil" x1={mergeStubX} x2={coilX} y={coilY} energized={rungHot} />);
  parts.push(renderCoil(coilType, rung.output, coilX, coilY, outEn));
  parts.push(
    <SvgHorizontalWire
      key="to-rr"
      x1={coilX + COIL_W}
      x2={rightRailX}
      y={coilY}
      energized={outEn && coilType === "out"}
    />,
  );

  if (interactive && onSelectElement) {
    const coilActive = selHit(selected, rungIndex, { kind: "coil" });
    parts.push(
      <SvgHitRect
        key="hit-coil"
        x={coilX - 2}
        y={coilY - 18}
        width={COIL_W + 4}
        height={36}
        active={coilActive}
        onPick={() => onSelectElement({ kind: "coil" })}
        label="Output coil"
      />,
    );
  }

  return (
    <svg
      className="ladder-rung-svg"
      width="100%"
      height={height}
      viewBox={`0 0 ${w} ${height}`}
      preserveAspectRatio="xMinYMid meet"
      role="img"
      aria-label={`Rung ${rung.id}`}
    >
      <SvgPowerRail x={RAIL_X} y1={TOP_PAD - 8} y2={height - 8} />
      <SvgPowerRail x={rightRailX} y1={TOP_PAD - 8} y2={height - 8} />
      {parts}
    </svg>
  );
}

function RungCtuSvg({ rung, state, width, interactive, rungIndex, selected, onSelectElement }) {
  const cuB = rung.cuBranches?.length ? rung.cuBranches : [{ contacts: rung.cuContacts || [] }];
  const rB = rung.rBranches?.length ? rung.rBranches : [{ contacts: rung.rContacts || [] }];
  const cuContacts = cuB[0]?.contacts || [];
  const rContacts = rB[0]?.contacts || [];
  const maxC = Math.max(1, cuContacts.length, rContacts.length, 1);
  const x0 = LEFT_GAP;
  const contactEndX = x0 + maxC * SLOT;
  const blockW = 52;
  const blockLeft = contactEndX + 16;
  const blockOutX = blockLeft + blockW + 10;
  const { w, rightRailX, coilX } = layoutWidth(width, blockOutX + MERGE_TO_COIL + 8);
  const y0 = TOP_PAD + 8;
  const y1 = TOP_PAD + ROW_H + 8;
  const height = TOP_PAD + ROW_H * 2 + 24;
  const coilY = (y0 + y1) / 2;
  const doneHot = Boolean(state?.[rung.output]);
  const cuHot = ctuCuActive(state, rung);

  const parts = [];
  parts.push(
    ...BranchSvg({
      contacts: cuContacts,
      state,
      y: y0,
      x0,
      mergeStubX: blockLeft,
      interactive,
      rungIndex,
      branchIndex: 0,
      contactKind: "cu",
      selected,
      onSelectElement,
    }),
  );
  parts.push(
    ...BranchSvg({
      contacts: rContacts,
      state,
      y: y1,
      x0,
      mergeStubX: blockLeft,
      interactive,
      rungIndex,
      branchIndex: 0,
      contactKind: "r",
      selected,
      onSelectElement,
    }),
  );
  parts.push(
    <SvgCtuBlock
      key="ctu"
      x={blockLeft}
      yTop={y0}
      yBot={y1}
      counterId={rung.counterId || "C"}
      preset={rung.preset ?? "?"}
    />,
  );
  parts.push(
    <SvgHorizontalWire key="to-coil" x1={blockOutX} x2={coilX} y={coilY} energized={doneHot || cuHot} />,
  );
  parts.push(renderCoil("out", rung.output, coilX, coilY, doneHot));
  parts.push(<SvgHorizontalWire key="to-rr" x1={coilX + COIL_W} x2={rightRailX} y={coilY} energized={doneHot} />);

  if (interactive && onSelectElement) {
    parts.push(
      <SvgHitRect
        key="hit-coil"
        x={coilX - 2}
        y={coilY - 18}
        width={COIL_W + 4}
        height={36}
        active={selHit(selected, rungIndex, { kind: "coil" })}
        onPick={() => onSelectElement({ kind: "coil" })}
        label="Done output"
      />,
    );
    parts.push(
      <SvgHitRect
        key="hit-ctu-block"
        x={blockLeft - 2}
        y={y0 - 20}
        width={blockW + 4}
        height={y1 - y0 + 40}
        active={selHit(selected, rungIndex, { kind: "ctuBlock" })}
        onPick={() => onSelectElement({ kind: "ctuBlock" })}
        label="Counter block"
      />,
    );
  }

  return (
    <svg
      className="ladder-rung-svg ladder-rung-svg--ctu"
      width="100%"
      height={height}
      viewBox={`0 0 ${w} ${height}`}
      preserveAspectRatio="xMinYMid meet"
      role="img"
      aria-label={`CTU ${rung.id}`}
    >
      <SvgPowerRail x={RAIL_X} y1={TOP_PAD - 8} y2={height - 8} />
      <SvgPowerRail x={rightRailX} y1={TOP_PAD - 8} y2={height - 8} />
      <text x={x0} y={TOP_PAD + 4} fill="var(--ds-fg-muted)" fontSize="9" fontFamily="var(--ds-font-mono)">
        CU
      </text>
      <text x={x0} y={TOP_PAD + ROW_H + 4} fill="var(--ds-fg-muted)" fontSize="9" fontFamily="var(--ds-font-mono)">
        R
      </text>
      {parts}
    </svg>
  );
}

function RungMathMoveSvg({ rung, state, width, interactive, rungIndex, selected, onSelectElement }) {
  const coilType = rung.coilType || "move";
  const x0 = LEFT_GAP;
  const branchEndX = x0 + 280;
  const { w, rightRailX, coilX, mergeStubX } = layoutWidth(width, branchEndX);
  const y = TOP_PAD + 8;
  const height = TOP_PAD + ROW_H + 16;
  let caption = "";
  if (coilType === "move") {
    const src = rung.srcConst != null ? String(rung.srcConst) : String(rung.src ?? "0");
    caption = `MOVE  ${src}  →  ${rung.dest || "MW0"}`;
  } else {
    const op = String(rung.op || "ADD").toUpperCase();
    const rhs = rung.inBConst != null ? String(rung.inBConst) : String(rung.inB ?? "0");
    caption = `${op}  ${rung.inA ?? "MW0"}  ,  ${rhs}  →  ${rung.dest ?? "MW0"}`;
  }
  const destHot = false;
  const boxW = Math.max(mergeStubX - x0 - 8, 120);

  const hits = [];
  if (interactive && onSelectElement) {
    hits.push(
      <SvgHitRect
        key="hit-math"
        x={x0 - 2}
        y={y - 16}
        width={boxW + 4}
        height={32}
        active={selHit(selected, rungIndex, { kind: "mathExpr" })}
        onPick={() => onSelectElement({ kind: "mathExpr" })}
        label="Operation"
      />,
    );
    hits.push(
      <SvgHitRect
        key="hit-dest"
        x={coilX - 2}
        y={y - 18}
        width={60}
        height={36}
        active={selHit(selected, rungIndex, { kind: "wordDest" })}
        onPick={() => onSelectElement({ kind: "wordDest" })}
        label="Destination word"
      />,
    );
  }

  return (
    <svg
      className="ladder-rung-svg ladder-rung-svg--math"
      width="100%"
      height={height}
      viewBox={`0 0 ${w} ${height}`}
      preserveAspectRatio="xMinYMid meet"
      role="img"
      aria-label={`Rung ${rung.id}`}
    >
      <SvgPowerRail x={RAIL_X} y1={TOP_PAD - 8} y2={height - 8} />
      <SvgPowerRail x={rightRailX} y1={TOP_PAD - 8} y2={height - 8} />
      <SvgHorizontalWire x1={RAIL_X + 4} x2={x0} y={y} energized={true} />
      <rect
        x={x0}
        y={y - 14}
        width={boxW}
        height="28"
        rx="6"
        fill="rgba(148, 163, 184, 0.12)"
        stroke="var(--ladder-stroke-dim, #5c6575)"
        strokeWidth="1.5"
      />
      <text
        x={x0 + 10}
        y={y + 5}
        fill="var(--ds-fg-muted)"
        fontSize="11"
        fontFamily="var(--ds-font-mono)"
      >
        {caption.length > 48 ? `${caption.slice(0, 46)}…` : caption}
      </text>
      <SvgHorizontalWire x1={mergeStubX - 8} x2={coilX} y={y} energized={true} />
      <SvgWordDestBox cx={coilX} cy={y} address={rung.dest || "MW0"} highlight={destHot} />
      <SvgHorizontalWire x1={coilX + 56} x2={rightRailX} y={y} energized={false} />
      {hits}
    </svg>
  );
}

export function LadderRungSvg({
  rung,
  state,
  width = 720,
  interactive = false,
  rungIndex = 0,
  selected = null,
  onSelectElement,
}) {
  const coilType = rung.coilType || "out";
  const common = { interactive, rungIndex, selected, onSelectElement };
  if (coilType === "ctu") {
    return <RungCtuSvg rung={rung} state={state} width={width} {...common} />;
  }
  if (coilType === "math" || coilType === "move") {
    return <RungMathMoveSvg rung={rung} state={state} width={width} {...common} />;
  }
  return <RungSeriesParallelSvg rung={rung} state={state} width={width} {...common} />;
}
