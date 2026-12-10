import { createHash } from 'node:crypto';
import sharp from 'sharp';

const decode = (path: string) => sharp(path).flatten({ background: '#ffffff' }).toColourspace('srgb')
  .removeAlpha().raw().toBuffer({ resolveWithObject: true });

export async function compareImages(reference: string, capture: string, difference: string) {
  const [expected, actual] = await Promise.all([decode(reference), decode(capture)]);
  const width = Math.max(expected.info.width, actual.info.width);
  const height = Math.max(expected.info.height, actual.info.height);
  const sameSize = expected.info.width === actual.info.width && expected.info.height === actual.info.height;
  const marked = Buffer.alloc(width * height * 3);
  let changed = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inExpected = x < expected.info.width && y < expected.info.height;
      const inActual = x < actual.info.width && y < actual.info.height;
      const before = (y * expected.info.width + x) * 3;
      const after = (y * actual.info.width + x) * 3;
      const offset = (y * width + x) * 3;
      const identical = inExpected && inActual && expected.data[before] === actual.data[after]
        && expected.data[before + 1] === actual.data[after + 1] && expected.data[before + 2] === actual.data[after + 2];
      if (identical) {
        const background = Math.round((actual.data[after] + actual.data[after + 1] + actual.data[after + 2]) / 3);
        marked.fill(Math.round((background + 255) / 2), offset, offset + 3);
      } else {
        marked[offset] = 216;
        marked[offset + 1] = 25;
        marked[offset + 2] = 102;
        changed++;
      }
    }
  }

  if (changed) await sharp(marked, { raw: { width, height, channels: 3 } }).png().toFile(difference);
  const captureDigest = createHash('sha256').update(`${actual.info.width}x${actual.info.height}:`).update(actual.data).digest('hex');
  return { matches: sameSize && changed === 0, changed, reference: expected.info, capture: actual.info, captureDigest };
}
