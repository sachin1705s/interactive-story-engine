/**
 * Placeholder drawings for a story whose pictures have not been made yet: a
 * few pen strokes per scene, bone on the dark frame. Red is kept for evidence.
 * Every stroke is shaken a little from a seed taken from its own points, so a
 * drawing is the same on every visit and no line is ruled.
 */

type P = [number, number];

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function dice(seed: number) {
  let a = seed || 1;
  return () => {
    a ^= a << 13;
    a >>>= 0;
    a ^= a >>> 17;
    a ^= a << 5;
    a >>>= 0;
    return a / 4294967296;
  };
}

/** A hand-drawn line through the points: long runs bend, ends miss slightly. */
function line(points: P[], close: boolean, amt: number) {
  const r = dice(hash(points.join(";")));
  const out: P[] = [];
  const n = close ? points.length : points.length - 1;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 11));
    for (let s = 0; s < steps; s++) out.push([a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps]);
  }
  if (!close) out.push(points[points.length - 1]);
  const shaken = out.map(([x, y]) => [x + (r() - 0.5) * 2 * amt, y + (r() - 0.5) * 2 * amt] as P);
  return `M${shaken.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}${close ? "Z" : ""}`;
}

function S({ p, close, red, fill, w = 0.55, amt = 0.38, faint }: { p: P[]; close?: boolean; red?: boolean; fill?: string; w?: number; amt?: number; faint?: boolean }) {
  // Some strokes are gone over twice, as a pen does.
  const twice = hash(p.join(",")) % 3 === 0;
  const stroke = red ? "var(--sk-red)" : "var(--sk-ink)";
  return (
    <>
      <path d={line(p, !!close, amt)} fill={fill ?? "none"} stroke={stroke} strokeWidth={w} opacity={faint ? 0.45 : 0.9} />
      {twice && <path d={line(p.map(([x, y]) => [x + 0.3, y - 0.25] as P), !!close, amt * 1.3)} fill="none" stroke={stroke} strokeWidth={w * 0.6} opacity={0.4} />}
    </>
  );
}

/** A circle or oval, drawn round in one go and not quite closed. */
function O({ c, r, ry, red, fill, w, from = 0, to = 1 }: { c: P; r: number; ry?: number; red?: boolean; fill?: string; w?: number; from?: number; to?: number }) {
  const n = Math.max(10, Math.round(r * 3.4));
  const pts: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (from + ((to - from) * i) / n) * Math.PI * 2;
    pts.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * (ry ?? r)]);
  }
  return <S p={pts} red={red} fill={fill} w={w} amt={Math.min(0.3, r * 0.08)} />;
}

const box = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/** A person in a long robe, feet at (x, y). */
export function Figure({ x, y, h, lean = 0, red }: { x: number; y: number; h: number; lean?: number; red?: boolean }) {
  const top = y - h;
  const head = h * 0.1;
  return (
    <>
      <O c={[x + lean, top + head]} r={head} red={red} />
      <S red={red} p={[[x + lean - head * 1.1, top + head * 2.3], [x - h * 0.2, y], [x + h * 0.2, y], [x + lean + head * 1.1, top + head * 2.3]]} close />
      <S red={red} p={[[x + lean - head * 0.4, top + head * 4], [x + lean * 0.5 + head * 0.6, top + h * 0.55]]} faint />
    </>
  );
}

