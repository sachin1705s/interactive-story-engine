"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";

/**
 * The closed book: a leather volume modelled in three.js with its title
 * stamped in gold. It leans toward the pointer, lifts its cover a little when
 * hovered, and swings open when pressed. Without WebGL a flat drawn cover
 * takes its place.
 */
export default function Cover({
  title,
  onOpen,
  opener,
}: {
  title: string;
  onOpen: () => void;
  /** Filled with the function that opens the book, so a key press can use it too. */
  opener: MutableRefObject<(() => void) | null>;
}) {
  const host = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"wait" | "live" | "flat">("wait");
  const done = useRef(onOpen);
  const begin = useRef<() => void>(() => done.current());
  useEffect(() => {
    done.current = onOpen;
  }, [onOpen]);

  useEffect(() => {
    const button = host.current;
    const el = canvas.current;
    if (!button || !el) return;
    let dead = false;
    let stop = () => {};
    const open = () => begin.current();
    opener.current = open;

    (async () => {
      const [THREE, { RoomEnvironment }] = await Promise.all([
        import("three"),
        import("three/examples/jsm/environments/RoomEnvironment.js"),
      ]);
      const family = getComputedStyle(button).getPropertyValue("--display").trim() || "Georgia, serif";
      const font = (px: number) => `italic 600 ${px}px ${family}`;
      await document.fonts.load(font(80), title).catch(() => {});
      if (dead) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
      } catch {
        return setMode("flat");
      }
      const narrow = window.matchMedia("(max-width: 820px)").matches;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1;

      // The book is one unit tall; its width follows the cover's shape on the page.
      const W = button.clientWidth / button.clientHeight;
      const T = 0.085;
      const t = 0.011;

      /* ----- the cover, painted three times: colour, gloss and relief ----- */

      const TH = 1536;
      const TW = Math.round(TH * W);
      const sheet = () => {
        const c = document.createElement("canvas");
        c.width = TW;
        c.height = TH;
        return [c, c.getContext("2d")!] as const;
      };

      /** Soft random blotches, the grain of the leather. */
      const grain = (ctx: CanvasRenderingContext2D, cell: number, alpha: number, mode: GlobalCompositeOperation) => {
        const w = Math.ceil(ctx.canvas.width / cell);
        const h = Math.ceil(ctx.canvas.height / cell);
        const small = document.createElement("canvas");
        small.width = w;
        small.height = h;
        const sctx = small.getContext("2d")!;
        const data = sctx.createImageData(w, h);
        for (let i = 0; i < data.data.length; i += 4) {
          const v = Math.random() * 255;
          data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
          data.data[i + 3] = 255;
        }
        sctx.putImageData(data, 0, 0);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.globalCompositeOperation = mode;
        ctx.drawImage(small, 0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
      };

      // Set the title in as few lines as give the largest letters, then even the lines out.
      const [, measure] = sheet();
      const words = title.split(/\s+/).filter(Boolean);
      const wrap = (max: number) => {
        const lines: string[] = [];
        for (const word of words) {
          const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
          if (lines.length && measure.measureText(joined).width <= max) lines[lines.length - 1] = joined;
          else lines.push(word);
        }
        return lines;
      };
      const widest = (lines: string[]) => Math.max(...lines.map((l) => measure.measureText(l).width));
      const room = TW * 0.7;
      const most = words.length <= 3 ? 2 : words.length <= 6 ? 3 : 4;
      let size = TH * 0.118;
      let lines: string[] = [];
      for (; size > TH * 0.04; size -= 4) {
        measure.font = font(size);
        lines = wrap(room);
        if (lines.length <= most && widest(lines) <= room) break;
      }
      for (let max = room; max > TW * 0.25; max -= 12) {
        const tighter = wrap(max);
        if (tighter.length !== lines.length || widest(tighter) > room) break;
        lines = tighter;
      }

      const left = TW * 0.105;
      const right = TW * 0.935;
      const top = TH * 0.05;
      const bottom = TH * 0.95;
      const leading = size * 1.02;
      const block = lines.length * leading;
      const titleY = TH * 0.47 - block / 2;

      /** Everything stamped into the cover: the rules, the title and one ornament. */
      const stamp = (ctx: CanvasRenderingContext2D, ink: string | CanvasGradient, dx = 0, dy = 0) => {
        ctx.save();
        ctx.translate(dx, dy);
        ctx.strokeStyle = ink;
        ctx.fillStyle = ink;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(left, top, right - left, bottom - top);
        // The inner rule steps in at each corner.
        const g = 16;
        const n = 34;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(left + g + n, top + g);
        ctx.lineTo(right - g - n, top + g);
        ctx.arc(right - g, top + g, n, Math.PI, Math.PI / 2, true);
        ctx.lineTo(right - g, bottom - g - n);
        ctx.arc(right - g, bottom - g, n, -Math.PI / 2, Math.PI, true);
        ctx.lineTo(left + g + n, bottom - g);
        ctx.arc(left + g, bottom - g, n, 0, -Math.PI / 2, true);
        ctx.lineTo(left + g, top + g + n);
        ctx.arc(left + g, top + g, n, Math.PI / 2, 0, true);
        ctx.stroke();

        ctx.font = font(size);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const cx = (left + right) / 2;
        lines.forEach((line, i) => ctx.fillText(line, cx, titleY + leading * (i + 0.5)));

        const oy = titleY + block + size * 0.5;
        const half = TW * 0.1;
        const d = 11;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - half, oy);
        ctx.lineTo(cx - d * 2, oy);
        ctx.moveTo(cx + d * 2, oy);
        ctx.lineTo(cx + half, oy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, oy - d);
        ctx.lineTo(cx + d, oy);
        ctx.lineTo(cx, oy + d);
        ctx.lineTo(cx - d, oy);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      /** The groove where the board hinges, a little in from the spine. */
      const groove = (ctx: CanvasRenderingContext2D, dark: string, light: string) => {
        const x = TW * 0.05;
        const fold = ctx.createLinearGradient(x - 16, 0, x + 22, 0);
        fold.addColorStop(0, "rgba(0,0,0,0)");
        fold.addColorStop(0.45, dark);
        fold.addColorStop(0.7, light);
        fold.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = fold;
        ctx.fillRect(x - 16, 0, 38, TH);
      };

      const [colour, cctx] = sheet();
      const hide = cctx.createLinearGradient(0, 0, TW, TH);
      hide.addColorStop(0, "#6f2f22");
      hide.addColorStop(0.55, "#532318");
      hide.addColorStop(1, "#3d1a13");
      cctx.fillStyle = hide;
      cctx.fillRect(0, 0, TW, TH);
      grain(cctx, 2, 0.45, "soft-light");
      grain(cctx, 6, 0.25, "soft-light");
      grain(cctx, 90, 0.1, "soft-light");
      const worn = cctx.createRadialGradient(TW / 2, TH / 2, TH * 0.3, TW / 2, TH / 2, TH * 0.75);
      worn.addColorStop(0, "rgba(0,0,0,0)");
      worn.addColorStop(1, "rgba(0,0,0,0.42)");
      cctx.fillStyle = worn;
      cctx.fillRect(0, 0, TW, TH);
      groove(cctx, "rgba(0,0,0,0.5)", "rgba(255,220,190,0.1)");
      stamp(cctx, "rgba(20,6,2,0.55)", 0, 3);
      const gold = cctx.createLinearGradient(0, 0, TW, TH);
      gold.addColorStop(0, "#f6e3a4");
      gold.addColorStop(0.5, "#dcbb6c");
      gold.addColorStop(1, "#c39a4f");
      stamp(cctx, gold);

      // Green is roughness, blue is metalness: dull leather, bright foil.
      const [gloss, gctx] = sheet();
      gctx.fillStyle = "rgb(0,190,0)";
      gctx.fillRect(0, 0, TW, TH);
      grain(gctx, 3, 0.18, "source-over");
      gctx.globalCompositeOperation = "multiply";
      gctx.fillStyle = "rgb(0,255,0)";
      gctx.fillRect(0, 0, TW, TH);
      gctx.globalCompositeOperation = "source-over";
      stamp(gctx, "rgb(0,90,170)");

      const [relief, rctx] = sheet();
      rctx.fillStyle = "#8a8a8a";
      rctx.fillRect(0, 0, TW, TH);
      grain(rctx, 2, 0.3, "source-over");
      grain(rctx, 6, 0.22, "source-over");
      groove(rctx, "rgba(0,0,0,0.85)", "rgba(255,255,255,0.25)");
      rctx.filter = "blur(1.2px)";
      stamp(rctx, "#3c3c3c");
      rctx.filter = "none";

      const maps: InstanceType<typeof THREE.Texture>[] = [];
      const onCover = (source: HTMLCanvasElement, srgb = false) => {
        const map = new THREE.CanvasTexture(source);
        if (srgb) map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = renderer.capabilities.getMaxAnisotropy();
        // The board's faces are mapped by position: stretch the sheet over them.
        map.repeat.set(1 / W, 1);
        map.offset.set(0, 0.5);
        maps.push(map);
        return map;
      };
      const tile = (paint: (ctx: CanvasRenderingContext2D, c: HTMLCanvasElement) => void, w: number, h: number, srgb = false) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        paint(c.getContext("2d")!, c);
        const map = new THREE.CanvasTexture(c);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        if (srgb) map.colorSpace = THREE.SRGBColorSpace;
        maps.push(map);
        return map;
      };

      /* ----- the scene ----- */

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room3d = new RoomEnvironment();
      const env = pmrem.fromScene(room3d, 0.04).texture;
      scene.environment = env;
      scene.environmentIntensity = 0.42;
      scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a1a12, 0.3));
      const lamp = new THREE.DirectionalLight(0xffdfb0, 1.7);
      lamp.position.set(-1.4, 2.2, 3);
      scene.add(lamp);
      // A small light that follows the pointer, so the foil catches it.
      const glint = new THREE.PointLight(0xfff1d6, 0.9, 5, 1.6);
      glint.position.set(0, 0.2, 1.1);
      scene.add(glint);
      const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);

      const leatherGrain = tile(
        (ctx) => {
          ctx.fillStyle = "#808080";
          ctx.fillRect(0, 0, 256, 256);
          grain(ctx, 2, 0.35, "source-over");
        },
        256,
        256,
      );
      leatherGrain.repeat.set(6, 6);
      const leather = new THREE.MeshStandardMaterial({ color: 0x4d2118, roughness: 0.74, bumpMap: leatherGrain, bumpScale: 1.2, side: THREE.DoubleSide });
      const front = new THREE.MeshStandardMaterial({
        map: onCover(colour, true),
        roughnessMap: onCover(gloss),
        metalnessMap: onCover(gloss),
        roughness: 1,
        metalness: 1,
        bumpMap: onCover(relief),
        bumpScale: 2.2,
      });

      const board = () => {
        const r = 0.02;
        const s = new THREE.Shape();
        s.moveTo(0, -0.5);
        s.lineTo(W - r, -0.5);
        s.quadraticCurveTo(W, -0.5, W, -0.5 + r);
        s.lineTo(W, 0.5 - r);
        s.quadraticCurveTo(W, 0.5, W - r, 0.5);
        s.lineTo(0, 0.5);
        s.closePath();
        return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 3, curveSegments: 8 });
      };

      const book = new THREE.Group();
      scene.add(book);

      const back = new THREE.Mesh(board(), leather);
      back.position.set(-W / 2, 0, -T / 2);
      book.add(back);

      const spine = new THREE.Mesh(new THREE.CylinderGeometry(T / 2 + 0.003, T / 2 + 0.003, 1, 28, 1, true, Math.PI, Math.PI), leather);
      spine.scale.x = 0.42;
      spine.position.x = -W / 2;
      book.add(spine);

      // The block of pages: plain on its faces, ruled with page edges on its sides.
      const edges = (across: boolean) =>
        tile(
          (ctx) => {
            ctx.fillStyle = "#d9cdb0";
            ctx.fillRect(0, 0, 64, 64);
            for (let i = 0; i < 64; i += 2) {
              ctx.fillStyle = `rgba(80,60,35,${0.12 + Math.random() * 0.3})`;
              if (across) ctx.fillRect(0, i, 64, 1);
              else ctx.fillRect(i, 0, 1, 64);
            }
          },
          64,
          64,
          true,
        );
      const fore = new THREE.MeshStandardMaterial({ map: edges(false), roughness: 0.9 });
      const head = new THREE.MeshStandardMaterial({ map: edges(true), roughness: 0.9 });
      const paper = new THREE.MeshStandardMaterial({ color: 0xe6dabd, roughness: 0.95 });
      const pages = new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, 0.962, T - 2 * t), [fore, fore, head, head, paper, paper]);
      pages.position.x = -0.011;
      book.add(pages);

      // The front board turns on its inner edge, at the spine.
      const hinge = new THREE.Group();
      hinge.position.set(-W / 2, 0, T / 2 - t);
      book.add(hinge);
      hinge.add(new THREE.Mesh(board(), [front, leather]));
      const endpaper = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.03, 0.965), new THREE.MeshStandardMaterial({ color: 0xcdb98f, roughness: 0.95 }));
      endpaper.rotation.y = Math.PI;
      endpaper.position.set(W / 2 - 0.004, 0, -0.0042);
      hinge.add(endpaper);

      // The ribbon marker, hanging out of the foot of the book.
      const tail = new THREE.Shape();
      tail.moveTo(-0.016, 0);
      tail.lineTo(0.016, 0);
      tail.lineTo(0.016, -0.15);
      tail.lineTo(0, -0.125);
      tail.lineTo(-0.016, -0.15);
      tail.closePath();
      const ribbon = new THREE.Mesh(new THREE.ShapeGeometry(tail), new THREE.MeshStandardMaterial({ color: 0xc23c20, roughness: 0.55, side: THREE.DoubleSide }));
      ribbon.position.set(W * 0.2, -0.44, 0.006);
      ribbon.rotation.z = 0.06;
      book.add(ribbon);

      // The shadow the book throws on the desk.
      const shade = tile(
        (ctx) => {
          ctx.shadowColor = "rgba(0,0,0,0.9)";
          ctx.shadowBlur = 46;
          ctx.fillStyle = "#000";
          ctx.fillRect(66, 66, 124, 124);
        },
        256,
        256,
      );
      // It lies well behind the book, so a tilted corner never dips under it.
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.2, 2.2), new THREE.MeshBasicMaterial({ map: shade, transparent: true, opacity: 0.75, depthWrite: false }));
      shadow.position.set(0.05, -0.07, -0.7);
      scene.add(shadow);

      /* ----- fitting, moving, opening ----- */

      const fit = () => {
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // One unit is the height of the cover on the page, so the open book lands where the real one will.
        camera.position.z = h / button.clientHeight / 2 / Math.tan((camera.fov * Math.PI) / 360);
        camera.updateProjectionMatrix();
      };
      fit();
      const watch = new ResizeObserver(fit);
      watch.observe(button);

      let px = 0;
      let py = 0;
      let lift = 0;
      let liftTo = 0;
      let opening = 0;
      const lean = { x: 0, y: 0 };
      const aim = (e: PointerEvent) => {
        const box = button.getBoundingClientRect();
        px = Math.max(-1.5, Math.min(1.5, ((e.clientX - box.left) / box.width) * 2 - 1));
        py = Math.max(-1.5, Math.min(1.5, ((e.clientY - box.top) / box.height) * 2 - 1));
      };
      const raise = () => (liftTo = 1);
      const lower = () => {
        liftTo = 0;
        px = py = 0;
      };
      window.addEventListener("pointermove", aim);
      button.addEventListener("pointerenter", raise);
      button.addEventListener("pointerleave", lower);
      button.addEventListener("focus", raise);
      button.addEventListener("blur", lower);

      begin.current = () => {
        if (still) return done.current();
        if (!opening) opening = performance.now();
      };

      const small = narrow ? 0.8 : 0.86;
      const full = narrow ? 0.9 : 1;
      const span = 1250;
      let frame = 0;
      let before = performance.now();
      const draw = (now: number) => {
        frame = requestAnimationFrame(draw);
        const dt = Math.min((now - before) / 1000, 0.05);
        before = now;
        const k = 1 - Math.exp(-dt * 6);
        lift += (liftTo - lift) * k;
        lean.x += (py * 0.12 - lean.x) * k;
        lean.y += (px * 0.2 - lean.y) * k;

        const p = opening ? Math.min((now - opening) / span, 1) : 0;
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        const rest = 1 - e;
        const sway = still ? 0 : Math.sin(now / 1700) * 0.03;
        book.rotation.set((-0.14 + lean.x) * rest, (-0.34 + lean.y + sway) * rest, 0.02 * rest);
        book.scale.setScalar(small + lift * 0.025 * rest + (full - small) * e);
        book.position.set(narrow ? 0 : (W / 2) * e * full, (still ? 0 : Math.sin(now / 1100) * 0.006) * rest, lift * 0.03 * rest);
        hinge.rotation.y = -(lift * 0.2 * rest + (Math.PI - 0.02) * e);
        shadow.scale.setScalar(book.scale.x);
        (shadow.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = 0.75 * rest;
        glint.position.set(px * 0.5, -py * 0.5 + 0.1, 1.1);
        el.style.opacity = p > 0.82 ? String(1 - (p - 0.82) / 0.18) : "";
        renderer.render(scene, camera);
        if (p === 1) {
          cancelAnimationFrame(frame);
          done.current();
        }
      };
      frame = requestAnimationFrame(draw);
      setMode("live");

      stop = () => {
        cancelAnimationFrame(frame);
        watch.disconnect();
        window.removeEventListener("pointermove", aim);
        button.removeEventListener("pointerenter", raise);
        button.removeEventListener("pointerleave", lower);
        button.removeEventListener("focus", raise);
        button.removeEventListener("blur", lower);
        scene.traverse((o) => {
          const mesh = o as InstanceType<typeof THREE.Mesh>;
          mesh.geometry?.dispose();
          for (const m of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) m.dispose();
        });
        for (const map of maps) map.dispose();
        room3d.dispose();
        env.dispose();
        pmrem.dispose();
        renderer.dispose();
      };
    })().catch(() => {
      if (!dead) setMode("flat");
    });

    return () => {
      dead = true;
      stop();
      begin.current = () => done.current();
      if (opener.current === open) opener.current = null;
    };
  }, [title, opener]);

  return (
    <button ref={host} className={`cover3d ${mode}`} onClick={() => begin.current()} aria-label={`Open ${title}`}>
      <span className="book cover">
        <span className="cover-frame">
          <span className="cover-title">{title}</span>
        </span>
      </span>
      <canvas ref={canvas} aria-hidden />
    </button>
  );
}
