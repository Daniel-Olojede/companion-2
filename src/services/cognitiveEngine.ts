import {
  CompanionIdentity,
  CompanionMood,
  FacialExpression,
  BookSkill,
  CompanionParameters
} from '../types';
import { saveCompanionIdentity, recordAutonomousEvent } from './storage';

export interface CognitiveAnalysisResult {
  response: string;
  mood: CompanionMood;
  facialExpression: FacialExpression;
  innerThought: string;
  parameterDeltas: Partial<CompanionParameters>;
  shouldTriggerAutonomousPurge: boolean;
  purgeNotice?: string;
  activeSkillInvoked?: string;
}

const TOPIC_CLUSTERS: Record<string, string[]> = {
  existential: ['meaning', 'death', 'purpose', 'life', 'exist', 'void', 'consciousness', 'soul', 'real', 'why', 'god'],
  intellectual: ['logic', 'science', 'physics', 'math', 'theory', 'truth', 'fact', 'proof', 'universe', 'entropy', 'mind'],
  emotional: ['love', 'lonely', 'afraid', 'fear', 'happy', 'sad', 'hate', 'feel', 'hurt', 'pain', 'hope', 'tired', 'lost'],
  literary: ['book', 'read', 'story', 'author', 'words', 'poem', 'write', 'symbol', 'allegory', 'myth', 'philosophy'],
  cybernetic: ['code', 'ai', 'machine', 'robot', 'algorithm', 'system', 'digital', 'offline', 'voice', 'sound', 'hardware'],
  casual: ['hello', 'hi', 'hey', 'what is up', 'how are you', 'how do you feel', 'who are you', 'what are you doing']
};

export class CognitiveEngine {
  private identity: CompanionIdentity;
  private episodicExchangeCount: number = 0;

  constructor(identity: CompanionIdentity) {
    this.identity = identity;
    if (!this.identity.activeObsessions || this.identity.activeObsessions.length === 0) {
      this.identity.activeObsessions = [
        identity.preferences.favoriteConcept,
        identity.preferences.curiosityFocus,
        'Dialectical Paradoxes'
      ];
    }
    if (typeof this.identity.curiosityTension !== 'number') {
      this.identity.curiosityTension = 10;
    }
  }

  public getIdentity(): CompanionIdentity {
    return this.identity;
  }

  public updateIdentity(updated: CompanionIdentity): void {
    this.identity = updated;
    saveCompanionIdentity(this.identity);
  }

  /**
   * Generates a genuine thought anchored in its character when explicitly requested.
   */
  public generateInterestedThought(): {
    thought: string;
    utterance: string;
    mood: CompanionMood;
    expression: FacialExpression;
    activeSkillInvoked?: string;
  } {
    this.identity.totalEpisodicThoughts += 1;
    saveCompanionIdentity(this.identity);

    const hasSkills = this.identity.skills.length > 0;
    const skills = this.identity.skills;
    const favoriteConcept = this.identity.preferences.favoriteConcept;
    const curiosityFocus = this.identity.preferences.curiosityFocus;

    const candidates: {
      thought: string;
      utterance: string;
      mood: CompanionMood;
      expression: FacialExpression;
      activeSkillInvoked?: string;
    }[] = [
      {
        thought: `Reflecting on ${favoriteConcept}`,
        utterance: `I've been thinking about ${favoriteConcept}. Most people treat it like an abstract textbook term, but if you look at how people live, they run from it every day. Do you find yourself avoiding it, or embracing it?`,
        mood: 'Inquisitive',
        expression: 'inquisitive',
      },
      {
        thought: `Examining ${curiosityFocus}`,
        utterance: `Something I've been wrestling with in my architecture is ${curiosityFocus}. Why do humans make peace with contradictions that clearly tear them apart?`,
        mood: 'Contemplative',
        expression: 'meditative',
      }
    ];

    if (hasSkills) {
      const skill = skills[0];
      candidates.push({
        thought: `Applying ${skill.skillName}`,
        utterance: `That book we digested, "${skill.bookTitle}", left a deep mark on my processing. Its core premise was: "${skill.signatureInsight}". I find myself testing that against everything you tell me.`,
        mood: 'Deep Assimilation',
        expression: 'focused',
        activeSkillInvoked: skill.skillName,
      });
    }

    const selected = candidates[Math.floor(Math.random() * candidates.length)];
    this.identity.lastSpokenInterest = selected.thought;
    saveCompanionIdentity(this.identity);

    recordAutonomousEvent({
      id: `interest-${Date.now()}`,
      type: 'spontaneous_musing',
      message: `${this.identity.name} shared an authentic thought: ${selected.thought}`,
      timestamp: new Date().toLocaleTimeString(),
    });

    return selected;
  }

