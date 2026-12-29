/**
 * researchProvider.js
 *
 * Provider selector for the Researcher agent — strictly real scholarly
 * literature retrieval (OpenAlex with Crossref failover).
 *
 * Demo/synthetic data has been removed from the product. There is no fallback
 * to demo content: if real retrieval fails the provider reports an honest
 * error and the workflow fails the session cleanly.
 *
 * Interface:
 *   search({ topic, existingSources, pass }) →
 *     Promise<{ sources, claims, mode: 'real', databases, error? }>
 *   getResearchMode() → 'real'
 */

import { search as realSearch } from './realResearchProvider.js';

/**
 * Science Bots always runs in real research mode.
 * @returns {'real'}
 */
export function getResearchMode() {
  return 'real';
}

/**
 * Demo fallback has been removed; retained as an always-false helper so any
 * external caller checking it receives the correct answer.
 * @returns {false}
 */
export function shouldFallbackToDemo() {
  return false;
}

console.log('[ResearchProvider] Initialized. Mode: real (OpenAlex + Crossref failover, no demo fallback)');

/**
 * Perform a real scholarly literature search.
 *
 * @param {object}   opts
 * @param {string}   opts.topic           - Research topic
 * @param {object[]} opts.existingSources - Already-collected sources (for dedup)
 * @param {string}   opts.pass            - 'initial' | 'supplementary'
 * @returns {Promise<{ sources: object[], claims: object[], mode: 'real', databases: string[], error?: string }>}
 */
export async function search(opts = {}) {
  try {
    const result = await realSearch(opts);
    return {
      ...result,
      usedFallback: false,
      mode: 'real',
      databases: result.databases || ['OpenAlex'],
    };
  } catch (err) {
    console.warn(`[ResearchProvider] Real literature search failed: ${err.message}`);
    return {
      sources: [],
      claims: [],
      usedFallback: false,
      mode: 'real',
      databases: [],
      error: err.message,
    };
  }
}
