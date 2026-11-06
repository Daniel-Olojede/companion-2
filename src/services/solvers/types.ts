/** Shared result shape for the offline maths, physics and chemistry solvers. */
export interface SolverResult {
  /** Short label, e.g. "Quadratic equation" or "Balancing a chemical equation". */
  title: string;
  /** Worked steps, in order, as plain text lines (no markdown). */
  steps: string[];
  /** Final answer, plain text, e.g. "x = 2 or x = -3". */
  answer: string;
  /** Optional short sentence to read aloud. */
  spoken?: string;
  subject: 'maths' | 'physics' | 'chemistry';
}
