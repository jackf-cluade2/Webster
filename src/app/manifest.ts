import type { MetadataRoute } from "next";

// Lets people add Webster to their Home Screen: it gets the Webster icon and opens full-screen, with no browser bar.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "Webster",
    short_name: "Webster",
    description: "Your business website, built and kept fresh by AI. Bookings and orders in your pocket.",
    start_url: "/dashboard?source=app",
    scope: "/",
    display: "standalone",
    background_color: "#090D16",
    theme_color: "#090D16",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Bookings", url: "/dashboard/bookings", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Store orders", url: "/dashboard/store", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
