/**
 * Offline chemistry solver: element facts, electron configurations, molar
 * mass, percent composition, moles, concentration, gas volumes, balancing
 * equations, stoichiometry, pH and empirical formulas. Pure TypeScript.
 */
import type { SolverResult } from './types';

// symbol,name,mass (atomic number = position)
const TABLE =
  'H,Hydrogen,1.008|He,Helium,4.0026|Li,Lithium,6.94|Be,Beryllium,9.0122|B,Boron,10.81|C,Carbon,12.011|N,Nitrogen,14.007|O,Oxygen,15.999|F,Fluorine,18.998|Ne,Neon,20.180|' +
  'Na,Sodium,22.990|Mg,Magnesium,24.305|Al,Aluminium,26.982|Si,Silicon,28.085|P,Phosphorus,30.974|S,Sulfur,32.06|Cl,Chlorine,35.45|Ar,Argon,39.948|K,Potassium,39.098|Ca,Calcium,40.078|' +
  'Sc,Scandium,44.956|Ti,Titanium,47.867|V,Vanadium,50.942|Cr,Chromium,51.996|Mn,Manganese,54.938|Fe,Iron,55.845|Co,Cobalt,58.933|Ni,Nickel,58.693|Cu,Copper,63.546|Zn,Zinc,65.38|' +
  'Ga,Gallium,69.723|Ge,Germanium,72.630|As,Arsenic,74.922|Se,Selenium,78.971|Br,Bromine,79.904|Kr,Krypton,83.798|Rb,Rubidium,85.468|Sr,Strontium,87.62|Y,Yttrium,88.906|Zr,Zirconium,91.224|' +
  'Nb,Niobium,92.906|Mo,Molybdenum,95.95|Tc,Technetium,98|Ru,Ruthenium,101.07|Rh,Rhodium,102.91|Pd,Palladium,106.42|Ag,Silver,107.87|Cd,Cadmium,112.41|In,Indium,114.82|Sn,Tin,118.71|' +
  'Sb,Antimony,121.76|Te,Tellurium,127.60|I,Iodine,126.90|Xe,Xenon,131.29|Cs,Caesium,132.91|Ba,Barium,137.33|La,Lanthanum,138.91|Ce,Cerium,140.12|Pr,Praseodymium,140.91|Nd,Neodymium,144.24|' +
  'Pm,Promethium,145|Sm,Samarium,150.36|Eu,Europium,151.96|Gd,Gadolinium,157.25|Tb,Terbium,158.93|Dy,Dysprosium,162.50|Ho,Holmium,164.93|Er,Erbium,167.26|Tm,Thulium,168.93|Yb,Ytterbium,173.05|' +
  'Lu,Lutetium,174.97|Hf,Hafnium,178.49|Ta,Tantalum,180.95|W,Tungsten,183.84|Re,Rhenium,186.21|Os,Osmium,190.23|Ir,Iridium,192.22|Pt,Platinum,195.08|Au,Gold,196.97|Hg,Mercury,200.59|' +
  'Tl,Thallium,204.38|Pb,Lead,207.2|Bi,Bismuth,208.98|Po,Polonium,209|At,Astatine,210|Rn,Radon,222|Fr,Francium,223|Ra,Radium,226|Ac,Actinium,227|Th,Thorium,232.04|' +
  'Pa,Protactinium,231.04|U,Uranium,238.03|Np,Neptunium,237|Pu,Plutonium,244|Am,Americium,243|Cm,Curium,247|Bk,Berkelium,247|Cf,Californium,251|Es,Einsteinium,252|Fm,Fermium,257|' +
  'Md,Mendelevium,258|No,Nobelium,259|Lr,Lawrencium,266|Rf,Rutherfordium,267|Db,Dubnium,268|Sg,Seaborgium,269|Bh,Bohrium,270|Hs,Hassium,277|Mt,Meitnerium,278|Ds,Darmstadtium,281|' +
  'Rg,Roentgenium,282|Cn,Copernicium,285|Nh,Nihonium,286|Fl,Flerovium,289|Mc,Moscovium,290|Lv,Livermorium,293|Ts,Tennessine,294|Og,Oganesson,294';

export interface Element {
  z: number;
  symbol: string;
  name: string;
  mass: number;
  group: number | null;
  period: number;
  category: string;
}

function groupPeriod(z: number): { group: number | null; period: number } {
  const starts = [1, 3, 11, 19, 37, 55, 87, 119];
  let period = 1;
  while (z >= starts[period]) period++;
  const pos = z - starts[period - 1]; // 0-based within period
  if (period === 1) return { group: z === 1 ? 1 : 18, period };
  if (period <= 3) return { group: pos < 2 ? pos + 1 : pos + 11, period };
  if (period <= 5) return { group: pos + 1, period };
  // periods 6-7: positions 3..16 are lanthanides/actinides (no group)
  if (pos < 2) return { group: pos + 1, period };
  if (pos === 2) return { group: 3, period };
  if (pos <= 16) return { group: null, period };
  return { group: pos - 13, period };
}

