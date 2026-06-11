import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Etch Site Audit",
    short_name: "Etch Audit",
    description:
      "Property audit reports for Etch Outdoor Living project managers",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0c5f78",
    icons: [
      { src: "/icons/etch-audit-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/etch-audit-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
