import { KnowledgeFileError, readKnowledgeFile as read, type KnowledgeFile } from '@fractalsynapse/treeseed/xml/read';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import { format } from './format.ts';

export type { Part } from '@fractalsynapse/treeseed/xml/read';
export type TemplateFile = Omit<KnowledgeFile, 'profile' | 'blobs'> & { profile: 'template' };
export type HistoricalFile = Omit<KnowledgeFile, 'profile'> & { profile: 'historical_knowledge' };
const invalid = () => new OperationProblem(422, 'invalid_input', 'Choose a valid Teamseed knowledge XML file.');

export async function readKnowledgeFile(stream: ReadableStream<Uint8Array>): Promise<TemplateFile | HistoricalFile> {
  try {
    const { profile, blobs, ...file } = await read(stream, format, ['template', 'historical_knowledge'], {
      invalid: 'Choose a valid Teamseed knowledge XML file.',
      profile: 'Current edition XML is for reading. Choose a template or Historical knowledge backup.',
    });
    return profile === 'historical_knowledge' ? { profile, ...file, blobs } : { profile: 'template', ...file };
  } catch (error) {
    if (error instanceof KnowledgeFileError) throw new OperationProblem(error.status, 'invalid_input', error.message);
    throw error;
  }
}

export async function readTemplateFile(stream: ReadableStream<Uint8Array>): Promise<TemplateFile> {
  const file = await readKnowledgeFile(stream);
  if (file.profile !== 'template') throw invalid();
  return file;
}