function Arch({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return <S p={[[x, y], [x, y - h * 0.6], [x + w * 0.18, y - h * 0.88], [x + w / 2, y - h], [x + w * 0.82, y - h * 0.88], [x + w, y - h * 0.6], [x + w, y]]} />;
}

function Waves({ x, y, w, rows = 3 }: { x: number; y: number; w: number; rows?: number }) {
  const r = dice(hash(`w${x},${y},${w}`));
  const out = [];
  for (let j = 0; j < rows; j++) {
    for (let cx = x + r() * 9; cx < x + w - 6; cx += 9 + r() * 13) {
      const len = 4 + r() * 5;
      const cy = y + j * 4.2 + r() * 1.6;
      out.push(<S key={`${j}:${cx}`} p={[[cx, cy], [cx + len / 2, cy - 0.9], [cx + len, cy]]} faint w={0.45} />);
    }
  }
  return <>{out}</>;
}

function Apple({ c, gone }: { c: P; gone?: boolean }) {
  if (gone) return <O c={c} r={3.2} from={0.05} to={0.8} w={0.35} />;
  return (
    <>
      <O c={c} r={3.3} ry={3} red fill="rgba(200,64,47,0.28)" />
      <S red p={[[c[0], c[1] - 2.8], [c[0] + 0.8, c[1] - 4.6]]} />
    </>
  );
}

function Chest({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <>
      <S p={box(x, y, w, h)} close />
      <S p={[[x, y + h * 0.32], [x + w, y + h * 0.32]]} />
      <S p={[[x + w * 0.2, y], [x + w * 0.2, y + h]]} faint />
      <S p={[[x + w * 0.8, y], [x + w * 0.8, y + h]]} faint />
      <S p={box(x + w / 2 - 1.6, y + h * 0.3, 3.2, 4)} close />
    </>
  );
}

function Lamp({ x, y }: { x: number; y: number }) {
  return (
    <>
      <S p={[[x, 0], [x, y]]} faint />
      <S p={[[x - 3, y], [x + 3, y], [x + 1.6, y + 5], [x - 1.6, y + 5]]} close />
    </>
  );
}

function Hall() {
  return (
    <>
      <Arch x={8} y={58} w={34} h={48} />
      <Arch x={52} y={58} w={40} h={54} />
      <Arch x={102} y={58} w={34} h={48} />
      <Lamp x={72} y={14} />
      <S p={[[0, 58], [160, 58]]} />
      <S p={[[100, 58], [100, 52], [140, 52], [140, 58]]} />
      <Figure x={121} y={52} h={20} />
      <Figure x={144} y={58} h={30} />
    </>
  );
}

const ART: Record<string, (layer: string | null) => React.ReactNode> = {
  "river-night": () => (
    <>
      <O c={[128, 15]} r={6} from={0.12} to={0.62} />
      <O c={[126, 14]} r={4.6} from={0.16} to={0.58} w={0.4} />
      <S p={[[0, 36], [18, 36], [18, 30], [22, 26], [26, 30], [26, 36], [40, 36], [40, 20], [42, 17], [44, 20], [44, 36], [70, 36]]} faint />
      <Waves x={60} y={40} w={100} rows={4} />
      <S p={[[0, 50], [40, 52], [84, 60], [110, 72]]} />
      <Figure x={30} y={62} h={19} />
      <Figure x={42} y={64} h={20} />
      <Figure x={57} y={66} h={25} />
    </>
  ),
  net: () => (
    <>
      <S p={[[0, 48], [50, 52], [78, 60], [96, 74]]} />
      <Waves x={78} y={38} w={82} rows={5} />
      <Figure x={52} y={60} h={24} lean={2} />
      <S p={[[57, 44], [78, 34], [104, 40], [118, 54]]} />
      <S p={[[82, 36], [88, 56]]} faint />
      <S p={[[96, 38], [98, 58]]} faint />
      <S p={[[108, 43], [106, 58]]} faint />
      <S p={[[80, 46], [114, 50]]} faint />
      <S p={[[84, 55], [112, 57]]} faint />
    </>
  ),
  "chest-closed": () => (
    <>
      <Waves x={0} y={14} w={160} rows={3} />
      <S p={[[0, 34], [60, 31], [160, 36]]} faint />
      <Chest x={58} y={30} w={44} h={26} />
      <O c={[44, 58]} r={9} ry={3} />
      <O c={[112, 60]} r={12} ry={3.4} />
      <O c={[80, 62]} r={14} ry={3} />
      <S p={[[58, 56], [56, 61]]} faint />
      <S p={[[102, 56], [105, 62]]} faint />
      <S p={[[70, 56], [70, 60]]} faint />
    </>
  ),
  hall: () => <Hall />,
  "chest-open": (layer) => (
    <>
      <Lamp x={132} y={10} />
      <S p={box(30, 18, 88, 44)} close />
      <S p={[[30, 18], [36, 6], [124, 6], [118, 18]]} />
      <S p={[[44, 18], [44, 62]]} faint />
      <S p={[[32, 30], [44, 30]]} faint />
      <S p={box(34, 36, 6, 7)} close />
      <S p={[[36, 43], [33, 49]]} />
      {layer === "basket" && (
        <>
          <S p={box(52, 23, 54, 34)} close />
          {[28, 33, 38, 43, 48, 53].map((y) => (
            <S key={y} p={[[53, y], [66, y + 0.6], [80, y - 0.5], [94, y + 0.5], [105, y]]} faint />
          ))}
          {[60, 70, 80, 90, 99].map((x) => (
            <S key={x} p={[[x, 24], [x + 0.5, 56]]} faint />
          ))}
          <S red w={0.8} p={[[53, 40], [58, 37], [63, 41], [68, 37], [73, 41], [78, 37], [83, 41], [88, 37], [93, 41], [98, 37], [104, 40]]} />
        </>
      )}
      {layer === "carpet" && (
        <>
          <S red p={[[52, 24], [106, 23], [105, 56], [64, 57], [52, 46]]} close />
          <S p={[[57, 28], [101, 27], [100, 52], [66, 53], [57, 44]]} close faint />
          {[70, 82, 94].map((x) => (
            <S key={x} p={[[x, 33], [x + 5, 40], [x, 47], [x - 5, 40]]} close />
          ))}
        </>
      )}
      {layer === "mantle" && (
        <>
          <S red p={[[56, 26], [102, 25], [103, 55], [55, 56]]} close />
          <S p={[[79, 26], [79.5, 55]]} />
          <S p={[[56, 40.5], [102, 40]]} />
          <S p={[[58, 53], [100, 52.4]]} faint />
        </>
      )}
      {layer === "her" && (
        <>
          <S red p={[[54, 30], [66, 26], [84, 29], [100, 27], [104, 40], [99, 53], [80, 55], [60, 53]]} close />
          <S p={[[62, 34], [70, 40], [66, 48]]} faint />
          <S p={[[78, 32], [88, 42], [82, 50]]} faint />
        </>
      )}
      {!layer && (
        <>
          <S p={[[56, 30], [74, 28], [100, 31], [102, 52], [58, 54]]} close faint />
          <S p={[[66, 36], [90, 44]]} faint />
        </>
      )}
    </>
  ),
  map: () => (
    <>
      <S p={[[66, 0], [78, 16], [86, 32], [94, 50], [112, 70], [126, 90]]} />
      <S p={[[76, 0], [88, 15], [96, 31], [103, 47], [122, 68], [138, 90]]} />
      <Waves x={84} y={54} w={24} rows={2} />
      <O c={[45, 27]} r={19} ry={17} />
      <O c={[45, 27]} r={15.5} ry={13.6} w={0.4} />
      <S p={[[45, 8], [45, 13]]} />
      <S p={[[45, 41], [45, 46]]} />
      <S p={[[24, 27], [29, 27]]} />
      <S p={[[61, 27], [66, 27]]} />
      <S p={[[80, 31], [102, 34]]} w={0.9} />
      {[82, 86, 90, 94, 98].map((x) => (
        <S key={x} p={[[x, 30], [x + 1.5, 35]]} faint />
      ))}
      <S p={[[66, 27], [80, 31]]} faint />
      <S p={[[45, 46], [43, 60]]} faint />
      <S p={[[43, 56], [69, 58], [98, 52]]} faint />
      <S p={[[27, 30], [16, 40]]} faint />
      <S p={[[102, 34], [126, 24]]} faint />
      <S p={[[140, 62], [140, 74]]} />
      <S p={[[137, 66], [140, 61], [143, 66]]} />
    </>
  ),
  stairs: () => (
    <>
      <S p={[[0, 28], [36, 28], [36, 34], [50, 34], [50, 40], [64, 40], [64, 46], [78, 46], [78, 52], [92, 52]]} />
      <Waves x={84} y={40} w={76} rows={5} />
      <S p={[[100, 52], [108, 58], [140, 58], [150, 50], [100, 52]]} />
      <S p={[[124, 52], [124, 26]]} />
      <S p={[[124, 28], [112, 44], [124, 48]]} faint />
      <S p={[[22, 28], [22, 6]]} />
      <S p={[[22, 8], [34, 14], [30, 26]]} faint />
      <S p={[[22, 12], [12, 20], [16, 27]]} faint />
    </>
  ),
  bridge: () => (
    <>
      <Waves x={0} y={12} w={160} rows={3} />
      <S p={[[0, 36], [160, 31]]} w={0.9} />
      <S p={[[0, 39], [160, 34]]} />
      {[10, 40, 70, 100, 130].map((x, i) => (
        <S key={x} p={[[x, 40 - i * 1.1], [x + 4, 48 - i * 1.1], [x + 20, 48 - i * 1.1], [x + 25, 39 - i * 1.1]]} />
      ))}
      {[4, 34, 64, 94, 124, 154].map((x, i) => (
        <S key={x} p={[[x, 37 - i], [x, 27 - i]]} />
      ))}
      <S p={[[4, 29], [154, 24]]} faint />
      <Waves x={0} y={52} w={160} rows={3} />
    </>
  ),
  cloth: () => (
    <>
      <S p={[[0, 12], [14, 18], [28, 12], [42, 18], [56, 12], [70, 18], [84, 12], [98, 18], [112, 12], [126, 18], [140, 12], [160, 18]]} />
      <S p={[[0, 8], [160, 8]]} />
      {[0, 1, 2, 3, 4].map((i) => (
        <S key={i} p={box(10 + (i % 2) * 2, 26 + i * 6, 40, 5.4)} close />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <O key={i} c={[52 + (i % 2) * 2, 28.7 + i * 6]} r={2.4} />
      ))}
      <S p={[[70, 18], [70, 52], [84, 54], [88, 18]]} faint />
      <S p={[[74, 20], [75, 50]]} faint />
      <S p={[[80, 20], [81, 51]]} faint />
      <S p={[[104, 56], [150, 56]]} />
      <S p={[[127, 56], [127, 30]]} />
      <S p={[[114, 32], [140, 30]]} />
      <S p={[[114, 32], [110, 42], [118, 42], [114, 32]]} faint />
      <S p={[[140, 30], [136, 40], [144, 40], [140, 30]]} faint />
      <O c={[114, 44]} r={3.6} ry={2.2} red fill="rgba(200,64,47,0.28)" />
      <S red p={[[111, 44], [117, 43.4]]} />
    </>
  ),
  fruit: () => (
    <>
      <S p={[[10, 14], [150, 10], [156, 22], [4, 26]]} close />
      <S p={[[40, 12], [38, 25]]} faint />
      <S p={[[80, 11], [80, 24]]} faint />
      <S p={[[120, 10.5], [122, 23]]} faint />
      <S p={[[14, 26], [14, 60]]} />
      <S p={[[146, 23], [146, 60]]} />
      <S p={[[8, 54], [152, 52]]} w={0.9} />
      {[[40, 50], [47, 50], [54, 50], [61, 50], [43.5, 44], [50.5, 44], [57.5, 44], [47, 38], [54, 38], [50.5, 32]].map(([x, y]) => (
        <O key={`${x},${y}`} c={[x, y]} r={3.3} />
      ))}
      <O c={[92, 46]} r={10} ry={6.4} />
      <S p={[[84, 44], [100, 48]]} faint />
      <O c={[120, 47]} r={7} ry={5} />
      <O c={[132, 48]} r={5} ry={4} />
    </>
  ),
  door: () => (
    <>
      <S p={[[40, 4], [40, 60]]} />
      <S p={[[124, 2], [124, 60]]} />
      <S p={[[40, 6], [124, 4]]} faint />
      <S p={[[66, 60], [66, 20], [72, 14], [92, 14], [98, 20], [98, 60]]} fill="rgba(0,0,0,0.5)" />
      <S p={[[98, 20], [108, 24], [108, 62], [98, 60]]} />
      <S p={[[72, 34], [92, 34]]} />
      <Apple c={[78, 30.6]} />
      <Apple c={[86, 30.8]} />
      <S p={[[58, 60], [108, 60], [110, 65], [56, 65]]} close />
      <O c={[18, 52]} r={9} ry={3} />
      <S p={[[9, 52], [9, 60]]} />
      <S p={[[27, 52], [27, 60]]} />
      <S p={[[10, 40], [26, 40]]} />
      <S p={[[11, 52], [11, 38]]} faint />
      <S p={[[25, 52], [25, 38]]} faint />
      <S p={[[18, 40], [18, 47]]} faint />
      <S p={[[0, 62], [56, 62]]} faint />
      <S p={[[110, 62], [160, 60]]} faint />
    </>
  ),
  court: () => (
    <>
      {[6, 44, 82, 120].map((x) => (
        <Arch key={x} x={x} y={42} w={32} h={34} />
      ))}
      <S p={[[0, 42], [160, 42]]} />
      <S p={[[0, 6], [160, 6]]} faint />
      <O c={[80, 58]} r={22} ry={5} />
      <O c={[80, 57]} r={16} ry={3.4} w={0.4} />
      <S p={[[80, 56], [80, 46]]} />
      <S p={[[80, 46], [75, 50]]} faint />
      <S p={[[80, 46], [85, 50]]} faint />
      <S p={[[136, 62], [134, 54], [146, 54], [144, 62]]} close />
      <S p={[[140, 54], [137, 46]]} />
      <S p={[[140, 54], [143, 45]]} />
      <S p={[[140, 54], [140, 44]]} />
    </>
  ),
  gallows: () => (
    <>
      <Arch x={84} y={60} w={60} h={56} />
      <S p={[[70, 60], [70, 4]]} faint />
      <S p={[[156, 60], [156, 4]]} faint />
      <S p={[[36, 60], [36, 12]]} w={0.9} />
      <S p={[[36, 13], [62, 12]]} w={0.9} />
      <S p={[[36, 22], [45, 13]]} />
      <S p={[[58, 12], [58, 24]]} />
      <O c={[58, 27.5]} r={2.6} ry={3.4} />
      <S p={[[22, 60], [70, 60], [70, 64], [22, 64]]} close />
      {[4, 13, 21, 78, 88, 97, 107, 116, 126, 135, 145, 154].map((x, i) => (
        <O key={x} c={[x, 66 - (i % 3)]} r={3.4} from={0.5} to={1} />
      ))}
    </>
  ),
  "two-men": () => (
    <>
      <S p={[[0, 62], [160, 60]]} faint />
      <Figure x={66} y={62} h={44} />
      <Figure x={98} y={62} h={36} lean={-5} />
      <S p={[[108, 62], [104, 38]]} />
      <S p={[[26, 62], [26, 8]]} />
      <S p={[[24, 12], [26, 5], [28, 12]]} />
      <S p={[[138, 62], [138, 10]]} />
      <S p={[[136, 14], [138, 7], [140, 14]]} />
    </>
  ),
  sickbed: () => (
    <>
      <S p={box(112, 8, 22, 22)} close />
      <S p={[[123, 8], [123, 30]]} faint />
      <S p={[[112, 19], [134, 19]]} faint />
      <S p={[[24, 52], [24, 40], [108, 40], [108, 52]]} />
      <S p={[[20, 52], [112, 52]]} w={0.9} />
      <S p={[[24, 56], [24, 52]]} />
      <S p={[[108, 56], [108, 52]]} />
      <O c={[36, 36]} r={4} />
      <S p={[[42, 38], [60, 33], [84, 36], [104, 40]]} />
      <S p={[[28, 40], [46, 40], [44, 35]]} faint />
      <S p={[[118, 44], [146, 44]]} />
      <Figure x={132} y={62} h={22} lean={-3} />
    </>
  ),
  basra: () => (
    <>
      <S p={[[0, 40], [60, 38], [160, 42]]} faint />
      <S p={[[40, 68], [56, 54], [76, 46], [96, 40]]} />
      <S p={[[62, 68], [72, 55], [88, 47], [102, 41]]} />
      {[[20, 40, 22], [34, 39, 16], [142, 42, 24]].map(([x, y, h]) => (
        <g key={x}>
          <S p={[[x, y], [x + 1, y - h]]} />
          <S p={[[x + 1, y - h], [x - 7, y - h + 4]]} />
          <S p={[[x + 1, y - h], [x + 9, y - h + 4]]} />
          <S p={[[x + 1, y - h], [x - 5, y - h - 4]]} />
          <S p={[[x + 1, y - h], [x + 7, y - h - 4]]} />
        </g>
      ))}
      <S p={[[96, 40], [96, 30], [132, 30], [132, 41]]} />
      {[104, 114, 124].map((x) => (
        <O key={x} c={[x, 24]} r={5} />
      ))}
      <Apple c={[104, 24]} />
      <Apple c={[114, 23]} />
      <Apple c={[124, 24.6]} />
      <Figure x={58} y={62} h={13} />
    </>
  ),
  apples: () => (
    <>
      <S p={[[30, 44], [130, 42]]} w={0.9} />
      <S p={[[36, 44], [34, 52]]} />
      <S p={[[124, 42.4], [127, 50]]} />
      <g transform="translate(-32 -4) scale(2.2)">
        <Apple c={[42, 18]} />
        <Apple c={[52, 18.4]} />
        <Apple c={[63, 18]} gone />
      </g>
    </>
  ),
  plates: () => (
    <>
      <Lamp x={80} y={8} />
      <S p={[[0, 22], [160, 20]]} faint />
      {[32, 80, 128].map((x) => (
        <g key={x}>
          <O c={[x, 38]} r={17} ry={5.4} />
          <O c={[x, 37.4]} r={12.6} ry={3.6} w={0.4} />
        </g>
      ))}
    </>
  ),
};

export default function Sketch({ art, layer = null }: { art: string; layer?: string | null }) {
  const draw = ART[art] ?? ART.hall;
  return (
    <svg className="sketch" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {draw(layer)}
    </svg>
  );
}

/** One standing figure on its own, for the people of a place. */
export function Standing({ child, door }: { child?: boolean; door?: boolean }) {
  return (
    <svg viewBox="0 0 24 44" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {door ? (
        <>
          <S p={[[4, 42], [4, 8], [12, 3], [20, 8], [20, 42]]} fill="rgba(0,0,0,0.45)" w={0.9} amt={0.3} />
          <S p={[[12, 4], [12, 42]]} faint w={0.7} />
          <O c={[15, 25]} r={0.9} w={0.8} />
        </>
      ) : (
        <g strokeWidth={0.9}>
          <Figure x={12} y={42} h={child ? 24 : 38} />
        </g>
      )}
    </svg>
  );
}