function category(z: number, group: number | null): string {
  if ((z >= 57 && z <= 71)) return 'lanthanide';
  if (z >= 89 && z <= 103) return 'actinide';
  if (z === 1) return 'non-metal';
  if (group === 1) return 'alkali metal';
  if (group === 2) return 'alkaline earth metal';
  if (group === 18) return 'noble gas';
  if (group === 17) return 'halogen';
  if (group && group >= 3 && group <= 12) return 'transition metal';
  const metalloids = [5, 14, 32, 33, 51, 52];
  if (metalloids.includes(z)) return 'metalloid';
  const nonmetals = [6, 7, 8, 15, 16, 34];
  if (nonmetals.includes(z)) return 'non-metal';
  return 'post-transition metal';
}

export const ELEMENTS: Element[] = TABLE.split('|').map((row, i) => {
  const [symbol, name, mass] = row.split(',');
  const z = i + 1;
  const { group, period } = groupPeriod(z);
  return { z, symbol, name, mass: Number(mass), group, period, category: category(z, group) };
});
const BY_SYMBOL = new Map(ELEMENTS.map((e) => [e.symbol, e]));
const BY_NAME = new Map(ELEMENTS.map((e) => [e.name.toLowerCase(), e]));
BY_NAME.set('aluminum', BY_SYMBOL.get('Al')!);
BY_NAME.set('sulphur', BY_SYMBOL.get('S')!);
BY_NAME.set('cesium', BY_SYMBOL.get('Cs')!);

const COMMON_NAMES: Record<string, string> = {
  water: 'H2O', 'carbon dioxide': 'CO2', 'carbon monoxide': 'CO', 'sodium chloride': 'NaCl', salt: 'NaCl', ammonia: 'NH3',
  methane: 'CH4', ethane: 'C2H6', propane: 'C3H8', butane: 'C4H10', ethanol: 'C2H5OH', glucose: 'C6H12O6', sucrose: 'C12H22O11',
  'sulfuric acid': 'H2SO4', 'sulphuric acid': 'H2SO4', 'hydrochloric acid': 'HCl', 'nitric acid': 'HNO3', 'sodium hydroxide': 'NaOH',
  'potassium hydroxide': 'KOH', 'calcium carbonate': 'CaCO3', 'calcium hydroxide': 'Ca(OH)2', oxygen: 'O2', hydrogen: 'H2', nitrogen: 'N2',
  chlorine: 'Cl2', 'hydrogen peroxide': 'H2O2', 'acetic acid': 'CH3COOH', 'ethanoic acid': 'CH3COOH', 'magnesium oxide': 'MgO',
  'copper sulfate': 'CuSO4', 'copper(ii) sulfate': 'CuSO4', 'sodium carbonate': 'Na2CO3', 'sodium bicarbonate': 'NaHCO3',
  'potassium permanganate': 'KMnO4', 'silver nitrate': 'AgNO3', 'iron(iii) oxide': 'Fe2O3', rust: 'Fe2O3',
};

// ------------------------------------------------------------------ formatting
function sf(x: number, n = 4): string {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e6 || a < 1e-3) {
    const [m, e] = x.toExponential(n - 1).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return String(parseFloat(x.toPrecision(n)));
}

