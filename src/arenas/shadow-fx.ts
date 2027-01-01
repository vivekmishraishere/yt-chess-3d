// Shadow Dungeon — custom shader effects: swirling portal, drifting floor fog layers,
// GPU-animated floating rune billboards and cold-fire flame billboards.
import * as THREE from 'three';

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
    return v;
  }
`;

// ---------------------------------------------------------------------- portal
export interface PortalShape { halfW: number; rectH: number }

/** Arched opening outline (rectangle + semicircle), base at y=0, in local XY. */
export function archShape(halfW: number, rectH: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-halfW, 0);
  s.lineTo(halfW, 0);
  s.lineTo(halfW, rectH);
  s.absarc(0, rectH, halfW, 0, Math.PI, false);
  s.lineTo(-halfW, 0);
  return s;
}

/** Thin arch-shaped band (for glowing rims). */
export function archRing(halfW: number, rectH: number, width: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const o = halfW + width;
  s.moveTo(-o, 0); s.lineTo(-halfW, 0); s.lineTo(-halfW, rectH);
  s.absarc(0, rectH, halfW, Math.PI, 0, true);
  s.lineTo(halfW, 0); s.lineTo(o, 0); s.lineTo(o, rectH);
  s.absarc(0, rectH, o, 0, Math.PI, false);
  s.lineTo(-o, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function portalMaterial(shape: PortalShape): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uHalfW: { value: shape.halfW },
      uRectH: { value: shape.rectH },
      uDeep: { value: new THREE.Color('#0b1a66') },
      uBlue: { value: new THREE.Color('#2f6bff') },
      uCyan: { value: new THREE.Color('#9feaff') },
      uViolet: { value: new THREE.Color('#7b3dff') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uIntensity, uHalfW, uRectH;
      uniform vec3 uDeep, uBlue, uCyan, uViolet;
      varying vec2 vP;
      ${NOISE}
      mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
      void main() {
        // Signed distance to the arch outline (negative inside).
        vec2 q = abs(vP - vec2(0.0, uRectH * 0.5)) - vec2(uHalfW, uRectH * 0.5);
        float sdB = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float sdC = length(vP - vec2(0.0, uRectH)) - uHalfW;
        float sd = min(sdB, sdC);
        float mask = smoothstep(0.02, -0.12, sd);

        vec2 c = vec2(0.0, (uRectH + uHalfW) * 0.52);
        vec2 d = (vP - c) / (uHalfW * 1.25);
        float r = length(d);
        // Two counter-rotating twisted noise fields -> spiral arms.
        vec2 q1 = rot(uTime * 0.22 + 2.2 / (r + 0.35)) * d;
        float n1 = fbm(q1 * 2.4 + vec2(0.0, uTime * 0.04));
        vec2 q2 = rot(-uTime * 0.35 + 3.1 / (r + 0.28)) * d;
        float n2 = fbm(q2 * 4.2 + n1 * 1.4);
        float arms = smoothstep(0.42, 0.9, n2);
        float wisps = smoothstep(0.5, 0.82, n1);

        vec3 col = uDeep * (0.55 + 0.9 * r);
        col = mix(col, uBlue * 1.1, smoothstep(0.25, 0.75, n1) * 0.85);
        col += uViolet * wisps * (0.4 + r) * 0.9;
        col += uCyan * arms * (1.25 - r * 0.45) * 0.75;
        // Ripples travelling inward.
        float rip = pow(0.5 + 0.5 * sin(r * 22.0 + uTime * 2.6 + n1 * 3.0), 10.0);
        col += uBlue * rip * smoothstep(0.08, 0.5, r) * 0.55;
        // Bright core and rim.
        col += uCyan * exp(-r * r * 12.0) * (0.9 + 0.25 * sin(uTime * 1.7));
        float rim = exp(sd * 3.2) * mask;
        col += mix(uBlue, uCyan, 0.55) * rim * 1.6;
        col += uViolet * exp(sd * 1.2) * 0.25;
        gl_FragColor = vec4(col * mask * uIntensity * 0.8, 1.0);
      }
    `,
  });
}

