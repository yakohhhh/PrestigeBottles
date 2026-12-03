import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * La bouteille de la landing (DIRECTION.md, « Signature »). Tout est construit en code :
 * profil tourné, étiquettes dessinées sur canvas, studio de lumière sans fichier externe.
 *
 * Trois entrées, lues à chaque image et amorties : le temps, le pointeur (une lampe),
 * et `progress` (0 → 1), l'avancement du récit épinglé :
 *   0.00 – 0.33  problème  : pénombre, étiquette muette
 *   0.36 – 0.60  solution  : un faisceau descend et réécrit l'étiquette
 *   0.70 – 1.00  preuve    : la bouteille pivote, pleine lumière
 */

export type BottleSceneOptions = {
  displayFont: string;
  monoFont: string;
  reducedMotion: boolean;
};

export type BottleScene = {
  setProgress(value: number): void;
  dispose(): void;
};

const BOTTLE_HEIGHT = 3;
const LABEL_Y = 0.98; // centre de l'étiquette, repère bouteille (base à 0)
const LABEL_HEIGHT = 0.96;
const LABEL_ARC = (200 * Math.PI) / 180;
const BODY_RADIUS = 0.38;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = THREE.MathUtils.damp;

/** Profil bordelais : (rayon, hauteur). */
function bottleProfile(): THREE.Vector2[] {
  const points: Array<[number, number]> = [
    [0, 0.05],
    [0.2, 0.02],
    [0.34, 0],
    [0.375, 0.02],
    [BODY_RADIUS, 0.07],
    [BODY_RADIUS, 1.72],
    [0.372, 1.84],
    [0.34, 1.96],
    [0.27, 2.1],
    [0.185, 2.21],
    [0.145, 2.3],
    [0.13, 2.42],
    [0.126, 2.8],
    [0.15, 2.82],
    [0.15, 2.9],
    [0.128, 2.92],
    [0.128, 2.98],
    [0, 2.98],
  ];
  return points.map(([r, y]) => new THREE.Vector2(r, y));
}