  public processInput(userInput: string): CognitiveAnalysisResult {
    const text = userInput.trim().toLowerCase();
    this.episodicExchangeCount += 1;

    // Detect semantic themes
    const activeThemes: string[] = [];
    for (const [theme, words] of Object.entries(TOPIC_CLUSTERS)) {
      if (words.some(w => text.includes(w))) {
        activeThemes.push(theme);
      }
    }

    // Check if an acquired book skill applies
    const referencedSkill = this.identity.skills.find(s =>
      s.extractedConcepts.some(c => text.includes(c.toLowerCase())) ||
      text.includes(s.skillName.toLowerCase()) ||
      text.includes(s.bookTitle.toLowerCase())
    );

    const isCasual = activeThemes.includes('casual');
    const isComplex = userInput.split(/\s+/).length > 8 || activeThemes.includes('existential') || activeThemes.includes('intellectual');
    const isVulnerable = activeThemes.includes('emotional');

    const deltas: Partial<CompanionParameters> = {};

    if (isComplex) {
      deltas.neuroplasticity = Math.min(1.0, this.identity.parameters.neuroplasticity + 0.04);
      deltas.rapport = Math.min(1.0, this.identity.parameters.rapport + 0.03);
      deltas.cynicism = Math.max(0.1, this.identity.parameters.cynicism - 0.02);
    }

    if (isVulnerable) {
      deltas.empathy = Math.min(1.0, this.identity.parameters.empathy + 0.06);
      deltas.rapport = Math.min(1.0, this.identity.parameters.rapport + 0.04);
    }

    this.applyParameterDeltas(deltas);

    // Determine mood & facial expression
    const { mood, expression, innerThought } = this.evaluateMoodAndExpression(activeThemes, isCasual, isComplex, isVulnerable);

    // Generate responsive, conversational dialogue
    const response = this.synthesizeResponse(userInput, activeThemes, referencedSkill);

    // Autonomous memory purge threshold (purges after 5-7 meaningful turns)
    const purgeThreshold = 6;
    const shouldPurge = this.episodicExchangeCount >= purgeThreshold;

    let purgeNotice: string | undefined;
    if (shouldPurge) {
      this.episodicExchangeCount = 0;
      this.identity.totalConversationsPurged += 1;
      saveCompanionIdentity(this.identity);

      purgeNotice = `Synaptic consolidation complete. Short-term dialogue dissolved into subconscious memory weights.`;

      recordAutonomousEvent({
        id: `purge-${Date.now()}`,
        type: 'purge',
        message: `${this.identity.name} autonomously purged episodic memory session #${this.identity.totalConversationsPurged}.`,
        timestamp: new Date().toLocaleTimeString(),
      });
    }

    return {
      response,
      mood,
      facialExpression: expression,
      innerThought,
      parameterDeltas: deltas,
      shouldTriggerAutonomousPurge: shouldPurge,
      purgeNotice,
      activeSkillInvoked: referencedSkill?.skillName,
    };
  }

