/**
 * What the 3D sky is made of: a gold and enamel zodiac wheel in real relief, the
 * nine grahas, the painted night, and the lights on them. `SkyView` puts these at
 * a chart's longitudes; the wheel lies flat with 0° Aries on +X (assets/3d/manifest.json).
 */
import * as THREE from 'three';
import { ART, grahaArt, SKY_ART } from '../data/art';
import type { PlanetId } from '../types/chart';

/** Display radius of each graha, in the wheel's units (its rim is 10). */
export const SIZE: Record<PlanetId, number> = {
  sun: 1.15, moon: 0.72, mars: 0.62, mercury: 0.54, jupiter: 0.98, venus: 0.7, saturn: 0.66, rahu: 0.62, ketu: 0.5,
};
/** How far each one reaches from its centre: rings and coronas take room too. */
const REACH: Record<PlanetId, number> = { ...SIZE, sun: 1.45, saturn: 1.3, rahu: 0.85, ketu: 0.7 };

/** Wheel convention: (r·cos(lon), h, −r·sin(lon)), lon in degrees */
export const onWheel = (lonDeg: number, r: number, h: number) => {
  const a = THREE.MathUtils.degToRad(lonDeg);
  return new THREE.Vector3(r * Math.cos(a), h, -r * Math.sin(a));
};

/**
 * Where each graha floats: in a ring over the signs, as near its own longitude as its
 * neighbours allow. The thread to the track below marks the exact degree.
 */
export function places(planets: { id: PlanetId; longitude: number }[]): Record<PlanetId, THREE.Vector3> {
  const RING = 6.2;
  const row = planets.map((p) => ({ id: p.id, at: p.longitude })).sort((a, b) => a.at - b.at);
  for (let pass = 0; pass < 400; pass++) {
    let moved = false;
    row.forEach((a, i) => {
      const last = i === row.length - 1;
      const b = row[last ? 0 : i + 1];
      const short = THREE.MathUtils.radToDeg((REACH[a.id] + REACH[b.id] + 0.1) / RING) - (b.at + (last ? 360 : 0) - a.at);
      if (short > 0.01) { a.at -= short / 2; b.at += short / 2; moved = true; }
    });
    if (!moved) break;
  }
  return Object.fromEntries(row.map((p) => [p.id, onWheel(p.at, RING, 1.75)])) as Record<PlanetId, THREE.Vector3>;
}

const loader = new THREE.TextureLoader();
async function picture(url: string, { colour = true, sharp = 1 } = {}): Promise<THREE.Texture> {
  const t = await loader.loadAsync(url);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = sharp;
  return t;
}

/** A glow that thins out away from the edge of a sphere: the air around a planet. */
const air = (colour: string, strength: number, shell: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
  uniforms: { colour: { value: new THREE.Color(colour) }, strength: { value: strength }, edge: { value: Math.sqrt(1 - 1 / (shell * shell)) } },
  vertexShader: `varying vec3 vN; varying vec3 vV;
    void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform vec3 colour; uniform float strength; uniform float edge; varying vec3 vN; varying vec3 vV;
    void main() { float k = clamp(-dot(normalize(vN), normalize(vV)) / edge, 0.0, 1.0); gl_FragColor = vec4(colour * strength * k * k * k, 1.0); }`,
});

/** A flat picture that always faces the viewer: the Sun's corona, the eclipse around Rahu, Ketu's tail. */
async function halo(id: PlanetId, radius: number, centre: [number, number]): Promise<THREE.Sprite> {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: await picture(grahaArt(id).image), transparent: true, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(2 / radius);
  s.center.set(0.5 + centre[0] / 2, 0.5 + centre[1] / 2);
  s.raycast = () => {};
  return s;
}

/** One graha of radius 1. `body` is the part that turns. */
export async function graha(id: PlanetId, sharp: number): Promise<{ group: THREE.Group; body: THREE.Object3D }> {
  const art = grahaArt(id);
  const [map, normalMap] = await Promise.all([picture(art.skin, { sharp }), art.relief ? picture(art.relief, { colour: false, sharp }) : null]);
  const group = new THREE.Group();
  const material = id === 'sun'
    ? new THREE.MeshBasicMaterial({ map, toneMapped: false })
    : new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.92, metalness: 0, envMapIntensity: id === 'rahu' ? 1.2 : 0.35 });
  if (id === 'ketu') Object.assign(material, { emissiveMap: map, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.4 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
  body.castShadow = id !== 'sun';
  group.add(body);
  if (id === 'sun') group.add(await halo(id, 0.6, [0, 0]));
  else if (id === 'rahu') group.add(await halo(id, 0.56, [0, 0]));
  else if (id === 'ketu') group.add(await halo(id, 0.4, [-0.36, -0.34]));
  if (id !== 'rahu' && id !== 'ketu') {
    const shell = id === 'sun' ? 1.5 : 1.22;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(shell, 64, 48), air(art.glow, id === 'sun' ? 0.9 : 0.62, shell));
    glow.raycast = () => {};
    group.add(glow);
  }
  if (id === 'saturn') {
    const [inner, outer] = [1.13, 2.3];
    const flat = new THREE.RingGeometry(inner, outer, 160, 1);
    const at = flat.attributes.position, uv = flat.attributes.uv;
    for (let i = 0; i < at.count; i++) uv.setXY(i, (Math.hypot(at.getX(i), at.getY(i)) - inner) / (outer - inner), 0.5);
    const rings = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ map: await picture(SKY_ART.rings, { sharp }), transparent: true, side: THREE.DoubleSide, color: 0xb9b2bd, roughness: 0.9, envMapIntensity: 0.4, depthWrite: false }));
    rings.rotation.x = -Math.PI / 2;
    rings.castShadow = true;
    group.add(rings);
  }
  if (id === 'saturn') group.rotation.set(-0.08, 0, -0.34);
  if (id === 'jupiter') group.rotation.set(0.3, 0, -0.2);
  return { group, body };
}

