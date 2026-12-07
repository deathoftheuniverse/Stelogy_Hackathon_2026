import { hostname, networkInterfaces } from 'node:os';

const localAddresses = Object.values(networkInterfaces()).flat()
  .filter(address => address && !address.internal && address.family === 'IPv4')
  .map(address => address.address);

export default {
  allowedDevOrigins: [hostname().toLowerCase(), ...localAddresses],
  serverExternalPackages: ['mammoth', 'nodemailer'],
  experimental: { serverActions: { bodySizeLimit: '12mb' } },
};
