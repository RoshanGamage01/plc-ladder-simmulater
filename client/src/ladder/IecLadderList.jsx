import { LadderRungSvg } from "./LadderRungSvg.jsx";
import "./ladder-iec.css";

export function IecLadderList({ program, state }) {
  if (!program?.rungs?.length) {
    return <p className="ladder-empty">No rungs loaded.</p>;
  }

  return (
    <div className="ladder-iec-list">
      {program.rungs.map((rung, idx) => (
        <div key={`${rung.id}-${idx}`} className="ladder-iec-rung">
          <div className="ladder-iec-rung__head">
            <span className="ladder-iec-rung__id">{rung.id}</span>
            {rung.comment && <span className="ladder-iec-rung__comment">{rung.comment}</span>}
          </div>
          <LadderRungSvg rung={rung} state={state} />
        </div>
      ))}
    </div>
  );
}
