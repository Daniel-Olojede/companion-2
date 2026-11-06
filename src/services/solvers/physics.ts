/**
 * Offline physics word-problem solver. Pulls quantities and units out of the
 * question, works out what is being asked, then chains formulas from a
 * formula bank (mechanics, energy, electricity, waves, heat, gases, optics,
 * gravitation, nuclear) to reach the answer, showing each step.
 */
import type { SolverResult } from './types';
import { evaluate, parse, type Node } from './maths';

type Q =
  | 'd' | 'h' | 'lam' | 'x' | 'r' | 'fl' | 'do' | 'di' | 'rng' | 'A' | 'V'
  | 't' | 'T' | 'tf' | 'hl'
  | 'u' | 'v' | 'a' | 'g'
  | 'm' | 'm1' | 'm2'
  | 'F' | 'KE' | 'GPE' | 'EPE' | 'work' | 'heat' | 'E'
  | 'P' | 'p' | 'pr' | 'rho' | 'k' | 'Vv' | 'I' | 'R' | 'q' | 'f'
  | 'c' | 'dT' | 'L' | 'n' | 'Tk' | 'ang' | 'eff' | 'Ein' | 'Eout' | 'M' | 'N0' | 'N' | 'mom' | 'n1' | 'n2' | 'th1' | 'th2'
  | 'G' | 'cl' | 'hP' | 'Rg' | 'P1' | 'P2' | 'V1' | 'V2' | 'T1' | 'T2';

const INFO: Record<Q, { name: string; unit: string }> = {
  d: { name: 'distance', unit: 'm' }, h: { name: 'height', unit: 'm' }, lam: { name: 'wavelength', unit: 'm' },
  x: { name: 'extension', unit: 'm' }, r: { name: 'radius/distance', unit: 'm' }, fl: { name: 'focal length', unit: 'm' },
  do: { name: 'object distance', unit: 'm' }, di: { name: 'image distance', unit: 'm' }, rng: { name: 'range', unit: 'm' },
  A: { name: 'area', unit: 'm²' }, V: { name: 'volume', unit: 'm³' }, t: { name: 'time', unit: 's' }, T: { name: 'period', unit: 's' },
  tf: { name: 'time of flight', unit: 's' }, hl: { name: 'half-life', unit: 's' }, u: { name: 'initial velocity', unit: 'm/s' },
  v: { name: 'velocity', unit: 'm/s' }, a: { name: 'acceleration', unit: 'm/s²' }, g: { name: 'gravitational field strength', unit: 'm/s²' },
  m: { name: 'mass', unit: 'kg' }, m1: { name: 'mass 1', unit: 'kg' }, m2: { name: 'mass 2', unit: 'kg' }, F: { name: 'force', unit: 'N' },
  KE: { name: 'kinetic energy', unit: 'J' }, GPE: { name: 'gravitational potential energy', unit: 'J' }, EPE: { name: 'elastic potential energy', unit: 'J' },
  work: { name: 'work done', unit: 'J' }, heat: { name: 'heat energy', unit: 'J' }, E: { name: 'energy', unit: 'J' }, P: { name: 'power', unit: 'W' },
  p: { name: 'momentum', unit: 'kg m/s' }, pr: { name: 'pressure', unit: 'Pa' }, rho: { name: 'density', unit: 'kg/m³' },
  k: { name: 'spring constant', unit: 'N/m' }, Vv: { name: 'voltage', unit: 'V' }, I: { name: 'current', unit: 'A' }, R: { name: 'resistance', unit: 'Ω' },
  q: { name: 'charge', unit: 'C' }, f: { name: 'frequency', unit: 'Hz' }, c: { name: 'specific heat capacity', unit: 'J/(kg °C)' },
  dT: { name: 'temperature change', unit: '°C' }, L: { name: 'specific latent heat', unit: 'J/kg' }, n: { name: 'amount of gas', unit: 'mol' },
  Tk: { name: 'temperature', unit: 'K' }, ang: { name: 'angle', unit: 'rad' }, eff: { name: 'efficiency', unit: '' },
  Ein: { name: 'input energy', unit: 'J' }, Eout: { name: 'useful output energy', unit: 'J' }, M: { name: 'magnification', unit: '' },
  N0: { name: 'initial amount', unit: '' }, N: { name: 'remaining amount', unit: '' }, mom: { name: 'moment', unit: 'N m' },
  n1: { name: 'refractive index 1', unit: '' }, n2: { name: 'refractive index 2', unit: '' }, th1: { name: 'angle of incidence', unit: 'rad' }, th2: { name: 'angle of refraction', unit: 'rad' },
  G: { name: 'gravitational constant', unit: 'N m²/kg²' }, cl: { name: 'speed of light', unit: 'm/s' }, hP: { name: "Planck's constant", unit: 'J s' },
  Rg: { name: 'gas constant', unit: 'J/(mol K)' }, P1: { name: 'initial pressure', unit: 'Pa' }, P2: { name: 'final pressure', unit: 'Pa' },
  V1: { name: 'initial volume', unit: 'm³' }, V2: { name: 'final volume', unit: 'm³' }, T1: { name: 'initial temperature', unit: 'K' }, T2: { name: 'final temperature', unit: 'K' },
};

interface Formula {
  name: string;
  eq: string; // single-letter placeholders
  map: Record<string, Q>;
  when?: (ctx: Ctx) => boolean;
}

interface Ctx {
  accel: boolean;
}

const F = (name: string, eq: string, map: Record<string, Q>, when?: (c: Ctx) => boolean): Formula => ({ name, eq, map, when });

