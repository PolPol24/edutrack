/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { cpus: 1 },
  async rewrites() {
    return [{
      source: "/api/session",
      destination: "http://127.0.0.1:8085/session.php",
    }];
  },
};

module.exports = nextConfig;