function makeTexture(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Bruit déterministe : les taches de l'étiquette ne changent pas d'un rendu à l'autre. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Étiquette « muette » : papier jauni, encre passée, rien de lisible. */
function drawMuteLabel(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  const rand = seeded(7);
  ctx.fillStyle = "#a89878";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 30 + rand() * 150;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(88, 62, 34, ${0.05 + rand() * 0.12})`);
    g.addColorStop(1, "rgba(88, 62, 34, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Lignes d'un texte effacé : des barres, jamais des lettres.
  ctx.fillStyle = "rgba(60, 44, 30, 0.2)";
  const rows = [0.24, 0.36, 0.44, 0.62, 0.7, 0.78];
  rows.forEach((row, i) => {
    const length = w * (0.24 + rand() * 0.32) * (i === 1 ? 1.5 : 1);
    ctx.fillRect((w - length) / 2, h * row, length, i === 1 ? 22 : 9);
  });
  ctx.strokeStyle = "rgba(60, 44, 30, 0.22)";
  ctx.lineWidth = 3;
  ctx.strokeRect(w * 0.14, h * 0.1, w * 0.72, h * 0.8);
  // Éraflures.
  ctx.strokeStyle = "rgba(240, 230, 205, 0.35)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 150, y + (rand() - 0.5) * 50);
    ctx.stroke();
  }
}

/** Étiquette lue : la même, redevenue lisible. Texte de démonstration, jamais un vrai domaine. */
function drawReadLabel(canvas: HTMLCanvasElement, display: string, mono: string) {
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  ctx.fillStyle = "#f6f0e2";
  ctx.fillRect(0, 0, w, h);
  const x0 = w * 0.14;
  const lw = w * 0.72;
  ctx.strokeStyle = "#b08f45";
  ctx.lineWidth = 4;
  ctx.strokeRect(x0, h * 0.1, lw, h * 0.8);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0 + 14, h * 0.1 + 14, lw - 28, h * 0.8 - 28);

  const centre = w / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const spaced = (ctx as unknown as { letterSpacing: string });

  ctx.fillStyle = "#7a1e2c";
  spaced.letterSpacing = "9px";
  ctx.font = `500 30px ${mono}`;
  ctx.fillText("GRAND VIN", centre, h * 0.25);

  ctx.fillStyle = "#17120f";
  spaced.letterSpacing = "-1px";
  ctx.font = `italic 400 118px ${display}`;
  ctx.fillText("Château", centre, h * 0.385);
  ctx.font = `400 118px ${display}`;
  ctx.fillText("Exemple", centre, h * 0.535);

  ctx.fillStyle = "#b08f45";
  ctx.fillRect(centre - 60, h * 0.645, 120, 3);

  ctx.fillStyle = "#7a1e2c";
  spaced.letterSpacing = "2px";
  ctx.font = `400 86px ${display}`;
  ctx.fillText("2015", centre, h * 0.745);

  ctx.fillStyle = "#4d443b";
  spaced.letterSpacing = "6px";
  ctx.font = `400 23px ${mono}`;
  ctx.fillText("PAUILLAC · 75 CL", centre, h * 0.848);
}

export function mountBottleScene(host: HTMLElement, options: BottleSceneOptions): BottleScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
  host.appendChild(renderer.domElement);
  // Compteurs de dessin lisibles par les scripts de capture.
  (window as unknown as { __gl?: THREE.WebGLRenderer }).__gl = renderer;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);

  /* ── Bouteille ─────────────────────────────────────────────── */
  const bottle = new THREE.Group();
  scene.add(bottle);

  const glassGeometry = new THREE.LatheGeometry(bottleProfile(), 96);
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: "#0b1711",
    roughness: 0.16,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
  });
  const glass = new THREE.Mesh(glassGeometry, glassMaterial);
  bottle.add(glass);

  const capsuleMaterial = new THREE.MeshStandardMaterial({ color: "#6d1a27", metalness: 0.75, roughness: 0.36 });
  const capsule = new THREE.Mesh(new THREE.CylinderGeometry(0.133, 0.138, 0.6, 48, 1, false), capsuleMaterial);
  capsule.position.y = 2.69;
  bottle.add(capsule);
  const capsuleRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.139, 0.006, 8, 48),
    new THREE.MeshStandardMaterial({ color: "#c2a056", metalness: 1, roughness: 0.28 }),
  );
  capsuleRing.rotation.x = Math.PI / 2;
  capsuleRing.position.y = 2.41;
  bottle.add(capsuleRing);

  // Les deux étiquettes occupent la même place ; un plan de coupe horizontal, qui suit le
  // faisceau, laisse la muette dessous et la lue dessus.
  const labelGeometry = new THREE.CylinderGeometry(
    BODY_RADIUS + 0.004,
    BODY_RADIUS + 0.004,
    LABEL_HEIGHT,
    64,
    1,
    true,
    -LABEL_ARC / 2,
    LABEL_ARC,
  );
  const mutePlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const readPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const muteTexture = makeTexture(1024, 736);
  const readTexture = makeTexture(1024, 736);
  drawMuteLabel(muteTexture.image as HTMLCanvasElement);
  const labelBase = { roughness: 0.82, metalness: 0, envMapIntensity: 0.5 } as const;
  const muteMaterial = new THREE.MeshStandardMaterial({ ...labelBase, map: muteTexture, clippingPlanes: [mutePlane] });
  const readMaterial = new THREE.MeshStandardMaterial({ ...labelBase, map: readTexture, clippingPlanes: [readPlane] });
  const muteLabel = new THREE.Mesh(labelGeometry, muteMaterial);
  const readLabel = new THREE.Mesh(labelGeometry, readMaterial);
  muteLabel.position.y = readLabel.position.y = LABEL_Y;
  bottle.add(muteLabel, readLabel);

  // L'étiquette lue utilise les polices de la page : on attend qu'elles soient chargées.
  let disposed = false;
  const paintReadLabel = () => {
    if (disposed) return;
    drawReadLabel(readTexture.image as HTMLCanvasElement, options.displayFont, options.monoFont);
    readTexture.needsUpdate = true;
  };
  paintReadLabel();
  Promise.all([
    document.fonts.load(`italic 400 92px ${options.displayFont}`),
    document.fonts.load(`400 92px ${options.displayFont}`),
    document.fonts.load(`500 25px ${options.monoFont}`),
  ])
    .then(paintReadLabel)
    .catch(() => undefined);

  /* ── Faisceau de lecture ───────────────────────────────────── */
  const beam = new THREE.Group();
  const beamMaterial = new THREE.MeshBasicMaterial({ color: "#f0cf85", transparent: true, opacity: 0, toneMapped: false });
  const beamRing = new THREE.Mesh(new THREE.TorusGeometry(BODY_RADIUS + 0.035, 0.0055, 8, 96), beamMaterial);
  beamRing.rotation.x = Math.PI / 2;
  const haloMaterial = new THREE.MeshBasicMaterial({
    color: "#c2a056",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(BODY_RADIUS + 0.04, BODY_RADIUS + 0.5, 96, 1), haloMaterial);
  halo.rotation.x = -Math.PI / 2;
  beam.add(beamRing, halo);
  bottle.add(beam);

  /* ── Poussière de cave ─────────────────────────────────────── */
  const MOTES = 140;
  const rand = seeded(23);
  const motePositions = new Float32Array(MOTES * 3);
  const moteSeeds = new Float32Array(MOTES);
  for (let i = 0; i < MOTES; i++) {
    motePositions[i * 3] = (rand() - 0.5) * 4.4;
    motePositions[i * 3 + 1] = rand() * 3.6 - 0.3;
    motePositions[i * 3 + 2] = (rand() - 0.5) * 2.6;
    moteSeeds[i] = rand() * Math.PI * 2;
  }
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
  const moteMaterial = new THREE.PointsMaterial({
    color: "#e6c98a",
    size: 0.016,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const motes = new THREE.Points(moteGeometry, moteMaterial);
  scene.add(motes);

  /* ── Lumière : une lampe tenue par le pointeur, un contre-jour qui dessine la silhouette ── */
  const lamp = new THREE.PointLight("#ffcf8f", 0, 9, 1.6);
  scene.add(lamp);
  const rim = new THREE.DirectionalLight("#d9b56a", 1.6);
  rim.position.set(-3.2, 2.4, -3);
  scene.add(rim);
  const rimRight = new THREE.DirectionalLight("#7a1e2c", 1.1);
  rimRight.position.set(3.4, 0.6, -2.4);
  scene.add(rimRight);

  /* ── État ──────────────────────────────────────────────────── */
  const target = { progress: options.reducedMotion ? 0.64 : 0, px: 0.35, py: 0.25 };
  const current = { progress: target.progress, px: 0, py: 0 };

  const onPointerMove = (event: PointerEvent) => {
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    target.px = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1.6, 1.6);
    target.py = THREE.MathUtils.clamp(-(((event.clientY - rect.top) / rect.height) * 2 - 1), -1.3, 1.3);
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // La bouteille tient en hauteur ; sur une boîte étroite on recule pour garder le halo.
    const half = THREE.MathUtils.degToRad(camera.fov) / 2;
    const fitHeight = (BOTTLE_HEIGHT * 0.6) / Math.tan(half);
    const fitWidth = 0.95 / (Math.tan(half) * camera.aspect);
    camera.position.set(0, 0.12, Math.max(fitHeight, fitWidth));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();

  let onScreen = true;
  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
  });
  intersection.observe(host);

  const clock = new THREE.Clock();
  let elapsed = 0;
  const frame = () => {
    if (!onScreen || document.hidden) {
      clock.getDelta();
      return;
    }
    const dt = Math.min(clock.getDelta(), 1 / 20);
    elapsed += options.reducedMotion ? 0 : dt;

    current.progress = damp(current.progress, target.progress, 9, dt);
    current.px = damp(current.px, target.px, 5, dt);
    current.py = damp(current.py, target.py, 5, dt);
    const p = current.progress;

    const scan = smoothstep(0.36, 0.56, p);
    const light = smoothstep(0.34, 0.58, p);
    const proof = smoothstep(0.7, 0.96, p);

    // Bouteille : centrée sur l'origine, regard qui suit la lampe, quart de tour pour la preuve.
    bottle.position.y = -BOTTLE_HEIGHT / 2 + Math.sin(elapsed * 0.6) * 0.012;
    bottle.rotation.y = current.px * 0.3 + Math.sin(elapsed * 0.35) * 0.07 + proof * 0.3;
    bottle.rotation.z = current.px * -0.025;

    // Le faisceau descend du haut au bas de l'étiquette ; les plans de coupe le suivent.
    const top = LABEL_Y + LABEL_HEIGHT / 2 + 0.06;
    const bottom = LABEL_Y - LABEL_HEIGHT / 2 - 0.06;
    const beamLocal = THREE.MathUtils.lerp(top, bottom, scan);
    const beamWorld = bottle.position.y + beamLocal;
    mutePlane.constant = beamWorld;
    readPlane.constant = -beamWorld;
    beam.position.y = beamLocal;
    const beamOn = Math.sin(Math.PI * THREE.MathUtils.clamp(scan, 0, 1)) ** 0.5 || 0;
    beamMaterial.opacity = beamOn;
    haloMaterial.opacity = beamOn * 0.34;

    // Pénombre → pleine lumière.
    scene.environmentIntensity = THREE.MathUtils.lerp(0.07, 0.62, light);
    lamp.position.set(current.px * 2.3, current.py * 1.5, 2.1);
    lamp.intensity = THREE.MathUtils.lerp(13, 5, light);
    rim.intensity = THREE.MathUtils.lerp(1.5, 2.4, light);
    moteMaterial.opacity = THREE.MathUtils.lerp(0.55, 0.22, light);

    if (!options.reducedMotion) {
      const positions = moteGeometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < MOTES; i++) {
        const y = positions.getY(i) + dt * (0.02 + (moteSeeds[i] % 1) * 0.03);
        positions.setY(i, y > 3.3 ? -0.3 : y);
        positions.setX(i, positions.getX(i) + Math.sin(elapsed * 0.4 + moteSeeds[i]) * dt * 0.02);
      }
      positions.needsUpdate = true;
    }
    motes.position.y = -BOTTLE_HEIGHT / 2;

    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(frame);

  return {
    setProgress(value: number) {
      if (!options.reducedMotion) target.progress = THREE.MathUtils.clamp(value, 0, 1);
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      window.removeEventListener("pointermove", onPointerMove);
      resizeObserver.disconnect();
      intersection.disconnect();
      [glassGeometry, labelGeometry, moteGeometry, capsule.geometry, capsuleRing.geometry, beamRing.geometry, halo.geometry].forEach(
        (geometry) => geometry.dispose(),
      );
      [glassMaterial, capsuleMaterial, capsuleRing.material, muteMaterial, readMaterial, beamMaterial, haloMaterial, moteMaterial].forEach(
        (material) => (material as THREE.Material).dispose(),
      );
      muteTexture.dispose();
      readTexture.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      const holder = window as unknown as { __gl?: THREE.WebGLRenderer };
      if (holder.__gl === renderer) delete holder.__gl;
    },
  };
}