const BANK: Formula[] = [
  F('v = u + at', 'v = u + a*t', { v: 'v', u: 'u', a: 'a', t: 't' }),
  F('s = ut + ½at²', 's = u*t + 0.5*a*t^2', { s: 'd', u: 'u', a: 'a', t: 't' }),
  F('v² = u² + 2as', 'v^2 = u^2 + 2*a*s', { v: 'v', u: 'u', a: 'a', s: 'd' }),
  F('s = ½(u + v)t', 's = 0.5*(u + v)*t', { s: 'd', u: 'u', v: 'v', t: 't' }),
  F('speed = distance ÷ time', 'v = d/t', { v: 'v', d: 'd', t: 't' }, (c) => !c.accel),
  F('height = displacement', 'h = s', { h: 'h', s: 'd' }, (c) => c.accel),
  F('F = ma', 'f = m*a', { f: 'F', m: 'm', a: 'a' }),
  F('W = mg (weight)', 'f = m*g', { f: 'F', m: 'm', g: 'g' }, (c) => !c.accel),
  F('p = mv', 'p = m*v', { p: 'p', m: 'm', v: 'v' }),
  F('impulse FΔt = Δp', 'f*t = m*(v - u)', { f: 'F', t: 't', m: 'm', v: 'v', u: 'u' }),
  F('KE = ½mv²', 'k = 0.5*m*v^2', { k: 'KE', m: 'm', v: 'v' }),
  F('GPE = mgh', 'e = m*g*h', { e: 'GPE', m: 'm', g: 'g', h: 'h' }),
  F('W = Fd', 'w = f*d', { w: 'work', f: 'F', d: 'd' }),
  F('W = Fd cos θ', 'w = f*d*cos(a)', { w: 'work', f: 'F', d: 'd', a: 'ang' }),
  F('P = W/t', 'p = w/t', { p: 'P', w: 'work', t: 't' }),
  F('P = E/t', 'p = e/t', { p: 'P', e: 'E', t: 't' }),
  F('P = Fv', 'p = f*v', { p: 'P', f: 'F', v: 'v' }),
  F('efficiency = useful output ÷ input', 'e = o/i', { e: 'eff', o: 'Eout', i: 'Ein' }),
  F('pressure = F/A', 'p = f/a', { p: 'pr', f: 'F', a: 'A' }),
  F('P = ρgh', 'p = r*g*h', { p: 'pr', r: 'rho', g: 'g', h: 'h' }),
  F('ρ = m/V', 'r = m/v', { r: 'rho', m: 'm', v: 'V' }),
  F("Hooke's law F = kx", 'f = k*x', { f: 'F', k: 'k', x: 'x' }),
  F('elastic PE = ½kx²', 'e = 0.5*k*x^2', { e: 'EPE', k: 'k', x: 'x' }),
  F('V = IR', 'v = i*r', { v: 'Vv', i: 'I', r: 'R' }),
  F('P = VI', 'p = v*i', { p: 'P', v: 'Vv', i: 'I' }),
  F('P = I²R', 'p = i^2*r', { p: 'P', i: 'I', r: 'R' }),
  F('Q = It', 'q = i*t', { q: 'q', i: 'I', t: 't' }),
  F('E = VIt', 'e = v*i*t', { e: 'E', v: 'Vv', i: 'I', t: 't' }),
  F('E = QV', 'e = q*v', { e: 'E', q: 'q', v: 'Vv' }),
  F('E = Pt', 'e = p*t', { e: 'E', p: 'P', t: 't' }),
  F('v = fλ', 'v = f*l', { v: 'v', f: 'f', l: 'lam' }),
  F('T = 1/f', 't = 1/f', { t: 'T', f: 'f' }),
  F('c = fλ', 'c = f*l', { c: 'cl', f: 'f', l: 'lam' }),
  F('E = hf', 'e = h*f', { e: 'E', h: 'hP', f: 'f' }),
  F('Q = mcΔT', 'q = m*c*d', { q: 'heat', m: 'm', c: 'c', d: 'dT' }),
  F('Q = mL', 'q = m*l', { q: 'heat', m: 'm', l: 'L' }),
  F('PV = nRT', 'p*v = n*r*t', { p: 'pr', v: 'V', n: 'n', r: 'Rg', t: 'Tk' }),
  F('P₁V₁/T₁ = P₂V₂/T₂', 'p*v/t = q*w/s', { p: 'P1', v: 'V1', t: 'T1', q: 'P2', w: 'V2', s: 'T2' }),
  F('P₁V₁ = P₂V₂ (Boyle)', 'p*v = q*w', { p: 'P1', v: 'V1', q: 'P2', w: 'V2' }),
  F('V₁/T₁ = V₂/T₂ (Charles)', 'v/t = w/s', { v: 'V1', t: 'T1', w: 'V2', s: 'T2' }),
  F('P₁/T₁ = P₂/T₂ (pressure law)', 'p/t = q/s', { p: 'P1', t: 'T1', q: 'P2', s: 'T2' }),
  F('F = Gm₁m₂/r²', 'f = g*m*n/r^2', { f: 'F', g: 'G', m: 'm1', n: 'm2', r: 'r' }),
  F('F = mv²/r', 'f = m*v^2/r', { f: 'F', m: 'm', v: 'v', r: 'r' }),
  F('a = v²/r', 'a = v^2/r', { a: 'a', v: 'v', r: 'r' }, (c) => !c.accel),
  F('time of flight = 2u sin θ / g', 't = 2*u*sin(a)/g', { t: 'tf', u: 'u', a: 'ang', g: 'g' }),
  F('range = u² sin 2θ / g', 'r = u^2*sin(2*a)/g', { r: 'rng', u: 'u', a: 'ang', g: 'g' }),
  F('max height = (u sin θ)² / 2g', 'h = (u*sin(a))^2/(2*g)', { h: 'h', u: 'u', a: 'ang', g: 'g' }),
  F('1/f = 1/u + 1/v (lens)', '1/f = 1/u + 1/v', { f: 'fl', u: 'do', v: 'di' }),
  F('magnification = v/u', 'm = v/u', { m: 'M', v: 'di', u: 'do' }),
  F("Snell's law n₁ sin θ₁ = n₂ sin θ₂", 'n*sin(a) = m*sin(b)', { n: 'n1', a: 'th1', m: 'n2', b: 'th2' }),
  F('N = N₀ (½)^(t/T½)', 'n = m*0.5^(t/h)', { n: 'N', m: 'N0', t: 't', h: 'hl' }),
  F('moment = F × d', 'm = f*d', { m: 'mom', f: 'F', d: 'd' }),
  F('E = mc²', 'e = m*c^2', { e: 'E', m: 'm', c: 'cl' }),
];

