import type { NextConfig } from 'next'

function supabaseImagePattern() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  if (!raw) return []
  try {
    const hostname = new URL(raw).hostname
    return [
      {
        protocol: 'https' as const,
        hostname,
        pathname: '/storage/v1/object/public/**',
      },
    ]
  } catch {
    return []
  }
}

const nextConfig: NextConfig = {
  // 다른 빌드 폴더 (검증 빌드가 실행 중인 개발 서버의 .next를 건드리지 않게)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      ...supabaseImagePattern(),
    ],
  },
}

export default nextConfig
