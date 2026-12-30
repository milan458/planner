// The 3D objects on Check-in. Loaded on demand by Vessel and Pills, so no other
// screen downloads Three.js. Frames are drawn only when something moves.
import {
  ACESFilmicToneMapping, CapsuleGeometry, CircleGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, OrthographicCamera, PerspectiveCamera, Plane, PMREMGenerator,
  Scene, SphereGeometry, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { gsap, still } from "@/components/motion";

// Deeper than the design tokens, because the lights and tone mapping wash colours out.
const WATER = 0x1f6bff;
const MILK = 0xf4f7fb;
const CREAM = 0xe9c46a;
const MINT = 0x16c88f;

function createView(canvas: HTMLCanvasElement, camera: PerspectiveCamera | OrthographicCamera) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.localClippingEnabled = true;

  const scene = new Scene();
  const env = new PMREMGenerator(renderer);
  scene.environment = env.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 5, 4);
  scene.add(key);

  let queued = 0;
  const draw = () => {
    queued ||= requestAnimationFrame(() => {
      queued = 0;
      renderer.render(scene, camera);
    });
  };
  const view = { scene, draw, onSize: (_w: number, _h: number) => {}, dispose };
  const observer = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    if (camera instanceof PerspectiveCamera) camera.aspect = w / h;
    else [camera.left, camera.right] = [-2 * (w / h), 2 * (w / h)];
    camera.updateProjectionMatrix();
    view.onSize(w, h);
    draw();
  });
  observer.observe(canvas);

  function dispose() {
    observer.disconnect();
    cancelAnimationFrame(queued);
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (o.material as MeshStandardMaterial).dispose();
    });
    scene.environment?.dispose();
    env.dispose();
    renderer.dispose();
  }
  return view;
}

/** Leans an object slightly toward the pointer while it is over `area`. */
function leanToPointer(area: HTMLElement, target: Object3D, amount: number, draw: () => void) {
  const lean = (x: number, z: number) => void gsap.to(target.rotation, { x, z, duration: 0.8, ease: "power2.out", onUpdate: draw });
  const move = (e: PointerEvent) => {
    const box = area.getBoundingClientRect();
    lean(((e.clientY - box.top) / box.height - 0.5) * amount, -((e.clientX - box.left) / box.width - 0.5) * amount);
  };
  const leave = () => lean(0, 0);
  if (still()) return () => {};
  area.addEventListener("pointermove", move);
  area.addEventListener("pointerleave", leave);
  return () => {
    area.removeEventListener("pointermove", move);
    area.removeEventListener("pointerleave", leave);
  };
}

const glass = () =>
  new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, side: DoubleSide, depthWrite: false });

export type VesselKind = "glass" | "shaker";

export function createVessel(canvas: HTMLCanvasElement, area: HTMLElement, kind: VesselKind) {
  const { bottom, top, height } = kind === "glass" ? { bottom: 0.62, top: 0.86, height: 2.1 } : { bottom: 0.6, top: 0.72, height: 2 };
  const camera = new PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, kind === "glass" ? 1.5 : 1.7, kind === "glass" ? 6.4 : 7.4);
  camera.lookAt(0, kind === "glass" ? 0 : 0.25, 0);
  const view = createView(canvas, camera);

  // `tilt` leans toward the pointer; `body` inside it takes the wobble when filled.
  const tilt = new Group();
  const body = new Group();
  tilt.add(body);
  view.scene.add(tilt);

  const wall = new Mesh(new CylinderGeometry(top, bottom, height, 64, 1, true), glass());
  const base = new Mesh(new CylinderGeometry(bottom, bottom * 0.96, 0.08, 64), glass());
  base.position.y = -height / 2;
  wall.renderOrder = base.renderOrder = 2;

  // The liquid is cut off by a level plane, so its surface stays flat when the vessel tilts.
  const color = kind === "glass" ? WATER : MILK;
  const surface = new Plane(new Vector3(0, -1, 0), 0);
  const liquid = new Mesh(
    new CylinderGeometry(top * 0.94, bottom * 0.94, height - 0.1, 64),
    new MeshStandardMaterial({ color, roughness: 0.15, clippingPlanes: [surface], side: DoubleSide }),
  );
  liquid.position.y = 0.05;
  const lid = new Mesh(new CircleGeometry(1, 64), new MeshStandardMaterial({ color, roughness: 0.05, emissive: color, emissiveIntensity: 0.25 }));
  lid.rotation.x = -Math.PI / 2;
  view.scene.add(lid);
  body.add(liquid, wall, base);

  if (kind === "shaker") {
    const cap = new Mesh(new CylinderGeometry(0.78, 0.78, 0.42, 64), new MeshStandardMaterial({ color: CREAM, roughness: 0.35 }));
    cap.position.y = 1.2;
    const spout = new Mesh(new CylinderGeometry(0.2, 0.22, 0.24, 32), new MeshStandardMaterial({ color: MILK, roughness: 0.4 }));
    spout.position.set(0.2, 1.52, 0);
    body.add(cap, spout);
  }

  const state = { level: 0 };
  const apply = () => {
    const y = -height / 2 + 0.1 + state.level * (height - 0.2);
    surface.constant = y;
    lid.position.y = y - 0.002;
    lid.scale.setScalar((bottom + (top - bottom) * state.level) * 0.94);
    lid.visible = liquid.visible = state.level > 0.01;
    view.draw();
  };
  apply();
  const stopLeaning = leanToPointer(area, tilt, 0.16, view.draw);

  return {
    setLevel(level: number, first: boolean) {
      gsap.killTweensOf(state);
      if (still()) {
        state.level = level;
        return apply();
      }
      gsap.to(state, { level, duration: 1.1, ease: "elastic.out(1,0.7)", onUpdate: apply });
      if (!first) gsap.fromTo(body.rotation, { z: kind === "glass" ? 0.14 : -0.2 }, { z: 0, duration: 1.4, ease: "elastic.out(1,0.28)", onUpdate: view.draw });
    },
    dispose() {
      stopLeaning();
      gsap.killTweensOf([state, body.rotation, tilt.rotation]);
      view.dispose();
    },
  };
}

