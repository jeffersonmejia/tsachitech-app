import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, RotateCcw } from 'lucide-react';

function makeLabel(text: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(14,34,30,.84)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 112, 28);
  ctx.fill();
  ctx.fillStyle = '#e7efdc';
  ctx.font = '700 42px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 64);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(7.2, 1.8, 1);
  return sprite;
}

function buildScene(scene: THREE.Scene) {
  scene.background = new THREE.Color('#c7d8da');
  scene.fog = new THREE.Fog('#c7d8da', 85, 190);
  scene.add(new THREE.HemisphereLight('#e9f2f0', '#686554', 2.35));
  const sun = new THREE.DirectionalLight('#fff3d9', 3.6);
  sun.position.set(-12, 24, 10);
  sun.castShadow = true;
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 160), new THREE.MeshStandardMaterial({ color: '#77796e', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  scene.add(ground);

  const asphalt = new THREE.MeshStandardMaterial({ color: '#343b3c', roughness: 0.94 });
  // Multi-arm traffic circle: the monument sits in a landscaped center island
  // and the broad avenues radiate toward Quito, Quinindé and Los Colonos.
  const road = new THREE.Mesh(new THREE.CircleGeometry(35, 112), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.position.y = -0.04;
  road.receiveShadow = true;
  scene.add(road);
  const addRoadArm = (angle: number, length = 82, width = 16) => {
    const arm = new THREE.Mesh(new THREE.PlaneGeometry(width, length), asphalt);
    arm.rotation.x = -Math.PI / 2;
    arm.rotation.z = -angle;
    arm.position.set(Math.sin(angle) * (35 + length / 2 - 4), -0.035, Math.cos(angle) * (35 + length / 2 - 4));
    arm.receiveShadow = true;
    scene.add(arm);
    // Center dash marks out along each radial approach.
    for (let d = 38; d < length + 25; d += 6) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.18), new THREE.MeshBasicMaterial({ color: '#e9dfb8' }));
      stripe.rotation.x = -Math.PI / 2;
      stripe.rotation.z = -angle;
      stripe.position.set(Math.sin(angle) * d, 0.015, Math.cos(angle) * d);
      scene.add(stripe);
    }
  };
  const arms = [0.0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI * 0.77];
  arms.forEach((angle) => addRoadArm(angle, 82, angle === Math.PI * 0.77 ? 19 : 16));
  // Terracotta pedestrian ring visible in the aerial reference.
  const terracottaRing = new THREE.Mesh(new THREE.RingGeometry(16.2, 23.8, 112), new THREE.MeshStandardMaterial({ color: '#c9825e', roughness: 0.95, side: THREE.DoubleSide }));
  terracottaRing.rotation.x = -Math.PI / 2;
  terracottaRing.position.y = 0.12;
  scene.add(terracottaRing);
  // A bright concrete curb defines the circular landscaped island.
  const curb = new THREE.Mesh(new THREE.TorusGeometry(16.1, 0.48, 8, 112), new THREE.MeshStandardMaterial({ color: '#d3c9b5', roughness: 0.85 }));
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.16;
  scene.add(curb);

  // Central monument and its broad, circular stepped plinth, matching the supplied reference photo.
  const island = new THREE.Mesh(new THREE.CylinderGeometry(15.9, 16.2, 0.3, 112), new THREE.MeshStandardMaterial({ color: '#718650', roughness: 1 }));
  island.position.y = 0.02;
  scene.add(island);
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#cbc6b5', roughness: 0.7 });
  for (let i = 0; i < 3; i++) {
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(7.4 - i * 0.55, 7.7 - i * 0.55, 0.48, 64), plinthMat);
    tier.position.set(0, 0.25 + i * 0.47, 0);
    tier.castShadow = tier.receiveShadow = true;
    scene.add(tier);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.0, 0.48, 64), new THREE.MeshStandardMaterial({ color: '#d9c8a8' }));
  top.position.set(0, 1.72, 0);
  scene.add(top);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.12, 64), new THREE.MeshStandardMaterial({ color: '#4e9da6', metalness: 0.24, roughness: 0.24 }));
  water.position.set(0, 2.02, 0);
  scene.add(water);
  // Blue mosaic bands echo the photographed fountain base.
  for (let i = 0; i < 2; i++) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(7.43 - i * 0.55, 7.43 - i * 0.55, 0.13, 64), new THREE.MeshStandardMaterial({ color: '#398ca8', roughness: 0.42, metalness: 0.18 }));
    band.position.set(0, 0.26 + i * 0.47, 0);
    scene.add(band);
  }
  const statueMat = new THREE.MeshStandardMaterial({ color: '#242b2a', metalness: 0.55, roughness: 0.4 });
  const horse = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.6, 5, 12), statueMat);
  horse.rotation.z = Math.PI / 2;
  horse.position.set(0, 3.0, 0);
  horse.castShadow = true;
  scene.add(horse);
  const rider = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.65, 5, 12), statueMat);
  rider.position.set(0, 3.95, 0);
  rider.castShadow = true;
  scene.add(rider);
  const monumentLabel = makeLabel('SUEÑO DE BOLÍVAR');
  monumentLabel.position.set(0, 7.2, 0);
  scene.add(monumentLabel);

  // Raised sidewalks, planted medians, palms and simple roadside buildings.
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#c8bca6', roughness: 0.95 });
  for (const [x, z, w, d] of [[0, 28, 17, 2], [28, 0, 2, 17], [0, -28, 17, 2], [-28, 0, 2, 17]] as const) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), sidewalkMat);
    walk.position.set(x, 0.04, z);
    walk.receiveShadow = true;
    scene.add(walk);
  }
  const lawnMat = new THREE.MeshStandardMaterial({ color: '#718b53', roughness: 1 });
  // Four pink paths lead from the outer ring toward the fountain, with lawn panels between.
  const pathMat = new THREE.MeshStandardMaterial({ color: '#d8a084', roughness: 0.95 });
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const path = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 13.4), pathMat);
    path.rotation.x = -Math.PI / 2;
    path.rotation.z = -angle;
    path.position.set(Math.sin(angle) * 9.8, 0.19, Math.cos(angle) * 9.8);
    scene.add(path);
  }
  // Small curved flower beds and palms distributed around the landscaped center.
  for (const angle of [0.45, 1.25, 2.15, 3.35, 4.2, 5.25]) {
    const x = Math.sin(angle) * 11.7;
    const z = Math.cos(angle) * 11.7;
    const flowerBed = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.28, 6, 20), new THREE.MeshStandardMaterial({ color: '#d7c6a0', roughness: 1 }));
    flowerBed.rotation.x = Math.PI / 2;
    flowerBed.position.set(x, 0.24, z);
    scene.add(flowerBed);
    for (const dx of [-1.1, 1.1]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.23, 3.1, 8), new THREE.MeshStandardMaterial({ color: '#6c5138' }));
      trunk.position.set(x + dx, 1.6, z);
      trunk.castShadow = true;
      scene.add(trunk);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), new THREE.MeshStandardMaterial({ color: '#426d47', roughness: 1 }));
      crown.scale.set(1.2, 0.45, 1.2);
      crown.position.set(x + dx, 3.25, z);
      scene.add(crown);
    }
  }
  const buildingMats = ['#d9d5c7', '#becac2', '#d7c6ac'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
  for (let i = 0; i < 7; i++) {
    const h = 4 + (i % 3) * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(5 + (i % 2), h, 5), buildingMats[i % buildingMats.length]);
    b.position.set(-65 + i * 21, h / 2, -72);
    b.castShadow = b.receiveShadow = true;
    scene.add(b);
    for (let j = 0; j < 3; j++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.1), new THREE.MeshBasicMaterial({ color: '#7da2a1' }));
      win.position.set(b.position.x - 1.2 + j * 1.2, Math.min(h - 0.8, 2.4), -69.48);
      scene.add(win);
    }
  }
  // Conceptual open sinkhole on the nearby Los Colonos road, shown with a broken asphalt rim.
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 2.25, 1.6, 48, 1, true), new THREE.MeshStandardMaterial({ color: '#171b1b', side: THREE.DoubleSide, roughness: 1 }));
  hole.position.set(45, -0.64, 0);
  scene.add(hole);
  const pitFloor = new THREE.Mesh(new THREE.CircleGeometry(2.25, 48), new THREE.MeshStandardMaterial({ color: '#171211', roughness: 1 }));
  pitFloor.rotation.x = -Math.PI / 2;
  pitFloor.position.set(45, -1.43, 0);
  scene.add(pitFloor);
  const rimMat = new THREE.MeshStandardMaterial({ color: '#514943', roughness: 1 });
  for (let i = 0; i < 13; i++) {
    const a = i / 13 * Math.PI * 2;
    const arc = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.38), rimMat);
    arc.position.set(45 + Math.cos(a) * 3.0, 0.12, Math.sin(a) * 3.0);
    arc.rotation.y = -a;
    scene.add(arc);
  }
  const hazard = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 4), new THREE.MeshStandardMaterial({ color: '#f08c32' }));
  hazard.position.set(40.7, 0.55, -3.3);
  scene.add(hazard);
  const hazard2 = hazard.clone();
  hazard2.position.set(49.3, 0.55, 3.3);
  scene.add(hazard2);
  const pitLabel = makeLabel('SOCAVÓN · AV. LOS COLONOS');
  pitLabel.scale.set(7, 1.75, 1);
  pitLabel.position.set(45, 4.0, 0);
  scene.add(pitLabel);
}

