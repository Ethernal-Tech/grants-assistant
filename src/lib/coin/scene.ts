// Moves the pieces of the coin, and draws them on a canvas. All places are in pixels of the canvas.
import { pieceFragment, pieceVertex } from "./shaders";
import { coinOf, metal, type Coin, type Piece } from "./shape";

export interface Spot {
  x: number;
  y: number;
  r: number;
}
export interface Pile extends Spot {
  /** From one piece to the next. */
  step: number;
  /** A roll that lies, instead of a pile. */
  lies: boolean;
}

/** What to show now. The pieces move there by themselves. */
export interface View {
  coin: Spot;
  /** Turns in a second. 0 only sways. */
  spin: number;
  /** The number of each grant that was found. The others fall. Null: the coin is whole. */
  found: ReadonlyMap<string, number> | null;
  /** Where the first ones that were found go. The rest hangs in the air. */
  rows: Spot[];
  piles: Pile[];
  /** From 0 for the coin to 1 for the piles. */
  poured: number;
  /** The part of the coin that is there already. The rest is only a shadow. */
  filled: number;
}

const AWAY = 3.2;
/** Numbers for each piece: place, size, turn, look and thickness. */
const SIZE = 13;

/** Always the same for the same piece. */
const chance = (i: number, k: number) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (value: number) => {
  const share = Math.min(1, Math.max(0, value));
  return share * share * (3 - 2 * share);
};
type Turn = [x: number, y: number, z: number, w: number];
const about = (x: number, y: number, z: number, angle: number): Turn => {
  const s = Math.sin(angle / 2);
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
};
const after = (a: Turn, b: Turn): Turn => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** Part of the way from one turn to another, the shorter way. */
const towards = (a: Turn, b: Turn, share: number): Turn => {
  const way = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const t = a.map((value, i) => value + (way * b[i]! - value) * share) as Turn;
  const length = Math.hypot(...t) || 1;
  return [t[0] / length, t[1] / length, t[2] / length, t[3] / length];
};

/** A small coin with a rim, as triangles: a place and a direction for each corner. */
function smallCoin(corners: number): Float32Array {
  const outline = [
    [0, 0.8], [0.74, 0.8], [0.8, 1], [0.93, 1], [1, 0.86],
    [1, -0.86], [0.93, -1], [0.8, -1], [0.74, -0.8], [0, -0.8],
  ].map(([r, z]) => [r!, z! * 0.4] as const);
  const data: number[] = [];
  outline.slice(1).forEach((b, i) => {
    const a = outline[i]!;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [out, up] = [(a[1] - b[1]) / length, (b[0] - a[0]) / length];
    for (let k = 0; k < corners; k++) {
      for (const [[r, z], step] of [[a, 0], [a, 1], [b, 1], [a, 0], [b, 1], [b, 0]] as const) {
        const angle = ((k + step) / corners) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        data.push(r * c, r * s, z, out * c, out * s, up);
      }
    }
  });
  return new Float32Array(data);
}

interface Moving extends Piece {
  id: string;
  p: [number, number, number];
  turn: Turn;
  size: number;
  thick: number;
  light: number;
  /** While it falls. */
  speed: [number, number, number];
  tumble: Turn;
  /** How fast it goes to its place. */
  rate: number;
  wait: number;
  falls: boolean;
  /** It is only a shadow until its part of the coin is there. */
  there: boolean;
  /** When its turn comes in a coin that fills: first the rings, and the euro sign last. */
  rank: number;
}

/**
 * Null when the browser cannot draw it: the page works without. `still` is for visitors who asked
 * for less movement: everything is in its place at once.
 */
