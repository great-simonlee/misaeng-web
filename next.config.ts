import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // 다른 빌드 폴더 (검증 빌드가 실행 중인 개발 서버의 .next를 건드리지 않게)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  /*
   * Image optimization (owner 2026-12-23, egress guard): listing photos / posters on Supabase Storage are always drawn
   * `unoptimized` (shouldUnoptimizeHousingImage) — straight from Supabase, no Vercel transformation per photo × width.
   * So the Supabase host is deliberately NOT in remotePatterns: /_next/image?url=<any public storage object>&w=… would
   * otherwise let anyone (bots) mint billed transformations of every file in the bucket. Only our own /public images
   * and the few Unsplash mock photos go through the optimizer.
   */
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
    ],
  },
}

export default nextConfig
