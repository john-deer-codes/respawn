/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
        os: false,
        path: false,
        stream: false,
        http: false,
        https: false,
        zlib: false,
      };
    }

    // Handle ESM packages from Solana ecosystem
    config.externals = config.externals || [];
    if (isServer) {
      config.externals.push({
        bufferutil: "bufferutil",
        "utf-8-validate": "utf-8-validate",
      });
    }

    return config;
  },
  experimental: {
    serverComponentsExternalPackages: [
      "@coral-xyz/anchor",
      "@solana/web3.js",
      "@magicblock-labs/bolt-sdk",
    ],
  },
};

export default nextConfig;
