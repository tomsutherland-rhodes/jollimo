/* The first Canon Atlas slice: six stars, England, and the moons that have entered view. */
(() => {
  "use strict";

  const stage = document.getElementById("atlas-stage");
  const dataNode = document.getElementById("atlas-data");
  const canvas = stage?.querySelector("canvas");
  const labelLayer = document.getElementById("atlas-labels");
  const status = stage?.querySelector("[data-atlas-status]");
  const panel = document.getElementById("atlas-panel");
  const fullscreenButton = stage?.querySelector("[data-atlas-fullscreen]");
  if (!stage || !dataNode || !canvas || !labelLayer) return;
  if (window.matchMedia("(max-width: 760px)").matches) return;

  const data = JSON.parse(dataNode.textContent || "{}");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (value) => String(value ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));
  const labels = [];
  const pickables = [];
  const orbiters = [];
  let THREE;
  let scene;
  let camera;
  let renderer;
  let group;
  let raycaster;
  let pointer;
  let dragging = false;
  let dragStart = null;
  let targetRotY = 0;
  let targetRotX = 0;
  let targetZoom = 1;
  let zoom = 1;
  let active = null;
  let running = false;

  function glowTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d");
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.15, "rgba(255,255,255,.65)");
    g.addColorStop(0.45, "rgba(255,255,255,.16)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function addLabel(text, sub, mesh, onClick, cls = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `atlas-label ${cls}`;
    button.innerHTML = `<strong>${esc(text)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}`;
    if (onClick) button.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });
    labelLayer.appendChild(button);
    labels.push({ el: button, mesh, priority: cls.includes("is-moon") ? 1 : cls.includes("is-author") ? 2 : 3 });
    return button;
  }

  function glowSprite(color, scale) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sprite.scale.setScalar(scale);
    return sprite;
  }

  function addStars() {
    const positions = [];
    const colors = [];
    const palette = [new THREE.Color(0xffe2b3), new THREE.Color(0xb9a6ff), new THREE.Color(0x9cc3d9), new THREE.Color(0xffffff)];
    for (let i = 0; i < 900; i += 1) {
      const radius = 260 + Math.pow(i % 41, 1.55) * 17;
      const theta = (i * 2.399963) % (Math.PI * 2);
      const phi = Math.acos(1 - 2 * ((i * 0.618) % 1));
      positions.push(Math.sin(phi) * Math.cos(theta) * radius, (Math.cos(phi) * 0.7 + 0.1) * radius * 0.6, Math.sin(phi) * Math.sin(theta) * radius);
      const color = palette[i % palette.length];
      colors.push(color.r, color.g, color.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({
      size: 1.1, vertexColors: true, transparent: true, opacity: 0.65,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false,
    })));
  }

  function buildGalaxy() {
    group = new THREE.Group();
    scene.add(group);
    const positions = [[-210, 24, -60], [190, -18, -120], [-90, 38, 150], [130, 28, 170], [-230, -24, 130], [40, 52, -210]];
    data.boxes.forEach((box, index) => {
      const color = new THREE.Color(box.color);
      const star = new THREE.Mesh(
        new THREE.SphereGeometry(box.slug === "england" ? 13 : 10, 28, 20),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: box.status === "active" ? 1.8 : 0.5, roughness: 0.55 }),
      );
      const [x, y, z] = positions[index % positions.length];
      star.position.set(x, y, z);
      star.userData.url = box.status === "active"
        ? (box.cleared ? "/atlas-england" : "/atlas-gateway?box=england")
        : null;
      star.userData.name = box.name;
      group.add(star);
      star.add(glowSprite(color, box.status === "active" ? 76 : 40));
      pickables.push(star);
      const label = addLabel(box.short, box.status === "active" ? (box.cleared ? "in view" : "signal") : "no signal yet", star, () => {
        if (star.userData.url) location.assign(star.userData.url);
        else if (status) status.textContent = `${box.name}: no signal yet. The star is visible; the system is not.`;
      }, box.status === "active" ? "is-active" : "is-dormant");
      if (box.status !== "active") label.classList.add("is-dormant");
    });
    camera.position.set(0, 230, 640);
  }

  function buildSystem() {
    group = new THREE.Group();
    scene.add(group);
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(21, 32, 24),
      new THREE.MeshStandardMaterial({ color: 0xd8b46c, emissive: 0xd8b46c, emissiveIntensity: 1.7, roughness: 0.45 }),
    );
    star.add(glowSprite(0xffd9a0, 150));
    group.add(star);
    addLabel(data.box.short, "the signal", star, null, "is-active");

    const yearStart = 1600;
    const yearEnd = 1900;
    [1600, 1650, 1700, 1750, 1800, 1850, 1900].forEach((year) => {
      const radius = 78 + ((year - yearStart) / (yearEnd - yearStart)) * 225;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, year % 100 === 0 ? 0.55 : 0.3, 5, 180),
        new THREE.MeshBasicMaterial({ color: 0xd8b46c, transparent: true, opacity: year % 100 === 0 ? 0.2 : 0.1, depthWrite: false }),
      );
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
    });

    data.authors.forEach((author, index) => {
      const angle = (index / Math.max(1, data.authors.length)) * Math.PI * 2 + 0.35;
      const radius = 78 + ((author.earliest - yearStart) / (yearEnd - yearStart)) * 225;
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(9, 24, 16),
        new THREE.MeshStandardMaterial({ color: 0xc9a56b, emissive: 0x765c38, emissiveIntensity: 0.4, roughness: 0.7 }),
      );
      planet.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      group.add(planet);
      pickables.push(planet);
      planet.userData.author = author;
      const label = addLabel(author.name, `${author.born}–${author.died}`, planet, () => openAuthor(author), "is-planet");
      label.classList.add("is-author");
      author.works.forEach((work, moonIndex) => {
        const moonAngle = angle + (moonIndex - (author.works.length - 1) / 2) * 0.38;
        const moonRadius = 19 + (moonIndex % 3) * 8;
        const moon = new THREE.Mesh(
          new THREE.SphereGeometry(Math.max(2.4, Number(work.radius) * 0.55), 18, 12),
          new THREE.MeshStandardMaterial({ color: 0xe3d6bd, emissive: 0x8a7652, emissiveIntensity: 0.25, roughness: 0.8 }),
        );
        moon.position.set(planet.position.x + Math.cos(moonAngle) * moonRadius, 0, planet.position.z + Math.sin(moonAngle) * moonRadius);
        moon.userData.url = `/book/${encodeURIComponent(work.book)}/1/`;
        moon.userData.work = work;
        group.add(moon);
        pickables.push(moon);
        orbiters.push({ mesh: moon, center: planet.position.clone(), radius: moonRadius, angle: moonAngle, speed: 0.025 + moonIndex * 0.004 });
        addLabel(work.title, String(work.year), moon, () => location.assign(moon.userData.url), "is-moon");
      });
    });
    camera.position.set(0, 300, 650);
  }

  function openAuthor(author) {
    if (!panel) return;
    panel.hidden = false;
    panel.innerHTML = `<button class="atlas-panel-close" type="button" aria-label="Close">×</button>
      <p class="atlas-kicker">Author planet</p><h2>${esc(author.name)}</h2>
      <p>${esc(author.born)}–${esc(author.died)} · earliest in this canon ${esc(author.earliest)}</p>
      <ul>${author.works.map((work) => `<li><a href="/book/${encodeURIComponent(work.book)}/1/">${esc(work.title)}</a><span>${esc(work.year)}</span></li>`).join("")}</ul>`;
    panel.querySelector(".atlas-panel-close")?.addEventListener("click", () => { panel.hidden = true; });
  }

  function projectLabels() {
    const v = new THREE.Vector3();
    const placed = [];
    labels
      .slice()
      .sort((a, b) => b.priority - a.priority)
      .forEach(({ el, mesh }) => {
        v.copy(mesh.getWorldPosition(new THREE.Vector3())).project(camera);
        if (v.z < -1 || v.z > 1) {
          el.style.display = "none";
          return;
        }
        el.style.display = "";
        el.style.left = `${((v.x + 1) / 2) * 100}%`;
        el.style.top = `${((-v.y + 1) / 2) * 100}%`;
        const rect = el.getBoundingClientRect();
        const hit = { left: rect.left - 4, top: rect.top - 4, right: rect.right + 4, bottom: rect.bottom + 4 };
        if (placed.some((other) => !(hit.right < other.left || hit.left > other.right || hit.bottom < other.top || hit.top > other.bottom))) {
          el.style.display = "none";
          return;
        }
        placed.push(hit);
      });
  }

  function animate() {
    if (!running) return;
    requestAnimationFrame(animate);
    if (!dragging && !reduced) {
      targetRotY += 0.0007;
      group.rotation.y += (targetRotY - group.rotation.y) * 0.025;
    } else {
      group.rotation.y += (targetRotY - group.rotation.y) * 0.12;
    }
    group.rotation.x += (targetRotX - group.rotation.x) * 0.12;
    zoom += (targetZoom - zoom) * 0.1;
    camera.position.z = (data.mode === "system" ? 650 : 640) * zoom;
    camera.lookAt(0, 0, 0);
    if (data.mode === "system" && !reduced) {
      orbiters.forEach((orbiter) => {
        orbiter.angle += 0.00035;
        orbiter.mesh.position.x = orbiter.center.x + Math.cos(orbiter.angle) * orbiter.radius;
        orbiter.mesh.position.z = orbiter.center.z + Math.sin(orbiter.angle) * orbiter.radius;
      });
    }
    projectLabels();
    renderer.render(scene, camera);
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    return hits[0]?.object || null;
  }

  function bindInput() {
    raycaster = new THREE.Raycaster();
    pointer = new THREE.Vector2();
    canvas.addEventListener("pointerdown", (event) => {
      dragging = true;
      dragStart = { x: event.clientX, y: event.clientY, rotY: targetRotY, rotX: targetRotX, moved: 0 };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (dragging && dragStart) {
        const dx = event.clientX - dragStart.x;
        const dy = event.clientY - dragStart.y;
        dragStart.moved = Math.max(dragStart.moved, Math.abs(dx) + Math.abs(dy));
        targetRotY = dragStart.rotY + dx * 0.004;
        targetRotX = Math.max(-0.5, Math.min(0.5, dragStart.rotX + dy * 0.002));
        return;
      }
      const hit = pick(event);
      if (hit) {
        canvas.style.cursor = "pointer";
        if (hit.userData.name && status) status.textContent = hit.userData.name;
        if (hit.userData.work && status) status.textContent = `${hit.userData.work.title} · ${hit.userData.work.year}`;
      } else {
        canvas.style.cursor = "grab";
      }
    });
    canvas.addEventListener("pointerup", (event) => {
      const wasDrag = dragStart && dragStart.moved > 8;
      dragging = false;
      dragStart = null;
      if (wasDrag) return;
      const hit = pick(event);
      if (!hit) { if (panel) panel.hidden = true; return; }
      if (hit.userData.url) location.assign(hit.userData.url);
      else if (hit.userData.author) openAuthor(hit.userData.author);
    });
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      targetZoom = Math.max(0.62, Math.min(1.5, targetZoom + event.deltaY * 0.0008));
    }, { passive: false });
  }

  function resize() {
    const width = stage.clientWidth || 1;
    const height = stage.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function start() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05040a);
    scene.fog = new THREE.FogExp2(0x05040a, 0.0008);
    camera = new THREE.PerspectiveCamera(38, 1, 1, 2400);
    camera.position.set(0, 230, 640);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x05040a, 1);
    addStars();
    scene.add(new THREE.AmbientLight(0x8e7ab5, 0.7));
    const key = new THREE.DirectionalLight(0xffdfb0, 2.1);
    key.position.set(160, 220, 180);
    scene.add(key);
    const rim = new THREE.PointLight(0x7657d6, 2.4, 1000);
    rim.position.set(-220, -80, -180);
    scene.add(rim);
    if (data.mode === "system") buildSystem(); else buildGalaxy();
    bindInput();
    resize();
    new ResizeObserver(resize).observe(stage);
    running = true;
    animate();
  }

  fullscreenButton?.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {}
    fullscreenButton.textContent = document.fullscreenElement === stage ? "Exit full screen" : "Full screen";
  });
  document.addEventListener("fullscreenchange", () => {
    if (fullscreenButton) fullscreenButton.textContent = document.fullscreenElement === stage ? "Exit full screen" : "Full screen";
    resize();
  });

  import("three").then((module) => {
    THREE = module;
    start();
  }).catch(() => {
    if (status) status.textContent = "3D is unavailable on this device. The system list below still works.";
    stage.classList.add("is-unavailable");
  });
})();
