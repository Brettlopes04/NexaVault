import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https://*.googleusercontent.com https://*.backblazeb2.com https://*.r2.cloudflarestorage.com https://*.amazonaws.com",
              "media-src 'self' blob: data: https://*.backblazeb2.com https://*.r2.cloudflarestorage.com https://*.amazonaws.com",
              "connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com https://*.backblazeb2.com https://*.r2.cloudflarestorage.com https://*.amazonaws.com",
              "frame-src 'self' blob: data: https://*.backblazeb2.com https://*.r2.cloudflarestorage.com https://*.amazonaws.com",
              "frame-ancestors 'self'",
              "base-uri 'self'",
              "form-action 'self' https://accounts.google.com",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
