import { hostname, networkInterfaces } from 'node:os';

const localAddresses = Object.values(networkInterfaces())
  .flat()
  .filter(address => address && !address.internal && address.family === 'IPv4')
  .map(address => address.address);

export default {
  // *.trycloudflare.com : tunnel public temporaire (scripts/tunnel.ps1).
  allowedDevOrigins: [hostname().toLowerCase(), ...localAddresses, '*.trycloudflare.com'],
  serverExternalPackages: ['mammoth', 'nodemailer'],
  experimental: { serverActions: { bodySizeLimit: '12mb' } },
};
