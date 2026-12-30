const START = -120;
const SWEEP = 240;
const CENTER = 100;

export type Zone = { from: number; to: number; paint: "oxide" | "brass" | "teal" };

export const QUALITY_ZONES: Zone[] = [
  { from: 0, to: 50, paint: "oxide" },
  { from: 50, to: 80, paint: "brass" },
  { from: 80, to: 100, paint: "teal" },
];

/** Load is best in the middle: too little starves the model, too much drowns it. */
export const LOAD_ZONES: Zone[] = [
  { from: 0, to: 20, paint: "brass" },
  { from: 20, to: 70, paint: "teal" },
  { from: 70, to: 88, paint: "brass" },
  { from: 88, to: 100, paint: "oxide" },
];

const LOAD_SCALE: [tokens: number, position: number][] = [
  [0, 0],
  [40, 20],
  [1_500, 70],
  [4_000, 88],
  [8_000, 100],
];

/** Places a token count on the load dial, whose scale is not even. */
export function loadPosition(tokens: number): number {
  for (let index = 1; index < LOAD_SCALE.length; index += 1) {
    const [high, highAt] = LOAD_SCALE[index] as [number, number];
    const [low, lowAt] = LOAD_SCALE[index - 1] as [number, number];
    if (tokens <= high) return lowAt + ((tokens - low) / (high - low)) * (highAt - lowAt);
  }
  return 100;
}

function at(position: number, radius: number): [number, number] {
  const a = ((START + (position / 100) * SWEEP - 90) * Math.PI) / 180;
  return [
    Number((CENTER + Math.cos(a) * radius).toFixed(2)),
    Number((CENTER + Math.sin(a) * radius).toFixed(2)),
  ];
}

function arc(from: number, to: number, radius: number): string {
  const [x0, y0] = at(from, radius);
  const [x1, y1] = at(to, radius);
  const large = ((to - from) / 100) * SWEEP > 180 ? 1 : 0;
  return `M${x0} ${y0}A${radius} ${radius} 0 ${large} 1 ${x1} ${y1}`;
}

export function Dial({
  position,
  value,
  label,
  zones = QUALITY_ZONES,
}: {
  position: number;
  value: string;
  label: string;
  zones?: Zone[];
}) {
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={label} className="dial">
      <circle cx="100" cy="100" r="97" fill="var(--steel)" stroke="var(--ink)" strokeWidth="2" />
      <circle cx="100" cy="100" r="86" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="2" />
      {zones.map((zone) => (
        <path
          key={zone.from}
          d={arc(zone.from + (zone.from ? 1 : 0), zone.to - (zone.to < 100 ? 1 : 0), 73)}
          fill="none"
          stroke={`var(--${zone.paint})`}
          strokeWidth="11"
        />
      ))}
      <g className="dial-needle" style={{ transform: `rotate(${START + (position / 100) * SWEEP}deg)` }}>
        <path d="M95.5 112 98.4 38h3.2L104.5 112Z" fill="var(--ink)" />
      </g>
      <circle cx="100" cy="100" r="9" fill="var(--ink)" />
      <text x="100" y="160" textAnchor="middle" className="dial-value">
        {value}
      </text>
    </svg>
  );
}
