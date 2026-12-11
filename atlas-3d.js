/* The Canon Atlas: every system and work is visible. Reading changes light. */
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

  function addLabel(text, sub, mesh, onClick, cls = "", offsetY = 0) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `atlas-label ${cls}`;
    button.innerHTML = `<strong>${esc(text)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}<span class="atlas-leader" aria-hidden="true"></span>`;
    if (onClick) button.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });
    labelLayer.appendChild(button);
    labels.push({ el: button, mesh, offsetY, priority: cls.includes("is-author") ? 2 : 3 });
    return button;
  }

  function glowSprite(color, scale, light) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color, transparent: true, opacity: 0.18 + light * 0.72,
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
      size: 1.1, vertexColors: true, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false,
    })));
  }

  function buildGalaxy() {
    group = new THREE.Group();
    scene.add(group);
    const positions = [[-210, 24, -60], [190, -18, -120], [-90, 38, 150], [130, 28, 170], [-230, -24, 130], [40, 52, -210]];
    const signatures = {
      "great-britain": { rings: 2, companion: false, corona: 1.25, tilt: 0.18 },
      "north-america": { rings: 1, companion: true, corona: 1.45, tilt: 1.15 },
      africana: { rings: 1, companion: false, corona: 1.15, tilt: 0.55, broad: true },
      oceana: { rings: 1, companion: false, corona: 1.05, tilt: 1.35 },
      india: { rings: 0, companion: true, corona: 1.3, tilt: 0 },
      world: { rings: 0, companion: false, corona: 0.85, tilt: 0 },
    };
    data.boxes.forEach((box, index) => {
      const light = Number(box.light || 0.16);
      const color = new THREE.Color(box.color);
      const signature = signatures[box.slug] || signatures.world;
      const starSize = 7 + Math.min(8, Math.sqrt(Number(box.works || 1)) * 0.75);
      const star = new THREE.Mesh(
        new THREE.SphereGeometry(starSize, 32, 22),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 + light * 2.2, roughness: 0.55 }),
      );
      const [x, y, z] = positions[index % positions.length];
      star.position.set(x, y, z);
      star.userData.url = `/atlas-system?box=${encodeURIComponent(box.slug)}`;
      group.add(star);
      star.add(glowSprite(color, starSize * 6 * signature.corona, light));

      if (signature.broad) {
        const dust = new THREE.Mesh(
          new THREE.TorusGeometry(starSize * 1.85, starSize * 0.28, 6, 96),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false }),
        );
        dust.rotation.x = Math.PI / 2 + signature.tilt;
        star.add(dust);
      } else {
        for (let ringIndex = 0; ringIndex < signature.rings; ringIndex += 1) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(starSize * (1.7 + ringIndex * 0.38), 0.32, 5, 120),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 - ringIndex * 0.1, depthWrite: false }),
          );
          ring.rotation.x = Math.PI / 2 + signature.tilt + ringIndex * 0.16;
          star.add(ring);
        }
      }
      if (signature.companion) {
        const companion = new THREE.Mesh(
          new THREE.SphereGeometry(starSize * 0.32, 16, 12),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4, roughness: 0.7 }),
        );
        companion.position.set(starSize * 2.25, starSize * 0.25, 0);
        companion.add(glowSprite(color, starSize * 1.3, 0.5));
        star.add(companion);
      }
      pickables.push(star);
      addLabel(box.short, "", star, () => location.assign(star.userData.url), "is-active is-star", 24 + starSize);
    });
    camera.position.set(0, 230, 640);
  }

  function planetColor(author) {
    const year = Number(author.earliest || 1600);
    const epoch = year < 1700 ? "#e8d7b1" : year < 1800 ? "#d49a52" : year < 1900 ? "#c46c4f" : "#8eafc9";
    const form = author.form === "play" ? "#d49a9a" : author.form === "novel" ? "#9eb8d2" : "#e2c89a";
    const color = new THREE.Color(epoch).lerp(new THREE.Color(form), 0.22);
    const seed = Number(author.seed || 0);
    color.offsetHSL(((seed % 17) - 8) * 0.008, ((seed % 11) - 5) * 0.045, ((seed % 13) - 6) * 0.022);
    return color;
  }

  function planetTexture(color, author) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 64;
    const x = c.getContext("2d");
    x.fillStyle = "#" + color.getHexString();
    x.fillRect(0, 0, 128, 64);
    const seed = Number(author.seed || 1);
    const bands = author.form === "play" ? 4 : author.form === "novel" ? 6 : 9;
    for (let i = 1; i < bands; i += 1) {
      const y = (i / bands) * 64;
      x.fillStyle = i % 2 ? "rgba(255,242,214,.24)" : "rgba(25,14,9,.20)";
      x.fillRect(0, y, 128, 1 + (seed % 4));
    }
    for (let i = 0; i < 22; i += 1) {
      const px = (seed * (i + 11) * 37) % 128;
      const py = (seed * (i + 7) * 19) % 64;
      x.fillStyle = i % 3 ? "rgba(255,245,220,.20)" : "rgba(20,12,9,.20)";
      x.beginPath();
      x.arc(px, py, 1 + (i % 4), 0, Math.PI * 2);
      x.fill();
    }
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }

  function buildSystem() {
    group = new THREE.Group();
    scene.add(group);
    const allWorks = data.authors.flatMap((author) => author.works);
    const systemLight = Number(data.box.light ?? (allWorks.length ? allWorks.reduce((sum, work) => sum + Number(work.light || 0.16), 0) / allWorks.length : 0.16));
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(18 + systemLight * 8, 32, 24),
      new THREE.MeshStandardMaterial({ color: 0xd8b46c, emissive: 0xd8b46c, emissiveIntensity: 0.3 + systemLight * 2.2, roughness: 0.45 }),
    );
    star.add(glowSprite(0xffd9a0, 110 + systemLight * 70, systemLight));
    group.add(star);
    addLabel(data.box.short, "", star, null, "is-active is-star", 42 + systemLight * 8);

    const yearStart = 1600;
    const yearEnd = 1900;
    [1600, 1650, 1700, 1750, 1800, 1850, 1900].forEach((year) => {
      const radius = 78 + ((year - yearStart) / (yearEnd - yearStart)) * 225;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, year % 100 === 0 ? 0.55 : 0.3, 5, 180),
        new THREE.MeshBasicMaterial({ color: 0xd8b46c, transparent: true, opacity: year % 100 === 0 ? 0.18 : 0.09, depthWrite: false }),
      );
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
    });
    const undatedRing = new THREE.Mesh(
      new THREE.TorusGeometry(330, 0.4, 5, 180),
      new THREE.MeshBasicMaterial({ color: 0x9c8aa8, transparent: true, opacity: 0.14, depthWrite: false }),
    );
    undatedRing.rotation.x = Math.PI / 2;
    group.add(undatedRing);

    const dated = data.authors.filter((author) => author.earliest);
    const undated = data.authors.filter((author) => !author.earliest);
    data.authors.forEach((author, index) => {
      const isDated = Boolean(author.earliest);
      const angle = isDated
        ? (dated.indexOf(author) / Math.max(1, dated.length)) * Math.PI * 2 + 0.35
        : (undated.indexOf(author) / Math.max(1, undated.length)) * Math.PI * 2 + 0.15;
      const radius = isDated
        ? 78 + ((author.earliest - yearStart) / (yearEnd - yearStart)) * 225
        : 330 + (index % 3) * 14;
      const color = planetColor(author);
      const planetSize = 3.5 + Math.min(13, Math.sqrt(Number(author.workCount || 1)) * 1.5);
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(planetSize, 28, 18),
        new THREE.MeshStandardMaterial({
          map: planetTexture(color, author),
          color: 0xffffff,
          emissive: color,
          emissiveIntensity: 0.06 + Number(author.light || 0.16) * 0.65,
          roughness: 0.78,
          metalness: 0.04,
        }),
      );
      planet.scale.y = 0.70 + ((Number(author.seed || 0) % 17) / 17) * 0.32;
      planet.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      planet.add(glowSprite(color, planetSize * 7, Number(author.light || 0.16)));
      group.add(planet);
      pickables.push(planet);
      planet.userData.author = author;
      addLabel(author.name, author.earliest ? String(author.earliest) : "undated", planet, () => openAuthor(author), "is-author", 28 + planetSize);

      if (author.works.length > 12) {
        const moonRing = new THREE.Mesh(
          new THREE.TorusGeometry(planetSize + 16, 0.3, 4, 96),
          new THREE.MeshBasicMaterial({ color: 0xe3d6bd, transparent: true, opacity: 0.22, depthWrite: false }),
        );
        moonRing.rotation.x = Math.PI / 2;
        planet.add(moonRing);
      }

      author.works.forEach((work, moonIndex) => {
        const moonAngle = author.works.length > 12
          ? (moonIndex / author.works.length) * Math.PI * 2
          : angle + (moonIndex - (author.works.length - 1) / 2) * 0.42;
        const moonRadius = author.works.length > 12 ? planetSize + 16 : planetSize + 12 + (moonIndex % 3) * 8;
        const size = Math.max(1.7, Number(work.radius || 5) * 0.45);
        const light = Number(work.light || 0.16);
        const moon = new THREE.Mesh(
          new THREE.SphereGeometry(size, 14, 10),
          new THREE.MeshStandardMaterial({
            color: 0xe3d6bd,
            emissive: 0xe3d6bd,
            emissiveIntensity: 0.03 + light * 0.95,
            roughness: 0.8,
          }),
        );
        moon.position.set(
          planet.position.x + Math.cos(moonAngle) * moonRadius,
          0,
          planet.position.z + Math.sin(moonAngle) * moonRadius,
        );
        moon.userData.url = `/book/${encodeURIComponent(work.book)}/1/`;
        moon.userData.work = work;
        group.add(moon);
        pickables.push(moon);
        if (author.works.length <= 12) {
          orbiters.push({ mesh: moon, center: planet.position.clone(), radius: moonRadius, angle: moonAngle });
        }
      });
    });
    camera.position.set(0, 330, 700);
  }

  function openAuthor(author) {
    if (!panel) return;
    panel.hidden = false;
    panel.innerHTML = `<button class="atlas-panel-close" type="button" aria-label="Close">×</button>
      <p class="atlas-kicker">Author</p><h2>${esc(author.name)}</h2>
      <p>${author.earliest ? `earliest dated work ${esc(author.earliest)}` : "undated works"} · ${author.works.length} work${author.works.length === 1 ? "" : "s"}</p>
      <ul>${author.works.map((work) => `<li><a href="/book/${encodeURIComponent(work.book)}/1/">${esc(work.title)}</a><span>${work.year ? esc(work.year) : "undated"}</span></li>`).join("")}</ul>`;
    panel.querySelector(".atlas-panel-close")?.addEventListener("click", () => { panel.hidden = true; });
  }

  function projectLabels() {
    const v = new THREE.Vector3();
    const placed = [];
    labels
      .slice()
      .sort((a, b) => b.priority - a.priority)
      .forEach(({ el, mesh, offsetY }) => {
        v.copy(mesh.getWorldPosition(new THREE.Vector3())).project(camera);
        if (v.z < -1 || v.z > 1) {
          el.style.display = "none";
          return;
        }
        el.style.display = "";
        const leftPct = ((v.x + 1) / 2) * 100;
        const topPct = ((-v.y + 1) / 2) * 100;
        if (leftPct < 5 || leftPct > 95 || topPct < 7 || topPct > 93) {
          el.style.display = "none";
          return;
        }
        el.style.left = `${leftPct}%`;
        el.style.top = `${topPct}%`;
        el.style.transform = `translate(-50%, calc(-50% - ${Number(offsetY || 0)}px))`;
        const rect = el.getBoundingClientRect();
        const leader = el.querySelector(".atlas-leader");
        if (leader) {
          const bodyY = ((-v.y + 1) / 2) * stage.clientHeight;
          leader.style.height = `${Math.max(0, Math.min(180, bodyY - rect.bottom))}px`;
        }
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
    if (!dragging && !reduced) targetRotY += 0.0006;
    group.rotation.y += (targetRotY - group.rotation.y) * (dragging ? 0.12 : 0.025);
    group.rotation.x += (targetRotX - group.rotation.x) * 0.12;
    zoom += (targetZoom - zoom) * 0.1;
    camera.position.z = (data.mode === "system" ? 700 : 640) * zoom;
    camera.lookAt(0, 0, 0);
    if (data.mode === "system" && !reduced) {
      orbiters.forEach((orbiter) => {
        orbiter.angle += 0.0003;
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
    return raycaster.intersectObjects(pickables, false)[0]?.object || null;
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
      canvas.style.cursor = hit ? "pointer" : "grab";
      if (!hit || !status) return;
      if (hit.userData.work) status.textContent = `${hit.userData.work.title}${hit.userData.work.year ? ` · ${hit.userData.work.year}` : ""}`;
      else if (hit.userData.author) status.textContent = hit.userData.author.name;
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
      targetZoom = Math.max(0.62, Math.min(1.6, targetZoom + event.deltaY * 0.0008));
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
    camera = new THREE.PerspectiveCamera(38, 1, 1, 2600);
    camera.position.set(0, 230, 640);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x05040a, 1);
    addStars();
    scene.add(new THREE.AmbientLight(0x8e7ab5, 0.7));
    const key = new THREE.DirectionalLight(0xffdfb0, 2.1);
    key.position.set(160, 220, 180);
    scene.add(key);
    const rim = new THREE.PointLight(0x7657d6, 2.4, 1200);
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
    if (status) status.textContent = "3D is unavailable on this device. The list below still works.";
    stage.classList.add("is-unavailable");
  });
})();
