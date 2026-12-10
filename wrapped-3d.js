/* Optional 3D reading constellation. Three.js is imported only on demand. */
(() => {
  "use strict";

  const button = document.getElementById("wrapped-3d-open");
  const stage = document.getElementById("wrapped-3d-stage");
  const dataNode = document.getElementById("wrapped-3d-data");
  if (!button || !stage || !dataNode) return;

  const closeButton = stage.querySelector("[data-wrapped-3d-close]");
  const canvas = stage.querySelector("canvas");
  const labelLayer = stage.querySelector(".wrapped-3d-labels");
  const status = stage.querySelector("[data-wrapped-3d-status]");
  const data = JSON.parse(dataNode.textContent || "{}");
  const books = Array.isArray(data.books) ? data.books.slice(0, 9) : [];
  const lensColors = {
    Interpretation: 0xb08a4a,
    Character: 0xa78bfa,
    Narration: 0x9bb0d1,
    Setting: 0xd6b36a,
    Structure: 0x8ab0bc,
    Imagery: 0xc77d59,
    Style: 0xd19bb0,
    Theme: 0x7fb18a,
    Conflict: 0xc96b5c,
    Pacing: 0xb5a36a,
  };
  const fallbackColors = [0xb08a4a, 0x9b7bd4, 0x7fb18a, 0xc77d59, 0x8ab0bc];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let scene;
  let camera;
  let renderer;
  let group;
  let frame = 0;
  let running = false;
  let dragging = false;
  let previous = null;
  let labels = [];
  let resizeObserver = null;

  function stop() {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    stage.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.textContent = "Explore in 3D";
    button.focus();
  }

  function asyncFrame() {
    if (!running) return;
    frame = requestAnimationFrame(asyncFrame);
    if (!reduced) group.rotation.y += 0.0018;
    const time = performance.now() * 0.0008;
    group.children.forEach((child) => {
      if (!child.userData.baseY) return;
      child.position.y = child.userData.baseY + (reduced ? 0 : Math.sin(time + child.userData.phase) * 3);
    });
    const rect = stage.getBoundingClientRect();
    camera.aspect = Math.max(0.5, rect.width / Math.max(1, rect.height));
    camera.updateProjectionMatrix();
    if (!camera.userData.zoomed) {
      camera.position.z = camera.aspect < 1.15 ? 640 / Math.max(0.55, camera.aspect) * 1.25 : 640;
    }
    labels.forEach(({ node, object }) => {
      const point = object.position.clone();
      object.getWorldPosition(point);
      point.project(camera);
      const visible = point.z < 1;
      node.style.display = visible ? "" : "none";
      if (!visible) return;
      const half = (node.offsetWidth || 80) / 2 + 8;
      const x = Math.min(rect.width - half, Math.max(half, (point.x * 0.5 + 0.5) * rect.width));
      const y = Math.min(rect.height - 16, Math.max(18, (-point.y * 0.5 + 0.5) * rect.height - (object.userData.labelOffset || 18)));
      node.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
    });
    renderer.render(scene, camera);
  }

  function build(THREE) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 1, 1, 1800);
    camera.position.set(0, 170, 640);
    camera.lookAt(0, 0, 0);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    group = new THREE.Group();
    scene.add(group);
    scene.add(new THREE.AmbientLight(0xffffff, 1.45));
    const key = new THREE.DirectionalLight(0xffe2b0, 2.4);
    key.position.set(120, 220, 180);
    scene.add(key);
    const rim = new THREE.PointLight(0x8768ff, 2.2, 900);
    rim.position.set(-220, -80, -180);
    scene.add(rim);

    const starGeo = new THREE.BufferGeometry();
    const positions = [];
    for (let i = 0; i < 420; i += 1) {
      const a = (i * 2.399963) % (Math.PI * 2);
      const r = 280 + (i % 19) * 38;
      positions.push(Math.cos(a) * r, ((i % 11) - 5) * 48, Math.sin(a) * r);
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe7d8be, size: 1.1, transparent: true, opacity: 0.5 })));

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(9, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0xf2d59b, emissive: 0xb4803a, emissiveIntensity: 1.8, roughness: 0.25 }),
    );
    group.add(core);

    const ringMaterial = new THREE.LineBasicMaterial({ color: 0xd9c8a8, transparent: true, opacity: 0.16 });
    [135, 205, 280].forEach((radius) => {
      const points = [];
      for (let i = 0; i <= 150; i += 1) {
        const a = (i / 150) * Math.PI * 2;
        points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), ringMaterial));
    });

    const max = Math.max(1, ...books.map((book) => (Number(book.minutes) || 0) + (Number(book.notes) || 0) * 3));
    books.forEach((book, index) => {
      const angle = -Math.PI / 2 + 0.55 + (index / Math.max(1, books.length)) * Math.PI * 2;
      const ring = 135 + (index % 3) * 72;
      const size = 11 + Math.log1p((Number(book.minutes) || 0) + (Number(book.notes) || 0) * 3) / Math.log1p(max) * 21;
      const color = lensColors[book.lens] ?? fallbackColors[index % fallbackColors.length];
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.12, emissive: color, emissiveIntensity: 0.13 });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(size, 32, 24), material);
      sphere.position.set(Math.cos(angle) * ring, (index % 3 - 1) * 34, Math.sin(angle) * ring);
      sphere.userData.baseY = sphere.position.y;
      sphere.userData.phase = index * 0.9;
      sphere.userData.labelOffset = size + 20;
      group.add(sphere);

      const label = document.createElement("a");
      label.className = "wrapped-3d-label";
      label.href = `/book/${encodeURIComponent(book.slug || "")}/1/`;
      label.textContent = book.title;
      label.title = `${book.title} · ${book.minutes || 0} minutes · ${book.notes || 0} notes`;
      labelLayer.appendChild(label);
      labels.push({ node: label, object: sphere });
    });

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false);
    };
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();

    canvas.addEventListener("pointerdown", (event) => {
      dragging = true;
      previous = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!dragging || !previous) return;
      group.rotation.y += (event.clientX - previous.x) * 0.004;
      group.rotation.x += (event.clientY - previous.y) * 0.003;
      previous = { x: event.clientX, y: event.clientY };
    });
    const release = () => { dragging = false; previous = null; };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      camera.userData.zoomed = true;
      camera.position.z = Math.max(300, Math.min(900, camera.position.z + event.deltaY * 0.35));
    }, { passive: false });
  }

  button.addEventListener("click", async () => {
    if (running) return;
    stage.hidden = false;
    button.setAttribute("aria-expanded", "true");
    button.textContent = "3D view";
    status.textContent = "Loading the reading system…";
    try {
      const THREE = await import("/vendor/three/three.module.min.js");
      if (!renderer) build(THREE);
      status.textContent = window.matchMedia("(max-width: 760px)").matches
        ? "Drag to rotate · open a book from the constellation above"
        : (reduced ? "Drag to rotate · scroll to zoom" : "Drag to rotate · scroll to zoom · slow orbit");
      running = true;
      asyncFrame();
    } catch (error) {
      status.textContent = "3D is unavailable on this device. The reading constellation above still has every book.";
      stage.classList.add("is-unavailable");
    }
  });

  closeButton?.addEventListener("click", stop);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && running) stop();
  });
  document.addEventListener("visibilitychange", () => {
    if (!running) return;
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) {
      asyncFrame();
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
