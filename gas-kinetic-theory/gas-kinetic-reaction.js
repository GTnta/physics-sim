"use strict";

const reactionSubtract = (a, b) => a.map((value, axis) => value - b[axis]);
const reactionDot = (a, b) => a.reduce((sum, value, axis) => sum + value * b[axis], 0);
const reactionCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const reactionUnit = (vector) => {
  const length = Math.hypot(...vector);
  return vector.map((value) => value / length);
};

function reactionMesh(gl, triangles, inside) {
  const data = [];
  for (const [a, b, c] of triangles) {
    let normal = reactionUnit(reactionCross(reactionSubtract(b, a), reactionSubtract(c, a)));
    if (inside && reactionDot(normal, reactionSubtract(a, inside)) < 0) normal = normal.map((value) => -value);
    for (const vertex of [a, b, c]) data.push(...vertex, ...normal);
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  return { buffer, vertices: data.length / 6 };
}

function reactionSolidWall() {
  const vertices = Array.from({ length: 8 }, (_, mask) => [mask & 1, (mask >> 1) & 1, (mask >> 2) & 1]);
  return [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]]
    .flatMap(([a, b, c, d]) => [[vertices[a], vertices[b], vertices[c]], [vertices[a], vertices[c], vertices[d]]]);
}

function reactionPolyhedron() {
  const [left, right] = [-0.47, 0.47].map((x, side) => Array.from({ length: 6 }, (_, index) => {
    const angle = (index + side * 0.5) * Math.PI / 3;
    return [x, 0.88 * Math.cos(angle), 0.88 * Math.sin(angle)];
  }));
  return left.flatMap((a, index) => {
    const next = (index + 1) % left.length;
    const b = right[index];
    return [[[-1, 0, 0], a, left[next]], [[1, 0, 0], b, right[next]],
      [a, left[next], b], [b, right[next], left[next]]];
  });
}

function reactionCircle(count) {
  return Array.from({ length: count }, (_, index) =>
    [Math.cos(index * 2 * Math.PI / count), Math.sin(index * 2 * Math.PI / count)]);
}

function reactionSolidArrow() {
  const circle = reactionCircle(10);
  const point = (x, radial, index) => [x, ...circle[index].map((value) => radial * value)];
  return circle.flatMap((_, index) => {
    const next = (index + 1) % circle.length;
    const a = point(0, 0.033, index);
    const b = point(0, 0.033, next);
    const c = point(0.76, 0.033, index);
    const d = point(0.76, 0.033, next);
    const e = point(0.76, 0.072, index);
    const f = point(0.76, 0.072, next);
    return [[a, c, b], [b, c, d], [e, [1, 0, 0], f], [[0.76, 0, 0], e, f]];
  });
}

function reactionAnnulus() {
  const circle = reactionCircle(24);
  const point = (radial, index) => [0, ...circle[index].map((value) => radial * value)];
  return circle.flatMap((_, index) => {
    const next = (index + 1) % circle.length;
    return [[point(1, index), point(0.74, index), point(1, next)],
      [point(1, next), point(0.74, index), point(0.74, next)]];
  });
}

class GasReaction3D {
  constructor(canvas) {
    this.canvas = canvas;
  }

