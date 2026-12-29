import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  output: 'standalone',
  reactStrictMode: true,
  webpack(config) {
    // Avoid stale filesystem entries when renaming MDX modules on Windows.
    if (process.platform === 'win32') config.cache = { type: 'memory' };
    return config;
  },
  async redirects() {
    return [
      {
        source: '/',
        destination: '/docs',
        permanent: false,
      },
      {
        source: '/read',
        destination: '/docs',
        permanent: false,
      },
      {
        source: '/read/:path*',
        destination: '/docs/:path*',
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/docs/:path*.md',
        destination: '/docs-original/:path*',
      },
      {
        source: '/docs/:path*.txt',
        destination: '/llms.mdx/docs/:path*.txt',
      },
    ];
  },
};

export default withMDX(config);
