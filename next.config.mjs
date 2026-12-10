import { createRequire } from "node:module"
import path from "node:path"
const require = createRequire(import.meta.url)

let userConfig = undefined
try {
  userConfig = await import('./v0-user-next.config')
} catch (e) {
  // ignore error
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  transpilePackages: ["@browsermt/bergamot-translator", "franc-min", "trigram-utils"],
  // Do NOT set `allowedDevOrigins` unless you list every dev hostname you use.
  // When set, Next switches from "warn" to **block** for unknown origins and breaks /_next/* loads.
  // For tunnel hosts, either omit this key (warn-only) or add e.g. '*.trycloudflare.com' patterns.
  typescript: {
    ignoreBuildErrors: false,
  },
  async redirects() {
    return []
  },
  async rewrites() {
    return [
      {
        source: '/_next/static/chunks/bergamot-translator-worker.js',
        destination: '/bergamot/bergamot-translator-worker.js',
      },
      {
        source: '/_next/static/chunks/bergamot-translator-worker.wasm',
        destination: '/bergamot/bergamot-translator-worker.wasm',
      },
      {
        source: '/_next/static/chunks/translator-worker.js',
        destination: '/bergamot/translator-worker.js',
      },
    ]
  },
  async headers() {
    return [
      {
        // Apply permissive CSP to the webview proxy route so it can serve any site's HTML
        source: '/api/webview/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'ALLOWALL' },
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' },
        ],
      },
      {
        // Allow all pages to embed iframes from any source
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-src * blob: data:; child-src * blob: data:;",
          },
        ],
      },
    ]
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'github.com',
      },
    ],
  },
  // Externalize @react-pdf packages so they share node_modules React (fixes Minified React #31 in production).
  serverExternalPackages: [
    '@react-pdf/renderer',
    '@react-pdf/primitives',
    '@react-pdf/layout',
    '@react-pdf/pdfkit',
    '@react-pdf/svg',
    '@react-pdf/textkit',
    'yoga-layout',
    'pdfkit',
    'pdf-parse',
    'pdfjs-dist',
    'selenium-webdriver',
    'playwright',
    'playwright-core'
  ],
  experimental: {},
  turbopack: {},
  webpack: (config, { isServer }) => {
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      canvas: false,
      "node:crypto": isServer ? "crypto" : false,
      "node:fs": isServer ? "fs" : false,
      "node:fs/promises": isServer ? "fs/promises" : false,
      "node:path": isServer ? "path" : false,
      "node:child_process": isServer ? "child_process" : false,
      "node:stream": isServer ? "stream" : false,
      "node:util": isServer ? "util" : false,
      "node:buffer": isServer ? "buffer" : false,
      "node:url": isServer ? "url" : false,
      "node:module": isServer ? "module" : false,
      "node:os": isServer ? "os" : false,
      "node:net": isServer ? "net" : false,
      "node:http": isServer ? "http" : false,
      "node:https": isServer ? "https" : false,
      "node:zlib": isServer ? "zlib" : false,
      "node:vm": isServer ? "vm" : false,
      "node:worker_threads": isServer ? "worker_threads" : false,
    }
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        crypto: false,
        fs: false,
        path: false,
        child_process: false,
        stream: false,
        buffer: false,
      }
      config.experiments = {
        ...(config.experiments || {}),
        asyncWebAssembly: true,
      }
    }

    return config
  },
}

mergeConfig(nextConfig, userConfig)

function mergeConfig(nextConfig, userConfig) {
  if (!userConfig) {
    return
  }

  for (const key in userConfig) {
    if (
      typeof nextConfig[key] === 'object' &&
      !Array.isArray(nextConfig[key])
    ) {
      nextConfig[key] = {
        ...nextConfig[key],
        ...userConfig[key],
      }
    } else {
      nextConfig[key] = userConfig[key]
    }
  }
}

export default nextConfig