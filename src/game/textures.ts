import * as THREE from 'three';

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function makePixelTexture(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  size = 16,
  isColor = true,
  anisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface VoxelTextureSet {
  grassTop: THREE.CanvasTexture;
  grassSide: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  tilledDry: THREE.CanvasTexture;
  tilledWet: THREE.CanvasTexture;
  stonePath: THREE.CanvasTexture;
  woodPlanks: THREE.CanvasTexture;
  oakBark: THREE.CanvasTexture;
  barnRoof: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  leavesOak: THREE.CanvasTexture;
  leavesPine: THREE.CanvasTexture;
  leavesCherry: THREE.CanvasTexture;
  leavesMoon: THREE.CanvasTexture;
  lunarGround: THREE.CanvasTexture;
  earthMap: THREE.CanvasTexture;
  sunGlow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeLeafTexture(
  palette: [string, string, string, string, string],
  seed: number,
  aniso: number,
): THREE.CanvasTexture {
  return makePixelTexture(
    (ctx, s) => {
      // Base dappled foliage cluster so blocks never look flat/plastic
      ctx.fillStyle = palette[0];
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = hash2D(x, y, seed);
          const clump = hash2D(Math.floor(x / 2), Math.floor(y / 2), seed + 7);
          const n = r * 0.55 + clump * 0.45;
          if (n < 0.22) {
            ctx.fillStyle = palette[0]; // deep shade gap
          } else if (n < 0.48) {
            ctx.fillStyle = palette[1]; // dark inner leaf
          } else if (n < 0.74) {
            ctx.fillStyle = palette[2]; // mid leaf
          } else if (n < 0.91) {
            ctx.fillStyle = palette[3]; // sunlit outer leaf
          } else {
            ctx.fillStyle = palette[4]; // highlight fleck / blossom
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Subtle edge AO darkening for crisp block definition
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, 0, s, 1);
      ctx.fillRect(0, s - 1, s, 1);
      ctx.fillRect(0, 0, 1, s);
      ctx.fillRect(s - 1, 0, 1, s);
    },
    16,
    true,
    aniso,
  );
}

export function createVoxelTextures(maxAnisotropy: number): VoxelTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // Rich pixel-art grass block top with natural tuft variation & subtle edge bevel
  const grassTop = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = hash2D(x, y, 1);
          const clump = hash2D(Math.floor(x / 2), Math.floor(y / 2), 14);
          const v = Math.floor(194 + (r * 0.6 + clump * 0.4) * 52);
          const g = Math.floor(Math.min(255, v * 1.05));
          const b = Math.floor(v * 0.88);
          ctx.fillStyle = `rgb(${v},${g},${b})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Crisp tiny grass blade highlights & dark roots
      ctx.fillStyle = 'rgba(255,255,235,0.22)';
      ctx.fillRect(2, 3, 1, 2);
      ctx.fillRect(3, 4, 1, 1);
      ctx.fillRect(10, 11, 2, 1);
      ctx.fillRect(13, 5, 1, 2);
      ctx.fillStyle = 'rgba(20,42,10,0.18)';
      ctx.fillRect(6, 9, 2, 1);
      ctx.fillRect(12, 3, 1, 2);
      ctx.fillRect(4, 13, 2, 1);
      // Very faint pixel border so big blocks read cleanly underfoot
      ctx.fillStyle = 'rgba(24,44,14,0.12)';
      ctx.fillRect(0, 0, s, 1);
      ctx.fillRect(0, 0, 1, s);
      ctx.fillStyle = 'rgba(255,255,230,0.08)';
      ctx.fillRect(0, s - 1, s, 1);
      ctx.fillRect(s - 1, 0, 1, s);
    },
    16,
    true,
    aniso,
  );

  const grassSide = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = hash2D(x, y, 2);
          const edge = 3 + Math.floor(hash2D(x, 0, 9) * 3);
          if (y < edge) {
            const g = Math.floor(142 + r * 38);
            ctx.fillStyle = `rgb(${Math.floor(84 + r * 24)},${g},${Math.floor(46 + r * 18)})`;
          } else {
            const dr = Math.floor(118 + r * 32);
            const dg = Math.floor(78 + r * 24);
            const db = Math.floor(48 + r * 18);
            ctx.fillStyle = `rgb(${dr},${dg},${db})`;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
    },
    16,
    true,
    aniso,
  );

  const dirt = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = hash2D(x, y, 3);
          const pebble = r > 0.9 ? 18 : r < 0.08 ? -20 : 0;
          ctx.fillStyle = `rgb(${Math.floor(118 + r * 30 + pebble)},${Math.floor(78 + r * 22 + pebble * 0.7)},${Math.floor(46 + r * 16 + pebble * 0.5)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    },
    16,
    true,
    aniso,
  );

  const tilledDry = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        const furrow = y % 4 === 1 || y % 4 === 2 ? 18 : -20;
        for (let x = 0; x < s; x++) {
          const r = (hash2D(x, y, 4) - 0.5) * 22;
          const R = Math.max(36, Math.min(200, Math.floor(136 + furrow + r)));
          const G = Math.max(26, Math.min(160, Math.floor(92 + furrow * 0.8 + r * 0.7)));
          const B = Math.max(16, Math.min(120, Math.floor(56 + furrow * 0.5 + r * 0.5)));
          ctx.fillStyle = `rgb(${R},${G},${B})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = 'rgba(30,16,6,0.28)';
      ctx.fillRect(0, 0, s, 1);
      ctx.fillRect(0, s - 1, s, 1);
    },
    16,
    true,
    aniso,
  );

  const tilledWet = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        const furrow = y % 4 === 1 || y % 4 === 2 ? 12 : -16;
        for (let x = 0; x < s; x++) {
          const r = (hash2D(x, y, 5) - 0.5) * 16;
          const R = Math.max(18, Math.floor(68 + furrow + r));
          const G = Math.max(12, Math.floor(42 + furrow * 0.8 + r * 0.7));
          const B = Math.max(8, Math.floor(24 + furrow * 0.5 + r * 0.5));
          ctx.fillStyle = `rgb(${R},${G},${B})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = 'rgba(15,8,2,0.34)';
      ctx.fillRect(0, 0, s, 1);
      ctx.fillRect(0, s - 1, s, 1);
    },
    16,
    true,
    aniso,
  );

  const stonePath = makePixelTexture(
    (ctx, s) => {
      ctx.fillStyle = '#8b8274';
      ctx.fillRect(0, 0, s, s);
      const stones = [
        [1, 1, 6, 6],
        [8, 1, 7, 5],
        [1, 8, 5, 7],
        [7, 7, 8, 8],
      ];
      stones.forEach(([sx, sy, sw, sh], i) => {
        const shade = 158 + i * 9;
        ctx.fillStyle = `rgb(${shade},${shade - 5},${shade - 12})`;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = 'rgba(255,250,235,0.22)';
        ctx.fillRect(sx, sy, sw, 1);
        ctx.fillStyle = 'rgba(40,32,20,0.18)';
        ctx.fillRect(sx, sy + sh - 1, sw, 1);
      });
    },
    16,
    true,
    aniso,
  );

  const woodPlanks = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        const seam = y % 4 === 0;
        for (let x = 0; x < s; x++) {
          const r = hash2D(x, y, 6) * 20;
          if (seam) {
            ctx.fillStyle = `rgb(${78 + r * 0.5},${50 + r * 0.4},${26 + r * 0.3})`;
          } else {
            ctx.fillStyle = `rgb(${156 + r},${110 + r * 0.8},${62 + r * 0.6})`;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
    },
    16,
    true,
    aniso,
  );

  const oakBark = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const streak = x % 3 === 0 ? -18 : x % 4 === 2 ? 10 : 0;
          const knot = x >= 6 && x <= 7 && y >= 9 && y <= 10 ? -24 : 0;
          const r = hash2D(x, y, 7) * 20;
          ctx.fillStyle = `rgb(${Math.max(30, Math.floor(98 + streak + knot + r))},${Math.max(20, Math.floor(66 + (streak + knot) * 0.7 + r * 0.7))},${Math.max(12, Math.floor(40 + (streak + knot) * 0.5 + r * 0.5))})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    },
    16,
    true,
    aniso,
  );

  const barnRoof = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        const row = y % 4 === 3;
        for (let x = 0; x < s; x++) {
          const r = hash2D(x, y, 8) * 18;
          if (row) {
            ctx.fillStyle = `rgb(${108 + r * 0.5},${32},${26})`;
          } else {
            ctx.fillStyle = `rgb(${178 + r},${58 + r * 0.4},${42 + r * 0.3})`;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
    },
    16,
    true,
    aniso,
  );

  const water = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const wave = Math.sin((x + y * 0.5) * 0.9) * 14;
          const r = hash2D(x, y, 11) * 10;
          ctx.fillStyle = `rgb(${Math.floor(42 + r)},${Math.floor(146 + wave + r)},${Math.floor(216 + wave * 0.6 + r)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(2, 4, 4, 1);
      ctx.fillRect(9, 10, 4, 1);
    },
    16,
    true,
    aniso,
  );

  // Authentic Minecraft-style pixel leaf cluster textures (zero plastic sheen!)
  const leavesOak = makeLeafTexture(
    ['#214d1c', '#316b25', '#468a30', '#63ab3e', '#84c953'],
    31,
    aniso,
  );
  const leavesPine = makeLeafTexture(
    ['#153322', '#1f4d32', '#2c6642', '#3f8054', '#5c9c6b'],
    47,
    aniso,
  );
  const leavesCherry = makeLeafTexture(
    ['#b55d78', '#d47c96', '#eb9cb3', '#f7bdd0', '#ffe3ec'],
    63,
    aniso,
  );
  const leavesMoon = makeLeafTexture(
    ['#3d6c99', '#5a8ec2', '#7db6e8', '#a8d8ff', '#dcf2ff'],
    89,
    aniso,
  );

  // Organic cratered silver-gray lunar regolith texture
  const lunarGround = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = hash2D(x, y, 71);
          const clump = hash2D(Math.floor(x / 3), Math.floor(y / 3), 83);
          const macro = hash2D(Math.floor(x / 8), Math.floor(y / 8), 97);
          const n = r * 0.38 + clump * 0.36 + macro * 0.26;
          const v = Math.floor(118 + n * 42);
          ctx.fillStyle = `rgb(${v},${v + 3},${v + 12})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Varied subtle craters (soft bowl shadow + crisp top-left sunlit rim)
      const craters: Array<[number, number, number]> = [
        [8, 8, 5],
        [24, 15, 3],
        [15, 25, 4],
      ];
      for (const [cx, cy, rad] of craters) {
        for (let y = cy - rad - 1; y <= cy + rad + 1; y++) {
          for (let x = cx - rad - 1; x <= cx + rad + 1; x++) {
            const dx = x - cx;
            const dy = y - cy;
            const d = Math.hypot(dx, dy);
            const wx = (x + s) % s;
            const wy = (y + s) % s;
            if (d <= rad - 0.8) {
              ctx.fillStyle = 'rgba(58,64,80,0.28)';
              ctx.fillRect(wx, wy, 1, 1);
            } else if (d <= rad + 0.5) {
              ctx.fillStyle = dx + dy < 0 ? 'rgba(205,214,232,0.34)' : 'rgba(66,72,88,0.24)';
              ctx.fillRect(wx, wy, 1, 1);
            }
          }
        }
      }
    },
    32,
    true,
    aniso,
  );

  // Vibrant stylized Earth texture for the giant planet rising over the lunar horizon
  const earthMap = makePixelTexture(
    (ctx, s) => {
      const h = s / 2;
      // Deep ocean base gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#eef6ff');
      grad.addColorStop(0.14, '#1f64ba');
      grad.addColorStop(0.5, '#2b82d9');
      grad.addColorStop(0.86, '#1c58a8');
      grad.addColorStop(1, '#eaf4ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, h);

      // Continents (blocky stylized landmasses for cohesive voxel feel)
      const blobs: Array<[number, number, number, number, string]> = [
        [22, 16, 18, 12, '#3d9e60'],
        [28, 22, 12, 8, '#5ab85c'],
        [30, 32, 10, 14, '#439c58'],
        [62, 14, 24, 13, '#3b9659'],
        [72, 19, 14, 8, '#c2b06b'],
        [66, 29, 15, 16, '#4ca85a'],
        [68, 27, 9, 6, '#c9b46e'],
        [96, 16, 20, 12, '#47a35e'],
        [102, 36, 12, 8, '#b89658'],
      ];
      for (const [bx, by, bw, bh, col] of blobs) {
        ctx.fillStyle = col;
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillRect(bx - 3, by + 2, bw + 6, Math.max(3, bh - 4));
      }

      // Polar ice caps
      ctx.fillStyle = '#f0f7ff';
      ctx.fillRect(0, 0, s, 6);
      ctx.fillRect(0, h - 5, s, 5);

      // Soft swirling cloud wisps
      ctx.fillStyle = 'rgba(245, 250, 255, 0.76)';
      const clouds: Array<[number, number, number, number]> = [
        [10, 12, 22, 3],
        [40, 22, 26, 3],
        [14, 38, 24, 3],
        [78, 14, 28, 3],
        [56, 40, 26, 3],
        [94, 28, 22, 3],
        [6, 26, 16, 2],
      ];
      for (const [cx, cy, cw, ch] of clouds) {
        ctx.fillRect(cx, cy, cw, ch);
        ctx.fillRect(cx + 4, cy - 2, Math.max(8, cw - 8), 2);
      }
    },
    128,
    true,
    aniso,
  );
  // Resize earth canvas to crisp 2:1 aspect? Make a clean 128x64 canvas instead:
  const earthCanvas = document.createElement('canvas');
  earthCanvas.width = 128;
  earthCanvas.height = 64;
  const ectx = earthCanvas.getContext('2d')!;
  ectx.drawImage(earthMap.image as HTMLCanvasElement, 0, 0, 128, 64, 0, 0, 128, 64);
  earthMap.dispose();
  const earthTex = new THREE.CanvasTexture(earthCanvas);
  earthTex.magFilter = THREE.LinearFilter;
  earthTex.minFilter = THREE.LinearMipmapLinearFilter;
  earthTex.wrapS = THREE.RepeatWrapping;
  earthTex.wrapT = THREE.ClampToEdgeWrapping;
  earthTex.colorSpace = THREE.SRGBColorSpace;
  earthTex.needsUpdate = true;

  const sunGlow = makePixelTexture(
    (ctx, s) => {
      const grad = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      grad.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
      grad.addColorStop(0.22, 'rgba(255, 224, 130, 0.65)');
      grad.addColorStop(0.55, 'rgba(255, 200, 95, 0.18)');
      grad.addColorStop(1, 'rgba(255, 195, 80, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    },
    128,
    true,
    aniso,
  );
  sunGlow.magFilter = THREE.LinearFilter;
  sunGlow.minFilter = THREE.LinearFilter;
  sunGlow.wrapS = THREE.ClampToEdgeWrapping;
  sunGlow.wrapT = THREE.ClampToEdgeWrapping;

  const soilBump = makePixelTexture(
    (ctx, s) => {
      for (let y = 0; y < s; y++) {
        const furrow = y % 4 === 1 || y % 4 === 2 ? 210 : 70;
        for (let x = 0; x < s; x++) {
          const v = Math.floor(Math.max(0, Math.min(255, furrow + (hash2D(x, y, 12) - 0.5) * 42)));
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    },
    16,
    false,
    aniso,
  );

  const contactShadow = makePixelTexture(
    (ctx, s) => {
      const grad = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      grad.addColorStop(0, 'rgba(14, 12, 8, 0.56)');
      grad.addColorStop(0.62, 'rgba(14, 12, 8, 0.24)');
      grad.addColorStop(1, 'rgba(14, 12, 8, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    },
    64,
    true,
    aniso,
  );
  contactShadow.magFilter = THREE.LinearFilter;
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  return {
    grassTop,
    grassSide,
    dirt,
    tilledDry,
    tilledWet,
    stonePath,
    woodPlanks,
    oakBark,
    barnRoof,
    water,
    leavesOak,
    leavesPine,
    leavesCherry,
    leavesMoon,
    lunarGround,
    earthMap: earthTex,
    sunGlow,
    contactShadow,
    soilBump,
    dispose: () => {
      grassTop.dispose();
      grassSide.dispose();
      dirt.dispose();
      tilledDry.dispose();
      tilledWet.dispose();
      stonePath.dispose();
      woodPlanks.dispose();
      oakBark.dispose();
      barnRoof.dispose();
      water.dispose();
      leavesOak.dispose();
      leavesPine.dispose();
      leavesCherry.dispose();
      leavesMoon.dispose();
      lunarGround.dispose();
      earthTex.dispose();
      sunGlow.dispose();
      contactShadow.dispose();
      soilBump.dispose();
    },
  };
}
