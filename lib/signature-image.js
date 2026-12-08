import sharp from 'sharp';

export async function validSignature(value) {
  if (
    typeof value !== 'string' ||
    value.length > 512000 ||
    !value.startsWith('data:image/png;base64,iVBORw0KGgo')
  )
    return false;
  try {
    const input = Buffer.from(value.slice(22), 'base64');
    const pixels = await sharp(input, { limitInputPixels: 1000000, failOn: 'warning' })
      .flatten({ background: 'white' })
      .greyscale()
      .raw()
      .toBuffer();
    return pixels.some(p => p < 224);
  } catch {
    return false;
  }
}