// ------------------------------------------------------------------ text → quantities
const PREFIX: Record<string, number> = { k: 1e3, M: 1e6, G: 1e9, m: 1e-3, μ: 1e-6, u: 1e-6, n: 1e-9, c: 1e-2 };

interface Unit {
  re: RegExp;
  kind: 'length' | 'time' | 'velocity' | 'accel' | 'mass' | 'force' | 'energy' | 'power' | 'pressure' | 'voltage' | 'current' | 'resistance' | 'charge' | 'frequency' | 'tempC' | 'tempK' | 'volume' | 'area' | 'density' | 'springk' | 'shc' | 'latent' | 'angle' | 'mol' | 'percent';
  scale: number | ((v: number) => number);
}

const UNITS: Unit[] = [
  { re: /^(?:m\/s\^?2|m\/s²|ms\^?-2|m s\^?-2)/, kind: 'accel', scale: 1 },
  { re: /^(?:km\/h|kmh|kph|km\/hr)/, kind: 'velocity', scale: 1 / 3.6 },
  { re: /^(?:m\/s|ms\^?-1|m s\^?-1|metres? per second|meters? per second)/, kind: 'velocity', scale: 1 },
  { re: /^(?:kg\/m\^?3|kg\/m³|kgm\^?-3)/, kind: 'density', scale: 1 },
  { re: /^(?:g\/cm\^?3|g\/cm³|g\/ml)/, kind: 'density', scale: 1000 },
  { re: /^(?:n\/m|N\/m|N m\^?-1)\b/, kind: 'springk', scale: 1 },
  { re: /^(?:j\/kg ?°?c|J\/kg ?°?C|J\/kg ?K|J kg\^?-1 ?K\^?-1|J\/\(kg ?°?[CK]\)|J\/kg\/°?[CK])/i, kind: 'shc', scale: 1 },
  { re: /^(?:kJ\/kg)/, kind: 'latent', scale: 1000 },
  { re: /^(?:J\/kg)/, kind: 'latent', scale: 1 },
  { re: /^(?:m\^?3|m³|cubic met(?:re|er)s?)/, kind: 'volume', scale: 1 },
  { re: /^(?:cm\^?3|cm³|ml|mL)/, kind: 'volume', scale: 1e-6 },
  { re: /^(?:litres?|liters?|L|l|dm\^?3|dm³)\b/, kind: 'volume', scale: 1e-3 },
  { re: /^(?:m\^?2|m²|square met(?:re|er)s?)/, kind: 'area', scale: 1 },
  { re: /^(?:cm\^?2|cm²)/, kind: 'area', scale: 1e-4 },
  { re: /^(?:mm\^?2|mm²)/, kind: 'area', scale: 1e-6 },
  { re: /^(?:°C|ºC|degrees? c(?:elsius)?\b|c\b(?=.*temperat))/i, kind: 'tempC', scale: 1 },
  { re: /^(?:°|degrees?\b|deg\b)/, kind: 'angle', scale: Math.PI / 180 },
  { re: /^(?:K|kelvin)\b/, kind: 'tempK', scale: 1 },
  { re: /^(?:kWh)\b/, kind: 'energy', scale: 3.6e6 },
  { re: /^(?:eV)\b/, kind: 'energy', scale: 1.602e-19 },
  { re: /^([kMG]?)(?:J|joules?)\b/, kind: 'energy', scale: 1 },
  { re: /^([kMGm]?)(?:W|watts?)\b/, kind: 'power', scale: 1 },
  { re: /^([kM]?)(?:Pa|pascals?)\b/, kind: 'pressure', scale: 1 },
  { re: /^(?:atm)\b/, kind: 'pressure', scale: 101325 },
  { re: /^([kMm]?)(?:N|newtons?)\b/, kind: 'force', scale: 1 },
  { re: /^([kMmμu]?)(?:V|volts?)\b/, kind: 'voltage', scale: 1 },
  { re: /^([kmμu]?)(?:A|amps?|amperes?)\b/, kind: 'current', scale: 1 },
  { re: /^([kM]?)(?:Ω|ohms?)/, kind: 'resistance', scale: 1 },
  { re: /^([kMG]?)(?:Hz|hertz)\b/, kind: 'frequency', scale: 1 },
  { re: /^([mμun]?)(?:C|coulombs?)\b/, kind: 'charge', scale: 1 },
  { re: /^(?:kg|kilograms?)\b/, kind: 'mass', scale: 1 },
  { re: /^(?:g|grams?)\b/, kind: 'mass', scale: 1e-3 },
  { re: /^(?:mg)\b/, kind: 'mass', scale: 1e-6 },
  { re: /^(?:tonnes?|t)\b(?! ?=)/, kind: 'mass', scale: 1000 },
  { re: /^(?:km|kilomet(?:re|er)s?)\b/, kind: 'length', scale: 1000 },
  { re: /^(?:cm|centimet(?:re|er)s?)\b/, kind: 'length', scale: 0.01 },
  { re: /^(?:mm|millimet(?:re|er)s?)\b/, kind: 'length', scale: 0.001 },
  { re: /^(?:nm|nanomet(?:re|er)s?)\b/, kind: 'length', scale: 1e-9 },
  { re: /^(?:μm|um|microns?)\b/, kind: 'length', scale: 1e-6 },
  { re: /^(?:m|met(?:re|er)s?)\b/, kind: 'length', scale: 1 },
  { re: /^(?:ms|milliseconds?)\b/, kind: 'time', scale: 1e-3 },
  { re: /^(?:s|secs?|seconds?)\b/, kind: 'time', scale: 1 },
  { re: /^(?:mins?|minutes?)\b/, kind: 'time', scale: 60 },
  { re: /^(?:h|hrs?|hours?)\b/, kind: 'time', scale: 3600 },
  { re: /^(?:days?)\b/, kind: 'time', scale: 86400 },
  { re: /^(?:years?|yrs?)\b/, kind: 'time', scale: 3.156e7 },
  { re: /^(?:mol|moles?)\b/, kind: 'mol', scale: 1 },
  { re: /^%/, kind: 'percent', scale: 0.01 },
];

