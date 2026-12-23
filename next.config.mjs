import { networkInterfaces } from "node:os";

// En desarrollo, permite abrir la app desde un celular con la IP de este equipo
const localIps = Object.values(networkInterfaces())
  .flat()
  .filter((net) => net.family === "IPv4" && !net.internal)
  .map((net) => net.address);

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: localIps,
};

export default nextConfig;
