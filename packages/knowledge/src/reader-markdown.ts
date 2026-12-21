import {
  renderBookMarkdown as renderMarkdown, matchesReaderPassage as matchesPassage,
  type ReaderOptions, type PassageAnchor as TextAnchor,
} from '@fractalsynapse/treeseed/reader';

export type PassageAnchor = TextAnchor & {
  sourceType: 'document' | 'argument';
  sourceId: string;
  versionId: string;
};

export function cooperativeReaderOptions(text: string): ReaderOptions {
  if (!/^#{1,6}\s+Article [IVXLCDM]+[.·\s]/im.test(text)) return {};
  return {
    paragraphHeading(paragraph) {
      return /^\s*\*\*(\d+(?:\.\d+)+\s+[^\n]+?)\*\*/.exec(paragraph)?.[1].replace(/\.$/, '');
    },
  };
}

export function renderBookMarkdown(text: string, idPrefix = '', options: ReaderOptions = {}) {
  return renderMarkdown(text, idPrefix, { ...cooperativeReaderOptions(text), ...options });
}

export function matchesReaderPassage(text: string, anchor: TextAnchor) {
  return matchesPassage(text, anchor, cooperativeReaderOptions(text));
}