interface Found {
  value: number;
  kind: Unit['kind'];
  index: number;
  before: string;
  after: string;
  raw: string;
}

function normalise(s: string): string {
  const sup: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
  return s
    .replace(/[−–—]/g, '-')
    .replace(/(\d)\s*[×x*]\s*10\s*\^?\s*([⁻⁰¹²³⁴⁵⁶⁷⁸⁹-]*[⁰¹²³⁴⁵⁶⁷⁸⁹0-9]+)/g, (_, d, e) => `${d}e${e.replace(/./g, (c: string) => sup[c] ?? c)}`)
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/\s+/g, ' ');
}

function extract(text: string): Found[] {
  const out: Found[] = [];
  const re = /(-?\d+(?:\.\d+)?(?:e-?\d+)?)\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > 0 && /[A-Za-z]/.test(text[m.index - 1]) && !/\s/.test(text[m.index - 1])) continue; // e.g. CO2, m1
    const rest = text.slice(m.index + m[0].length);
    for (const u of UNITS) {
      const um = rest.match(u.re);
      if (!um) continue;
      let v = Number(m[1]);
      const pre = um[1];
      if (pre && PREFIX[pre]) v *= PREFIX[pre];
      v = typeof u.scale === 'function' ? u.scale(v) : v * u.scale;
      out.push({
        value: v,
        kind: u.kind,
        index: m.index,
        before: text.slice(Math.max(0, m.index - 60), m.index).toLowerCase(),
        after: rest.slice(um[0].length, um[0].length + 40).toLowerCase(),
        raw: `${m[1]} ${um[0]}`.trim(),
      });
      re.lastIndex = m.index + m[0].length + um[0].length;
      break;
    }
  }
  return out;
}

const near = (f: Found, re: RegExp) => {
  // Look only at the clause just before the number (and a little after).
  const before = f.before.split(/[,.;]| and | then | if /).pop() || '';
  return re.test(before) || re.test(f.after.split(/[,.;]/)[0].slice(0, 14));
};

