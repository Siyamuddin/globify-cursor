import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

// 상위 디렉터리에 다른 lockfile이 있으면 Next가 워크스페이스 루트를 잘못 잡을 수 있음 → Turbopack/ Tailwind이
// 존재하지 않는 경로(예: 예전에 있던 route.ts)를 읽으려다 ENOENT가 난다. 이 프로젝트 폴더를 명시한다.
const turbopackRoot =
  typeof __dirname !== "undefined"
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  turbopack: {
    root: turbopackRoot,
  },
  async headers() {
    return [
      // 음성 설문·스튜디오: Chrome이 기본 차단하는 프로필에서도 동일 출처 마이크 사용 허용
      {
        source: "/:path*",
        headers: [
          {
            key: "Permissions-Policy",
            value: "microphone=(self), camera=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