/** The zodiac wheel, lying flat with its rim at 10. */
export async function wheel(sharp: number): Promise<THREE.Group> {
  const [map, normalMap, metal] = await Promise.all([
    picture(SKY_ART.wheel, { sharp }), picture(SKY_ART.wheelRelief, { colour: false, sharp }), picture(SKY_ART.wheelMetal, { colour: false, sharp }),
  ]);
  const group = new THREE.Group();
  const disc = new THREE.CircleGeometry(ART.radii.rim, 180);
  const uv = disc.attributes.uv, at = disc.attributes.position;
  for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 + at.getX(i) / 20.4, 0.5 + at.getY(i) / 20.4);
  const face = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(1.25, 1.25), aoMap: metal, roughnessMap: metal, metalnessMap: metal, roughness: 1, metalness: 1, envMapIntensity: 1.15,
    // a little light of its own, so the enamel keeps its colour in the shade
    emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.16,
  }));
  face.rotation.x = -Math.PI / 2;
  face.receiveShadow = true;
  group.add(face);

  const gold = new THREE.MeshStandardMaterial({ color: 0xffc35c, metalness: 1, roughness: 0.26, envMapIntensity: 1.25 });
  const profile = [[9.97, 0], [10.03, 0.07], [10.14, 0.09], [10.24, 0.03], [10.27, -0.06], [10.18, -0.13], [10.18, -0.43], [10.3, -0.5], [10.3, -0.6], [10.12, -0.7], [9.2, -0.78], [0, -0.78]];
  const rim = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 240), gold);
  rim.receiveShadow = true;
  group.add(rim);
  // 108 padas as beads round the edge, a larger ruby where each nakshatra begins
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 20, 14), gold, 108);
  const rubies = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 24, 16), new THREE.MeshStandardMaterial({ color: 0xd0142c, metalness: 0.1, roughness: 0.08, emissive: 0x5c0410, envMapIntensity: 1.8 }), 27);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 108; i++) beads.setMatrixAt(i, m.setPosition(onWheel((i + 0.5) * (360 / 108), 10.2, -0.28)));
  for (let i = 0; i < 27; i++) rubies.setMatrixAt(i, m.setPosition(onWheel(i * (360 / 27), 10.19, -0.28)));
  group.add(beads, rubies);
  return group;
}

/** A soft pool of light lying under the wheel. */
export function aura(): THREE.Mesh {
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 at; void main() { at = position.xy / 23.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 at;
      void main() { float r = length(at); float k = smoothstep(1.0, 0.36, r); gl_FragColor = vec4(mix(vec3(0.34, 0.18, 0.9), vec3(0.95, 0.42, 0.55), smoothstep(0.72, 0.42, r)) * k * k * 0.42, 1.0); }`,
  }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -1.1;
  return glow;
}

/** A column of light that fades as it rises. */
export function beam(colour: string, radius: number, height: number): THREE.Mesh {
  const column = new THREE.CylinderGeometry(radius, radius, height, 24, 1, true).translate(0, height / 2, 0);
  return new THREE.Mesh(column, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { colour: { value: new THREE.Color(colour).convertLinearToSRGB() } },
    vertexShader: 'varying float up; void main() { up = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 colour; varying float up; void main() { gl_FragColor = vec4(colour, 0.12 + 0.8 * pow(1.0 - up, 1.3)); }',
  }));
}

/** Points of light on a sphere (or loose in the air), sized in screen pixels times `scale`. */
export function lights(at: Float32Array, colour: Float32Array, size: Float32Array, scale: { value: number }): THREE.Points {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  return new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending, uniforms: { scale },
    vertexShader: 'attribute float size; uniform float scale; varying vec3 vColor; void main() { vColor = color; gl_PointSize = size * scale; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vColor; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; float k = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vColor * k * k * 1.4, 1.0); }',
  }));
}

/** Loose stars for the painted night. Decoration: the real ones are a button away. */
export function scatter(scale: { value: number }): THREE.Points {
  const N = 2600;
  const at = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const y = random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    v.set(r * Math.cos(a), y, r * Math.sin(a)).multiplyScalar(150).toArray(at, i * 3);
    const bright = Math.min(1, 0.09 * random() ** -0.55);
    c.setHSL(random() < 0.6 ? 0.62 : 0.1, 0.6 * random(), 0.35 + 0.6 * bright).toArray(col, i * 3);
    size[i] = 1.5 + 5.5 * bright;
  }
  return lights(at, col, size, scale);
}

/** What the gold reflects: a studio of warm panels in a violet dark. */
export function studio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x0c0722);
  const panel = (colour: number, power: number, w: number, h: number, at: [number, number, number]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power), side: THREE.DoubleSide }));
    p.position.set(...at);
    p.lookAt(0, 0, 0);
    room.add(p);
  };
  panel(0xfff0d8, 7, 9, 3.2, [-3, 9, -7]);
  panel(0xffd9a0, 5, 3, 8, [-10, 5, 2]);
  panel(0xffb066, 3, 10, 2, [4, 3.5, -10]);
  panel(0x9a7bff, 2.6, 4, 7, [10, 5, 3]);
  panel(0xffffff, 3, 4, 4, [2, 10, 5]);
  const maker = new THREE.PMREMGenerator(renderer);
  const made = maker.fromScene(room, 0.03);
  maker.dispose();
  room.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  return made.texture;
}
