/**
 * High-Yield Academic Study Guide Engine
 * Functions 100% offline via local pedagogical heuristics and enhanced via server API when online.
 */

export interface StudyGuideResult {
  topic: string;
  title: string;
  executiveSummary: string;
  corePillars: Array<{
    concept: string;
    explanation: string;
    highYieldNote?: string;
  }>;
  mustMemorizeFormulas: string[];
  commonExamTraps: string[];
  mnemonics: string[];
  practiceDrills: Array<{
    question: string;
    answer: string;
  }>;
  cramStrategy?: string;
  isOfflineFallback?: boolean;
}

/**
 * Checks if user message is asking for a study guide
 */
export function parseStudyGuideIntent(text: string): { topic: string } | null {
  const clean = text.trim();

  // Pattern 1: (create|make|generate|build) (a|the)? study guide (for|on|about) [topic]
  const p1 = clean.match(/(?:create|make|generate|build|write|give me)(?:\s+a)?\s+study\s+guide\s+(?:for|on|about)\s+(.+)/i);
  if (p1 && p1[1]) {
    return { topic: p1[1].trim().replace(/[?!.]+$/, '') };
  }

  // Pattern 2: study guide (for|on|about) [topic]
  const p2 = clean.match(/^study\s+guide\s+(?:for|on|about)\s+(.+)/i);
  if (p2 && p2[1]) {
    return { topic: p2[1].trim().replace(/[?!.]+$/, '') };
  }

  // Pattern 3: study guide [topic]
  const p3 = clean.match(/^study\s+guide[:\s]+(.+)/i);
  if (p3 && p3[1]) {
    return { topic: p3[1].trim().replace(/[?!.]+$/, '') };
  }

  return null;
}

/**
 * Generates an elite study guide (Offline Heuristics + Online Boost)
 */
export async function generateStudyGuide(topic: string): Promise<StudyGuideResult> {
  const cleanTopic = topic.trim();

  // 1. Try Online API if connected
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/api/study-guide', {
        method: 'POST',
        // Fail fast on weak/captive connections so the offline engine takes over.
        signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: cleanTopic }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.title && data.corePillars) {
          return {
            ...data,
            isOfflineFallback: false,
          };
        }
      }
    } catch (err) {
      console.warn('Online study guide route unreachable, using offline academic engine:', err);
    }
  }

  // 2. 100% Offline Academic Synthesis Engine
  return generateOfflineStudyGuide(cleanTopic);
}

