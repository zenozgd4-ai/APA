const START = -120;
const SWEEP = 240;
const CENTER = 100;

function at(angle: number, radius: number): [number, number] {
  const a = ((angle - 90) * Math.PI) / 180;
  return [
    Number((CENTER + Math.cos(a) * radius).toFixed(2)),
    Number((CENTER + Math.sin(a) * radius).toFixed(2)),
  ];
}

function arc(from: number, to: number, radius: number): string {
  const start = START + (from / 100) * SWEEP;
  const end = START + (to / 100) * SWEEP;
  const [x0, y0] = at(start, radius);
  const [x1, y1] = at(end, radius);
  return `M${x0} ${y0}A${radius} ${radius} 0 ${end - start > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

const ZONES = [
  { from: 0, to: 49, paint: "var(--oxide)" },
  { from: 51, to: 79, paint: "var(--brass)" },
  { from: 81, to: 100, paint: "var(--teal)" },
];

export function ScoreDial({ score, label }: { score: number; label: string }) {
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={`${label}: ${score} / 100`} className="dial">
      <circle cx="100" cy="100" r="97" fill="var(--steel)" stroke="var(--ink)" strokeWidth="1.8" />
      <circle cx="100" cy="100" r="86" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.8" />
      {ZONES.map((zone) => (
        <path
          key={zone.from}
          d={arc(zone.from, zone.to, 74)}
          fill="none"
          stroke={zone.paint}
          strokeWidth="9"
        />
      ))}
      {Array.from({ length: 11 }, (_, index) => {
        const angle = START + (index / 10) * SWEEP;
        const [x0, y0] = at(angle, index % 5 === 0 ? 56 : 61);
        const [x1, y1] = at(angle, 67);
        return (
          <line key={index} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--ink)" strokeWidth="1.8" />
        );
      })}
      <g className="dial-needle" style={{ transform: `rotate(${START + (score / 100) * SWEEP}deg)` }}>
        <path d="M96 112 98.6 36h2.8L104 112Z" fill="var(--ink)" />
      </g>
      <circle cx="100" cy="100" r="9" fill="var(--ink)" />
      <text x="100" y="158" textAnchor="middle" className="dial-value">
        {score}
      </text>
    </svg>
  );
}
