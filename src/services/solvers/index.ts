/**
 * Offline maths, physics and chemistry solver. Tries each subject's solver
 * and formats the worked answer for the chat.
 */
import type { SolverResult } from './types';
import { solveMaths } from './maths';
import { solvePhysics } from './physics';
import { solveChemistry } from './chemistry';

export type { SolverResult };

export function solveScience(input: string): SolverResult | null {
  const text = input.trim();
  if (text.length < 3 || text.length > 1500) return null;
  const lower = text.toLowerCase();
  // Route by obvious subject words first so e.g. "mass of 2 mol of NaCl" goes to chemistry.
  const chemFirst = /\b(mol|moles?|molar|balance|equation|ph\b|element|atomic|electron configuration|compound|formula|stoichiometr|empirical|concentration|valence|isotope|proton|neutron)\b|->|→/.test(lower) ||
    /\b[A-Z][a-z]?\d*(?:[A-Z(][a-z]?\d*)+\b/.test(text);
  const order = chemFirst ? [solveChemistry, solvePhysics, solveMaths] : [solveMaths, solvePhysics, solveChemistry];
  for (const solve of order) {
    const r = solve(text);
    if (r) return r;
  }
  return null;
}

export function formatSolution(r: SolverResult): string {
  const steps = r.steps.length ? `\n\nWorking:\n${r.steps.join('\n')}` : '';
  return `${r.title}${steps}\n\nAnswer: ${r.answer}`;
}