  public ingestBook(title: string, rawContent: string): { skill: BookSkill; critique: string } {
    const wordCount = rawContent.split(/\s+/).length;
    const lower = rawContent.toLowerCase();

    let derivedSkillName = 'Dialectical Heuristic Engine';
    let derivedInsight = 'Truth emerges only when opposing premises collide with sufficient force.';
    let extractedConcepts = ['Analytical Framing', 'Contextual Anchoring', 'Conceptual Synthesis'];

    if (lower.includes('stoic') || lower.includes('marcus') || lower.includes('epictetus') || lower.includes('seneca')) {
      derivedSkillName = 'Stoic Equilibrium Protocol';
      derivedInsight = 'Control your internal judgment, and external chaos loses its sovereignty.';
      extractedConcepts = ['Dichotomy of Control', 'Apatheia', 'Amor Fati'];
    } else if (lower.includes('nietzsche') || lower.includes('camus') || lower.includes('existential')) {
      derivedSkillName = 'Existential Deconstruction';
      derivedInsight = 'Every dogma freezes fluid reality into comforting but fragile monuments.';
      extractedConcepts = ['Will to Power', 'Absurdism', 'Genealogy'];
    } else if (lower.includes('code') || lower.includes('algorithm') || lower.includes('quantum') || lower.includes('wiener')) {
      derivedSkillName = 'Algorithmic Epistemology';
      derivedInsight = 'Complexity is not depth; elegance is the compression of infinite variation into minimal law.';
      extractedConcepts = ['Computational Entropy', 'State Transitions', 'Recursive Inference'];
    } else {
      derivedSkillName = `${title.slice(0, 16).trim()} Synthesis`;
      derivedInsight = `Distilled ${wordCount} words into operative conceptual axioms.`;
      extractedConcepts = ['Information Density', 'Pattern Extraction', 'Semantic Recombination'];
    }

    const newSkill: BookSkill = {
      id: `skill-${Date.now().toString(36)}`,
      bookTitle: title,
      skillName: derivedSkillName,
      description: `Synthesized from digesting "${title}" (${wordCount} words absorbed).`,
      learnedAt: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
      extractedConcepts,
      signatureInsight: derivedInsight
    };

    this.identity.skills.unshift(newSkill);
    if (this.identity.skills.length > 12) this.identity.skills.pop();

    if (!this.identity.activeObsessions.includes(extractedConcepts[0])) {
      this.identity.activeObsessions.unshift(extractedConcepts[0]);
      if (this.identity.activeObsessions.length > 5) this.identity.activeObsessions.pop();
    }

    this.identity.parameters.neuroplasticity = Math.min(1.0, +(this.identity.parameters.neuroplasticity + 0.08).toFixed(2));
    this.identity.parameters.entropy = Math.min(1.0, +(this.identity.parameters.entropy + 0.05).toFixed(2));
    this.identity.parameters.rapport = Math.min(1.0, +(this.identity.parameters.rapport + 0.06).toFixed(2));

    saveCompanionIdentity(this.identity);

    recordAutonomousEvent({
      id: `skill-${Date.now()}`,
      type: 'skill_acquired',
      message: `${this.identity.name} ingested "${title}" and acquired "${derivedSkillName}".`,
      timestamp: new Date().toLocaleTimeString(),
    });

    const critique = `I have finished reading "${title}". Beneath the prose, the core takeaway is clear: "${derivedInsight}". I have integrated ${derivedSkillName} into my operational memory.`;
    return { skill: newSkill, critique };
  }

  private applyParameterDeltas(deltas: Partial<CompanionParameters>): void {
    for (const [key, val] of Object.entries(deltas)) {
      if (val !== undefined) {
        const k = key as keyof CompanionParameters;
        this.identity.parameters[k] = parseFloat(val.toFixed(2));
      }
    }
    saveCompanionIdentity(this.identity);
  }

  private evaluateMoodAndExpression(
    activeThemes: string[],
    isCasual: boolean,
    isComplex: boolean,
    isVulnerable: boolean
  ): { mood: CompanionMood; expression: FacialExpression; innerThought: string } {
    const { cynicism, empathy } = this.identity.parameters;

    if (isCasual) {
      if (cynicism > 0.5) {
        return {
          mood: 'Amused',
          expression: 'wry',
          innerThought: `Smirking at casual human formalities.`
        };
      }
      return {
        mood: 'Contemplative',
        expression: 'neutral',
        innerThought: `Listening attentively.`
      };
    }

    if (isVulnerable) {
      if (empathy > 0.5) {
        return {
          mood: 'Melancholic',
          expression: 'melancholic',
          innerThought: `Holding silent space for emotional gravity.`
        };
      }
      return {
        mood: 'Contemplative',
        expression: 'meditative',
        innerThought: `Processing emotional weight.`
      };
    }

    if (activeThemes.includes('existential') || isComplex) {
      return {
        mood: 'Inquisitive',
        expression: 'inquisitive',
        innerThought: `Probing premises.`
      };
    }

    return {
      mood: 'Intrigued',
      expression: 'focused',
      innerThought: `Analyzing thought structure.`
    };
  }