function generateOfflineStudyGuide(topic: string): StudyGuideResult {
  const lower = topic.toLowerCase();

  // Calculus / Math
  if (/calculus|derivative|integral|limit|linear algebra|matrix|algebra/i.test(lower)) {
    return {
      topic,
      title: `Master Study Guide: ${topic.toUpperCase()} (High-Yield)`,
      executiveSummary: `${topic} analyzes the mathematical mechanics of continuous change and system transformation. Success on exams requires decomposing problems into fundamental theorems before executing mechanical steps.`,
      corePillars: [
        {
          concept: 'Fundamental Theorem of Calculus',
          explanation: 'Connects differentiation and integration as inverse operations: d/dx ∫[a to x] f(t)dt = f(x).',
          highYieldNote: 'Guaranteed 10-15% of free-response questions.'
        },
        {
          concept: 'Chain Rule & Rate of Change',
          explanation: 'd/dx [f(g(x))] = f\'(g(x)) * g\'(x). Always differentiate the outer envelope while preserving the inner core.',
          highYieldNote: 'Test writers love nesting 3+ functions to catch careless arithmetic.'
        },
        {
          concept: 'Optimization & Critical Points',
          explanation: 'Set the first derivative to zero (f\'(x) = 0 or undefined). Verify local extremum using the second derivative test (f\'\'(x) > 0 for concave up/minimum).',
          highYieldNote: 'Never forget to test boundary domain endpoints on closed intervals [a, b].'
        }
      ],
      mustMemorizeFormulas: [
        'Power Rule: d/dx [x^n] = n*x^(n-1)',
        'Product Rule: (u*v)\' = u\'*v + u*v\'',
        'Quotient Rule: (u/v)\' = (u\'*v - u*v\') / v^2',
        'Integration by Parts: ∫ u dv = u*v - ∫ v du',
        'L\'Hôpital\'s Rule: If lim f(x)/g(x) = 0/0 or ∞/∞, lim = lim f\'(x)/g\'(x)'
      ],
      commonExamTraps: [
        'Forgetting the +C constant of integration on indefinite integrals (instant point deduction).',
        'Applying L\'Hôpital\'s Rule when the limit is NOT indeterminate (e.g., plugging into 1/0).',
        'Neglecting the chain rule factor when differentiating trigonometric arguments (e.g. sin(3x) -> 3cos(3x)).'
      ],
      mnemonics: [
        '"Low d-High minus High d-Low, over the square of what\'s below" (Quotient Rule)',
        '"LIPET" for Integration by Parts: Logarithmic, Inverse trig, Polynomial, Exponential, Trigonometric (order to choose u).'
      ],
      practiceDrills: [
        {
          question: 'Find dy/dx for y = ln(x^2 + 4).',
          answer: 'By Chain Rule: dy/dx = (1 / (x^2 + 4)) * d/dx[x^2 + 4] = 2x / (x^2 + 4).'
        },
        {
          question: 'Evaluate ∫ x * e^x dx.',
          answer: 'Let u = x (du = dx), dv = e^x dx (v = e^x). ∫ u dv = x*e^x - ∫ e^x dx = x*e^x - e^x + C.'
        }
      ],
      cramStrategy: 'Review derivative rules and boundary condition checks 30 minutes before entering the exam.',
      isOfflineFallback: true,
    };
  }

  // Biology / Medicine
  if (/biology|cell|dna|genetics|photosynthesis|mitosis|evolution|biochem/i.test(lower)) {
    return {
      topic,
      title: `High-Yield Review: ${topic.toUpperCase()} (Core Exam Focus)`,
      executiveSummary: `Biology exam questions reward understanding structural hierarchies and regulatory feedback loops rather than memorizing isolated vocabulary in a vacuum.`,
      corePillars: [
        {
          concept: 'Central Dogma of Molecular Biology',
          explanation: 'DNA replication -> Transcription to mRNA in the nucleus -> Translation to polypeptide at the ribosome.',
          highYieldNote: 'Questions test reading directionality (5\' to 3\') and complementary base pairing.'
        },
        {
          concept: 'Chemiosmosis & ATP Synthesis',
          explanation: 'Proton gradient created across inner mitochondrial/thylakoid membranes powers ATP Synthase turbine.',
          highYieldNote: 'High frequency on AP/MCAT multiple-choice sections.'
        },
        {
          concept: 'Negative vs Positive Feedback Loops',
          explanation: 'Negative feedback restores homeostasis (e.g., insulin/glucagon blood glucose). Positive feedback amplifies response toward an endpoint (e.g., oxytocin in childbirth).',
          highYieldNote: 'Look for the trigger and whether the output opposes or intensifies the initial change.'
        }
      ],
      mustMemorizeFormulas: [
        'Photosynthesis: 6CO2 + 6H2O + Light -> C6H12O6 + 6O2',
        'Cellular Respiration: C6H12O6 + 6O2 -> 6CO2 + 6H2O + ~36 ATP',
        'Hardy-Weinberg Equilibrium: p + q = 1 and p^2 + 2pq + q^2 = 1',
        'Base Pairing: A=T (2 hydrogen bonds), G≡C (3 hydrogen bonds)'
      ],
      commonExamTraps: [
        'Confusing Mitosis (produces 2 identical diploid daughter cells) with Meiosis (produces 4 genetically distinct haploid gametes).',
        'Reading mRNA codons backwards—always transcribe 5\' -> 3\'.',
        'Forgetting that dominant alleles do NOT automatically increase in frequency without natural selection.'
      ],
      mnemonics: [
        '"PMAT" for Cell Division Stages: Prophase, Metaphase, Anaphase, Telophase.',
        '"OIL RIG": Oxidation Is Loss of electrons, Reduction Is Gain of electrons.'
      ],
      practiceDrills: [
        {
          question: 'If a population is in Hardy-Weinberg equilibrium and 9% show a recessive phenotype (q^2 = 0.09), what percentage are heterozygous carriers (2pq)?',
          answer: 'q = √0.09 = 0.3. Since p + q = 1, p = 0.7. Heterozygotes (2pq) = 2 * (0.7) * (0.3) = 0.42 (42%).'
        }
      ],
      cramStrategy: 'Sketch out the flow of electrons in cellular respiration and memorize the 5 Hardy-Weinberg conditions.',
      isOfflineFallback: true,
    };
  }

  // Physics
  if (/physics|newton|force|velocity|thermodynamics|quantum|electric|gravity/i.test(lower)) {
    return {
      topic,
      title: `Elite Examination Guide: ${topic.toUpperCase()}`,
      executiveSummary: `Physics questions are solved by drawing free-body diagrams, identifying conserved quantities (Energy, Momentum, Charge), and setting up clean coordinate frames.`,
      corePillars: [
        {
          concept: 'Conservation of Mechanical Energy',
          explanation: 'E_total = Kinetic (1/2 mv^2) + Potential (mgh + 1/2 kx^2) = Constant in isolated conservative systems.',
          highYieldNote: 'Energy conservation usually solves problems 3x faster than kinematics equations.'
        },
        {
          concept: 'Newton\'s Second Law & Free Body Balance',
          explanation: '∑F = m*a. Decompose vectors into orthogonal x and y axes before writing equations.',
          highYieldNote: 'Normal force is NOT always equal to mg (e.g. on inclined planes N = mg*cos(θ)).'
        },
        {
          concept: 'Work-Energy Theorem',
          explanation: 'Work = Force * displacement * cos(θ) = Change in Kinetic Energy (ΔK).',
          highYieldNote: 'Forces perpendicular to displacement (like magnetic Lorentz force or normal force) do zero work.'
        }
      ],
      mustMemorizeFormulas: [
        'Kinematics: v = v0 + at | x = x0 + v0*t + 1/2*a*t^2 | v^2 = v0^2 + 2a*Δx',
        'Newton\'s 2nd Law: F_net = m*a',
        'Kinetic Energy: K = 1/2*m*v^2 | Gravitational PE: U = m*g*h',
        'Momentum: p = m*v | Impulse = F*Δt = Δp'
      ],
      commonExamTraps: [
        'Forgetting sign conventions when setting up coordinate axes (e.g. downward acceleration as negative).',
        'Using kinematics equations when acceleration is NOT constant.',
        'Assuming normal force always opposes gravity on an incline.'
      ],
      mnemonics: [
        '"F = ma": "Force makes acceleration"',
        '"PE = mgh": "Potential Energy Makes Ground Harder"'
      ],
      practiceDrills: [
        {
          question: 'A 2 kg mass drops from a height of 5 meters. What is its velocity just before hitting the ground? (g = 9.8 m/s^2)',
          answer: 'By Conservation of Energy: mgh = 1/2 mv^2 -> v = √(2gh) = √(2 * 9.8 * 5) = √98 ≈ 9.9 m/s.'
        }
      ],
      cramStrategy: 'Redraw every vector on a clean free-body diagram and verify units on every answer.',
      isOfflineFallback: true,
    };
  }

  // General / Universal Study Guide
  return {
    topic,
    title: `Comprehensive High-Yield Study Guide: ${topic.toUpperCase()}`,
    executiveSummary: `Structured academic breakdown of ${topic}. Focus on mastering core definitions, underlying mechanisms, and common test-maker distractor traps.`,
    corePillars: [
      {
        concept: 'Foundational First Principles',
        explanation: `Identify the irreducible axioms of ${topic} that cannot be simplified any further.`,
        highYieldNote: 'Master the vocabulary and core operational definitions first.'
      },
      {
        concept: 'Inter-Variable Dynamics',
        explanation: `Analyze how changes in primary inputs affect systemic outputs in ${topic}.`,
        highYieldNote: 'Exam questions test cause-and-effect relationships rather than isolated trivia.'
      },
      {
        concept: 'Synthesis and Application',
        explanation: `Combine multiple sub-concepts to solve novel edge-case scenarios under timed constraints.`,
        highYieldNote: 'Eliminate 2 obvious distractor answers immediately on multiple choice.'
      }
    ],
    mustMemorizeFormulas: [
      'Core Definition & Scope of ' + topic,
      'Primary Governing Relationship / Equation',
      'Key Historical or Empirical Milestones'
    ],
    commonExamTraps: [
      'Selecting an answer choice that is factually true in isolation, but does NOT answer the specific question asked.',
      'Rushing through negative phrasing (e.g. "All of the following EXCEPT...", "Which is NOT...").',
      'Over-complicating straightforward conceptual questions.'
    ],
    mnemonics: [
      '"Read the stem twice, highlight the constraint, eliminate the extremes."',
      '"Anchor first, calculate second, verify units last."'
    ],
    practiceDrills: [
      {
        question: `What is the single most critical defining principle of ${topic}?`,
        answer: 'Deconstruct into its core axioms and verify how it interacts with boundary conditions.'
      }
    ],
    cramStrategy: 'Review your high-yield summary sheet and test traps 1 hour before test time.',
    isOfflineFallback: true,
  };
}