const SUB: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
function clean(s: string): string {
  return s
    .replace(/[₀-₉]/g, (c) => SUB[c])
    .replace(/[⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, '')
    .replace(/[−–—]/g, '-')
    .replace(/[⟶→⇒⇌]/g, '->')
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------------ formula parsing
export type Counts = Record<string, number>;

export function parseFormula(f: string): Counts | null {
  f = f.replace(/\^?\d*[+-]$/, '').replace(/\(aq\)|\(s\)|\(l\)|\(g\)/g, '').trim();
  if (!f || !/^[A-Z\[(]/.test(f)) return null;
  const parts = f.split(/[·.*]/);
  const total: Counts = {};
  for (let p of parts) {
    let mult = 1;
    const lead = p.match(/^(\d+)(.*)$/);
    if (lead) {
      mult = Number(lead[1]);
      p = lead[2];
    }
    const c = parseGroup(p);
    if (!c) return null;
    for (const [k, v] of Object.entries(c)) total[k] = (total[k] || 0) + v * mult;
  }
  return Object.keys(total).length ? total : null;
}

function parseGroup(s: string): Counts | null {
  let i = 0;
  const go = (): Counts | null => {
    const out: Counts = {};
    while (i < s.length) {
      const ch = s[i];
      if (ch === '(' || ch === '[') {
        i++;
        const inner = go();
        if (!inner) return null;
        const close = s[i];
        if (close !== ')' && close !== ']') return null;
        i++;
        const n = readNum();
        for (const [k, v] of Object.entries(inner)) out[k] = (out[k] || 0) + v * n;
      } else if (ch === ')' || ch === ']') {
        return out;
      } else if (/[A-Z]/.test(ch)) {
        let sym = ch;
        i++;
        if (i < s.length && /[a-z]/.test(s[i])) {
          sym += s[i];
          i++;
        }
        if (!BY_SYMBOL.has(sym)) return null;
        const n = readNum();
        out[sym] = (out[sym] || 0) + n;
      } else return null;
    }
    return out;
  };
  const readNum = () => {
    const m = s.slice(i).match(/^\d+/);
    if (!m) return 1;
    i += m[0].length;
    return Number(m[0]);
  };
  const r = go();
  return r && i === s.length ? r : null;
}

export function molarMass(c: Counts): number {
  return Object.entries(c).reduce((a, [k, v]) => a + BY_SYMBOL.get(k)!.mass * v, 0);
}

function massSteps(formula: string, c: Counts): string[] {
  const lines = Object.entries(c).map(([k, v]) => {
    const e = BY_SYMBOL.get(k)!;
    return `${k}: ${v} × ${e.mass} = ${sf(v * e.mass, 6)} g/mol`;
  });
  return [`Count the atoms in ${formula}: ${Object.entries(c).map(([k, v]) => `${k} ${v}`).join(', ')}`, ...lines, `Add them up: M(${formula}) = ${sf(molarMass(c), 5)} g/mol`];
}

/** Finds a chemical formula (or common name) mentioned in text. */
function findFormula(text: string): { formula: string; counts: Counts } | null {
  const lower = text.toLowerCase();
  const names = Object.keys(COMMON_NAMES).sort((a, b) => b.length - a.length);
  for (const n of names) if (new RegExp(`\\b${n.replace(/[()]/g, '\\$&')}\\b`).test(lower)) {
    const formula = COMMON_NAMES[n];
    return { formula, counts: parseFormula(formula)! };
  }
  const tokens = text.match(/\[?\(?[A-Z][A-Za-z0-9()[\]·.]*\]?\d*/g) || [];
  let best: { formula: string; counts: Counts } | null = null;
  for (const t of tokens) {
    const f = t.replace(/[.]$/, '');
    if (/^(I|A|The|What|How|Find|Calculate|If|In|Of|M)$/.test(f)) continue;
    const counts = parseFormula(f);
    if (counts && (!best || f.length > best.formula.length)) best = { formula: f, counts };
  }
  return best;
}

function findElement(text: string): Element | null {
  const lower = text.toLowerCase();
  for (const [name, e] of BY_NAME) if (new RegExp(`\\b${name}\\b`).test(lower)) return e;
  const m = text.match(/\b([A-Z][a-z]?)\b/g) || [];
  for (const s of m) if (BY_SYMBOL.has(s) && !['I', 'A'].includes(s)) return BY_SYMBOL.get(s)!;
  const z = lower.match(/element (?:number |with atomic number )?(\d{1,3})\b/);
  if (z && ELEMENTS[Number(z[1]) - 1]) return ELEMENTS[Number(z[1]) - 1];
  return null;
}

// ------------------------------------------------------------------ electron configuration
const ORDER = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p'];
const CAP: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 };
const EXCEPTIONS: Record<number, [string, number][]> = {
  24: [['4s', 1], ['3d', 5]], 29: [['4s', 1], ['3d', 10]], 41: [['5s', 1], ['4d', 4]], 42: [['5s', 1], ['4d', 5]],
  44: [['5s', 1], ['4d', 7]], 45: [['5s', 1], ['4d', 8]], 46: [['5s', 0], ['4d', 10]], 47: [['5s', 1], ['4d', 10]],
  78: [['6s', 1], ['5d', 9]], 79: [['6s', 1], ['5d', 10]], 57: [['4f', 0], ['5d', 1]], 64: [['4f', 7], ['5d', 1]],
};

export function electronConfig(z: number): { full: string; short: string; valence: number } {
  const shells: [string, number][] = [];
  let left = z;
  for (const o of ORDER) {
    if (left <= 0) break;
    const n = Math.min(CAP[o[1]], left);
    shells.push([o, n]);
    left -= n;
  }
  for (const [o, n] of EXCEPTIONS[z] || []) {
    const s = shells.find((x) => x[0] === o);
    if (s) s[1] = n;
    else shells.push([o, n]);
  }
  const filtered = shells.filter((s) => s[1] > 0);
  const full = filtered.map(([o, n]) => `${o}${n}`).join(' ');
  const nobles = [2, 10, 18, 36, 54, 86];
  const core = [...nobles].reverse().find((n) => n < z);
  let short = full;
  if (core) {
    const coreCfg = electronConfig(core).full.split(' ');
    const rest = filtered.map(([o, n]) => `${o}${n}`).filter((x, i) => coreCfg[i] !== x);
    short = `[${BY_SYMBOL.get(ELEMENTS[core - 1].symbol)!.symbol}] ${rest.join(' ')}`;
  }
  const maxN = Math.max(...filtered.map(([o]) => Number(o[0])));
  const valence = filtered.filter(([o]) => Number(o[0]) === maxN && (o[1] === 's' || o[1] === 'p')).reduce((a, [, n]) => a + n, 0);
  return { full, short, valence };
}

// ------------------------------------------------------------------ rational nullspace for balancing
function gcdB(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}
type Q = [bigint, bigint];
const qn = (n: bigint, d = 1n): Q => {
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcdB(n, d) || 1n;
  return [n / g, d / g];
};
const qsub = (a: Q, b: Q): Q => qn(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const qmul = (a: Q, b: Q): Q => qn(a[0] * b[0], a[1] * b[1]);
const qdiv = (a: Q, b: Q): Q => qn(a[0] * b[1], a[1] * b[0]);

function balance(reactants: Counts[], products: Counts[]): number[] | null {
  const species = [...reactants, ...products];
  const elements = [...new Set(species.flatMap((c) => Object.keys(c)))];
  const cols = species.length;
  const M: Q[][] = elements.map((el) => species.map((c, j) => qn(BigInt((c[el] || 0) * (j < reactants.length ? 1 : -1)))));
  // RREF
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < cols && row < M.length; col++) {
    let p = row;
    while (p < M.length && M[p][col][0] === 0n) p++;
    if (p === M.length) continue;
    [M[row], M[p]] = [M[p], M[row]];
    const pv = M[row][col];
    M[row] = M[row].map((x) => qdiv(x, pv));
    for (let r = 0; r < M.length; r++) {
      if (r === row || M[r][col][0] === 0n) continue;
      const f = M[r][col];
      M[r] = M[r].map((x, c) => qsub(x, qmul(f, M[row][c])));
    }
    pivots.push(col);
    row++;
  }
  const free = [...Array(cols).keys()].filter((c) => !pivots.includes(c));
  if (free.length !== 1) return null;
  const f = free[0];
  const sol: Q[] = Array(cols).fill(qn(0n));
  sol[f] = qn(1n);
  pivots.forEach((pc, r) => (sol[pc] = qn(-M[r][f][0], M[r][f][1])));
  let lcm = 1n;
  for (const [, d] of sol) lcm = (lcm * d) / gcdB(lcm, d);
  let ints = sol.map(([n, d]) => (n * lcm) / d);
  let g = ints.reduce((a, b) => gcdB(a, b), 0n);
  ints = ints.map((x) => x / g);
  if (ints.some((x) => x <= 0n)) {
    if (ints.every((x) => x < 0n)) ints = ints.map((x) => -x);
    else return null;
  }
  return ints.map(Number);
}

function parseSide(s: string): { formulas: string[]; counts: Counts[] } | null {
  const formulas = s.split(/\s\+\s|\s*\+\s*(?=[A-Z\[(\d])/).map((x) => x.trim().replace(/^\d+\s*/, '')).filter(Boolean);
  const counts = formulas.map((f) => parseFormula(f));
  if (counts.some((c) => !c)) return null;
  return { formulas, counts: counts as Counts[] };
}

function findEquation(text: string) {
  const t = clean(text).replace(/^.*?(?:balance|balancing|complete|equation)\s*(?:the\s+)?(?:equation\s*)?[:\-]?\s*/i, '');
  const m = t.match(/([A-Z\[(][^=<>]*?)\s*(?:->|=|→|<->)\s*([A-Z\[(\d][^?]*?)(?:[?.]\s*)?$/) || t.match(/([A-Z\[(][^=<>]*?)\s*(?:->|=)\s*([A-Z\[(\d].*)/);
  if (!m) return null;
  const left = parseSide(m[1].replace(/^.*\b[a-z]+\s+(?=[A-Z\[(])/, ''));
  const right = parseSide(m[2].replace(/[?,;]\s*.*$/, '').replace(/\s+[a-z].*$/, '').replace(/\.\s*$/, '').trim());
  if (!left || !right || !left.formulas.length || !right.formulas.length) return null;
  const coefs = balance(left.counts, right.counts);
  if (!coefs) return null;
  return { left, right, coefs };
}

function eqString(e: NonNullable<ReturnType<typeof findEquation>>): string {
  const n = e.left.formulas.length;
  const side = (fs: string[], off: number) => fs.map((f, i) => `${e.coefs[off + i] === 1 ? '' : e.coefs[off + i]}${f}`).join(' + ');
  return `${side(e.left.formulas, 0)} → ${side(e.right.formulas, n)}`;
}

// ------------------------------------------------------------------ quantity helpers
function grams(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?(?:e-?\d+)?)\s*(kg|mg|g|grams?)\b/i);
  if (!m) return null;
  const v = Number(m[1]);
  const u = m[2].toLowerCase();
  return u === 'kg' ? v * 1000 : u === 'mg' ? v / 1000 : v;
}
function moles(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?(?:e-?\d+)?)\s*(?:mol|moles?)\b/i);
  return m ? Number(m[1]) : null;
}
function litres(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(ml|mL|cm3|cm\^3|cm³|l|L|dm3|dm\^3|dm³|litres?|liters?)\b/);
  if (!m) return null;
  const v = Number(m[1]);
  return /^(ml|mL|cm)/.test(m[2]) ? v / 1000 : v;
}
function molarity(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?(?:e-?\d+)?)\s*(?:M\b|mol\/(?:L|dm3|dm\^3|dm³|l)|mol ?dm-3|molar)/);
  return m ? Number(m[1]) : null;
}

const NA = 6.022e23;
const R = (title: string, steps: string[], answer: string): SolverResult => ({ title, steps, answer, subject: 'chemistry' });

// ------------------------------------------------------------------ main
export function solveChemistry(input: string): SolverResult | null {
  const text = clean(input);
  const lower = text.toLowerCase();
  try {
    return (
      balancing(text, lower) ||
      ph(text, lower) ||
      empirical(text, lower) ||
      dilution(text, lower) ||
      concentration(text, lower) ||
      moleCalc(text, lower) ||
      molar(text, lower) ||
      elementFacts(text, lower)
    );
  } catch {
    return null;
  }
}

function balancing(text: string, lower: string): SolverResult | null {
  if (!/(->|=|→)/.test(text) || !/[A-Z]/.test(text)) return null;
  if (/^[\s\d.+\-*/^()=x]+$/i.test(text)) return null;
  const e = findEquation(text);
  if (!e) return null;
  const steps: string[] = [];
  const all = [...e.left.counts, ...e.right.counts];
  const els = [...new Set(all.flatMap((c) => Object.keys(c)))];
  const n = e.left.formulas.length;
  steps.push(`Unbalanced: ${e.left.formulas.join(' + ')} → ${e.right.formulas.join(' + ')}`);
  steps.push('Choose coefficients so every element has the same number of atoms on both sides:');
  for (const el of els) {
    const l = e.left.counts.reduce((a, c, i) => a + (c[el] || 0) * e.coefs[i], 0);
    const r = e.right.counts.reduce((a, c, i) => a + (c[el] || 0) * e.coefs[n + i], 0);
    steps.push(`  ${el}: ${l} on the left, ${r} on the right`);
  }
  const balanced = eqString(e);
  steps.push(`Balanced: ${balanced}`);

  // Stoichiometry: "how many grams of X from 10 g of Y"
  const g = grams(text);
  if (g !== null && /how (?:many|much)|mass of|grams? of|produced|formed|needed|required/.test(lower)) {
    const formulas = [...e.left.formulas, ...e.right.formulas];
    const given = formulas.findIndex((f) => new RegExp(`${g}\\s*(?:g|grams?)\\s*(?:of\\s*)?${f.replace(/[()[\]]/g, '\\$&')}`).test(text));
    const wanted = formulas.findIndex((f, i) => i !== given && new RegExp(`(?:grams?|mass|moles?) of ${f.replace(/[()[\]]/g, '\\$&')}`).test(text));
    if (given >= 0 && wanted >= 0) {
      const cs = [...e.left.counts, ...e.right.counts];
      const Mg = molarMass(cs[given]);
      const Mw = molarMass(cs[wanted]);
      const ng = g / Mg;
      const nw = (ng * e.coefs[wanted]) / e.coefs[given];
      const wantMoles = /moles? of/.test(lower) && !/grams? of|mass of/.test(lower);
      steps.push(`Moles of ${formulas[given]} = ${g} g ÷ ${sf(Mg, 5)} g/mol = ${sf(ng)} mol`);
      steps.push(`Mole ratio ${formulas[given]} : ${formulas[wanted]} = ${e.coefs[given]} : ${e.coefs[wanted]}, so moles of ${formulas[wanted]} = ${sf(nw)} mol`);
      if (wantMoles) return R('Stoichiometry', steps, `${sf(nw)} mol of ${formulas[wanted]}`);
      steps.push(`Mass of ${formulas[wanted]} = ${sf(nw)} mol × ${sf(Mw, 5)} g/mol = ${sf(nw * Mw)} g`);
      return R('Stoichiometry', steps, `${sf(nw * Mw)} g of ${formulas[wanted]}`);
    }
  }
  return R('Balancing a chemical equation', steps, balanced);
}

function ph(text: string, lower: string): SolverResult | null {
  if (!/\b(ph|poh|\[h\+?\]|\[oh-?\]|hydrogen ion|hydroxide ion)\b/i.test(lower) && !/\bph\b/i.test(text)) return null;
  const steps: string[] = [];
  const phGiven = lower.match(/\bph (?:of|is|=)\s*(\d+(?:\.\d+)?)\b(?!\s*m)/);
  if (phGiven && /\[h|concentration|h\+|hydrogen ion|poh/.test(lower)) {
    const p = Number(phGiven[1]);
    steps.push(`[H+] = 10^(-pH) = 10^(-${p})`);
    steps.push(`pOH = 14 - pH = ${sf(14 - p)}`);
    return R('pH', steps, `[H+] = ${sf(Math.pow(10, -p))} mol/L, pOH = ${sf(14 - p)}`);
  }
  let c = molarity(text);
  const sci = text.match(/(\d+(?:\.\d+)?)\s*(?:x|×|\*)\s*10\^?\s*(-\d+)/);
  if (sci) c = Number(sci[1]) * Math.pow(10, Number(sci[2]));
  if (c === null) {
    const bare = lower.match(/(?:\[h\+?\]|\[oh-?\]|concentration)\s*(?:of|is|=)?\s*(\d+(?:\.\d+)?(?:e-?\d+)?)/);
    if (bare) c = Number(bare[1]);
  }
  if (c === null || c <= 0) return null;
  const f = findFormula(text);
  const bases: Record<string, number> = { NaOH: 1, KOH: 1, LiOH: 1, 'Ca(OH)2': 2, 'Ba(OH)2': 2 };
  const acids: Record<string, number> = { HCl: 1, HNO3: 1, HBr: 1, HI: 1, HClO4: 1, H2SO4: 2 };
  const isOH = /\[oh|hydroxide ion/.test(lower) || (f && bases[f.formula] !== undefined);
  if (isOH) {
    const k = f && bases[f.formula] ? bases[f.formula] : 1;
    const oh = c * k;
    if (f && bases[f.formula]) steps.push(`${f.formula} is a strong base giving ${k} OH- per formula unit, so [OH-] = ${sf(oh)} mol/L`);
    const pOH = -Math.log10(oh);
    steps.push(`pOH = -log[OH-] = -log(${sf(oh)}) = ${sf(pOH)}`);
    steps.push(`pH = 14 - pOH = ${sf(14 - pOH)}`);
    return R('pH', steps, `pH = ${sf(14 - pOH)}`);
  }
  const k = f && acids[f.formula] ? acids[f.formula] : 1;
  const h = c * k;
  if (f && acids[f.formula]) steps.push(`${f.formula} is a strong acid and fully ionises${k > 1 ? ` (assuming both H+ ions are released)` : ''}, so [H+] = ${sf(h)} mol/L`);
  else if (f) steps.push(`Assuming ${f.formula} behaves as a strong acid, [H+] = ${sf(h)} mol/L (a weak acid needs its Ka)`);
  const p = -Math.log10(h);
  steps.push(`pH = -log[H+] = -log(${sf(h)}) = ${sf(p)}`);
  return R('pH', steps, `pH = ${sf(p)}`);
}

function empirical(text: string, lower: string): SolverResult | null {
  if (!/empirical formula|molecular formula/.test(lower)) return null;
  const pairs = [...text.matchAll(/(\d+(?:\.\d+)?)\s*%?\s*(?:of\s+)?([A-Z][a-z]?|[a-z]+)\b/g)]
    .map((m) => {
      const e = BY_SYMBOL.get(m[2]) || BY_NAME.get(m[2].toLowerCase());
      return e ? { e, pct: Number(m[1]) } : null;
    })
    .filter(Boolean) as { e: Element; pct: number }[];
  if (pairs.length < 2) return null;
  const steps = ['Assume 100 g, so each percentage becomes grams. Divide by atomic mass to get moles:'];
  const mol = pairs.map((p) => ({ ...p, n: p.pct / p.e.mass }));
  mol.forEach((m) => steps.push(`  ${m.e.symbol}: ${m.pct} ÷ ${m.e.mass} = ${sf(m.n)} mol`));
  const min = Math.min(...mol.map((m) => m.n));
  let ratios = mol.map((m) => m.n / min);
  steps.push(`Divide by the smallest (${sf(min)}): ${mol.map((m, i) => `${m.e.symbol} ${sf(ratios[i], 3)}`).join(', ')}`);
  let mult = 1;
  for (const k of [1, 2, 3, 4, 5, 6]) {
    if (ratios.every((r) => Math.abs(r * k - Math.round(r * k)) < 0.1)) {
      mult = k;
      break;
    }
  }
  if (mult > 1) steps.push(`Multiply by ${mult} to get whole numbers.`);
  ratios = ratios.map((r) => Math.round(r * mult));
  const formula = mol.map((m, i) => `${m.e.symbol}${ratios[i] === 1 ? '' : ratios[i]}`).join('');
  const mm = lower.match(/(?:molar mass|relative molecular mass|mr|molecular mass)\s*(?:of|is|=)?\s*(\d+(?:\.\d+)?)/);
  if (mm) {
    const emp = molarMass(parseFormula(formula)!);
    const k = Math.round(Number(mm[1]) / emp);
    steps.push(`Empirical formula mass = ${sf(emp)}; ${mm[1]} ÷ ${sf(emp)} ≈ ${k}`);
    const molecular = mol.map((m, i) => `${m.e.symbol}${ratios[i] * k === 1 ? '' : ratios[i] * k}`).join('');
    return R('Empirical and molecular formula', steps, `Empirical formula ${formula}, molecular formula ${molecular}`);
  }
  return R('Empirical formula', steps, `Empirical formula: ${formula}`);
}

function dilution(text: string, lower: string): SolverResult | null {
  if (!/dilut|c1v1|m1v1/.test(lower)) return null;
  const concs = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:M\b|mol\/L|mol\/dm3|mol dm-3)/g)].map((m) => Number(m[1]));
  const vols = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(ml|mL|cm3|cm³|L|l|dm3|dm³)\b/g)].map((m) => Number(m[1]) / (/^(ml|mL|cm)/.test(m[2]) ? 1000 : 1));
  const steps = ['Use C1V1 = C2V2 (the moles of solute stay the same).'];
  if (concs.length === 2 && vols.length === 1) {
    const [c1, c2] = concs;
    const v = vols[0];
    // Need V1 given C1, C2, V2 (typical: "how much 2 M to make 500 mL of 0.1 M")
    const v1 = (c2 * v) / c1;
    steps.push(`V1 = C2V2 / C1 = ${c2} × ${sf(v * 1000)} mL / ${c1} = ${sf(v1 * 1000)} mL`);
    return R('Dilution', steps, `Use ${sf(v1 * 1000)} mL of the ${c1} M solution and make it up to ${sf(v * 1000)} mL.`);
  }
  if (concs.length === 1 && vols.length === 2) {
    const c2 = (concs[0] * vols[0]) / vols[1];
    steps.push(`C2 = C1V1 / V2 = ${concs[0]} × ${sf(vols[0] * 1000)} / ${sf(vols[1] * 1000)} = ${sf(c2)} M`);
    return R('Dilution', steps, `C2 = ${sf(c2)} mol/L`);
  }
  return null;
}

function concentration(text: string, lower: string): SolverResult | null {
  if (!/concentration|molarity|molar\b|\bM\b|mol\/l|mol\/dm|solution/.test(text) && !/concentration|molarity|solution/.test(lower)) return null;
  const V = litres(text);
  if (V === null) return null;
  const f = findFormula(text);
  const c = molarity(text);
  const g = grams(text);
  const n = moles(text);
  const steps: string[] = [];
  if (c !== null && /how many grams|mass of|how much/.test(lower) && f) {
    const M = molarMass(f.counts);
    const nn = c * V;
    steps.push(`Moles needed n = c × V = ${c} mol/L × ${sf(V)} L = ${sf(nn)} mol`);
    steps.push(`M(${f.formula}) = ${sf(M, 5)} g/mol`);
    steps.push(`Mass = n × M = ${sf(nn)} × ${sf(M, 5)} = ${sf(nn * M)} g`);
    return R('Making a solution', steps, `${sf(nn * M)} g of ${f.formula}`);
  }
  if (c !== null && /how many moles|moles of/.test(lower)) {
    steps.push(`n = c × V = ${c} × ${sf(V)} L`);
    return R('Moles in a solution', steps, `${sf(c * V)} mol`);
  }
  let nn = n;
  if (nn === null && g !== null && f) {
    const M = molarMass(f.counts);
    nn = g / M;
    steps.push(`Moles of ${f.formula} = ${g} g ÷ ${sf(M, 5)} g/mol = ${sf(nn)} mol`);
  }
  if (nn === null) return null;
  steps.push(`Concentration c = n / V = ${sf(nn)} mol ÷ ${sf(V)} L`);
  return R('Concentration', steps, `${sf(nn / V)} mol/L (M)`);
}

function moleCalc(text: string, lower: string): SolverResult | null {
  const f = findFormula(text);
  const g = grams(text);
  const n = moles(text);
  const steps: string[] = [];
  const wantsGas = /\b(stp|rtp|room temperature|volume)\b/.test(lower) && /gas|volume|stp|rtp/.test(lower);
  if (!f && !wantsGas) return null;
  if (wantsGas && (n !== null || (g !== null && f))) {
    const stp = /\bstp\b|standard temperature/.test(lower);
    const Vm = stp ? 22.4 : 24;
    let nn = n;
    if (nn === null && f && g !== null) {
      const M = molarMass(f.counts);
      nn = g / M;
      steps.push(`Moles = ${g} g ÷ ${sf(M, 5)} g/mol = ${sf(nn)} mol`);
    }
    if (/how many moles/.test(lower)) {
      const V = litres(text);
      if (V !== null) {
        steps.push(`Moles = volume ÷ molar volume = ${sf(V)} ÷ ${Vm}`);
        return R('Gas volume', steps, `${sf(V / Vm)} mol`);
      }
    }
    steps.push(`At ${stp ? 'STP (0 °C, 1 atm) one mole of gas occupies 22.4 dm³' : 'RTP (room temperature and pressure) one mole of gas occupies 24 dm³'}.`);
    steps.push(`Volume = ${sf(nn!)} mol × ${Vm} dm³/mol = ${sf(nn! * Vm)} dm³`);
    return R('Gas volume', steps, `${sf(nn! * Vm)} dm³ (litres)`);
  }
  if (!f) return null;
  const M = molarMass(f.counts);
  if (g !== null && /how many moles|number of moles|moles (?:are )?(?:in|of|there)|convert .* to moles|amount of substance/.test(lower)) {
    steps.push(...massSteps(f.formula, f.counts));
    steps.push(`Moles n = mass ÷ molar mass = ${g} g ÷ ${sf(M, 5)} g/mol`);
    return R('Mass to moles', steps, `${sf(g / M)} mol of ${f.formula}`);
  }
  if (n !== null && /mass|how many grams|weigh|grams/.test(lower)) {
    steps.push(...massSteps(f.formula, f.counts));
    steps.push(`Mass = n × M = ${n} mol × ${sf(M, 5)} g/mol`);
    return R('Moles to mass', steps, `${sf(n * M)} g of ${f.formula}`);
  }
  if (/molecules|atoms|particles|formula units|ions/.test(lower) && (g !== null || n !== null)) {
    let nn = n;
    if (nn === null) {
      nn = g! / M;
      steps.push(`Moles = ${g} g ÷ ${sf(M, 5)} g/mol = ${sf(nn)} mol`);
    }
    const molecules = nn * NA;
    steps.push(`Number of molecules = n × Avogadro's number = ${sf(nn)} × 6.022 × 10^23 = ${sf(molecules)}`);
    if (/atoms/.test(lower) && !/molecules/.test(lower)) {
      const per = Object.values(f.counts).reduce((a, b) => a + b, 0);
      const atomEl = findElementIn(lower, f.counts);
      const k = atomEl ? f.counts[atomEl] : per;
      steps.push(`Each ${f.formula} contains ${k} ${atomEl ? `${atomEl} atom${k > 1 ? 's' : ''}` : 'atoms in total'}: ${sf(molecules)} × ${k}`);
      return R('Counting particles', steps, `${sf(molecules * k)} atoms`);
    }
    return R('Counting particles', steps, `${sf(molecules)} molecules`);
  }
  return null;
}

function findElementIn(lower: string, counts: Counts): string | null {
  for (const sym of Object.keys(counts)) {
    const e = BY_SYMBOL.get(sym)!;
    if (lower.includes(`${e.name.toLowerCase()} atoms`) || lower.includes(`atoms of ${e.name.toLowerCase()}`)) return sym;
  }
  return null;
}

function molar(text: string, lower: string): SolverResult | null {
  const wantsMass = /molar mass|molecular (?:mass|weight)|formula mass|relative (?:formula|molecular) mass|\bmr\b|\bm\.?r\.?\b|molecular weight|gram formula/.test(lower);
  const wantsPct = /percent(?:age)? (?:composition|by mass)|% (?:by mass|composition)|percentage of|mass percent/.test(lower);
  if (!wantsMass && !wantsPct) return null;
  const f = findFormula(text);
  if (!f) return null;
  const steps = massSteps(f.formula, f.counts);
  const M = molarMass(f.counts);
  if (wantsPct) {
    steps.push('Percentage of each element = (its mass ÷ molar mass) × 100:');
    const pcts = Object.entries(f.counts).map(([k, v]) => {
      const p = (BY_SYMBOL.get(k)!.mass * v * 100) / M;
      steps.push(`  ${k}: ${sf(BY_SYMBOL.get(k)!.mass * v, 5)} ÷ ${sf(M, 5)} × 100 = ${sf(p, 3)}%`);
      return `${k} ${sf(p, 3)}%`;
    });
    return R('Percentage composition', steps, pcts.join(', '));
  }
  return R('Molar mass', steps, `${sf(M, 5)} g/mol`);
}

function elementFacts(text: string, lower: string): SolverResult | null {
  const asks = /(atomic number|atomic mass|atomic weight|mass number|electron(?:ic)? configuration|protons|neutrons|electrons|valence|group|period|symbol for|symbol of|what is the element|which element|tell me about|what is [A-Z][a-z]?\b|is .* a (?:metal|non-metal|noble gas))/i;
  if (!asks.test(text)) return null;
  const isotope = text.match(/\b([A-Za-z]+)[- ](\d{1,3})\b/);
  const e = findElement(text);
  if (!e) return null;
  // Avoid hijacking non-chemistry questions ("what is I", "group of friends").
  if (!/element|atom|proton|neutron|electron|valence|periodic|configuration|isotope|ion|atomic|symbol|group|period|metal/.test(lower) && !/what is [A-Z][a-z]?\??$/.test(text.trim())) return null;
  if (/^what is [A-Z][a-z]?\??$/.test(text.trim()) && ['I', 'A'].includes(e.symbol)) return null;
  const cfg = electronConfig(e.z);
  const steps = [
    `${e.name} (${e.symbol}), atomic number ${e.z}, relative atomic mass ${e.mass}`,
    `Group ${e.group ?? '— (f-block)'}, period ${e.period}, ${e.category}`,
  ];
  if (/configuration/.test(lower)) {
    steps.push('Fill orbitals in Aufbau order 1s 2s 2p 3s 3p 4s 3d 4p …' + (EXCEPTIONS[e.z] ? ` (${e.name} is an exception: a half-filled or full d-subshell is more stable)` : ''));
    return R('Electron configuration', steps, `${e.name}: ${cfg.full}  (short form ${cfg.short})`);
  }
  if (/valence/.test(lower)) {
    steps.push(`Configuration: ${cfg.short}; electrons in the outer shell = ${cfg.valence}`);
    return R('Valence electrons', steps, `${e.name} has ${cfg.valence} valence electron${cfg.valence === 1 ? '' : 's'}.`);
  }
  if (/proton|neutron|electron/.test(lower)) {
    let massNum = Math.round(e.mass);
    if (isotope && BY_NAME.get(isotope[1].toLowerCase()) === e) massNum = Number(isotope[2]);
    const ionM = text.match(new RegExp(`${e.symbol}\\s*\\^?(\\d*)([+-])`));
    let charge = 0;
    if (ionM) charge = (ionM[1] ? Number(ionM[1]) : 1) * (ionM[2] === '+' ? 1 : -1);
    const electrons = e.z - charge;
    steps.push(`Protons = atomic number = ${e.z}`);
    steps.push(`Neutrons = mass number - protons = ${massNum} - ${e.z} = ${massNum - e.z}`);
    steps.push(`Electrons = protons${charge ? ` - charge (${charge > 0 ? '+' : ''}${charge})` : ' (neutral atom)'} = ${electrons}`);
    return R('Atomic structure', steps, `${e.z} protons, ${massNum - e.z} neutrons, ${electrons} electrons`);
  }
  if (/atomic mass|atomic weight/.test(lower)) return R('Element', steps, `Relative atomic mass of ${e.name} = ${e.mass}`);
  if (/atomic number/.test(lower)) return R('Element', steps, `Atomic number of ${e.name} = ${e.z}`);
  if (/group|period/.test(lower)) return R('Element', steps, `${e.name} is in group ${e.group ?? '(f-block, no group number)'}, period ${e.period}.`);
  return R('Element', [...steps, `Electron configuration: ${cfg.short}`], `${e.name} (${e.symbol}): atomic number ${e.z}, atomic mass ${e.mass}, ${e.category}.`);
}