function assign(found: Found[], lower: string): { known: Map<Q, number>; notes: string[]; ctx: Ctx } {
  const known = new Map<Q, number>();
  const notes: string[] = [];
  const set = (q: Q, v: number, f?: Found) => {
    known.set(q, v);
    if (f) notes.push(`${INFO[q].name} = ${f.raw}${fmtU(v, q) !== f.raw ? ` = ${fmtU(v, q)}` : ''}`);
  };
  const accel = /accelerat|decelerat|from rest|brakes|speeds up|slows down|uniformly|comes to (?:a )?(?:stop|rest)|thrown|projected|launched|dropped|falls|free fall|fired vertically/.test(lower) ||
    found.some((f) => f.kind === 'accel');
  const vels = found.filter((f) => f.kind === 'velocity');
  const lens = found.filter((f) => f.kind === 'length');
  const masses = found.filter((f) => f.kind === 'mass');
  const temps = found.filter((f) => f.kind === 'tempC' || f.kind === 'tempK');
  const pressures = found.filter((f) => f.kind === 'pressure');
  const vols = found.filter((f) => f.kind === 'volume');
  const energies = found.filter((f) => f.kind === 'energy');
  const optics = /lens|mirror|image|magnif/.test(lower);
  const gasLaw = /\bgas\b/.test(lower) && (pressures.length >= 2 || vols.length >= 2 || temps.length >= 2);

  for (const f of found) {
    switch (f.kind) {
      case 'velocity': {
        if (!accel) set('v', f.value, f);
        else if (near(f, /initial|starts? (?:at|with)|thrown|projected|launched|fired|kicked|hit|from$|from a speed|moving at|travell?ing at|speed of$/) && !near(f, /\bto$|reach|final/)) set('u', f.value, f);
        else if (vels.length >= 2 && vels[0] === f && !near(f, /final|reach/)) set('u', f.value, f);
        else set('v', f.value, f);
        break;
      }
      case 'accel':
        if (near(f, /\bg\b|gravit/)) set('g', f.value, f);
        else set('a', /decelerat|retard/.test(f.before) ? -Math.abs(f.value) : f.value, f);
        break;
      case 'length':
        if (near(f, /wavelength/)) set('lam', f.value, f);
        else if (near(f, /focal/)) set('fl', f.value, f);
        else if (optics && near(f, /object/)) set('do', f.value, f);
        else if (optics && near(f, /image/)) set('di', f.value, f);
        else if (near(f, /extension|extend|stretch|compress/)) set('x', f.value, f);
        else if (near(f, /radius|orbit|apart|separat|between (?:their|the) cent/)) set('r', f.value, f);
        else if (near(f, /height|high|tall|lifted|raised|climb|deep|depth|dropped|falls?|cliff|above|below|up to/) || /\bhigh\b|\btall\b|\bdeep\b/.test(f.after.slice(0, 8))) {
          set('h', f.value, f);
          if (accel && !known.has('d')) known.set('d', f.value);
        } else if (near(f, /pivot|from the (?:hinge|fulcrum)|perpendicular/)) set('d', f.value, f);
        else set(lens.length > 1 && known.has('d') ? 'h' : 'd', f.value, f);
        break;
      case 'time':
        if (near(f, /half[- ]?life/)) set('hl', f.value, f);
        else if (near(f, /period/)) set('T', f.value, f);
        else set('t', f.value, f);
        break;
      case 'mass':
        if (masses.length >= 2 && /gravitat|attract/.test(lower)) set(masses[0] === f ? 'm1' : 'm2', f.value, f);
        else if (!known.has('m')) set('m', f.value, f);
        break;
      case 'force':
        set('F', f.value, f);
        break;
      case 'energy':
        if (near(f, /kinetic/)) set('KE', f.value, f);
        else if (near(f, /potential|gpe/)) set('GPE', f.value, f);
        else if (near(f, /input|supplied|consum|uses?/) && energies.length >= 2) set('Ein', f.value, f);
        else if (near(f, /useful|output/)) set('Eout', f.value, f);
        else if (near(f, /work/)) set('work', f.value, f);
        else if (near(f, /heat|thermal/)) set('heat', f.value, f);
        else set('E', f.value, f);
        break;
      case 'power':
        set('P', f.value, f);
        break;
      case 'pressure':
        if (gasLaw) set(pressures[0] === f ? 'P1' : 'P2', f.value, f);
        else set('pr', f.value, f);
        break;
      case 'volume':
        if (gasLaw) set(vols[0] === f ? 'V1' : 'V2', f.value, f);
        else set('V', f.value, f);
        break;
      case 'area':
        set('A', f.value, f);
        break;
      case 'density':
        set('rho', f.value, f);
        break;
      case 'springk':
        set('k', f.value, f);
        break;
      case 'shc':
        set('c', f.value, f);
        break;
      case 'latent':
        set('L', f.value, f);
        break;
      case 'voltage':
        set('Vv', f.value, f);
        break;
      case 'current':
        set('I', f.value, f);
        break;
      case 'resistance':
        set('R', f.value, f);
        break;
      case 'charge':
        set('q', f.value, f);
        break;
      case 'frequency':
        set('f', f.value, f);
        break;
      case 'mol':
        set('n', f.value, f);
        break;
      case 'percent':
        if (/efficien/.test(lower)) set('eff', f.value, f);
        break;
      case 'angle':
        if (/refract|snell|incidence/.test(lower)) set(near(f, /refract/) ? 'th2' : 'th1', f.value, f);
        else set('ang', f.value, f);
        break;
      case 'tempC':
      case 'tempK':
        break;
    }
  }
  // Temperatures: a change (from X to Y / rise of X) or absolute temperatures for gases.
  if (temps.length) {
    const toK = (f: Found) => (f.kind === 'tempC' ? f.value + 273.15 : f.value);
    if (gasLaw && temps.length >= 2) {
      known.set('T1', toK(temps[0]));
      known.set('T2', toK(temps[1]));
      notes.push(`T₁ = ${temps[0].raw} = ${fmt(toK(temps[0]))} K, T₂ = ${temps[1].raw} = ${fmt(toK(temps[1]))} K (gas laws need kelvin)`);
    } else if (temps.length >= 2) {
      const dT = Math.abs(temps[1].value - temps[0].value);
      known.set('dT', dT);
      notes.push(`temperature change ΔT = ${temps[1].raw} - ${temps[0].raw} = ${fmt(dT)} °C`);
    } else if (/rise|increase|change|by\b|heated by|cooled by|raise/.test(temps[0].before)) {
      known.set('dT', temps[0].value);
      notes.push(`ΔT = ${temps[0].raw}`);
    } else {
      known.set('Tk', toK(temps[0]));
      notes.push(`temperature = ${temps[0].raw}${temps[0].kind === 'tempC' ? ` = ${fmt(toK(temps[0]))} K` : ''}`);
    }
  }
  // Implicit values.
  if (/from rest|starts? from rest|initially at rest|is dropped|dropped from|released from rest|falls from/.test(lower) && !known.has('u')) {
    known.set('u', 0);
    notes.push('starts from rest, so initial velocity u = 0 m/s');
  }
  if (/comes? to (?:a )?(?:stop|rest|halt)|stops\b|brought to rest/.test(lower) && !known.has('v')) {
    if (vels.length === 1 && known.has('v')) {
      known.set('u', known.get('v')!);
      known.delete('v');
    }
    known.set('v', 0);
    notes.push('comes to rest, so final velocity v = 0 m/s');
  }
  const gMatch = lower.match(/g\s*=\s*(\d+(?:\.\d+)?)/);
  const g = gMatch ? Number(gMatch[1]) : 9.8;
  if (!known.has('g')) known.set('g', g);
  const vertical = /dropped|falls?\b|free ?fall|thrown (?:straight )?(?:up|upward|vertically)|fired vertically|projected (?:vertically|upwards)|vertically upwards/.test(lower) && !known.has('ang');
  if (vertical && !known.has('a')) {
    const up = /up|upward|vertically/.test(lower) && !/dropped|falls/.test(lower);
    known.set('a', up ? -g : g);
    notes.push(`${up ? 'moving up against gravity, so a = -g' : 'falling freely, so a = g'} = ${up ? -g : g} m/s²`);
    if (up && /max(?:imum)? height|how high|highest point/.test(lower) && !known.has('v')) {
      known.set('v', 0);
      notes.push('at the highest point the velocity is 0 m/s');
    }
  }
  if (/light|electromagnetic|photon|radio wave|x-ray|microwave|gamma/.test(lower)) known.set('cl', 3e8);
  if (/e ?= ?mc|mass.energy|converted (?:completely )?into energy/.test(lower)) known.set('cl', 3e8);
  if (/photon|planck|quantum/.test(lower)) known.set('hP', 6.626e-34);
  known.set('G', 6.674e-11);
  if (/\bgas\b/.test(lower)) known.set('Rg', 8.314);
  if (/water/.test(lower) && /heat|warm|temperature/.test(lower) && !known.has('c')) {
    known.set('c', 4200);
    notes.push('specific heat capacity of water c = 4200 J/(kg °C)');
  }
  return { known, notes, ctx: { accel: accel || vertical } };
}

