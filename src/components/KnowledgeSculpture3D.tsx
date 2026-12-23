import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

interface KnowledgeSculpture3DProps {
  /** Average learner difficulty (1–5) to gently tune active orbital nodes */
  level?: number;
  /** Overall accuracy (0–100) for calm visual state feedback */
  accuracy?: number | null;
  className?: string;
}

const _color = new THREE.Color();
const _dummy = new THREE.Object3D();

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      8,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, "rgba(15, 23, 42, 0.22)");
    grad.addColorStop(0.45, "rgba(29, 78, 216, 0.08)");
    grad.addColorStop(1, "rgba(241, 245, 249, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSubtleGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#F4F7FC";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1;
    const step = 32;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    // Fine cobalt crosshairs every 4 cells
    ctx.strokeStyle = "rgba(29, 78, 216, 0.22)";
    ctx.lineWidth = 1.5;
    for (let x = step * 2; x < size; x += step * 4) {
      for (let y = step * 2; y < size; y += step * 4) {
        ctx.beginPath();
        ctx.moveTo(x - 4, y);
        ctx.lineTo(x + 4, y);
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x, y + 4);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function KnowledgeSculpture3D({
  level = 2.5,
  accuracy = null,
  className = "",
}: KnowledgeSculpture3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement("canvas").getContext("webgl2");
        if (!probe) return true;
        const ext = probe.getExtension("WEBGL_debug_renderer_info");
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension("WEBGL_lose_context")?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initialW = container.clientWidth || 520;
    const initialH = container.clientHeight || 380;
    renderer.setSize(initialW, initialH);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5fc);
    scene.fog = new THREE.Fog(0xf1f5fc, 8, 19);

    const camera = new THREE.PerspectiveCamera(
      36,
      initialW / initialH,
      0.1,
      50
    );
    camera.position.set(0, 0.9, 6.2);
    camera.lookAt(0, 0.05, 0);

    // Studio environment map for realistic glass & brushed silver reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Warm/cool balanced 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0xdbe3ee, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff8ef, 2.2);
    keyLight.position.set(4.5, 6, 5);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 18;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.25);
    rimLight.position.set(-4.5, 2.5, -4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xffffff, 0.7);
    fillLight.position.set(-3, -2, 3.5);
    scene.add(fillLight);

    // Architectural studio floor plane with subtle blue-gray grid
    const gridTex = createSubtleGridTexture();
    gridTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floorGeo = new THREE.PlaneGeometry(18, 18);
    const floorMat = new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.02;
    floor.receiveShadow = true;
    scene.add(floor);

    // Soft contact shadow directly under sculpture
    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(4.4, 4.4);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.0;
    scene.add(shadowPlane);

    // Composite hero group — Adaptive Knowledge Orrery (10+ distinct parts)
    const sculpture = new THREE.Group();
    sculpture.position.y = 0.1;
    scene.add(sculpture);

    // Materials with clear roughness/metalness contrast
    const cobaltMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      metalness: 0.65,
      roughness: 0.24,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    const deepCobaltMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e3a8a,
      metalness: 0.45,
      roughness: 0.35,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.22,
    });

    const ceramicMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.04,
      roughness: 0.58,
    });

    const brushedSilverMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.22,
      anisotropy: 0.7,
    });

    const glassShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xeff6ff,
      metalness: 0.0,
      roughness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.92,
      transparent: true,
      opacity: isSoftwareGl ? 0.3 : 1,
      ior: 1.48,
      thickness: 0.9,
      clearcoat: 1.0,
      depthWrite: false,
    });

    const skyAccentMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      metalness: 0.28,
      roughness: 0.3,
    });

    const emeraldNodeMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      metalness: 0.25,
      roughness: 0.32,
    });

    // 1. Inner pulsing cobalt octahedron core
    const innerCoreGeo = new THREE.OctahedronGeometry(0.56, 0);
    const innerCore = new THREE.Mesh(innerCoreGeo, deepCobaltMat);
    innerCore.castShadow = true;
    sculpture.add(innerCore);

    // 2. Sculpted inner chamfered collar frame (Torus)
    const coreCollarGeo = new THREE.TorusGeometry(0.76, 0.045, 20, 64);
    const coreCollar = new THREE.Mesh(coreCollarGeo, brushedSilverMat);
    coreCollar.rotation.x = Math.PI / 2.6;
    coreCollar.castShadow = true;
    sculpture.add(coreCollar);

    // 3. Outer faceted optical glass dodecahedron
    const shellGeo = new THREE.DodecahedronGeometry(1.06, 0);
    const glassShell = new THREE.Mesh(shellGeo, glassShellMat);
    glassShell.renderOrder = 2;
    sculpture.add(glassShell);

    // 4. Precision hairline edge wireframe on outer polyhedron
    const shellEdgesGeo = new THREE.EdgesGeometry(shellGeo);
    const shellEdgesMat = new THREE.LineBasicMaterial({
      color: 0x1d4ed8,
      transparent: true,
      opacity: 0.32,
    });
    const shellEdges = new THREE.LineSegments(shellEdgesGeo, shellEdgesMat);
    shellEdges.scale.setScalar(1.004);
    sculpture.add(shellEdges);

    // 5. Three layered precision orbital rings (silver + cobalt)
    const ring1Geo = new THREE.TorusGeometry(1.48, 0.024, 16, 96);
    const ring1 = new THREE.Mesh(ring1Geo, brushedSilverMat);
    ring1.rotation.set(Math.PI / 3.1, 0.25, 0);
    ring1.castShadow = true;
    sculpture.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(1.76, 0.018, 16, 96);
    const ring2 = new THREE.Mesh(ring2Geo, cobaltMetalMat);
    ring2.rotation.set(-Math.PI / 3.8, -0.55, 0.35);
    ring2.castShadow = true;
    sculpture.add(ring2);

    const ring3Geo = new THREE.TorusGeometry(2.04, 0.012, 12, 96);
    const ring3 = new THREE.Mesh(ring3Geo, brushedSilverMat);
    ring3.rotation.set(Math.PI / 2.15, 0.15, -0.4);
    sculpture.add(ring3);

    // 6. Five distinct polyhedral mastery satellites (Levels 1–5)
    const satGeos = [
      new THREE.SphereGeometry(0.16, 24, 24),
      new THREE.TetrahedronGeometry(0.21, 0),
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.OctahedronGeometry(0.2, 0),
      new THREE.IcosahedronGeometry(0.2, 0),
    ];

    const satSpecs = [
      { radius: 1.48, speed: 0.55, phase: 0.3, tiltX: Math.PI / 3.1, tiltY: 0.25, mat: ceramicMat },
      { radius: 1.48, speed: 0.45, phase: 3.4, tiltX: Math.PI / 3.1, tiltY: 0.25, mat: skyAccentMat },
      { radius: 1.76, speed: -0.38, phase: 1.1, tiltX: -Math.PI / 3.8, tiltY: -0.55, mat: cobaltMetalMat },
      { radius: 1.76, speed: -0.38, phase: 4.3, tiltX: -Math.PI / 3.8, tiltY: -0.55, mat: emeraldNodeMat },
      { radius: 2.04, speed: 0.29, phase: 2.2, tiltX: Math.PI / 2.15, tiltY: 0.15, mat: ceramicMat },
    ];

    const satellites: Array<{
      group: THREE.Group;
      mesh: THREE.Mesh;
      cap: THREE.Mesh;
      radius: number;
      speed: number;
      phase: number;
      activeMat: THREE.Material;
    }> = [];

    const capGeo = new THREE.TorusGeometry(0.22, 0.012, 10, 32);

    satSpecs.forEach((spec, idx) => {
      const orbitPivot = new THREE.Group();
      orbitPivot.rotation.set(spec.tiltX, spec.tiltY, 0);
      sculpture.add(orbitPivot);

      const nodeGroup = new THREE.Group();
      const mesh = new THREE.Mesh(satGeos[idx], spec.mat);
      mesh.castShadow = true;
      nodeGroup.add(mesh);

      // Precision metallic halo collar around each node
      const cap = new THREE.Mesh(capGeo, brushedSilverMat);
      cap.rotation.x = Math.PI / 2;
      cap.scale.setScalar(idx === 4 ? 1.15 : 0.92);
      nodeGroup.add(cap);

      orbitPivot.add(nodeGroup);
      satellites.push({
        group: nodeGroup,
        mesh,
        cap,
        radius: spec.radius,
        speed: spec.speed,
        phase: spec.phase,
        activeMat: spec.mat,
      });
    });

    // 7. Ambient architectural floating dust nodes via InstancedMesh
    const dotCount = 32;
    const dotGeo = new THREE.SphereGeometry(0.032, 10, 10);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.2,
    });
    const instancedDots = new THREE.InstancedMesh(dotGeo, dotMat, dotCount);
    instancedDots.frustumCulled = false;

    const dotParams: Array<{
      r: number;
      y: number;
      angle: number;
      speed: number;
      scale: number;
    }> = [];

    const palette = [0x1d4ed8, 0x60a5fa, 0x94a3b8, 0x059669];
    for (let i = 0; i < dotCount; i++) {
      const r = 2.15 + (i % 7) * 0.28;
      const y = ((i * 1.37) % 3.2) - 1.5;
      const angle = (i / dotCount) * Math.PI * 2;
      const scale = 0.65 + (i % 5) * 0.2;
      dotParams.push({
        r,
        y,
        angle,
        speed: 0.06 + (i % 4) * 0.025,
        scale,
      });
      _dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      instancedDots.setMatrixAt(i, _dummy.matrix);
      _color.setHex(palette[i % palette.length]);
      instancedDots.setColorAt(i, _color);
    }
    instancedDots.instanceMatrix.needsUpdate = true;
    if (instancedDots.instanceColor) instancedDots.instanceColor.needsUpdate = true;
    instancedDots.computeBoundingSphere();
    scene.add(instancedDots);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth interactive drag & hover parallax state
    let pointerX = 0;
    let pointerY = 0;
    let isDragging = false;
    let lastDragX = 0;
    let lastDragY = 0;
    let userRotY = 0;
    let userRotX = 0;
    let curRotY = 0;
    let curRotX = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      renderer.domElement.style.cursor = "grabbing";
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      }
      if (isDragging) {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - lastDragY;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        userRotY += dx * 0.0085;
        userRotX = THREE.MathUtils.clamp(userRotX + dy * 0.006, -0.7, 0.7);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      renderer.domElement.style.cursor = "grab";
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };

    const onPointerLeave = () => {
      if (!isDragging) {
        pointerX = 0;
        pointerY = 0;
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(100, Math.floor(entry.contentRect.width));
      const h = Math.max(100, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop with software WebGL pacing
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateScene(now: number) {
      const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!prefersReduced) {
        elapsed += delta * (0.85 + Math.min(5, levelRef.current) * 0.06);
      }

      // Smooth damped parallax + drag rotation
      const targetY = userRotY + pointerX * 0.28;
      const targetX = userRotX + pointerY * 0.16;
      curRotY = THREE.MathUtils.damp(curRotY, targetY, 5.5, delta);
      curRotX = THREE.MathUtils.damp(curRotX, targetX, 5.5, delta);

      sculpture.rotation.y = curRotY + elapsed * 0.14;
      sculpture.rotation.x = curRotX + Math.sin(elapsed * 0.4) * 0.08;
      sculpture.position.y = 0.08 + Math.sin(elapsed * 0.9) * 0.11;

      // Subtle breathing scale & shadow softness tied to height
      const shadowScale = 1 - Math.sin(elapsed * 0.9) * 0.08;
      shadowPlane.scale.setScalar(shadowScale);

      // Counter-rotating core & collars
      innerCore.rotation.y = -elapsed * 0.55;
      innerCore.rotation.x = elapsed * 0.35;
      coreCollar.rotation.z = elapsed * 0.45;
      ring1.rotation.z = elapsed * 0.22;
      ring2.rotation.z = -elapsed * 0.18;
      ring3.rotation.z = elapsed * 0.11;

      // Orbit satellites smoothly along their tracks
      const activeLevel = Math.round(levelRef.current);
      for (let i = 0; i < satellites.length; i++) {
        const sat = satellites[i];
        const a = sat.phase + elapsed * sat.speed;
        sat.group.position.set(
          Math.cos(a) * sat.radius,
          Math.sin(a) * sat.radius,
          0
        );
        sat.mesh.rotation.x = elapsed * (0.5 + i * 0.08);
        sat.mesh.rotation.y = elapsed * (0.4 + i * 0.05);
        sat.cap.rotation.z = -elapsed * 0.6;
        const pulse = i < activeLevel ? 1.08 + Math.sin(elapsed * 2 + i) * 0.05 : 0.86;
        sat.group.scale.setScalar(pulse);
      }

      // Gently drift ambient nodes
      for (let i = 0; i < dotCount; i++) {
        const d = dotParams[i];
        const ang = d.angle + elapsed * d.speed;
        const yy = d.y + Math.sin(elapsed * 0.7 + i) * 0.12;
        _dummy.position.set(Math.cos(ang) * d.r, yy, Math.sin(ang) * d.r);
        _dummy.scale.setScalar(d.scale);
        _dummy.updateMatrix();
        instancedDots.setMatrixAt(i, _dummy.matrix);
      }
      instancedDots.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
    }

    function tick() {
      if (disposed) return;
      updateScene(performance.now());
      if (prefersReduced) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      gridTex.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#EFF6FF] via-[#F8FAFC] to-[#E2E8F0] border border-[#E5E9F0] p-8 text-center ${className}`}
      >
        <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#3B82F6] rotate-12 shadow-xl mb-4" />
        <p className="font-display text-lg font-semibold text-[#111827]">
          Adaptive Knowledge Engine
        </p>
        <p className="text-xs text-[#6B7280] mt-1">
          Scales dynamically across Levels 1–5
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border border-[#DDE5F0] bg-[#F1F5FC] shadow-[0_20px_50px_-24px_rgba(29,78,216,0.22)] ${className}`}
    >
      {/* Dedicated isolated mount ref for WebGL canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Quiet solid-tinted DOM caption (zero backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-medium text-[#475569]">
        <span className="px-2.5 py-1 rounded-md bg-white/90 border border-[#E2E8F0]">
          Drag to rotate
        </span>
        <span className="px-2.5 py-1 rounded-md bg-white/90 border border-[#E2E8F0] font-mono tabular-nums">
          Level {level.toFixed(1)}
          {accuracy !== null ? ` · ${accuracy}% acc` : " · Adaptive"}
        </span>
      </div>
    </div>
  );
}
