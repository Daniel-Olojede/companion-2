/**
 * Offline essay writer. Plans the essay (thesis, main points, conclusion)
 * and then has the on-device brain write it one paragraph at a time, which
 * small models handle far better than one long free-form answer. Uses notes
 * from the user's own files when they're relevant. Without a brain it still
 * produces a structured essay from a plan the user can build on.
 */
import { generateWithBrain, getBrainModel, isBrainAvailable } from './localBrain';
import type { LocalContextPassage } from './localBrain';

export type EssayType = 'argumentative' | 'descriptive' | 'narrative' | 'expository' | 'reflective' | 'letter' | 'speech';

export interface EssayIntent {
  topic: string;
  type: EssayType;
  words: number;
}

export function parseEssayIntent(text: string): EssayIntent | null {
  const t = text.trim().replace(/[.?!]+$/, '');
  const m = t.match(
    /^(?:can you |could you |please |help me )*(?:write|compose|draft|create|give me|generate|make)\s+(?:me\s+)?(?:an?\s+)?(?:(\d{2,4})[- ]words?\s+)?(?:(short|long|brief|detailed)\s+)?(?:(argumentative|persuasive|discursive|descriptive|narrative|expository|informative|explanatory|reflective|opinion)\s+)?(essay|composition|article|speech|letter|story)\b(?:\s+of\s+(?:about\s+)?(\d{2,4})\s+words)?\s*(?:on|about|titled|called|for|regarding|discussing)?\s*[:"“]?\s*(.+?)["”]?(?:\s*(?:in|with|of)\s+(?:about\s+)?(\d{2,4})\s+words)?$/i
  );
  if (!m || !m[6] || m[6].split(/\s+/).length > 30) return null;
  const words = Number(m[1] || m[5] || m[7]) || (m[2] && /short|brief/i.test(m[2]) ? 250 : m[2] ? 700 : 450);
  const kind = (m[3] || '').toLowerCase();
  const form = m[4].toLowerCase();
  const type: EssayType =
    form === 'letter' ? 'letter'
    : form === 'speech' ? 'speech'
    : form === 'story' || kind === 'narrative' ? 'narrative'
    : /argument|persuasive|discursive|opinion/.test(kind) ? 'argumentative'
    : kind === 'descriptive' ? 'descriptive'
    : kind === 'reflective' ? 'reflective'
    : /should|must|vs\.?|versus|better|advantages|disadvantages|for and against|good or bad|agree|disagree/i.test(m[6]) ? 'argumentative'
    : 'expository';
  return { topic: m[6].replace(/^the topic\s+/i, '').trim(), type, words: Math.min(1500, Math.max(150, words)) };
}