// ------------------------------------------------------------------ targets
const TARGETS: [RegExp, Q][] = [
  [/image distance|where .* image|position of the image/, 'di'],
  [/focal length/, 'fl'],
  [/acceleration|deceleration|retardation|how quickly .* accelerat/, 'a'],
  [/(?:final|maximum) (?:velocity|speed)|speed (?:just )?before (?:it )?hit|velocity (?:just )?before|how fast .* (?:hit|land|when it)|speed (?:at|on) (?:impact|landing)|velocity reached|speed reached/, 'v'],
  [/initial (?:velocity|speed)|launch speed|speed (?:it )?was thrown/, 'u'],
  [/time of flight|how long .* in the air/, 'tf'],
  [/how long|time taken|what time|the time|how much time/, 't'],
  [/maximum height|max height|how high|highest point|height/, 'h'],
  [/horizontal distance|range|how far .* land/, 'rng'],
  [/how far|distance|displacement/, 'd'],
  [/how fast|speed|velocity/, 'v'],
  [/kinetic energy|\bke\b/, 'KE'],
  [/potential energy|\bgpe\b|\bpe\b/, 'GPE'],
  [/elastic (?:potential )?energy|energy stored in the spring/, 'EPE'],
  [/work done|how much work|the work/, 'work'],
  [/how much (?:heat|thermal)|heat energy|heat (?:needed|required|supplied)|energy (?:needed|required) to (?:heat|warm|melt|boil)/, 'heat'],
  [/specific heat/, 'c'],
  [/latent heat/, 'L'],
  [/efficiency/, 'eff'],
  [/useful (?:energy|output)/, 'Eout'],
  [/power|how many watts|rate of (?:doing work|energy)/, 'P'],
  [/momentum/, 'p'],
  [/weight|force|how hard|tension|thrust|attraction/, 'F'],
  [/pressure/, 'pr'],
  [/density/, 'rho'],
  [/spring constant|stiffness/, 'k'],
  [/extension|how far .* stretch/, 'x'],
  [/current/, 'I'],
  [/voltage|potential difference|p\.?d\.?|emf/, 'Vv'],
  [/resistance/, 'R'],
  [/charge/, 'q'],
  [/frequency/, 'f'],
  [/wavelength/, 'lam'],
  [/period/, 'T'],
  [/magnification/, 'M'],
  [/angle of refraction/, 'th2'],
  [/(?:energy|how much energy)/, 'E'],
  [/mass|how heavy/, 'm'],
  [/volume/, 'V'],
  [/temperature/, 'Tk'],
  [/moment|turning effect|torque/, 'mom'],
  [/remain|left after|how much .* left/, 'N'],
];

function findTargets(lower: string, known: Map<Q, number>): Q[] {
  const ask = lower.match(/(?:calculate|find|determine|work out|what (?:is|was|will be|are)|how (?:much|many|far|long|fast|high)|state|compute|estimate|show that)[\s\S]*$/);
  const region = ask ? ask[0] : lower.split(/[.!]\s/).pop() || lower;
  const hits: { q: Q; i: number }[] = [];
  let rest = region;
  for (const [re, q] of TARGETS) {
    const m = rest.match(re);
    if (m && m.index !== undefined) {
      if (!hits.some((h) => h.q === q)) hits.push({ q, i: m.index });
      rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length);
    }
  }
  const gas = /\bgas\b/.test(lower);
  return hits
    .sort((a, b) => a.i - b.i)
    .map((h) => {
      if (gas && h.q === 'V' && known.has('V1')) return 'V2' as Q;
      if (gas && h.q === 'pr' && known.has('P1')) return 'P2' as Q;
      if (gas && h.q === 'Tk' && known.has('T1')) return 'T2' as Q;
      if (h.q === 'h' && !/height|high/.test(lower)) return 'd' as Q;
      return h.q;
    })
    .filter((q) => !known.has(q) || q === 'F');
}