  initialize() {
    if (this.gl) return true;
    if (this.unavailable) return false;
    const gl = this.canvas.getContext("webgl", { antialias: true, alpha: true });
    if (!gl) {
      this.unavailable = true;
      return false;
    }
    const vertex = this.shader(gl, gl.VERTEX_SHADER, `
      attribute vec3 a_position;
      attribute vec3 a_normal;
      uniform vec3 u_offset, u_scale, u_eye, u_right, u_up, u_forward;
      uniform vec2 u_lens;
      varying vec3 v_normal;
      void main() {
        vec3 position = u_offset + a_position * u_scale;
        vec3 relative = position - u_eye;
        float depth = dot(relative, u_forward);
        gl_Position = vec4(dot(relative, u_right) * u_lens.x, dot(relative, u_up) * u_lens.y,
                           depth * 1.006689 - 0.200669, depth);
        v_normal = normalize(a_normal / u_scale);
      }`);
    const fragment = this.shader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec3 v_normal;
      uniform vec4 u_color;
      uniform float u_flat;
      void main() {
        float light = 0.53 + 0.47 * max(0.0, dot(normalize(v_normal), normalize(vec3(-0.65, 0.75, 0.48))));
        gl_FragColor = vec4(u_color.rgb * mix(light, 1.0, u_flat), u_color.a);
      }`);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    this.gl = gl;
    this.program = program;
    this.position = gl.getAttribLocation(program, "a_position");
    this.normal = gl.getAttribLocation(program, "a_normal");
    this.uniforms = Object.fromEntries(["offset", "scale", "eye", "right", "up", "forward", "lens", "color", "flat"]
      .map((name) => [name, gl.getUniformLocation(program, "u_" + name)]));
    this.meshes = {
      wall: reactionMesh(gl, reactionSolidWall(), [0.5, 0.5, 0.5]),
      molecule: reactionMesh(gl, reactionPolyhedron(), [0, 0, 0]),
      arrow: reactionMesh(gl, reactionSolidArrow()),
      ring: reactionMesh(gl, reactionAnnulus())
    };
    return true;
  }

  shader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  drawMesh(name, position, scale, color, flat = 0) {
    const gl = this.gl;
    const mesh = this.meshes[name];
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.vertexAttribPointer(this.position, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(this.normal, 3, gl.FLOAT, false, 24, 12);
    gl.uniform3fv(this.uniforms.offset, position);
    gl.uniform3fv(this.uniforms.scale, scale);
    gl.uniform4fv(this.uniforms.color, color);
    gl.uniform1f(this.uniforms.flat, flat);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.vertices);
  }

  draw(time, width, height, pixelWidth, pixelHeight) {
    try {
      if (!this.initialize()) return null;
    } catch (error) {
      this.unavailable = true;
      return null;
    }
    const gl = this.gl;
    if (gl.isContextLost()) return null;
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    const hit = 2.35;
    const release = 5.35;
    const rotate = ease(Math.min(time, hit) / hit);
    const eye = [-1.54 + rotate * 0.43, 1.34 - rotate * 0.18, 2.72];
    const target = [0.48, 0.46, 0.49];
    const forward = reactionUnit(reactionSubtract(target, eye));
    const right = reactionUnit(reactionCross(forward, [0, 1, 0]));
    const up = reactionCross(right, forward);
    const focal = Math.min(3.73, 2.90 * width / height);
    const lens = [focal * height / width, focal];
    const project = (position) => {
      const relative = reactionSubtract(position, eye);
      const depth = reactionDot(relative, forward);
      return [width * (0.5 + 0.5 * lens[0] * reactionDot(relative, right) / depth),
        height * (0.5 - 0.5 * lens[1] * reactionDot(relative, up) / depth)];
    };
    gl.viewport(0, 0, pixelWidth, pixelHeight);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.enableVertexAttribArray(this.position);
    gl.enableVertexAttribArray(this.normal);
    for (const [name, value] of Object.entries({ eye, right, up, forward })) gl.uniform3fv(this.uniforms[name], value);
    gl.uniform2fv(this.uniforms.lens, lens);

    const wall = 0.72;
    const radius = 0.154;
    const contact = [wall, 0.46, 0.46];
    const gap = time < hit ? 0.55 * (1 - unit(time / hit)) : 0.53 * unit((time - release) / 1.55);
    this.drawMesh("wall", [wall, 0.035, 0.095], [0.15, 0.9, 0.79], [1.0, 0.73, 0.43, 1]);
    this.drawMesh("molecule", [wall - radius - gap, contact[1], contact[2]], [radius, radius, radius],
      [0.18, 0.52, 0.95, 1]);
    const arrows = time >= hit && time <= release;
    const ends = [];
    if (arrows) {
      const pulse = ease((time - hit) / 0.52);
      const ringRadius = 0.073 + 0.11 * pulse;
      this.drawMesh("ring", [wall - 0.004, contact[1], contact[2]], [1, ringRadius, ringRadius],
        [1.0, 0.76, 0.13, 1], 1);
      gl.disable(gl.DEPTH_TEST);
      for (const sign of [-1, 1]) {
        const length = sign * (0.09 + 0.43 * pulse);
        this.drawMesh("arrow", contact, [length, 0.33, 0.33],
          sign < 0 ? [0.47, 0.25, 0.60, 1] : [0.09, 0.46, 0.33, 1], 1);
        ends.push(project([wall + length, contact[1], contact[2]]));
      }
    }
    return { project, wall, hit, release, ends };
  }
}