interface Plan {
  title: string;
  thesis: string;
  points: string[];
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function defaultPoints(topic: string, type: EssayType): string[] {
  switch (type) {
    case 'argumentative':
      return [`the strongest reasons in favour of ${topic}`, `the main arguments against ${topic} and why they fall short`, `what a fair, practical position on ${topic} looks like`];
    case 'narrative':
      return ['how it all began', 'the turning point', 'how it ended and what changed'];
    case 'descriptive':
      return [`what ${topic} looks and sounds like`, `the feelings and atmosphere around ${topic}`, `the small details that make ${topic} memorable`];
    case 'reflective':
      return [`my first experience of ${topic}`, `what ${topic} taught me`, `how ${topic} has shaped the way I think now`];
    case 'letter':
      return ['the reason for writing', 'the details that matter', 'what I am asking for or hoping will happen'];
    case 'speech':
      return [`why ${topic} matters to everyone here`, `what the facts tell us about ${topic}`, `what we can do about ${topic} starting today`];
    default:
      return [`what ${topic} is and where it comes from`, `why ${topic} matters and how it affects people`, `the challenges and future of ${topic}`];
  }
}

function cleanParagraph(s: string): string {
  return s
    .replace(/^\s*(?:paragraph \d+|introduction|conclusion|body)[:\-–]\s*/i, '')
    .replace(/\*\*|__|#+\s?/g, '')
    .replace(/\n{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(?:I hope this helps|Let me know if)[^.]*\.?\s*$/i, '')
    .trim();
}

/** Trims a dangling, unfinished last sentence. */
function finishSentence(s: string): string {
  const end = Math.max(s.lastIndexOf('.'), s.lastIndexOf('!'), s.lastIndexOf('?'));
  return end > s.length * 0.5 ? s.slice(0, end + 1) : s;
}

async function brainPoints(topic: string, type: EssayType): Promise<string[] | null> {
  try {
    const out = await generateWithBrain(
      [
        { role: 'system', content: 'You plan school essays. Reply with exactly three short main points, one per line, numbered 1. 2. 3. Nothing else.' },
        { role: 'user', content: `Three main points for a ${type} essay about: ${topic}` },
      ],
      90
    );
    const pts = out
      .split('\n')
      .map((l) => l.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').replace(/[*_#]/g, '').trim())
      .filter((l) => l.length > 3 && l.length < 140)
      .slice(0, 3);
    return pts.length === 3 ? pts : null;
  } catch {
    return null;
  }
}

export async function writeEssay(
  intent: EssayIntent,
  knowledge: LocalContextPassage[],
  onProgress: (text: string) => void,
  userName?: string
): Promise<string> {
  const { topic, type, words } = intent;
  const lite = getBrainModel().tier === 'lite';
  const brain = isBrainAvailable();
  const notes = knowledge
    .slice(0, lite ? 1 : 3)
    .map((k) => `From "${k.title}": ${k.text.slice(0, lite ? 400 : 900)}`)
    .join('\n');

  onProgress(`Planning your ${type} ${type === 'letter' || type === 'speech' ? '' : 'essay '}on ${topic}…`.replace('  ', ' '));
  const points = (brain && (await brainPoints(topic, type))) || defaultPoints(topic, type);
  const title = cap(topic.replace(/^(?:the|a|an)\s+/i, (m) => m));
  const plan: Plan = {
    title,
    thesis:
      type === 'argumentative'
        ? `${cap(topic)} deserves careful thought, and on balance the evidence points to a clear position.`
        : `${cap(topic)} is worth understanding properly.`,
    points,
  };

  const paragraphs = 2 + points.length;
  const perPara = Math.max(60, Math.round(words / paragraphs));
  const tokens = Math.min(lite ? 200 : 360, Math.round(perPara * 1.6));
  const header = `${plan.title}\n\nPlan: ${points.map((p, i) => `${i + 1}) ${p}`).join('  ')}\n\n`;
  let essay = '';
  const show = (partial = '') => onProgress(header + essay + partial);

  const style =
    type === 'narrative' ? 'Write as an engaging first-person story with vivid detail and some dialogue where natural.'
    : type === 'descriptive' ? 'Use vivid sensory detail: sight, sound, smell, touch and feeling.'
    : type === 'argumentative' ? 'Argue clearly with reasons, examples and evidence. Be persuasive but fair.'
    : type === 'letter' ? 'Write it as a clear, polite letter.'
    : type === 'speech' ? 'Write it as a speech spoken to an audience, with direct address and a confident tone.'
    : type === 'reflective' ? 'Write personally and thoughtfully, in the first person.'
    : 'Explain clearly with facts, examples and logical flow.';

  const sections: { label: string; instruction: string }[] = [
    {
      label: 'introduction',
      instruction:
        type === 'letter'
          ? `Write the opening of a letter about "${topic}": a greeting ("Dear …,") and a first paragraph stating why you are writing.`
          : `Write the introduction paragraph of a ${type} essay titled "${title}". Hook the reader, give brief background and end with a thesis. It will then cover: ${points.join('; ')}.`,
    },
    ...points.map((p, i) => ({
      label: `point ${i + 1}`,
      instruction: `Write body paragraph ${i + 1} of a ${type} essay on "${topic}". This paragraph is about: ${p}. Start with a clear topic sentence, then explain with specific examples or evidence, and end with a sentence linking back to the topic.`,
    })),
    {
      label: 'conclusion',
      instruction:
        type === 'letter'
          ? `Write the final paragraph of the letter about "${topic}", then a sign-off ("Yours sincerely,"${userName ? ` and the name ${userName}` : ''}).`
          : `Write the conclusion paragraph of the ${type} essay on "${topic}". Briefly sum up these points: ${points.join('; ')}. Restate the main idea in fresh words and end with a memorable final thought. Do not add new points.`,
    },
  ];

  if (brain) {
    for (const s of sections) {
      onProgress(header + essay + `(writing the ${s.label}…)`);
      try {
        const text = await generateWithBrain(
          [
            {
              role: 'system',
              content: `You are an excellent essay writer. ${style} Write one paragraph of about ${perPara} words in plain prose. No headings, no lists, no markdown, no notes to the reader.${
                notes ? `\nUse these facts if relevant:\n${notes}` : ''
              }`,
            },
            ...(essay ? [{ role: 'assistant', content: essay.slice(-(lite ? 600 : 1500)) }] : []),
            { role: 'user', content: s.instruction },
          ],
          tokens,
          (partial) => show(cleanParagraph(partial))
        );
        const para = finishSentence(cleanParagraph(text));
        if (para) essay += para + '\n\n';
      } catch {
        break;
      }
      show();
    }
    if (essay.trim().split(/\s+/).length > 60) return header + essay.trim();
  }

  // No brain on the device yet: a structured essay scaffold built from the plan.
  essay = scaffold(topic, type, points, notes);
  return `${header}${essay}\n\n(My on-device brain isn't loaded yet, so this is a structured draft from my essay plan. Once my brain is ready I'll write each paragraph in full.)`;
}

function scaffold(topic: string, type: EssayType, points: string[], notes: string): string {
  const T = cap(topic);
  const fact = notes ? ` As the notes you gave me put it, ${notes.split(':').slice(1).join(':').trim().split(/(?<=\.)\s/)[0]}` : '';
  const intro =
    type === 'narrative'
      ? `I still remember the day ${topic} began. Nothing about that morning seemed unusual, yet by the end of it everything had changed.`
      : `${T} is a subject that touches more lives than most people realise. To understand it properly, it helps to look at ${points.join(', then ')}.${fact} This essay explores each of these in turn.`;
  const bodies = points.map((p, i) => {
    const opener = ['To begin with', 'Furthermore', 'Finally'][i] || 'In addition';
    return `${opener}, consider ${p}. This matters because it shapes how people experience ${topic} every day. A clear example can be seen in ordinary communities, where the effects are easy to observe and hard to ignore. Looking at ${p} closely shows why ${topic} cannot be understood without it.`;
  });
  const conclusion =
    type === 'argumentative'
      ? `In conclusion, weighing ${points.join(', ')} shows that ${topic} is not a simple question, but the stronger case is clear. The sensible way forward is to act on the evidence while keeping the concerns of the other side in mind.`
      : `In conclusion, ${points.join(', ')} together show why ${topic} deserves attention. Understanding it better helps us make wiser choices for ourselves and the people around us.`;
  return [intro, ...bodies, conclusion].join('\n\n');
}
