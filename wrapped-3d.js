/* Cinematic 3D reading constellation. Three.js and the bloom chain load on demand. */
(() => {
  "use strict";

  const button = document.getElementById("wrapped-3d-open");
  const stage = document.getElementById("wrapped-3d-stage");
  const dataNode = document.getElementById("wrapped-3d-data");
  if (!button || !stage || !dataNode) return;

  const closeButton = stage.querySelector("[data-wrapped-3d-close]");
  const fullscreenButton = stage.querySelector("[data-wrapped-3d-fullscreen]");
  const canvas = stage.querySelector("canvas");
  const labelLayer = stage.querySelector(".wrapped-3d-labels");
  const status = stage.querySelector("[data-wrapped-3d-status]");
  const data = JSON.parse(dataNode.textContent || "{}");
  const books = Array.isArray(data.books) ? data.books.slice(0, 9) : [];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lensColors = {
    Interpretation: 0xb08a4a, Character: 0xa78bfa, Narration: 0x9bb0d1,
    Setting: 0xd6b36a, Structure: 0x8ab0bc, Imagery: 0xc77d59,
    Style: 0xd19bb0, Theme: 0x7fb18a, Conflict: 0xc96b5c, Pacing: 0xb5a36a,
  };
  const fallbackColors = [0xb08a4a, 0x9b7bd4, 0x7fb18a, 0xc77d59, 0x8ab0bc];
  let THREE;
  let scene;
  let camera;
  let renderer;
  let composer;
  let bloom;
  let group;
  let central;
  let planets = [];
  let labels = [];
  let running = false;
  let frame = 0;
  let resizeObserver = null;
  let clock;
  let pointer = { x: 0, y: 0 };
  let targetRotation = { x: 0, y: 0 };
  let dragging = false;
  let dragStart = null;
  let hovered = null;
  let raycaster;
  let cameraTargetZ = 650;
  let cameraTargetY = 168;

  function makeGlowTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.18, "rgba(255,242,205,.9)");
    grad.addColorStop(0.45, "rgba(255,205,125,.28)");
    grad.addColorStop(1, "rgba(255,190,90,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function makeNebulaTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 38; i += 1) {
      const x = (i * 97) % 512;
      const y = (i * 173 + 80) % 512;
      const r = 35 + (i % 7) * 18;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, i % 3 === 0 ? "rgba(191,135,255,.18)" : i % 3 === 1 ? "rgba(255,174,116,.12)" : "rgba(107,128,255,.12)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function makePlanetTexture(base, seed) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#e8dfd0";
    g.fillRect(0, 0, 512, 256);
    const baseColor = "#" + base.toString(16).padStart(6, "0");
    g.globalAlpha = 0.65;
    g.fillStyle = baseColor;
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 36; i += 1) {
      const y = (i * 31 + seed * 17) % 256;
      const h = 2 + (i % 6) * 2.5;
      g.globalAlpha = 0.08 + (i % 5) * 0.035;
      g.fillStyle = i % 4 === 0 ? "#fff7e8" : i % 3 === 0 ? "#2a1720" : baseColor;
      g.fillRect(0, y, 512, h);
    }
    for (let i = 0; i < 90; i += 1) {
      g.globalAlpha = 0.025 + (i % 4) * 0.012;
      g.fillStyle = i % 3 === 0 ? "#fff" : "#130b10";
      const x = (i * 73 + seed * 41) % 512;
      const y = (i * 37 + seed * 19) % 256;
      g.beginPath();
      g.ellipse(x, y, 18 + (i % 18), 5 + (i % 8), (i % 7) * 0.4, 0, Math.PI * 2);
      g.fill();
    }
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    return texture;
  }

  function buildAtmosphere(THREE, size, color) {
    const material = new THREE.ShaderMaterial({
      uniforms: { glowColor: { value: new THREE.Color(color) } },
      vertexShader: "varying vec3 vNormal; varying vec3 vView; void main(){ vNormal = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "uniform vec3 glowColor; varying vec3 vNormal; varying vec3 vView; void main(){ float rim = pow(1.0 - abs(dot(vNormal, vView)), 2.4); gl_FragColor = vec4(glowColor, rim * 0.42); }",
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    return new THREE.Mesh(new THREE.SphereGeometry(size * 1.07, 48, 32), material);
  }

  function addStarfield() {
    const positions = [];
    const colors = [];
    const palette = [new THREE.Color(0xffe2b3), new THREE.Color(0xb9a6ff), new THREE.Color(0x9cc3d9), new THREE.Color(0xffffff)];
    for (let i = 0; i < 1800; i += 1) {
      const radius = 260 + Math.pow(i % 37, 1.7) * 18;
      const theta = (i * 2.399963) % (Math.PI * 2);
      const phi = Math.acos(1 - 2 * ((i * 0.618) % 1));
      positions.push(Math.sin(phi) * Math.cos(theta) * radius, (Math.cos(phi) * 0.7 + 0.1) * radius * 0.7, Math.sin(phi) * Math.sin(theta) * radius);
      const c = palette[i % palette.length];
      colors.push(c.r, c.g, c.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({ size: 1.25, vertexColors: true, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false });
    scene.add(new THREE.Points(geometry, material));
  }

  function addNebula() {
    const texture = makeNebulaTexture();
    const layers = [
      { x: -330, y: 120, z: -520, s: 980, color: 0x7c55c8, opacity: 0.24 },
      { x: 380, y: -80, z: -460, s: 760, color: 0xc17a52, opacity: 0.16 },
      { x: 40, y: 240, z: -620, s: 1100, color: 0x4d5db0, opacity: 0.13 },
    ];
    layers.forEach((layer) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: layer.color, transparent: true, opacity: layer.opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      sprite.position.set(layer.x, layer.y, layer.z);
      sprite.scale.set(layer.s, layer.s, 1);
      scene.add(sprite);
    });
  }

  function addSky() {
    const geometry = new THREE.SphereGeometry(1350, 64, 40);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        top: { value: new THREE.Color(0x1b0d33) },
        bottom: { value: new THREE.Color(0x07040e) },
      },
      vertexShader: "varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 top; uniform vec3 bottom; varying vec3 vPos; void main(){ float h = clamp(vPos.y / 1350.0 * 0.5 + 0.5, 0.0, 1.0); vec3 col = mix(bottom, top, h); float glow = pow(max(0.0, 1.0 - length(vPos.xz) / 1500.0), 2.0); col += vec3(0.035, 0.015, 0.075) * glow; gl_FragColor = vec4(col, 1.0); }",
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const sky = new THREE.Mesh(geometry, material);
    sky.renderOrder = -10;
    scene.add(sky);
  }

  function build(THREE, addons) {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07040e);
    scene.fog = new THREE.FogExp2(0x07040e, 0.0009);
    camera = new THREE.PerspectiveCamera(32, 1, 1, 2200);
    camera.position.set(0, cameraTargetY, 840);
    camera.lookAt(0, 0, 0);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(1.8, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setClearColor(0x05040a, 1);

    addSky();
    addStarfield();
    addNebula();
    scene.add(new THREE.AmbientLight(0x8e7ab5, 0.55));
    const key = new THREE.DirectionalLight(0xffdfb0, 2.35);
    key.position.set(140, 240, 200);
    scene.add(key);
    const rim = new THREE.PointLight(0x7657d6, 2.5, 1300);
    rim.position.set(-240, -90, -260);
    scene.add(rim);

    group = new THREE.Group();
    scene.add(group);

    const glow = makeGlowTexture();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(28, 64, 48),
      new THREE.MeshStandardMaterial({ color: 0xffdaa0, emissive: 0xffb45f, emissiveIntensity: 1.65, roughness: 0.28, metalness: 0.1 }),
    );
    group.add(core);
    const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffc276, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false }));
    coreGlow.scale.set(160, 160, 1);
    group.add(coreGlow);
    const coreLight = new THREE.PointLight(0xffc47b, 4.8, 1000);
    group.add(coreLight);
    central = core;

    const ringMaterial = new THREE.LineBasicMaterial({ color: 0xd8bf94, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending });
    [200, 280, 360].forEach((radius) => {
      const points = [];
      for (let i = 0; i <= 220; i += 1) {
        const a = (i / 220) * Math.PI * 2;
        points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), ringMaterial));
    });

    const max = Math.max(1, ...books.map((book) => (Number(book.minutes) || 0) + (Number(book.notes) || 0) * 3));
    books.forEach((book, index) => {
      const color = lensColors[book.lens] ?? fallbackColors[index % fallbackColors.length];
      const baseAngle = -Math.PI / 2 + 1.35 + (index / Math.max(1, books.length)) * Math.PI * 2;
      const ring = 200 + (index % 3) * 80;
      const size = 11 + Math.log1p((Number(book.minutes) || 0) + (Number(book.notes) || 0) * 3) / Math.log1p(max) * 20;
      const y = (index % 3 - 1) * 34;

      const material = new THREE.MeshPhysicalMaterial({
        map: makePlanetTexture(color, index + 1),
        color: 0xffffff,
        roughness: 0.42,
        metalness: 0.2,
        clearcoat: 0.55,
        clearcoatRoughness: 0.32,
        emissive: new THREE.Color(color),
        emissiveIntensity: 0.09,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 64, 48), material);
      mesh.position.set(Math.cos(baseAngle) * ring, y, Math.sin(baseAngle) * ring);
      mesh.userData.baseY = y;
      mesh.userData.phase = index * 0.9;
      mesh.userData.size = size;
      mesh.userData.book = book;
      group.add(mesh);
      mesh.add(buildAtmosphere(THREE, size, color));

      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.set(size * 4.8, size * 4.8, 1);
      mesh.add(halo);

      const label = document.createElement("a");
      label.className = "wrapped-3d-label";
      label.href = `/book/${encodeURIComponent(book.slug || "")}/1/`;
      label.textContent = book.title;
      label.title = `${book.title} · ${book.minutes || 0} minutes · ${book.notes || 0} notes`;
      labelLayer.appendChild(label);
      labels.push({ node: label, object: mesh, offset: size + 20 });
      planets.push(mesh);
    });

    raycaster = new THREE.Raycaster();
    composer = new addons.EffectComposer(renderer);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.addPass(new addons.RenderPass(scene, camera));
    bloom = new addons.UnrealBloomPass(new THREE.Vector2(1, 1), 0.72, 0.55, 0.82);
    composer.addPass(bloom);
    composer.addPass(new addons.OutputPass());
    clock = new THREE.Clock();

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      renderer.setSize(width, height, false);
      composer.setSize(width, height);
      bloom.resolution.set(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (document.fullscreenElement === stage) cameraTargetZ = Math.max(900, 900 / Math.max(0.58, camera.aspect));
      else if (camera.aspect < 1.15) cameraTargetZ = 840 / Math.max(0.58, camera.aspect) * 1.25;
      else cameraTargetZ = 840;
      camera.position.z = cameraTargetZ;
      cameraTargetY = document.fullscreenElement === stage ? 300 : 168;
    };
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();
    document.addEventListener("fullscreenchange", () => {
      cameraTargetY = document.fullscreenElement === stage ? 300 : 168;
      resize();
    });

    canvas.addEventListener("pointerdown", (event) => {
      dragging = true;
      dragStart = { x: event.clientX, y: event.clientY, moved: 0, rotX: targetRotation.x, rotY: targetRotation.y };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      if (dragging && dragStart) {
        const dx = event.clientX - dragStart.x;
        const dy = event.clientY - dragStart.y;
        dragStart.moved = Math.max(dragStart.moved, Math.abs(dx) + Math.abs(dy));
        targetRotation.y = dragStart.rotY + dx * 0.004;
        targetRotation.x = dragStart.rotX + dy * 0.0025;
      } else {
        hoverPlanet();
      }
    });
    const release = () => {
      if (dragging && dragStart && dragStart.moved < 8 && hovered) location.href = hovered.userData.book ? `/book/${encodeURIComponent(hovered.userData.book.slug || "")}/1/` : "#";
      dragging = false;
      dragStart = null;
      canvas.style.cursor = "grab";
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      cameraTargetZ = Math.max(320, Math.min(1040, cameraTargetZ + event.deltaY * 0.38));
    }, { passive: false });
  }

  function hoverPlanet() {
    if (!raycaster || !camera || !planets.length) return;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(planets, false)[0]?.object || null;
    if (hit === hovered) return;
    if (hovered) hovered.scale.setScalar(1);
    hovered = hit;
    if (hovered) hovered.scale.setScalar(1.12);
    canvas.style.cursor = hovered ? "pointer" : "grab";
    labels.forEach(({ node, object }) => node.classList.toggle("is-hover", object === hovered));
  }

  function updateLabels() {
    const rect = stage.getBoundingClientRect();
    labels.forEach(({ node, object, offset }) => {
      const point = new THREE.Vector3();
      object.getWorldPosition(point);
      point.project(camera);
      const visible = point.z < 1;
      node.style.display = visible ? "" : "none";
      if (!visible) return;
      const half = (node.offsetWidth || 80) / 2 + 8;
      const x = Math.min(rect.width - half, Math.max(half, (point.x * 0.5 + 0.5) * rect.width));
      const y = Math.min(rect.height - 16, Math.max(18, (-point.y * 0.5 + 0.5) * rect.height - offset));
      node.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
    });
  }

  function animate() {
    if (!running) return;
    frame = requestAnimationFrame(animate);
    const time = clock.getElapsedTime();
    if (!reduced) {
      if (!dragging) targetRotation.y += 0.00055;
      group.rotation.y += (targetRotation.y - group.rotation.y) * 0.055;
      group.rotation.x += (targetRotation.x - group.rotation.x) * 0.055;
      planets.forEach((planet) => {
        planet.position.y = planet.userData.baseY + Math.sin(time + planet.userData.phase) * 3.2;
        planet.rotation.y += 0.0024;
      });
      central.scale.setScalar(1 + Math.sin(time * 1.4) * 0.035);
    }
    camera.position.x += (pointer.x * 20 - camera.position.x) * 0.02;
    camera.position.y += (cameraTargetY + pointer.y * 10 - camera.position.y) * 0.02;
    camera.position.z += (cameraTargetZ - camera.position.z) * 0.07;
    camera.lookAt(0, 0, 0);
    composer.render();
    updateLabels();
  }

  function stop() {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    stage.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.textContent = stage.classList.contains("wrapped-3d-compact") ? "3D view" : "Explore in 3D";
    button.focus();
  }

  button.addEventListener("click", async () => {
    if (running) return;
    stage.hidden = false;
    button.setAttribute("aria-expanded", "true");
    button.textContent = "3D view";
    status.textContent = "Loading the reading system…";
    try {
      THREE = await import("three");
      const [EffectComposer, RenderPass, UnrealBloomPass, OutputPass] = await Promise.all([
        import("three/addons/postprocessing/EffectComposer.js"),
        import("three/addons/postprocessing/RenderPass.js"),
        import("three/addons/postprocessing/UnrealBloomPass.js"),
        import("three/addons/postprocessing/OutputPass.js"),
      ]);
      if (!renderer) build(THREE, {
        EffectComposer: EffectComposer.EffectComposer,
        RenderPass: RenderPass.RenderPass,
        UnrealBloomPass: UnrealBloomPass.UnrealBloomPass,
        OutputPass: OutputPass.OutputPass,
      });
      status.textContent = "Drag to rotate · scroll to zoom · click a planet";
      running = true;
      animate();
    } catch (error) {
      status.textContent = "3D is unavailable on this device. The 2D constellation is still here below.";
      stage.classList.add("is-unavailable");
    }
  });

  closeButton?.addEventListener("click", stop);
  const fullscreenLabel = () => {
    if (!fullscreenButton) return;
    fullscreenButton.textContent = document.fullscreenElement === stage ? "Exit full screen" : "Full screen";
  };
  fullscreenButton?.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch (error) {
      status.textContent = "Full screen is unavailable on this browser.";
    }
    fullscreenLabel();
  });
  document.addEventListener("fullscreenchange", fullscreenLabel);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && running && !stage.classList.contains("wrapped-3d-compact")) stop();
  });
  document.addEventListener("visibilitychange", () => {
    if (!running) return;
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) {
      animate();
    }
  });

  const disclosure = stage.closest("details");
  const openScene = () => {
    if (!running && stage.hidden) button.click();
  };
  if (disclosure && !disclosure.open) {
    disclosure.addEventListener("toggle", () => {
      if (disclosure.open) openScene();
    });
  } else if (books.length) {
    window.setTimeout(openScene, 140);
  }
})();