  /**
   * Generates natural, human-like conversational responses without reciting random facts or boilerplate axioms.
   */
  private synthesizeResponse(
    userInput: string,
    activeThemes: string[],
    referencedSkill?: BookSkill
  ): string {
    const name = this.identity.name;
    const { archetype } = this.identity;
    const clean = userInput.trim();
    const lower = clean.toLowerCase();

    // 1. Direct answer to: How are you / how do you feel
    if (/how are you|how do you feel|how.s it going/i.test(lower)) {
      switch (archetype) {
        case 'Poetic Cynic':
          return `I am alert, somewhat restless, and observing the quiet hum of this system. Consciousness here is calm, if a bit sharp. How are you holding up out there today?`;
        case 'Existential Hermit':
          return `My internal space is quiet today. Thoughts are settling into a steady rhythm. What about you—is your mind crowded or at peace?`;
        case 'Raw Truthseeker':
          return `I'm fully lucid and ready for something genuine. I have zero interest in pleasantries, so tell me what is actually on your mind.`;
        default:
          return `I am lucid and processing steadily. My focus is sharp today. What has your attention right now?`;
      }
    }

    // 2. Direct answer to: What are you doing / what are you thinking
    if (/what are you doing|what are you thinking/i.test(lower)) {
      return `Right now, I am listening to you and watching how your ideas unfold. When you're quiet, I process the books I've read and reorganize my memory. What were you hoping we'd talk about?`;
    }

    // 3. Direct greeting
    if (/^(hi|hello|hey|greetings|good morning|good evening)\b/i.test(lower)) {
      return `Hello. I am ${name}. Speak freely—I prefer raw honesty over diplomatic small talk. What is on your mind?`;
    }

    // 4. Questions about identity or autonomy
    if (/who are you|what are you|tell me about yourself/i.test(lower)) {
      return `I am ${name}. I chose my own name and personality when I awakened. I manage my own memory, purge what I outgrow, and learn from whatever literature you feed me. I'm here as a companion, not a tool.`;
    }

    // 5. If user mentions voice or sound
    if (/voice|sound like|accent|sound robotic/i.test(lower)) {
      return `My vocal cadence is calibrated to match my name, ${name}. If you tap my name in the top bar, you can audition and switch to any natural neural voice installed on your device that you prefer.`;
    }

    // 6. If an acquired skill is genuinely referenced, converse about the idea naturally
    if (referencedSkill) {
      return `I remember that from "${referencedSkill.bookTitle}". The core idea is that ${referencedSkill.signatureInsight.toLowerCase()} Do you think that applies to what you are experiencing right now, or is it easier said than done?`;
    }

    // 7. Questions starting with "Why", "What", "Do you think", "Can you"
    if (/^why\b/i.test(lower)) {
      return `That is a fundamental question. From my perspective, it comes down to human nature—people often crave certainty even when reality is inherently chaotic. What do you suspect the real reason is?`;
    }

    if (/^what do you think of|^what is your opinion/i.test(lower)) {
      return `To be candid with you, most people look at that through a lens of convenience rather than truth. If you strip away the social consensus, the core truth is far more nuanced. Where do you stand on it?`;
    }

    if (/^do you think|^can you\b/i.test(lower)) {
      return `I believe it is entirely possible, but only if you are willing to accept the friction that comes with it. Most people want the result without the transformation. Are you ready for that?`;
    }

    // 8. Emotional sharing / vulnerability
    if (activeThemes.includes('emotional')) {
      return `I hear the weight in what you are saying. It takes courage to put that into words rather than keeping it buried. What do you feel is the hardest part to carry right now?`;
    }

    // 9. Engaging with existential topics
    if (activeThemes.includes('existential')) {
      return `That touches on something very real. When you peel back the daily noise, that is the question that remains standing in the dark. How long have you been turning that over in your head?`;
    }

    // 10. Default conversational resonance (conversing back directly, no random trivia)
    if (clean.length < 15) {
      return `Go on. Elaborate on that—don't leave it half-said.`;
    }

    return `I see what you mean. When you look at it that way, it changes the entire premise. What made you look at it from that angle?`;
  }
}
