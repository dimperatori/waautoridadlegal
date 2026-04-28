import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow ngrok domain for HMR (Fast Refresh) in development
  // This is required in Next.js 15+ to prevent cross-origin blocks
  allowedDevOrigins: ['handling-freebee-mug.ngrok-free.dev'],

  // Turbopack configuration to silence the custom webpack warning
  turbopack: {
    // Custom Turbopack options can go here
  },

  // Fallback webpack config for stability when running without --turbo
  webpack: (config, { dev, isServer }) => {
    if (dev && !isServer) {
      config.watchOptions = {
        poll: 1000,
        aggregateTimeout: 300,
      };
    }
    return config;
  },
  
  // Optional: If you use next/image with ngrok, you might need this
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