const shell = (color: number, roughness = 0.25) => new MeshPhysicalMaterial({ color, roughness, clearcoat: 1, clearcoatRoughness: 0.1 });

function capsule(upper: number, lower: number) {
  const g = new Group();
  const a = new Mesh(new CapsuleGeometry(0.3, 0.5, 8, 24), shell(upper));
  const b = new Mesh(new CapsuleGeometry(0.31, 0.5, 8, 24), shell(lower));
  a.position.y = 0.2;
  b.position.y = -0.2;
  g.add(a, b);
  g.rotation.z = 0.6;
  return g;
}

function tablet() {
  const mesh = new Mesh(new CylinderGeometry(0.46, 0.46, 0.2, 48), shell(MILK, 0.5));
  mesh.rotation.x = 1.1;
  return mesh;
}

function softgel() {
  const mesh = new Mesh(new SphereGeometry(0.4, 48, 32), shell(MINT, 0.05));
  mesh.scale.set(1.5, 0.85, 0.85);
  mesh.rotation.z = -0.4;
  return mesh;
}

/** One pill per tile, in a two-column grid that lines up with the buttons over it. */
export function createPills(canvas: HTMLCanvasElement, count: number) {
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
  camera.position.set(0, 2.2, 9);
  camera.lookAt(0, 0, 0);
  const view = createView(canvas, camera);
  const rows = Math.ceil(count / 2);

  const pills = [capsule(CREAM, MILK), tablet(), softgel(), capsule(MILK, WATER)].slice(0, count).map((shape) => {
    const holder = new Group();
    holder.add(shape);
    view.scene.add(holder);
    return holder;
  });
  view.onSize = (w, h) =>
    pills.forEach((p, i) => {
      p.position.x = (i % 2 ? 1 : -1) * (w / h);
      p.userData.y = rows === 1 ? 0.3 : (i < 2 ? 1 : -1) + 0.22;
      p.position.y = p.userData.y as number;
    });

  return {
    set(i: number, taken: boolean, hop: boolean) {
      const p = pills[i];
      if (!p) return;
      const s = taken ? 0.72 : 1;
      if (!hop || still()) {
        p.scale.setScalar(s);
        return view.draw();
      }
      const y = p.userData.y as number;
      gsap.killTweensOf([p.position, p.rotation, p.scale]);
      gsap.timeline({ onUpdate: view.draw })
        .fromTo(p.position, { y }, { y: y + 0.5, duration: 0.22, ease: "power2.out", yoyo: true, repeat: 1 }, 0)
        .fromTo(p.rotation, { y: 0 }, { y: Math.PI * 2, duration: 0.7, ease: "expo.out" }, 0)
        .to(p.scale, { x: s, y: s, z: s, duration: 0.5, ease: "back.out(2)" }, 0);
    },
    dispose() {
      pills.forEach((p) => gsap.killTweensOf([p.position, p.rotation, p.scale]));
      view.dispose();
    },
  };
}
