import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { unavailableRecord } from '../../runtime/src/problem.ts';

const approvedPdf = new URL('../../../docs/mockups/cooperative/membership/investors/mini-prospectus.pdf', import.meta.url);

export async function downloadProspectus() {
  const file = await stat(approvedPdf).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw unavailableRecord();
    throw error;
  });
  if (!file.isFile()) throw unavailableRecord();
  return new Response(Readable.toWeb(createReadStream(approvedPdf)) as ReadableStream<Uint8Array>, { headers: {
    'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="fractal-synapse-mini-prospectus.pdf"',
    'Content-Length': String(file.size),
  } });
}