export function drawCoin(canvas: HTMLCanvasElement, view: () => View | null, still: boolean) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance" });
  if (!gl || gl.isContextLost()) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, pieceVertex], [gl.FRAGMENT_SHADER, pieceFragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = gl.getAttachedShaders(program)!.map((shader) => gl.getShaderInfoLog(shader));
    console.warn(`The coin cannot be drawn: ${[gl.getProgramInfoLog(program), ...logs].join(" ")}`);
    return null;
  }
  gl.useProgram(program);
  const at = { screen: gl.getUniformLocation(program, "screen"), away: gl.getUniformLocation(program, "away") };
  const small = smallCoin(window.innerWidth < 800 ? 18 : 28);
  const [shapes, changing] = [gl.createBuffer(), gl.createBuffer()];
  gl.bindBuffer(gl.ARRAY_BUFFER, shapes);
  gl.bufferData(gl.ARRAY_BUFFER, small, gl.STATIC_DRAW);
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, changing);
  for (const [i, length] of [4, 4, 4, 1].entries()) {
    gl.enableVertexAttribArray(i + 2);
    gl.vertexAttribPointer(i + 2, length, gl.FLOAT, false, SIZE * 4, i * 16);
    gl.vertexAttribDivisor(i + 2, 1);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  let coin: Coin = { places: [], radius: 1 };
  let pieces: Moving[] = [];
  let data = new Float32Array(0);
  let drawn = new Float32Array(0);
  let frame = 0;
  let last = 0;
  /** Seconds that it was seen. */
  let age = 0;
  let turned = 0;
  let spin = 0;
  let visible = true;
  let mouse = [0, 0];
  let lean = [0, 0];
  // Lowered when the graphics card cannot keep up.
  let quality = 1;
  let slow = 0;
  let height = 1;

  function resize() {
    const area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    const most = canvas.clientWidth < 800 ? 1.4e6 : 4e6;
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(most / area)) * quality;
    const [w, h] = [Math.round(canvas.clientWidth * scale), Math.round(canvas.clientHeight * scale)];
    if (canvas.width === w && canvas.height === h) return false;
    canvas.width = w;
    canvas.height = h;
    return true;
  }

  function move(piece: Moving, i: number, v: View, whole: Turn, passed: number) {
    const half = height / 2;
    const middle = canvas.clientWidth / 2;
    const [px, py] = [(x: number) => (x - middle) / half, (y: number) => (half - y) / half];
    const place = coin.places[piece.owner]!;
    const number = v.found?.get(piece.id);
    const poured = smooth((v.poured - chance(i, 7) * 0.55) / 0.45);
    let falls = false;
    let light = 1;
    let goal: [number, number, number];
    let turn: Turn;
    let size: number;
    let thick = 1;
    if (poured === 0 && v.found && number === undefined) {
      falls = true;
      goal = piece.p;
      turn = piece.turn;
      size = piece.size;
    } else if (poured === 0 && number !== undefined) {
      const row = v.rows[number];
      if (row) {
        goal = [px(row.x), py(row.y), 0];
        turn = about(0, 1, 0, still ? 0.4 : Math.sin(age * 0.9 + number * 0.7) * 0.7);
        size = row.r / half;
      } else {
        const k = number - v.rows.length;
        const angle = k * 2.39996 + (still ? 0 : age * 0.06);
        // The fewer they are, the larger.
        const wide = Math.min(v.coin.r * 0.2, v.coin.r / Math.sqrt(v.found!.size + 1));
        const far = wide * Math.sqrt(k + 0.6);
        goal = [px(v.coin.x + far * Math.cos(angle)), py(v.coin.y + far * Math.sin(angle)), Math.sin(age * 0.8 + k) * 0.06];
        turn = after(
          about(0, 1, 0, still ? 0 : Math.sin(age * 0.7 + k * 0.35) * 0.8),
          about(1, 0, 0, still ? 0 : Math.sin(age * 0.5 + k * 0.2) * 0.35),
        );
        size = (wide * 0.62) / half;
      }
      if (piece.extra) size = 0;
    } else {
      const r = v.coin.r / half;
      const [x, y, z] = [place.x * r, place.y * r, place.z * r];
      const [a, b, c, w] = whole;
      const [t0, t1, t2] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)];
      goal = [
        x + w * t0 + b * t2 - c * t1 + px(v.coin.x),
        y + w * t1 + c * t0 - a * t2 + py(v.coin.y),
        z + w * t2 + a * t1 - b * t0,
      ];
      turn = whole;
      size = coin.radius * r * 0.985;
      if (piece.extra) size = 0;
      const pile = v.piles[piece.pile];
      if (poured > 0 && pile) {
        const along = pile.step * (piece.level + 0.5);
        const loose = (chance(i, 8) - 0.5) * pile.r * 0.09;
        const end = pile.lies
          ? [px(pile.x + along), py(pile.y + loose), 0]
          : [px(pile.x + loose), py(pile.y - along), 0];
        // Over the edge, not straight through the others.
        const jump = Math.sin(poured * Math.PI);
        goal = [
          goal[0] + (end[0]! - goal[0]) * poured,
          goal[1] + (end[1]! - goal[1]) * poured + jump * 0.22,
          goal[2] * (1 - poured) + jump * 0.35,
        ];
        turn = towards(turn, pile.lies ? about(0, 1, 0, 1.3) : about(1, 0, 0, -1.27), poured);
        size += (pile.r / half - size) * poured;
        thick = 1 + (pile.step / (pile.r * 0.8) - 1) * poured;
      }
    }

    const there = piece.rank < v.filled * coin.places.length || v.filled >= 1;
    if (!there) light = 0.1;
    if (there && !piece.there && !still && age > 0.5) {
      // It drops into its place.
      piece.p = [piece.p[0], piece.p[1] + 1.2 + chance(i, 9) * 1.6, piece.p[2] + 0.4];
      piece.turn = after(about(1, 0, 0, chance(i, 10) * 6), piece.turn);
      piece.rate = 1.5;
      piece.wait = chance(i, 11) * 0.35;
    }
    piece.there = there;

    if (falls !== piece.falls) {
      piece.falls = falls;
      piece.rate = number === undefined ? 2 : 1;
      piece.wait = falls ? 0 : number === undefined ? chance(i, 12) * 0.5 : 0.1 + Math.min(number, 60) * 0.015;
      if (falls) {
        const angle = Math.atan2(place.y, place.x);
        const force = 0.35 + chance(i, 13) * 1.1;
        piece.speed = [Math.cos(angle) * force, Math.sin(angle) * force + 0.6, (chance(i, 14) - 0.3) * 1.4];
        piece.tumble = about(chance(i, 15) - 0.5, chance(i, 16) - 0.5, 0.2, 0.05 + chance(i, 17) * 0.13);
      } else if (piece.p[1] < -1.6) {
        piece.p = [(chance(i, 1) - 0.5) * 3, -1.5 - chance(i, 2), 0];
      }
    }
    if (falls) {
      if (still || piece.extra) piece.size = 0;
      piece.speed[1] -= passed * 2.4;
      piece.p = piece.p.map((value, k) => value + piece.speed[k]! * passed) as Moving["p"];
      piece.turn = towards(after(piece.tumble, piece.turn), piece.turn, 0);
      piece.light *= Math.exp(-passed * 0.8);
      if (piece.p[1] < -3) {
        piece.p[1] = -3;
        piece.size = 0;
      }
      return;
    }
    if (piece.wait > 0 && !still) {
      piece.wait -= passed;
      return;
    }
    // Faster and faster, until it holds on to its place.
    piece.rate = Math.min(14, piece.rate + passed * (v.poured > 0 ? 22 : 5));
    const share = still || (piece.rate >= 14 && (poured === 1 || number === undefined)) ? 1 : 1 - Math.exp(-passed * piece.rate);
    const soft = still ? 1 : 1 - Math.exp(-passed * 5);
    piece.p = piece.p.map((value, k) => value + (goal[k]! - value) * share) as Moving["p"];
    piece.turn = towards(piece.turn, turn, share);
    piece.size += (size - piece.size) * share;
    piece.thick += (thick - piece.thick) * share;
    piece.light += (light - piece.light) * soft;
  }

  function draw(time: number) {
    frame = 0;
    // The page is gone, and `view` with it.
    if (!visible || !canvas.isConnected) return;
    frame = requestAnimationFrame(draw);
    const passed = last ? Math.min(0.04, (time - last) / 1000) : 0;
    slow = !still && last && time - last > 40 && age > 2 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 12 && quality > 0.6) {
      quality *= 0.75;
      slow = 0;
    }
    last = time;
    age += passed;
    height = canvas.clientHeight;
    const v = height > 0 && pieces.length > 0 ? view() : null;
    if (!v) return;
    const soft = 1 - Math.exp(-passed * 4);
    lean = lean.map((value, i) => value + (mouse[i]! - value) * soft);
    spin += (v.spin - spin) * soft;
    turned += passed * spin * Math.PI * 2;
    // It stops with its face to the visitor.
    if (v.spin === 0) turned += Math.atan2(-Math.sin(turned), Math.cos(turned)) * soft;
    const yaw = still
      ? -0.3
      : Math.sin(age * 0.42) * 0.5 - 0.12 + lean[0]! * 0.35 + turned - 7 * Math.max(0, 1 - age / 3.2) ** 2;
    const pitch = still ? 0.2 : 0.16 + Math.sin(age * 0.31) * 0.08 + lean[1]! * 0.25;
    const whole = after(about(1, 0, 0, pitch), about(0, 1, 0, yaw));

    pieces.forEach((piece, i) => {
      move(piece, i, v, whole, passed);
      const place = coin.places[piece.owner]!;
      const found = v.found !== null && v.poured === 0 && !piece.falls;
      // Whatever was found is gold, and so are the piles, where the coin is over.
      const kind = found || piece.thick < 0.7 ? metal.gold : place.metal;
      data.set(piece.p, i * SIZE);
      data[i * SIZE + 3] = piece.size;
      data.set(piece.turn, i * SIZE + 4);
      data[i * SIZE + 8] = kind;
      data[i * SIZE + 9] = chance(i, 18);
      data[i * SIZE + 10] = piece.light;
      data[i * SIZE + 11] = found ? 0 : 1 - Math.min(1, v.poured);
      data[i * SIZE + 12] = piece.thick;
    });
    const resized = resize();
    if (still && !resized && data.every((value, i) => value === drawn[i])) return;
    if (still) drawn = data.slice();
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
    gl!.uniform2f(at.screen, canvas.width, canvas.height);
    gl!.uniform1f(at.away, AWAY);
    gl!.bufferSubData(gl!.ARRAY_BUFFER, 0, data);
    gl!.drawArraysInstanced(gl!.TRIANGLES, 0, small.length / 6, pieces.length);
  }

  const watch = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    last = 0;
    if (visible && !frame) frame = requestAnimationFrame(draw);
  });
  watch.observe(canvas);
  const follow = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    mouse = [(event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1];
  };
  window.addEventListener("pointermove", follow);

  return {
    setPieces(ids: string[], next: Piece[]) {
      coin = coinOf(ids.length);
      const ranks = coin.places
        .map(({ metal: kind, x, y }, i) => ({ i, by: [metal.silver, metal.base, metal.gold].indexOf(kind as 0) * 10 + Math.atan2(x, y) }))
        .sort((a, b) => a.by - b.by);
      const rank = new Map(ranks.map(({ i }, k) => [i, k]));
      pieces = next.map((piece, i) => ({
        ...piece,
        id: ids[piece.owner]!,
        // They rain in.
        p: [(chance(i, 1) - 0.5) * 3, 1.5 + chance(i, 2) * 2.6, (chance(i, 3) - 0.5) * 1.2],
        turn: towards([chance(i, 4), chance(i, 5), chance(i, 6), 0.4], [0, 0, 0, 1], 0),
        size: piece.extra ? 0 : 0.03,
        thick: 1,
        light: 1,
        speed: [0, 0, 0],
        tumble: [0, 0, 0, 1],
        rate: 2,
        wait: chance(i, 7) * 0.9,
        falls: false,
        there: true,
        rank: rank.get(piece.owner)!,
      }));
      data = new Float32Array(pieces.length * SIZE);
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      drawn = new Float32Array(0);
    },
    /** The grant of the piece at a place of the canvas. */
    under(x: number, y: number): string | null {
      if (gl.isContextLost()) return null;
      const half = height / 2;
      let best: string | null = null;
      let front = -Infinity;
      for (const { id, p, size, falls } of pieces) {
        if (falls || size === 0) continue;
        const near = AWAY / (AWAY - p[2]);
        const far = Math.hypot(p[0] * near * half + canvas.clientWidth / 2 - x, half - p[1] * near * half - y);
        if (far < size * near * half + 1 && p[2] > front) {
          front = p[2];
          best = id;
        }
      }
      return best;
    },
    stop() {
      visible = false;
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener("pointermove", follow);
      gl.deleteProgram(program);
      gl.deleteBuffer(shapes);
      gl.deleteBuffer(changing);
    },
  };
}
