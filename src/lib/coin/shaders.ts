// What the graphics card draws: many small coins of polished metal in a dark room.

export const pieceVertex = `#version 300 es
layout(location = 0) in vec3 shape;
layout(location = 1) in vec3 normal;
/** Place and size, turn, and look: metal, a number of its own, light, and whether it lies in the coin. */
layout(location = 2) in vec4 place;
layout(location = 3) in vec4 turned;
layout(location = 4) in vec4 look;
layout(location = 5) in float thick;
uniform vec2 screen;
uniform float away;
out vec3 facing;
out vec3 at;
out vec3 own;
out vec4 kind;

vec3 turn(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

void main() {
  facing = turn(normal, turned);
  at = turn(shape * place.w * vec3(1.0, 1.0, thick), turned) + place.xyz;
  own = shape;
  kind = look;
  float depth = away - at.z;
  // At the middle depth, the height of the screen is 2.
  gl_Position = vec4(at.x * away * screen.y / screen.x, at.y * away, depth * 1.02 - 0.2, depth);
}`;

export const pieceFragment = `#version 300 es
precision highp float;
in vec3 facing;
in vec3 at;
in vec3 own;
in vec4 kind;
uniform float away;
out vec4 color;

float lamp(vec3 d, vec3 towards, vec2 size, float soft) {
  vec3 z = normalize(towards);
  vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), z));
  float front = dot(d, z);
  vec2 spot = abs(vec2(dot(d, x), dot(d, cross(z, x))) / max(front, 0.001));
  vec2 inside = smoothstep(size + soft, size, spot);
  return front > 0.0 ? inside.x * inside.y : 0.0;
}

/** Silver catches the purple of Ethernal, and gold only warm light. */
vec3 room(vec3 d) {
  vec3 side = kind.x > 1.5 ? vec3(0.60, 0.36, 1.0) : vec3(1.0, 0.80, 0.50);
  vec3 c = vec3(0.10) + vec3(0.30, 0.29, 0.28) * smoothstep(-0.5, 1.0, d.y) + vec3(0.5) * smoothstep(0.55, 1.0, d.z);
  c += vec3(1.0, 0.95, 0.88) * 2.6 * lamp(d, vec3(-0.7, 0.9, 0.75), vec2(0.55, 0.22), 0.25);
  c += vec3(1.0, 0.90, 0.78) * 1.5 * lamp(d, vec3(0.35, 0.15, 1.0), vec2(0.10, 0.9), 0.16);
  c += side * 2.0 * lamp(d, vec3(1.0, -0.25, -0.1), vec2(0.5, 0.7), 0.4);
  c += side * 1.5 * lamp(d, vec3(-1.0, -0.6, 0.1), vec2(0.4, 0.5), 0.4);
  return c;
}

void main() {
  vec3 view = normalize(vec3(0.0, 0.0, away) - at);
  // Each piece lies a little differently, and catches the light at another moment.
  vec3 n = normalize(normalize(facing) + (kind.y - 0.5) * vec3(0.22, 0.16, 0.0));
  vec3 r = reflect(-view, n);
  vec3 base = kind.x < 0.5 ? vec3(0.34, 0.165, 0.045) : kind.x < 1.5 ? vec3(1.0, 0.74, 0.27) : vec3(0.86, 0.87, 0.93);
  vec3 c = room(r) * 0.55 + room(normalize(r + vec3(0.12, 0.05, 0.0))) * 0.25
    + room(normalize(r - vec3(0.08, 0.14, 0.0))) * 0.25;
  c *= mix(base, vec3(1.0), pow(1.0 - max(dot(n, view), 0.0), 5.0));
  c += base * (0.12 + 0.22 * max(dot(n, normalize(vec3(-0.4, 0.7, 0.8))), 0.0));
  // Less light deep between the pieces.
  c *= mix(1.0, 0.35 + 0.65 * smoothstep(-0.36, 0.36, own.z), kind.w);
  c *= kind.z;
  c = c * (1.0 + c * 0.12) / (1.0 + c * 0.55);
  color = vec4(pow(c, vec3(1.0 / 1.9)), 1.0);
}`;
