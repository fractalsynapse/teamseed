import { knowledgeXml as encode, xmlHeader as header } from '@fractalsynapse/treeseed/xml/format';
export * from '@fractalsynapse/treeseed/xml/format';

export const xmlVersion = 1;
export const xmlNamespace = 'urn:teamseed:knowledge:1';
export const format = { namespace: xmlNamespace, version: xmlVersion };
export const xmlHeader = header.bind(null, format);
export const knowledgeXml = encode.bind(null, format);