export function SuenoBolivarScene({ onBack }: { onBack: () => void }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<{ reset: () => void } | null>(null);
  const [sceneError, setSceneError] = useState<string | null>(null);
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    let scene: THREE.Scene;
    let camera: THREE.PerspectiveCamera;
    let observer: ResizeObserver | null = null;
    let frame = 0;
    let disposed = false;
    try {
    scene = new THREE.Scene();
    buildScene(scene);
    const width = Math.max(mount.clientWidth, window.innerWidth, 320);
    const height = Math.max(mount.clientHeight, window.innerHeight, 240);
    camera = new THREE.PerspectiveCamera(43, width / height, 0.1, 150);
    const initialPos = new THREE.Vector3(37, 46, 61);
    const initialTarget = new THREE.Vector3(0, 1.2, 0);
    camera.position.copy(initialPos);
    camera.lookAt(initialTarget);
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);
    const target = new THREE.Vector3(...initialTarget.toArray());
    let dragging = false;
    let previousX = 0;
    let previousY = 0;
    let azimuth = Math.atan2(initialPos.x, initialPos.z);
    let polar = Math.acos((initialPos.y - target.y) / initialPos.distanceTo(target));
    let radius = initialPos.distanceTo(target);
    const updateCamera = () => {
      polar = Math.max(0.22, Math.min(1.35, polar));
      radius = Math.max(28, Math.min(110, radius));
      camera.position.set(target.x + radius * Math.sin(polar) * Math.sin(azimuth), target.y + radius * Math.cos(polar), target.z + radius * Math.sin(polar) * Math.cos(azimuth));
      camera.lookAt(target);
    };
    const down = (e: PointerEvent) => { dragging = true; previousX = e.clientX; previousY = e.clientY; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!dragging) return; azimuth -= (e.clientX - previousX) * 0.006; polar -= (e.clientY - previousY) * 0.005; previousX = e.clientX; previousY = e.clientY; updateCamera(); };
    const up = () => { dragging = false; };
    const wheel = (e: WheelEvent) => { radius += e.deltaY * 0.025; updateCamera(); };
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointermove', move);
    renderer.domElement.addEventListener('pointerup', up);
    renderer.domElement.addEventListener('pointercancel', up);
    renderer.domElement.addEventListener('wheel', wheel, { passive: true });
    controlsRef.current = { reset: () => { azimuth = Math.atan2(initialPos.x, initialPos.z); polar = Math.acos((initialPos.y - target.y) / radius); radius = initialPos.distanceTo(initialTarget); target.copy(initialTarget); updateCamera(); } };
    const resize = () => { if (!mount) return; camera.aspect = mount.clientWidth / mount.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(mount.clientWidth, mount.clientHeight); };
    observer = new ResizeObserver(resize);
    observer.observe(mount);
    const render = () => { frame = requestAnimationFrame(render); renderer.render(scene, camera); };
    render();
    return () => { disposed = true; cancelAnimationFrame(frame); observer?.disconnect(); renderer.domElement.removeEventListener('pointerdown', down); renderer.domElement.removeEventListener('pointermove', move); renderer.domElement.removeEventListener('pointerup', up); renderer.domElement.removeEventListener('pointercancel', up); renderer.domElement.removeEventListener('wheel', wheel); renderer.dispose(); scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) { o.geometry?.dispose(); const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach((m) => { if (m instanceof THREE.SpriteMaterial) m.map?.dispose(); m.dispose(); }); } }); if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement); };
    } catch (error) {
      if (!disposed) setSceneError(error instanceof Error ? error.message : 'No se pudo iniciar la escena 3D.');
      return () => { disposed = true; cancelAnimationFrame(frame); observer?.disconnect(); };
    }
  }, []);

  return <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#152d2a] text-white">
    <div ref={mountRef} className="absolute inset-0 touch-none" />
    {sceneError && <div className="absolute inset-0 grid place-items-center bg-[#152d2a] px-6 text-center"><div className="max-w-md rounded-2xl border border-white/15 bg-white/10 p-6"><p className="text-lg font-bold">No se pudo iniciar la vista 3D</p><p className="mt-2 text-sm text-white/70">Este navegador no pudo crear el contexto gráfico necesario. Recarga la página o prueba con la aceleración de hardware activada.</p><p className="mt-3 break-words text-[10px] text-white/45">{sceneError}</p></div></div>}
    <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 bg-gradient-to-b from-[#101c1c]/85 to-transparent px-4 pb-9 pt-5 sm:px-7">
      <button onClick={onBack} className="rounded-full border border-white/20 bg-[#132824]/80 px-4 py-2.5 text-sm font-semibold backdrop-blur"><ArrowLeft className="mr-2 inline h-4 w-4" />Volver</button>
      <div className="rounded-full border border-white/20 bg-[#132824]/80 px-4 py-2.5 text-center backdrop-blur"><p className="text-xs font-extrabold tracking-[.12em]">SUEÑO DE BOLÍVAR</p><p className="mt-0.5 text-[10px] text-white/65">Santo Domingo · recreación a partir de referencia aérea</p></div>
      <button onClick={() => controlsRef.current?.reset()} aria-label="Restablecer vista" className="rounded-full border border-white/20 bg-[#132824]/80 p-3 backdrop-blur"><RotateCcw className="h-4 w-4" /></button>
    </header>
    <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/15 bg-[#132824]/85 px-4 py-2.5 text-center text-[10px] leading-4 text-white/75 backdrop-blur sm:text-xs">Arrastra para girar · rueda o pellizca para acercar · socavón aproximado en Av. Los Colonos</div>
  </main>;
}