// ------------------------------------------------------------------ fog layers
export function fogLayerMaterial(o: { colA: string; colB: string; glow: string; opacity: number; seed: number; drift: [number, number]; portal: THREE.Vector3 }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: o.opacity },
      uSeed: { value: o.seed },
      uDrift: { value: new THREE.Vector2(...o.drift) },
      uColA: { value: new THREE.Color(o.colA) },
      uColB: { value: new THREE.Color(o.colB) },
      uGlow: { value: new THREE.Color(o.glow) },
      uPortal: { value: o.portal.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpacity, uSeed;
      uniform vec2 uDrift;
      uniform vec3 uColA, uColB, uGlow, uPortal;
      varying vec3 vW;
      ${NOISE}
      void main() {
        vec2 p = vW.xz * 0.075 + vec2(uSeed, uSeed * 1.7);
        float n = fbm(p + uDrift * uTime);
        float n2 = fbm(p * 2.3 - uDrift.yx * uTime * 1.6 + n * 1.3);
        float dens = smoothstep(0.32, 0.8, n * 0.6 + n2 * 0.5);
        float rr = length(vW.xz);
        dens *= smoothstep(38.0, 27.0, rr);
        // Fade out where the camera looks through the layer almost edge-on from close by.
        float camD = length(cameraPosition - vW);
        dens *= smoothstep(1.5, 6.0, camD);
        vec3 col = mix(uColA, uColB, n2);
        float pg = exp(-length(vW.xz - uPortal.xz) / 6.5);
        col += uGlow * pg * 1.6;
        gl_FragColor = vec4(col, dens * uOpacity * (1.0 + pg * 0.8));
      }
    `,
  });
}

// --------------------------------------------------------- floating rune glyphs
export interface RuneSpec { radius: number; angle: number; speed: number; y: number; bob: number; phase: number; size: number; glyph: number; color: THREE.Color }

/** One draw call of camera-facing rune quads, orbiting & bobbing entirely on the GPU. */
export function runeBillboards(specs: RuneSpec[], atlas: THREE.Texture, cols: number, rows: number): THREE.Mesh {
  const n = specs.length;
  const corner = new Float32Array(n * 4 * 2), orbit = new Float32Array(n * 4 * 4), bob = new Float32Array(n * 4 * 3);
  const uvr = new Float32Array(n * 4 * 4), col = new Float32Array(n * 4 * 3), pos = new Float32Array(n * 4 * 3);
  const idx: number[] = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  specs.forEach((s, i) => {
    const gx = s.glyph % cols, gy = Math.floor(s.glyph / cols) % rows;
    const u0 = gx / cols, u1 = (gx + 1) / cols;
    const v1 = 1 - gy / rows, v0 = 1 - (gy + 1) / rows;
    for (let k = 0; k < 4; k++) {
      const vi = i * 4 + k;
      corner.set(corners[k], vi * 2);
      orbit.set([s.radius, s.angle, s.speed, s.y], vi * 4);
      bob.set([s.bob, s.phase, s.size], vi * 3);
      uvr.set([u0, v0, u1, v1], vi * 4);
      col.set([s.color.r, s.color.g, s.color.b], vi * 3);
      pos.set([Math.cos(s.angle) * s.radius, s.y, Math.sin(s.angle) * s.radius], vi * 3);
    }
    const b = i * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('aOrbit', new THREE.BufferAttribute(orbit, 4));
  g.setAttribute('aBob', new THREE.BufferAttribute(bob, 3));
  g.setAttribute('aUvRect', new THREE.BufferAttribute(uvr, 4));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uMap: { value: atlas }, uIntensity: { value: 1.7 } },
    vertexShader: /* glsl */ `
      attribute vec2 aCorner;
      attribute vec4 aOrbit;
      attribute vec3 aBob;
      attribute vec4 aUvRect;
      attribute vec3 aColor;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float ang = aOrbit.y + uTime * aOrbit.z;
        vec3 c = vec3(cos(ang) * aOrbit.x, aOrbit.w + sin(uTime * 0.6 + aBob.y) * aBob.x, sin(ang) * aOrbit.x);
        vec4 mv = modelViewMatrix * vec4(c, 1.0);
        float spin = sin(uTime * 0.45 + aBob.y) * 0.4;
        vec2 cr = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * aCorner;
        mv.xy += cr * aBob.z;
        gl_Position = projectionMatrix * mv;
        vUv = mix(aUvRect.xy, aUvRect.zw, aCorner * 0.5 + 0.5);
        vColor = aColor;
        float dist = -mv.z;
        vAlpha = (0.6 + 0.4 * sin(uTime * 1.3 + aBob.y * 3.0)) * smoothstep(3.5, 9.0, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uMap, vUv);
        float a = t.a * vAlpha;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vColor * uIntensity * (0.6 + 0.4 * t.r), a);
      }
    `,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.name = 'floating-runes';
  return mesh;
}

// ----------------------------------------------------------------------- flames
export interface FlameSpec { pos: THREE.Vector3; w: number; h: number; color: THREE.Color; seed: number }

/** One draw call of upright (cylindrical) flame billboards with procedural flicker. */
export function flameBillboards(specs: FlameSpec[]): THREE.Mesh {
  const n = specs.length;
  const pos = new Float32Array(n * 12), corner = new Float32Array(n * 8), size = new Float32Array(n * 8);
  const col = new Float32Array(n * 12), seed = new Float32Array(n * 4);
  const idx: number[] = [];
  const corners = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
  specs.forEach((s, i) => {
    for (let k = 0; k < 4; k++) {
      const vi = i * 4 + k;
      pos.set([s.pos.x, s.pos.y, s.pos.z], vi * 3);
      corner.set(corners[k], vi * 2);
      size.set([s.w, s.h], vi * 2);
      col.set([s.color.r, s.color.g, s.color.b], vi * 3);
      seed[vi] = s.seed;
    }
    const b = i * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 2));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec2 aCorner;
      attribute vec2 aSize;
      attribute vec3 aColor;
      attribute float aSeed;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vSeed;
      void main() {
        vec3 c = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 toCam = cameraPosition - c; toCam.y = 0.0;
        toCam = length(toCam) > 1e-4 ? normalize(toCam) : vec3(0.0, 0.0, 1.0);
        vec3 right = vec3(toCam.z, 0.0, -toCam.x);
        float t = uTime * (1.0 + aSeed * 0.2);
        float flick = 0.88 + 0.08 * sin(t * 11.0 + aSeed * 7.0) + 0.06 * sin(t * 23.0 + aSeed * 3.0) + 0.05 * sin(t * 5.3 + aSeed);
        vec3 w = c + right * aCorner.x * aSize.x * 0.5 + vec3(0.0, aCorner.y * aSize.y * flick, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        vUv = vec2(aCorner.x * 0.5 + 0.5, aCorner.y);
        vColor = aColor * (0.85 + 0.25 * flick);
        vSeed = aSeed;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vSeed;
      ${NOISE}
      void main() {
        float x = vUv.x * 2.0 - 1.0, y = vUv.y;
        float wob = (vnoise(vec2(x * 2.0 + vSeed * 5.0, y * 3.0 - uTime * 4.5)) - 0.5) * 0.7 * y;
        float width = sin(3.14159 * pow(clamp(y, 0.0, 1.0), 0.55)) * (1.0 - y * 0.35) * 0.95;
        float d = abs(x + wob) / max(width, 1e-3);
        float tongue = vnoise(vec2(x * 3.0 + vSeed, y * 5.0 - uTime * 6.0));
        float a = smoothstep(1.0, 0.25, d) * smoothstep(1.0, 0.45 + tongue * 0.35, y);
        float core = smoothstep(0.55, 0.0, d) * smoothstep(0.75, 0.05, y);
        vec3 col = vColor * a * 1.35 + vec3(0.7, 0.9, 1.0) * core * 1.4;
        if (a < 0.002) discard;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.name = 'flames';
  return mesh;
}
