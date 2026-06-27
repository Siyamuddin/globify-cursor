/* eslint-disable no-console */
/**
 * 로고 전처리 스크립트
 * - public/logos 내 이미지를 읽어들여
 * - 주변 여백(투명/단색) 트림
 * - 높이를 통일(기본 96px, 비율 유지)
 * - public/logos/normalized/*.png 로 출력
 *
 * 실행:
 *   node scripts/normalize-logos.cjs
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const projectRoot = path.resolve(__dirname, '..');
const inputDir = path.join(projectRoot, 'public', 'logos');
const outputDir = path.join(inputDir, 'normalized');

const TARGET_HEIGHT = 96; // 원본 로고 품질 유지용. 프론트에서 더 작게 렌더링.
const TRIM_THRESHOLD = 10; // 0~100 유사도. 높일수록 더 공격적으로 트림.
const PAD = 2; // 너무 딱 잘리는 걸 방지하는 투명 패딩

const ALLOWED_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.tif', '.tiff', '.svg']);

function isImageFile(file) {
  const ext = path.extname(file).toLowerCase();
  return ALLOWED_EXT.has(ext);
}

async function ensureDir(dir) {
  await fs.promises.mkdir(dir, { recursive: true });
}

async function main() {
  if (!fs.existsSync(inputDir)) {
    throw new Error(`Input dir not found: ${inputDir}`);
  }
  await ensureDir(outputDir);

  const files = (await fs.promises.readdir(inputDir))
    .filter((f) => isImageFile(f))
    .filter((f) => !f.startsWith('.'))
    .filter((f) => f !== 'normalized');

  const manifest = [];

  for (const file of files) {
    const inputPath = path.join(inputDir, file);
    const baseName = path.parse(file).name; // 확장자 제거
    const outFile = `${baseName}.png`;
    const outputPath = path.join(outputDir, outFile);

    try {
      // SVG도 sharp가 rasterize 가능하지만, 트림이 케이스에 따라 들쭉날쭉할 수 있음.
      // 현재 로고들은 래스터라서 그대로 처리.
      const base = sharp(inputPath, { failOn: 'none' }).ensureAlpha();
      let img = base;

      // Glow는 "검정 배경 → 투명" 처리를 먼저 하고 나서 트림해야
      // 투명 여백이 제대로 잘려서 좌우 간격이 자연스러워짐.
      if (baseName.toLowerCase() === 'glow') {
        const { data, info } = await base.raw().toBuffer({ resolveWithObject: true });
        // info: { width, height, channels } where channels should be 4 (RGBA)
        for (let i = 0; i < data.length; i += info.channels) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // const a = data[i + 3];
          const m = Math.max(r, g, b);

          // black(0,0,0) ~ near black을 투명 처리
          if (m <= 2) {
            data[i + 3] = 0;
            continue;
          }
          // 아주 어두운 픽셀은 엣지 안티앨리어싱을 위해 알파를 점진적으로
          if (m < 12) {
            data[i + 3] = Math.round(((m - 2) / (12 - 2)) * 255);
          } else {
            data[i + 3] = 255;
          }
        }
        img = sharp(data, { raw: info }).ensureAlpha();
      }

      // 1) 주변 여백 트림(코너 색상 기반)
      img = img.trim({ threshold: TRIM_THRESHOLD });

      // 2) 약간의 투명 패딩
      img = img.extend({
        top: PAD,
        bottom: PAD,
        left: PAD,
        right: PAD,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      });

      // 3) 높이 통일(비율 유지)
      img = img.resize({ height: TARGET_HEIGHT, fit: 'inside', withoutEnlargement: true });

      // 4) 출력(PNG)
      const { width, height } = await img.png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(outputPath);

      manifest.push({
        input: `/logos/${file}`,
        output: `/logos/normalized/${outFile}`,
        width,
        height,
      });

      console.log(`[ok] ${file} -> normalized/${outFile} (${width}x${height})`);
    } catch (e) {
      console.error(`[fail] ${file}:`, e);
    }
  }

  const manifestPath = path.join(outputDir, 'manifest.json');
  await fs.promises.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`[done] wrote ${manifest.length} files + manifest.json`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});


