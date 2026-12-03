import type { SinkCategory } from './spec';

/** The CWE each built-in sink category of the data-flow analysis detects. */
export const SINK_CWE: Readonly<Record<SinkCategory, string>> = Object.freeze({
  'Command Injection': 'CWE-78',
  'SQL Injection': 'CWE-89',
  'NoSQL Injection': 'CWE-943',
  'Code Injection': 'CWE-94',
  'Path Traversal': 'CWE-22',
  SSRF: 'CWE-918',
  XSS: 'CWE-79',
});

/** The CWE of a sink category, or undefined for a category the flow analysis does not define. */
export const sinkCwe = (category: string): string | undefined => (SINK_CWE as Readonly<Record<string, string>>)[category];