// ------------------------------------------------------------------ solving
const parsed = new Map<string, [Node, Node]>();
function sides(f: Formula): [Node, Node] {
  if (!parsed.has(f.eq)) {
    const [l, r] = f.eq.split('=');
    parsed.set(f.eq, [parse(l)!, parse(r)!]);
  }
  return parsed.get(f.eq)!;
}

function solveFor(f: Formula, target: Q, known: Map<Q, number>): number | null {
  const [l, r] = sides(f);
  const ph = Object.entries(f.map).find(([, q]) => q === target)![0];
  const env: Record<string, number> = {};
  for (const [p, q] of Object.entries(f.map)) if (q !== target) env[p] = known.get(q)!;
  const fx = (x: number) => evaluate(l, { ...env, [ph]: x }) - evaluate(r, { ...env, [ph]: x });
  // Scan positive then negative magnitudes on a log grid, then bisect.
  const roots: number[] = [];
  if (Math.abs(fx(0)) < 1e-12) roots.push(0);
  for (const sign of [1, -1]) {
    let prevX = sign * 1e-40;
    let prevY = fx(prevX);
    for (let e = -40; e <= 40; e += 0.05) {
      const x = sign * Math.pow(10, e);
      const y = fx(x);
      if (Number.isFinite(prevY) && Number.isFinite(y) && prevY * y < 0) {
        let a = prevX;
        let b = x;
        let fa = prevY;
        for (let k = 0; k < 200; k++) {
          const mid = (a + b) / 2;
          const fm = fx(mid);
          if (fa * fm <= 0) b = mid;
          else {
            a = mid;
            fa = fm;
          }
        }
        const root = (a + b) / 2;
        const scale = Math.max(1e-30, ...Object.values(env).map(Math.abs), Math.abs(root));
        if (Math.abs(fx(root)) < 1e-6 * scale * scale + 1e-9) roots.push(root);
      }
      prevX = x;
      prevY = y;
    }
  }
  if (!roots.length) return null;
  // Prefer a positive root for quantities that can't be negative; otherwise the smallest magnitude.
  const signed = ['a', 'u', 'v', 'd', 'work', 'th1', 'th2', 'ang', 'di', 'fl', 'M', 'p'].includes(target);
  const pos = roots.filter((x) => x > 0);
  if (pos.length && (!signed || target === 'd')) return Math.min(...pos);
  if (target === 'v' || target === 'u') return roots.find((x) => x >= 0) ?? roots[0];
  return roots.sort((a, b) => Math.abs(a) - Math.abs(b))[0];
}

interface Derivation {
  q: Q;
  formula: Formula;
  inputs: Q[];
  value: number;
}

function chain(known: Map<Q, number>, targets: Q[], ctx: Ctx): Map<Q, Derivation> | null {
  const derived = new Map<Q, Derivation>();
  const have = new Map(known);
  for (let round = 0; round < 4 && !targets.every((t) => have.has(t)); round++) {
    let progress = false;
    for (const f of BANK) {
      if (f.when && !f.when(ctx)) continue;
      const qs = [...new Set(Object.values(f.map))];
      const missing = qs.filter((q) => !have.has(q));
      if (missing.length !== 1) continue;
      const target = missing[0];
      // Don't invent masses, constants or settings from unrelated formulas.
      if (['g', 'G', 'cl', 'hP', 'Rg'].includes(target)) continue;
      const v = solveFor(f, target, have);
      if (v === null || !Number.isFinite(v)) continue;
      have.set(target, v);
      derived.set(target, { q: target, formula: f, inputs: qs.filter((q) => q !== target), value: v });
      progress = true;
      if (targets.every((t) => have.has(t))) break;
    }
    if (!progress) break;
  }
  return targets.every((t) => have.has(t)) ? derived : null;
}

// ------------------------------------------------------------------ formatting
function fmt(x: number): string {
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e5 || a < 1e-3) {
    const [m, e] = x.toExponential(2).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return String(parseFloat(x.toPrecision(4)));
}

function fmtU(v: number, q: Q): string {
  if (q === 'ang' || q === 'th1' || q === 'th2') return `${fmt((v * 180) / Math.PI)}°`;
  if (q === 'eff') return `${fmt(v * 100)}%`;
  const u = INFO[q].unit;
  return `${fmt(v)}${u ? ' ' + u : ''}`;
}

const sym = (q: Q) => (({ d: 's', h: 'h', lam: 'λ', Vv: 'V', pr: 'P', rho: 'ρ', dT: 'ΔT', work: 'W', heat: 'Q', Tk: 'T', ang: 'θ', eff: 'efficiency', rng: 'range', tf: 'time of flight', hl: 'T½' }) as Partial<Record<Q, string>>)[q] || q;

