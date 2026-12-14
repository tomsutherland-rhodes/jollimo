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
  let blackHole;
  let blackHoleDisk;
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

  function addSpiralArms(parent) {
    let state = 0x51f15e;
    const rand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const positions = [];
    const colors = [];
    const inner = new THREE.Color(0xffd39a);
    const outer = new THREE.Color(0x9bc6ff);
    const arms = 4;
    for (let i = 0; i < 9200; i += 1) {
      const arm = i % arms;
      const t = Math.pow(rand(), 0.62);
      const radius = 100 + t * 880;
      const angle = arm * ((Math.PI * 2) / arms) + Math.log(radius / 90) * 2.65 + (rand() - 0.5) * 0.14;
      const thickness = 4 + t * 28;
      positions.push(
        Math.cos(angle) * radius,
        (rand() - 0.5) * thickness + Math.sin(angle * 3.0) * t * 7,
        Math.sin(angle) * radius,
      );
      const color = inner.clone().lerp(outer, Math.min(1, t * 1.35));
      color.multiplyScalar(0.55 + rand() * 0.75);
      colors.push(color.r, color.g, color.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    parent.add(new THREE.Points(geometry, new THREE.PointsMaterial({
      size: 1.7,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      fog: false,
    })));
  }

  function buildGalaxy() {
    group = new THREE.Group();
    scene.add(group);
    const hole = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(44, 48, 32), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    hole.add(core);
    const photonRing = new THREE.Mesh(
      new THREE.TorusGeometry(50, 1.2, 8, 200),
      new THREE.MeshBasicMaterial({ color: 0xffe6bf, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    hole.add(photonRing);
    blackHoleDisk = new THREE.Mesh(
      new THREE.RingGeometry(60, 156, 200, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uInner: { value: 60 }, uOuter: { value: 156 } },
        vertexShader: `varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uTime; uniform float uInner; uniform float uOuter; varying vec3 vPos; void main() { float r = length(vPos.xy); float angle = atan(vPos.y, vPos.x); float innerFade = smoothstep(uInner, uInner + 4.0, r); float outerFade = pow(1.0 - smoothstep(uOuter - 58.0, uOuter, r), 1.6); float band = innerFade * outerFade; float t = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0); float lanes = 0.55 + 0.45 * sin(angle * 9.0 - log(max(r, 1.0)) * 7.0 - uTime * 1.4); float fine = 0.72 + 0.28 * sin(angle * 27.0 + r * 0.55 + uTime * 2.2); float doppler = 0.58 + 0.42 * smoothstep(-0.9, 0.9, cos(angle - 0.35)); vec3 hot = vec3(1.0, 0.94, 0.82); vec3 warm = vec3(1.0, 0.62, 0.22); vec3 cool = vec3(0.92, 0.2, 0.03); vec3 col = mix(hot, warm, smoothstep(0.0, 0.55, t)); col = mix(col, cool, smoothstep(0.55, 1.0, t)); gl_FragColor = vec4(col, band * lanes * fine * doppler * 0.9); }`,
      }),
    );
    blackHoleDisk.rotation.x = Math.PI / 2;
    hole.add(blackHoleDisk);
    const lensedRing = new THREE.Mesh(
      new THREE.TorusGeometry(61, 1.6, 8, 200),
      new THREE.MeshBasicMaterial({ color: 0xffd8a0, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    lensedRing.rotation.x = 0.12;
    hole.add(lensedRing);
    hole.add(glowSprite(new THREE.Color(0xff8a3d), 340, 0.9));
    hole.add(glowSprite(new THREE.Color(0xffd9a0), 170, 0.75));
    group.add(hole);
    blackHole = hole;

    const nebula = (color, scale, x, y, z, opacity) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(), color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      sprite.scale.set(scale, scale * 0.62, 1);
      sprite.position.set(x, y, z);
      group.add(sprite);
    };
    nebula(0x4b3b86, 1000, -180, 30, -360, 0.16);
    nebula(0x2f5b78, 760, 240, -40, -240, 0.12);
    nebula(0x8a4d32, 620, 80, 60, -420, 0.08);
    addSpiralArms(group);
    const orbits = [
      { radius: 230, angle: -2.25, tilt: 0.16, node: 0.15 },
      { radius: 340, angle: 0.15, tilt: -0.2, node: 0.9 },
      { radius: 195, angle: 2.65, tilt: 0.24, node: 2.4 },
      { radius: 285, angle: 1.45, tilt: -0.26, node: 1.65 },
      { radius: 370, angle: 3.15, tilt: 0.12, node: 2.95 },
      { radius: 255, angle: -0.85, tilt: -0.3, node: 1.15 },
      { radius: 315, angle: -1.7, tilt: 0.22, node: 1.9 },
    ];
    const easternOrbits = {
      "near-east": { radius: 218, angle: 2.95, tilt: 0.18, node: 2.8 },
      "far-east": { radius: 330, angle: -1.95, tilt: 0.2, node: 1.9 },
    };
    const signatures = {
      england: { rings: 2, companion: false, corona: 1.25, tilt: 0.18 },
      ireland: { rings: 0, companion: true, corona: 1.2, tilt: 0.2 },
      scotland: { rings: 1, companion: false, corona: 1.12, tilt: 0.9 },
      wales: { rings: 0, companion: false, corona: 1.1, tilt: 1.2 },
      "north-america": { rings: 1, companion: true, corona: 1.45, tilt: 1.15 },
      africana: { rings: 1, companion: false, corona: 1.15, tilt: 0.55, broad: true },
      oceana: { rings: 1, companion: false, corona: 1.05, tilt: 1.35 },
      "near-east": { rings: 0, companion: true, corona: 1.3, tilt: 0 },
      "far-east": { rings: 1, companion: false, corona: 1.15, tilt: 0.85 },
      world: { rings: 0, companion: false, corona: 0.85, tilt: 0 },
    };
    data.boxes.forEach((box, index) => {
      const light = Number(box.light || 0.16);
      const color = new THREE.Color(box.color);
      const signature = signatures[box.slug] || signatures.world;
      const starSize = 7 + Math.min(8, Math.sqrt(Number(box.works || 1)) * 0.75);
      const orbit = easternOrbits[box.slug] || orbits[index % orbits.length];
      const orbitPlane = new THREE.Group();
      orbitPlane.rotation.order = "YXZ";
      orbitPlane.rotation.y = orbit.node;
      orbitPlane.rotation.x = orbit.tilt;
      group.add(orbitPlane);
      const orbitLine = new THREE.Mesh(
        new THREE.TorusGeometry(orbit.radius, 0.26, 4, 220),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, depthWrite: false }),
      );
      orbitLine.rotation.x = Math.PI / 2;
      orbitPlane.add(orbitLine);
      const star = new THREE.Mesh(
        new THREE.SphereGeometry(starSize, 32, 22),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 + light * 2.2, roughness: 0.55 }),
      );
      star.position.set(Math.cos(orbit.angle) * orbit.radius, 0, Math.sin(orbit.angle) * orbit.radius);
      star.userData.url = `/atlas-system?box=${encodeURIComponent(box.slug)}`;
      orbitPlane.add(star);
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
    camera.position.set(0, 360, 760);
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

  const surfaceCache = new Map();
  const spinners = [];

  function hash2(x, y, seed) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function smooth(t) {
    return t * t * (3 - 2 * t);
  }

  function noise2(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = smooth(xf);
    const v = smooth(yf);
    const a = hash2(xi, yi, seed);
    const b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed);
    const d = hash2(xi + 1, yi + 1, seed);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  function fbm(x, y, seed, octaves = 4) {
    let value = 0;
    let amplitude = 0.5;
    let frequency = 1;
    for (let i = 0; i < octaves; i += 1) {
      value += noise2(x * frequency, y * frequency, seed + i * 19) * amplitude;
      frequency *= 2.03;
      amplitude *= 0.5;
    }
    return value;
  }

  const smoothstep = (edge0, edge1, x) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  function planetSurface(author, color) {
    const cacheKey = `${author.key || author.name}:${author.seed || 1}`;
    if (surfaceCache.has(cacheKey)) return surfaceCache.get(cacheKey);
    const width = 256;
    const height = 128;
    const mapCanvas = document.createElement("canvas");
    const bumpCanvas = document.createElement("canvas");
    const roughCanvas = document.createElement("canvas");
    const cloudCanvas = document.createElement("canvas");
    for (const target of [mapCanvas, bumpCanvas, roughCanvas, cloudCanvas]) {
      target.width = width;
      target.height = height;
    }
    const mapCtx = mapCanvas.getContext("2d");
    const bumpCtx = bumpCanvas.getContext("2d");
    const roughCtx = roughCanvas.getContext("2d");
    const cloudCtx = cloudCanvas.getContext("2d");
    const mapData = mapCtx.createImageData(width, height);
    const bumpData = bumpCtx.createImageData(width, height);
    const roughData = roughCtx.createImageData(width, height);
    const cloudData = cloudCtx.createImageData(width, height);
    const seed = Number(author.seed || 1);
    const gas = seed % 6 === 0;
    const base = [color.r * 255, color.g * 255, color.b * 255];

    for (let y = 0; y < height; y += 1) {
      const v = (y + 0.5) / height;
      const lat = (v - 0.5) * Math.PI;
      const cosLat = Math.cos(lat);
      for (let x = 0; x < width; x += 1) {
        const u = (x + 0.5) / width;
        const lon = u * Math.PI * 2;
        const nx = Math.cos(lon) * cosLat * 1.9;
        const nz = Math.sin(lon) * cosLat * 1.9;
        const ny = Math.sin(lat) * 1.9;
        const index = (y * width + x) * 4;
        let r;
        let g;
        let b;
        let elevation;
        let ice = 0;
        let cloud = 0;

        if (gas) {
          const turbulence = fbm(nx + 7, nz + 3, seed, 3);
          const band = Math.sin((v * 15 + turbulence * 1.8) * Math.PI);
          const storm = smoothstep(0.62, 0.82, fbm(nx * 1.7 + 4, nz * 1.7 + 9, seed + 4, 3));
          const lightBand = Math.max(0, band);
          const darkBand = Math.max(0, -band);
          r = 55 + lightBand * 145 + storm * 45;
          g = 48 + lightBand * 120 + storm * 28;
          b = 38 + lightBand * 95 + storm * 15;
          r = r * 0.42 + base[0] * 0.58;
          g = g * 0.42 + base[1] * 0.58;
          b = b * 0.42 + base[2] * 0.58;
          r -= darkBand * 22;
          g -= darkBand * 20;
          b -= darkBand * 18;
          elevation = 0.5 + band * 0.16 + turbulence * 0.05;
        } else {
          const warp = fbm(nx + 9, nz + 4, seed, 3);
          elevation = fbm(nx * 1.35 + warp * 0.85, nz * 1.35 + warp * 0.85, seed + 3, 5);
          ice = smoothstep(0.40, 0.48, Math.abs(v - 0.5));
          const land = elevation > 0.53;
          if (land) {
            const high = smoothstep(0.53, 0.74, elevation);
            r = 85 + high * 75;
            g = 95 + high * 55;
            b = 65 + high * 35;
            const dryness = smoothstep(0.38, 0.68, fbm(nx + 2, nz + 7, seed + 9, 3));
            r += dryness * 36;
            g -= dryness * 8;
            b -= dryness * 18;
          } else {
            const depth = smoothstep(0.18, 0.53, elevation);
            r = 18 + depth * 30;
            g = 45 + depth * 55;
            b = 65 + depth * 65;
          }
          r = r * 0.76 + base[0] * 0.24;
          g = g * 0.76 + base[1] * 0.24;
          b = b * 0.76 + base[2] * 0.24;
          if (ice > 0) {
            r = r * (1 - ice) + 226 * ice;
            g = g * (1 - ice) + 235 * ice;
            b = b * (1 - ice) + 238 * ice;
          }
          cloud = smoothstep(0.53, 0.73, fbm(nx * 2.1 + 18, nz * 2.1 + 5, seed + 12, 4)) * (1 - ice * 0.55);
        }

        mapData.data[index] = Math.max(0, Math.min(255, r));
        mapData.data[index + 1] = Math.max(0, Math.min(255, g));
        mapData.data[index + 2] = Math.max(0, Math.min(255, b));
        mapData.data[index + 3] = 255;
        const heightValue = Math.max(0, Math.min(255, (gas ? 130 + elevation * 70 : elevation * 255)));
        bumpData.data[index] = heightValue;
        bumpData.data[index + 1] = heightValue;
        bumpData.data[index + 2] = heightValue;
        bumpData.data[index + 3] = 255;
        const roughness = gas ? 95 : ice > 0.4 ? 125 : elevation > 0.53 ? 178 : 48;
        roughData.data[index] = roughness;
        roughData.data[index + 1] = roughness;
        roughData.data[index + 2] = roughness;
        roughData.data[index + 3] = 255;
        cloudData.data[index] = 248;
        cloudData.data[index + 1] = 246;
        cloudData.data[index + 2] = 241;
        cloudData.data[index + 3] = cloud * 215;
      }
    }

    mapCtx.putImageData(mapData, 0, 0);
    bumpCtx.putImageData(bumpData, 0, 0);
    roughCtx.putImageData(roughData, 0, 0);
    cloudCtx.putImageData(cloudData, 0, 0);
    const texture = (source, srgb = false) => {
      const map = new THREE.CanvasTexture(source);
      if (srgb) map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      map.anisotropy = 4;
      return map;
    };
    const assets = {
      map: texture(mapCanvas, true),
      bumpMap: texture(bumpCanvas),
      roughnessMap: texture(roughCanvas),
      cloudMap: gas ? null : texture(cloudCanvas, true),
      gas,
    };
    surfaceCache.set(cacheKey, assets);
    return assets;
  }

  function atmosphereShell(radius, color, opacity, side) {
    return new THREE.Mesh(
      new THREE.SphereGeometry(radius, 40, 28),
      new THREE.ShaderMaterial({
        uniforms: { glowColor: { value: color }, uOpacity: { value: opacity } },
        vertexShader: `varying vec3 vNormal; varying vec3 vPosition; void main() { vNormal = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vPosition = mv.xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 glowColor; uniform float uOpacity; varying vec3 vNormal; varying vec3 vPosition; void main() { float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(-vPosition))), 1.7); gl_FragColor = vec4(glowColor, rim * uOpacity); }`,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side,
      }),
    );
  }

  function buildSystem() {
    group = new THREE.Group();
    scene.add(group);
    const allWorks = data.authors.flatMap((author) => author.works);
    const systemLight = Number(data.box.light ?? (allWorks.length ? allWorks.reduce((sum, work) => sum + Number(work.light || 0.16), 0) / allWorks.length : 0.16));
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(18 + systemLight * 8, 32, 24),
      new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb347, emissiveIntensity: 0.9 + systemLight * 2.8, roughness: 0.35 }),
    );
    star.add(glowSprite(0xffb347, 175 + systemLight * 90, 0.9));
    star.add(glowSprite(0xfff2d0, 95 + systemLight * 45, 1));
    const sunLight = new THREE.PointLight(0xffd9a0, 1.6, 700, 1.7);
    star.add(sunLight);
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
      const seed = Number(author.seed || 0);
      const inclination = (((seed % 61) / 60) * 2 - 1) * (Math.PI / 6);
      const node = ((seed % 360) / 360) * Math.PI * 2;
      const orbitPlane = new THREE.Group();
      orbitPlane.rotation.order = "YXZ";
      orbitPlane.rotation.y = node;
      orbitPlane.rotation.x = inclination;
      group.add(orbitPlane);
      const color = planetColor(author);
      const planetSize = 6.5 + Math.min(14, Math.sqrt(Number(author.workCount || 1)) * 1.6);
      const surface = planetSurface(author, color);
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(planetSize, 40, 28),
        new THREE.MeshStandardMaterial({
          map: surface.map,
          emissiveMap: surface.map,
          emissive: 0xffffff,
          emissiveIntensity: 0.14,
          bumpMap: surface.bumpMap,
          bumpScale: planetSize * 0.025,
          roughnessMap: surface.roughnessMap,
          roughness: 1,
          metalness: 0.02,
        }),
      );
      planet.rotation.y = ((Number(author.seed || 0) % 31) / 31) * Math.PI * 2;
      planet.scale.y = 0.86 + ((Number(author.seed || 0) % 17) / 17) * 0.12;
      planet.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      const atmosphereColor = color.clone().lerp(new THREE.Color(0xa9d4ff), 0.58);
      planet.add(glowSprite(atmosphereColor, planetSize * 4.2, 0.32));
      if (surface.cloudMap) {
        const clouds = new THREE.Mesh(
          new THREE.SphereGeometry(planetSize * 1.018, 40, 28),
          new THREE.MeshStandardMaterial({ map: surface.cloudMap, emissive: 0xffffff, emissiveMap: surface.cloudMap, emissiveIntensity: 0.22, transparent: true, opacity: 0.76, depthWrite: false, roughness: 1 }),
        );
        planet.add(clouds);
        spinners.push({ mesh: clouds, speed: 0.00008 + ((Number(author.seed || 0) % 7) / 7) * 0.0001 });
      }
      planet.add(atmosphereShell(planetSize * 1.018, atmosphereColor, 0.58, THREE.FrontSide));
      planet.add(atmosphereShell(planetSize * 1.065, atmosphereColor, 0.2, THREE.BackSide));
      orbitPlane.add(planet);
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
        moon.userData.url = `/book/${encodeURIComponent(work.book)}/`;
        moon.userData.work = work;
        orbitPlane.add(moon);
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
      <ul>${author.works.map((work) => `<li><a href="/book/${encodeURIComponent(work.book)}/">${esc(work.title)}</a><span>${work.year ? esc(work.year) : "undated"}</span></li>`).join("")}</ul>`;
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
    camera.position.z = (data.mode === "system" ? 680 : 760) * zoom;
    camera.lookAt(0, 0, 0);
    if (blackHoleDisk) {
      blackHoleDisk.material.uniforms.uTime.value += 0.012;
      blackHole.rotation.y += 0.0004;
    }
    if (data.mode === "system" && !reduced) {
      orbiters.forEach((orbiter) => {
        orbiter.angle += 0.0003;
        orbiter.mesh.position.x = orbiter.center.x + Math.cos(orbiter.angle) * orbiter.radius;
        orbiter.mesh.position.z = orbiter.center.z + Math.sin(orbiter.angle) * orbiter.radius;
      });
      spinners.forEach((spinner) => {
        spinner.mesh.rotation.y += spinner.speed;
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
    camera.position.set(0, 360, 760);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    document.body.classList.add("atlas-ready");
    document.body.classList.remove("atlas-fallback-mode");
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
    document.body.classList.add("atlas-fallback-mode");
  });
})();
