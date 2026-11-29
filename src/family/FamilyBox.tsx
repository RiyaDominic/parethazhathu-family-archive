import { Fragment, memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Heart } from "lucide-react";
import { Link } from "react-router-dom";
import { Avatar } from "./Avatar";

export type Member = {
  id: string;
  name: string;
  alt: string;
  years: string;
  /** e.g. "Son · Husband" */
  role: string;
  photoId?: string | null;
  deceased: boolean;
  facts: [string, string][];
};
export type BoxData = {
  members: Member[];
  horizontal: boolean;
  muted: boolean;
  color: string;
  selectedId: string;
  ml: boolean;
  married: string;
  profile: string;
  memory: string;
  onPick: (id: string) => void;
};

export const TILE = 200,
  BOND = 52,
  PAD = 8,
  BOX_HEIGHT = 92;
export const boxWidth = (n: number) => n * TILE + (n - 1) * BOND + PAD * 2;

type Shown = { member: Member; rect: DOMRect };

function HoverCard({
  shown,
  data,
  keep,
  leave,
}: {
  shown: Shown;
  data: BoxData;
  keep: () => void;
  leave: () => void;
}) {
  const WIDTH = 320,
    margin = 10,
    { member: m, rect } = shown,
    ref = useRef<HTMLDivElement>(null),
    [height, setHeight] = useState(260);
  useEffect(() => {
    if (ref.current) setHeight(ref.current.offsetHeight);
  }, [m]);
  const left = Math.min(
    Math.max(margin, rect.left + rect.width / 2 - WIDTH / 2),
    window.innerWidth - WIDTH - margin,
  );
  const below = rect.bottom + 8,
    top =
      below + height > window.innerHeight - margin
        ? Math.max(margin, rect.top - height - 8)
        : below;
  return createPortal(
    <div
      ref={ref}
      className="hover-card"
      role="tooltip"
      style={{ left, top, width: WIDTH }}
      onMouseEnter={keep}
      onMouseLeave={leave}
    >
      <div className="hover-head">
        <Avatar
          photoId={m.photoId}
          name={m.name}
          size={84}
          className="hover-photo"
        />
        <div>
          {m.deceased && <span className="hover-chip">{data.memory}</span>}
          <strong>{m.name}</strong>
          {m.alt && <span className="hover-alt">{m.alt}</span>}
          {m.role && <span className="hover-role">{m.role}</span>}
        </div>
      </div>
      {m.facts.length > 0 && (
        <dl>
          {m.facts.map(([k, v]) => (
            <Fragment key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </Fragment>
          ))}
        </dl>
      )}
      <Link to={"/members/" + m.id} className="hover-link">
        {data.profile}
      </Link>
    </div>,
    document.body,
  );
}

export const FamilyBox = memo(
  ({ data, selected }: NodeProps<Node<BoxData>>) => {
    const [shown, setShown] = useState<Shown | null>(null),
      timer = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    const open = (member: Member, el: HTMLElement, delay: number) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(
        () => setShown({ member, rect: el.getBoundingClientRect() }),
        delay,
      );
    };
    const close = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setShown(null), 160);
    };
    const keep = () => window.clearTimeout(timer.current);
    return (
      <div
        className={
          "family-box" +
          (data.members.length > 1 ? " couple" : "") +
          (data.muted ? " tree-dim" : "") +
          (selected ? " tree-selected" : "")
        }
        style={{ borderTopColor: data.color }}
      >
        <Handle
          type="target"
          position={data.horizontal ? Position.Left : Position.Top}
          isConnectable={false}
        />
        {data.members.map((m, i) => (
          <Fragment key={m.id}>
            {i > 0 && (
              <span className="box-bond" aria-label={data.married}>
                <Heart size={15} fill="currentColor" />
                <small>{data.married}</small>
              </span>
            )}
            <button
              type="button"
              className={
                "box-member" + (m.id === data.selectedId ? " is-selected" : "")
              }
              onMouseEnter={(e) => open(m, e.currentTarget, 180)}
              onMouseLeave={close}
              onFocus={(e) => open(m, e.currentTarget, 0)}
              onBlur={close}
              onClick={(e) => {
                data.onPick(m.id);
                open(m, e.currentTarget, 0);
              }}
            >
              <Avatar photoId={m.photoId} name={m.name} size={48} />
              <span className="box-text">
                <b>{m.name}</b>
                {m.role && <em>{m.role}</em>}
                {m.years && <small>{m.years}</small>}
              </span>
            </button>
          </Fragment>
        ))}
        <Handle
          type="source"
          position={data.horizontal ? Position.Right : Position.Bottom}
          isConnectable={false}
        />
        {shown && (
          <HoverCard shown={shown} data={data} keep={keep} leave={close} />
        )}
      </div>
    );
  },
);