// ------------------------------------------------------------------ special cases
function resistors(lower: string): SolverResult | null {
  if (!/resist/.test(lower) || !/series|parallel/.test(lower)) return null;
  const vals = [...lower.matchAll(/(\d+(?:\.\d+)?)\s*(k)?\s*(?:ω|ohms?|Ω)/gi)].map((m) => Number(m[1]) * (m[2] ? 1000 : 1));
  if (vals.length < 2) return null;
  const parallel = /parallel/.test(lower) && !/series/.test(lower);
  const steps: string[] = [];
  let R: number;
  if (parallel) {
    steps.push(`In parallel: 1/R = ${vals.map((v) => `1/${fmt(v)}`).join(' + ')}`);
    const inv = vals.reduce((a, v) => a + 1 / v, 0);
    steps.push(`1/R = ${fmt(inv)}, so R = 1 ÷ ${fmt(inv)}`);
    R = 1 / inv;
  } else {
    steps.push(`In series the resistances add: R = ${vals.map(fmt).join(' + ')}`);
    R = vals.reduce((a, v) => a + v, 0);
  }
  let answer = `Total resistance = ${fmt(R)} Ω`;
  const V = lower.match(/(\d+(?:\.\d+)?)\s*v\b/);
  if (V && /current/.test(lower)) {
    steps.push(`Current I = V / R = ${V[1]} V ÷ ${fmt(R)} Ω = ${fmt(Number(V[1]) / R)} A`);
    answer += `, current = ${fmt(Number(V[1]) / R)} A`;
  }
  return { title: `Resistors in ${parallel ? 'parallel' : 'series'}`, steps, answer, subject: 'physics' };
}

const CONSTANTS: [RegExp, string][] = [
  [/speed of light/, 'The speed of light in a vacuum is c = 3.00 × 10^8 m/s (exactly 299,792,458 m/s).'],
  [/(?:value of|what is) g\b|acceleration (?:due to|of) (?:gravity|free fall)|gravitational field strength (?:on|at) (?:the )?earth/, 'g ≈ 9.8 m/s² (9.81 m/s²) at the Earth\'s surface, often rounded to 10 m/s² in school problems.'],
  [/planck'?s? constant/, "Planck's constant h = 6.626 × 10^-34 J s."],
  [/gravitational constant|\bbig g\b|universal gravitation(?:al)? constant/, 'The gravitational constant G = 6.674 × 10^-11 N m²/kg².'],
  [/avogadro/, "Avogadro's constant N_A = 6.022 × 10^23 per mole."],
  [/charge (?:of|on) an? electron|elementary charge/, 'The charge of an electron is -1.602 × 10^-19 C.'],
  [/mass of an? electron/, 'The mass of an electron is 9.109 × 10^-31 kg.'],
  [/mass of an? proton/, 'The mass of a proton is 1.673 × 10^-27 kg.'],
  [/speed of sound/, 'The speed of sound in air is about 343 m/s at 20 °C (roughly 330 m/s at 0 °C).'],
  [/gas constant/, 'The molar gas constant R = 8.314 J/(mol K).'],
];

// ------------------------------------------------------------------ main
export function solvePhysics(input: string): SolverResult | null {
  const text = normalise(input);
  const lower = text.toLowerCase();
  try {
    for (const [re, ans] of CONSTANTS) {
      if (re.test(lower) && text.length < 80 && !/\d/.test(text.replace(/10\^?-?\d+/, ''))) {
        return { title: 'Physical constant', steps: [], answer: ans, subject: 'physics' };
      }
    }
    const r = resistors(lower);
    if (r) return r;

    const found = extract(text);
    // A real word problem has at least one physical quantity with a unit.
    if (!found.length) return null;
    if (/\b(?:convert|in (?:miles|km|feet|inches|pounds|kg|celsius|fahrenheit))\b/.test(lower) && found.length === 1) return null;
    const { known, notes, ctx } = assign(found, lower);
    const targets = findTargets(lower, known);
    if (!targets.length) return null;

    const derived = chain(known, targets, ctx);
    if (!derived) return null;

    const steps: string[] = ['Given:'];
    notes.forEach((n) => steps.push(`  ${n}`));
    // Only show derivations that the targets depend on, in order.
    const needed: Derivation[] = [];
    const visit = (q: Q) => {
      const d = derived.get(q);
      if (!d || needed.includes(d)) return;
      d.inputs.forEach(visit);
      needed.push(d);
    };
    targets.forEach(visit);
    const usesG = needed.some((d) => d.inputs.includes('g')) && !notes.some((n) => /gravit|= g/.test(n));
    if (usesG) steps.push(`  g = ${known.get('g')} m/s² (Earth's gravity)`);
    for (const d of needed) {
      steps.push(`Find ${INFO[d.q].name} using ${d.formula.name}:`);
      const subs = d.inputs
        .filter((q) => !['G'].includes(q) || d.formula.name.includes('G'))
        .map((q) => `${sym(q)} = ${fmtU(derived.get(q)?.value ?? known.get(q)!, q)}`)
        .join(', ');
      steps.push(`  substitute ${subs}`);
      steps.push(`  ${sym(d.q)} = ${fmtU(d.value, d.q)}`);
    }
    const answer = targets.map((q) => `${INFO[q].name[0].toUpperCase() + INFO[q].name.slice(1)} = ${fmtU(derived.get(q)!.value, q)}`).join('; ');
    const neg = targets.find((q) => q === 'a' && derived.get(q)!.value < 0);
    return {
      title: 'Physics problem',
      steps: neg ? [...steps, 'The negative acceleration means it is slowing down (deceleration).'] : steps,
      answer,
      spoken: answer.replace(/ m\/s²/g, ' metres per second squared').replace(/ m\/s/g, ' metres per second'),
      subject: 'physics',
    };
  } catch {
    return null;
  }
}
