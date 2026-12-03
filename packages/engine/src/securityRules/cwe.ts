import { SINK_CWE, sinkCwe } from '../analyzer/flow/cwe';
import type { SecurityPack, SecurityRule } from './ruleset';

export { SINK_CWE };

/**
 * CWE identifiers for rules, so an advisory's CWE (e.g. CWE-89) selects the rules that check for it.
 * A rule's CWEs are the ones it declares (`cwe`) plus the ones its detector implies: each built-in
 * sink category and the BOLA analysis map to one fixed CWE. Callee-pattern sinks imply none.
 */

/** Authorization through a user-controlled key: what the object access (BOLA) analysis looks for. */
export const ACCESS_CWE = 'CWE-639';

/** `CWE-89`, `cwe-89`, `89` and the number 89 all become `CWE-89`; anything else is undefined. */
export function normalizeCwe(value: unknown): string | undefined {
  if (typeof value === 'number') return Number.isInteger(value) && value > 0 && value < 1_000_000 ? `CWE-${value}` : undefined;
  if (typeof value !== 'string') return undefined;
  const match = /^(?:CWE-)?([1-9]\d{0,5})$/i.exec(value.trim());
  return match ? `CWE-${match[1]}` : undefined;
}

const byNumber = (a: string, b: string) => Number(a.slice(4)) - Number(b.slice(4));

/** The CWEs a detector definition (`detect`) checks for, from its built-in sinks or its type. */
export function detectorCwes(detect: unknown): string[] {
  if (!detect || typeof detect !== 'object' || Array.isArray(detect)) return [];
  const definition = detect as { type?: unknown; sinks?: unknown };
  if (definition.type === 'object_access') return [ACCESS_CWE];
  if (definition.type !== 'taint' || !Array.isArray(definition.sinks)) return [];
  const found = new Set<string>();
  for (const sink of definition.sinks) {
    const builtin = (sink as { builtin?: unknown } | null)?.builtin;
    const cwe = typeof builtin === 'string' ? sinkCwe(builtin) : undefined;
    if (cwe) found.add(cwe);
  }
  return [...found].sort(byNumber);
}

/** Declared and detector-implied CWEs of a rule, sorted by number. */
export function ruleCwes(rule: SecurityRule): string[] {
  return [...new Set([...(rule.cwe ?? []), ...detectorCwes(rule.detect)])].sort(byNumber);
}

/** Parse a list such as `CWE-89, 78` for `--cwe`; throws on an entry that is not a CWE identifier. */
export function parseCweList(values: string[]): string[] {
  return [...new Set(values.map((value) => normalizeCwe(value) ?? (() => { throw new Error(`Not a CWE identifier: ${value}`); })()))].sort(byNumber);
}

/**
 * The packs with only the rules that check for one of `cwes`; packs left without rules are dropped.
 * Rules with no CWE (declared or implied) are never selected.
 */
export function selectRulesByCwe(packs: SecurityPack[], cwes: readonly string[]): SecurityPack[] {
  const wanted = new Set(cwes);
  return packs
    .map((pack) => ({ ...pack, rules: pack.rules.filter((rule) => ruleCwes(rule).some((cwe) => wanted.has(cwe))) }))
    .filter((pack) => pack.rules.length > 0);
}
