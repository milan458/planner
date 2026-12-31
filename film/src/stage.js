// The camera and the light. Every finished frame is the average of many quick ones, each with the lamp, the sky, the lens
// and the moment nudged a little. That's what makes the shadows soft, the background blur and the fast moves smear.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { C } from './kit.js';

export const W = 1920, H = 1080;
const halton = (i, b) => { let f = 1, r = 0; for (i++; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

export function stage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false;
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
  const sum = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false });
  const vert = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const add = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { map: { value: target.texture }, k: { value: 1 } }, vertexShader: vert, fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 u; void main() { gl_FragColor = vec4(min(texture2D(map, u).rgb, 6.) * k, 1.); }', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false }));
  const end = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { map: { value: sum.texture }, title: { value: null } }, vertexShader: vert, depthTest: false, depthWrite: false, fragmentShader: `
    uniform sampler2D map, title; varying vec2 u;
    vec3 soft(vec3 c) { return mix(c, .8 + .2 * (1. - exp(-(c - .8) / .2)), step(.8, c)); } // only the brightest parts are eased in
    void main() {
      vec3 c = soft(texture2D(map, u).rgb);
      c = mix(12.92 * c, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      vec4 t = texture2D(title, u); c = mix(c, t.rgb, t.a);
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
      gl_FragColor = vec4(c, 1.);
    }` }));

  // What shiny things reflect: a big soft window and a dim room.
  const room = new THREE.Scene(); room.background = new THREE.Color(.32, .35, .42);
  const pane = (x, y, z, w, h, v) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  pane(-6, 7, 3, 5, 5, 5); pane(7, 3, 4, 2, 6, 1.6); pane(0, -6, 0, 14, 14, .25);
  const env = new THREE.PMREMGenerator(renderer).fromScene(room, .03).texture;

  const lamp = (size) => {
    const l = new THREE.DirectionalLight('#fff', 1); l.castShadow = true; l.shadow.mapSize.set(2048, 2048);
    Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: .5, far: 60 }); l.shadow.bias = -.0004; l.shadow.normalBias = .03; return l;
  };
  /** Gives a scene its light. key: direction, strength, softness and colour. sky: strength and colour of the light from all round. */
  function light(scene, { key = [-5, 9, 5], power = 1, soft = 1.5, tint = '#fff6e6', sky = .5, skyTint = '#e6edff', size = 11, at = [0, 0, 0], shine = .35 }) {
    const a = lamp(size), b = lamp(size); a.color.set(tint); b.color.set(skyTint); a.intensity = power * Math.PI; b.intensity = sky * Math.PI * 2;
    for (const l of [a, b]) { l.target.position.set(...at); scene.add(l, l.target); }
    scene.add(new THREE.AmbientLight('#fff', .14 * Math.PI)); scene.environment = env; scene.environmentIntensity = shine;
    scene.userData.light = { a, b, key: new THREE.Vector3(...key).normalize().multiplyScalar(28), soft: soft * 2.4, at: new THREE.Vector3(...at) };
  }
  const v = new THREE.Vector3(), base = new THREE.Vector3(), px = new THREE.Vector3(), py = new THREE.Vector3(), pz = new THREE.Vector3();
  /** Draws one finished frame. shot(t) moves everything to time t and returns { scene, camera, focus, lens }. */
  function frame(shot, t, samples, title, shutter = 1 / 60) {
    const old = renderer.autoClear;
    renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear();
    for (let i = 0; i < samples; i++) {
      const { scene, camera, focus, lens } = shot(t + (halton(i, 11) - .5) * shutter), L = scene.userData.light;
      const r = Math.sqrt(halton(i, 2)), q = halton(i, 3) * Math.PI * 2;
      px.crossVectors(L.key, v.set(0, 1, .01)).normalize(); py.crossVectors(px, L.key).normalize();
      L.a.position.copy(L.at).add(L.key).addScaledVector(px, r * Math.cos(q) * L.soft).addScaledVector(py, r * Math.sin(q) * L.soft);
      const up = halton(i, 5) * .94 + .06, side = Math.sqrt(1 - up * up), w = halton(i, 7) * Math.PI * 2;
      L.b.position.copy(L.at).add(v.set(side * Math.cos(w), up, side * Math.sin(w)).multiplyScalar(28));
      camera.aspect = W / H; camera.updateProjectionMatrix(); base.copy(camera.position);
      const o = Math.sqrt(halton(i, 13)) * lens, p = halton(i, 17) * Math.PI * 2, dx = Math.cos(p) * o, dy = Math.sin(p) * o, e = camera.projectionMatrix.elements;
      camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(px, py, pz); camera.position.addScaledVector(px, dx).addScaledVector(py, dy);
      e[8] += -e[0] * dx / focus + (halton(i, 2) - .5) * 2 / W; e[9] += -e[5] * dy / focus + (halton(i, 3) - .5) * 2 / H;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.setRenderTarget(target); renderer.setClearColor(scene.userData.back ?? C.night, 1); renderer.clear(); renderer.render(scene, camera);
      camera.position.copy(base);
      add.material.uniforms.k.value = 1 / samples; renderer.setRenderTarget(sum); add.render(renderer);
    }
    end.material.uniforms.title.value = title; renderer.setRenderTarget(null); end.render(renderer); renderer.autoClear = old;
  }
  return { renderer, light, frame };
}
