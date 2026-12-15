/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone', // Required for Docker deployment
  images: {
    domains: [
      'localhost',
      'd1pei2hufbgxoj.cloudfront.net',
      'media.bhramankaro.com',
      process.env.NEXT_PUBLIC_CDN_DOMAIN ?? '',
    ].filter(Boolean),
  },
  experimental: {
    missingSuspenseWithCSRBailout: false,
    // The live box is short on memory: NEXT_BUILD_CPUS=1 builds with one worker.
    ...(process.env.NEXT_BUILD_CPUS ? { cpus: Number(process.env.NEXT_BUILD_CPUS) } : {}),
    serverActions: {
      allowedOrigins: ['localhost:3000'],
    },
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'}/api/:path*`,
      },
    ];
  },
  async redirects() {
    // Flights are switched off for now (no live supplier yet). Set
    // NEXT_PUBLIC_FLIGHTS_ENABLED=true at build time to bring the pages back.
    const flightsOff = process.env.NEXT_PUBLIC_FLIGHTS_ENABLED !== 'true'
      ? [
          { source: '/flights',                  destination: '/', permanent: false },
          { source: '/flights/:path*',           destination: '/', permanent: false },
          { source: '/dashboard/flights',        destination: '/dashboard', permanent: false },
          { source: '/dashboard/flights/:path*', destination: '/dashboard', permanent: false },
        ]
      : [];
    return [
      ...flightsOff,
      // Old celebrations marketplace landing → new events landing under /services
      { source: '/cooks/services',         destination: '/services/events', permanent: true },
      // Bespoke + dynamic-template pages moved 1:1 from /cooks/services/* to /services/*
      { source: '/cooks/services/:path*',  destination: '/services/:path*', permanent: true },
    ];
  },
};

export default nextConfig;
