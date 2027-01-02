import type { NextConfig } from "next";

const laravelBackend = (process.env.LARAVEL_BACKEND_URL || "http://localhost/ecommerceNext").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "http", hostname: "localhost" },
      { protocol: "http", hostname: "127.0.0.1" },
      { protocol: "https", hostname: "**" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${laravelBackend}/api/v1/:path*`,
      },
      {
        source: "/sanctum/:path*",
        destination: `${laravelBackend}/sanctum/:path*`,
      },
      {
        source: "/invoice/:path*",
        destination: `${laravelBackend}/invoice/:path*`,
      },
      {
        source: "/social-login/:path*",
        destination: `${laravelBackend}/social-login/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      { source: "/blog", destination: "/blogs", permanent: true },
      { source: "/blog/:slug", destination: "/blogs/:slug", permanent: true },
      { source: "/dashboard", destination: "/customer/dashboard", permanent: false },
      { source: "/my-rfqs", destination: "/customer/rfqs", permanent: false },
      { source: "/purchase_history", destination: "/customer/orders", permanent: false },
      { source: "/wishlists", destination: "/customer/wishlist", permanent: false },
      { source: "/profile", destination: "/customer/profile", permanent: false },
      { source: "/users/login", destination: "/login", permanent: false },
      { source: "/users/registration", destination: "/register", permanent: false },
      { source: "/seller/login", destination: "/login?portal=seller", permanent: false },
      { source: "/admin/login", destination: "/login?portal=admin", permanent: false },
      { source: "/shop", destination: "/search", permanent: false },
    ];
  },
};

export default nextConfig;
