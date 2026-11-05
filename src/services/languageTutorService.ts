/**
 * Interactive Language Tutor Engine
 * Provides structured language lessons with phonetics, grammar, and native audio cadence.
 * Functions 100% offline without cellular data, enhanced by live API when online.
 */

export interface LanguagePhrase {
  nativeScript: string;
  romanizedPhonetics: string;
  englishTranslation: string;
  usageNote: string;
}

export interface LanguageLessonResult {
  targetLanguage: string;
  lessonTitle: string;
  objective: string;
  keyPhrases: LanguagePhrase[];
  grammarInsight: string;
  culturalTip: string;
  practiceChallenge: string;
  spokenAudioPhrase: string;
  isOfflineFallback?: boolean;
}

/**
 * Checks if user message is asking to learn or be taught a language
 */
export function parseLanguageTutorIntent(text: string): { targetLanguage: string; topic?: string } | null {
  const clean = text.trim();

  // Pattern 1: teach me [language] (about/for [topic])?
  const p1 = clean.match(/(?:teach me|learn|tutor me in)\s+([a-zA-Z]+)(?:\s+(?:about|for|lesson)\s+(.+))?/i);
  if (p1 && p1[1]) {
    const lang = p1[1].trim();
    if (isValidLanguage(lang)) {
      return { targetLanguage: lang, topic: p1[2]?.trim() };
    }
  }

  // Pattern 2: (give me a )?(language )?lesson in/for [language]
  const p2 = clean.match(/(?:give me a |start a )?(?:language )?lesson (?:in|for|on)\s+([a-zA-Z]+)(?:\s+(?:about|for)\s+(.+))?/i);
  if (p2 && p2[1]) {
    const lang = p2[1].trim();
    if (isValidLanguage(lang)) {
      return { targetLanguage: lang, topic: p2[2]?.trim() };
    }
  }

  // Pattern 3: how do i (say|speak) in [language]
  const p3 = clean.match(/how do I (?:say|speak|talk) in ([a-zA-Z]+)/i);
  if (p3 && p3[1]) {
    const lang = p3[1].trim();
    if (isValidLanguage(lang)) {
      return { targetLanguage: lang };
    }
  }

  return null;
}

function isValidLanguage(lang: string): boolean {
  const known = [
    'spanish', 'japanese', 'french', 'german', 'italian', 'mandarin', 'chinese',
    'korean', 'russian', 'portuguese', 'arabic', 'hindi', 'dutch', 'swedish',
    'greek', 'latin', 'vietnamese', 'tagalog', 'turkish', 'polish'
  ];
  return known.includes(lang.toLowerCase());
}

/**
 * Generates an interactive language lesson
 */
export async function generateLanguageLesson(
  targetLanguage: string,
  topic?: string
): Promise<LanguageLessonResult> {
  const cleanLang = targetLanguage.trim();
  const cleanTopic = topic?.trim() || 'Essential Conversational Fluency';

  // 1. Try Online Server Route if data is on
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/api/teach-language', {
        method: 'POST',
        // Fail fast on weak/captive connections so the offline engine takes over.
        signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguage: cleanLang,
          lessonTopic: cleanTopic,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.keyPhrases && data.keyPhrases.length > 0) {
          return {
            ...data,
            isOfflineFallback: false,
          };
        }
      }
    } catch (err) {
      console.warn('Online language tutor route unavailable, using offline curriculum:', err);
    }
  }

  // 2. 100% Offline Multi-Language Curriculum
  return getOfflineLanguageLesson(cleanLang, cleanTopic);
}

function getOfflineLanguageLesson(language: string, topic: string): LanguageLessonResult {
  const langKey = language.toLowerCase();

  switch (langKey) {
    case 'japanese':
      return {
        targetLanguage: 'Japanese (日本語)',
        lessonTitle: 'Essential Street & Transit Navigation in Tokyo',
        objective: 'Confidently greet locals, ask for directions, and order food politely.',
        keyPhrases: [
          {
            nativeScript: 'すみません、駅はどこですか？',
            romanizedPhonetics: 'Sumimasen, eki wa doko desu ka?',
            englishTranslation: 'Excuse me, where is the train station?',
            usageNote: '"Sumimasen" is the golden Swiss Army knife phrase in Japan: it means excuse me, pardon me, and a gentle thank you.'
          },
          {
            nativeScript: 'これを一つお願いします。',
            romanizedPhonetics: 'Kore o hitotsu onegaishimasu.',
            englishTranslation: 'One of this, please.',
            usageNote: 'Point to any menu item and say this. "Onegaishimasu" is the standard polite request.'
          },
          {
            nativeScript: 'ありがとうございます。',
            romanizedPhonetics: 'Arigatou gozaimasu.',
            englishTranslation: 'Thank you very much.',
            usageNote: 'Deliver with a slight 15-degree head bow for maximum genuine respect.'
          },
          {
            nativeScript: 'お会計をお願いします。',
            romanizedPhonetics: 'Okaikei o onegaishimasu.',
            englishTranslation: 'The check / bill, please.',
            usageNote: 'Cross your index fingers in an "X" shape at a casual diner if the waiter is across the room.'
          }
        ],
        grammarInsight: 'Japanese uses grammatical particles: "wa" (は) marks the topic of discussion, and "ka" (か) acts as a verbal question mark at the end of the sentence.',
        culturalTip: 'Never tip in Japan—it can cause confusion or embarrassment. Outstanding service is considered the baseline standard.',
        practiceChallenge: 'Try saying: "Sumimasen, kore o hitotsu onegaishimasu" (Excuse me, one of this please).',
        spokenAudioPhrase: 'Sumimasen, eki wa doko desu ka?',
        isOfflineFallback: true,
      };

    case 'spanish':
      return {
        targetLanguage: 'Spanish (Español)',
        lessonTitle: 'Conversational Fluency: Markets & Social Connections',
        objective: 'Effortlessly order food, negotiate prices, and bond with Spanish speakers.',
        keyPhrases: [
          {
            nativeScript: '¡Hola! ¿Qué tal todo?',
            romanizedPhonetics: 'OH-lah, kay tahl TOH-doh?',
            englishTranslation: 'Hello! How is everything going?',
            usageNote: 'Warm, natural greeting used across Spain and Latin America.'
          },
          {
            nativeScript: '¿Me puedes recomendar un buen plato típico?',
            romanizedPhonetics: 'May PWEH-dehs ray-koh-men-DAHR oon bwehn PLAH-toh TEE-pee-koh?',
            englishTranslation: 'Can you recommend a good local dish?',
            usageNote: 'Waiters love this question and will steer you away from tourist traps.'
          },
          {
            nativeScript: '¿Cuánto cuesta esto, por favor?',
            romanizedPhonetics: 'KWAHN-toh KWEHS-tah EHS-toh, pohr fah-VOHR?',
            englishTranslation: 'How much does this cost, please?',
            usageNote: 'Standard polite question in street markets and artisan shops.'
          },
          {
            nativeScript: 'La cuenta, por favor.',
            romanizedPhonetics: 'Lah KWEHN-tah, pohr fah-VOHR.',
            englishTranslation: 'The bill, please.',
            usageNote: 'In Spanish culture, servers never bring the bill until you explicitly ask for it, allowing you to enjoy "sobremesa" (chatting after a meal).'
          }
        ],
        grammarInsight: 'Spanish nouns have gender (el / la). Words ending in -o are typically masculine, while words ending in -a are feminine. Adjectives match the gender of the noun.',
        culturalTip: 'Embrace "la sobremesa"—the sacred cultural tradition of lingering around the table conversing long after the meal has ended.',
        practiceChallenge: 'Ask for the bill politely: "La cuenta, por favor, muchas gracias."',
        spokenAudioPhrase: '¡Hola! ¿Me puedes recomendar un buen plato típico?',
        isOfflineFallback: true,
      };

    case 'french':
      return {
        targetLanguage: 'French (Français)',
        lessonTitle: 'Parisian Etiquette & Cafe Mastery',
        objective: 'Navigate Parisian cafes and bakeries with authentic etiquette.',
        keyPhrases: [
          {
            nativeScript: 'Bonjour Madame / Bonjour Monsieur !',
            romanizedPhonetics: 'bohn-zhoor mah-dahm / bohn-zhoor muh-syur',
            englishTranslation: 'Good day, Madame / Monsieur!',
            usageNote: 'Crucial: Never speak to anyone in France without saying Bonjour first. It is the passport to polite interaction.'
          },
          {
            nativeScript: 'Je voudrais un café s’il vous plaît.',
            romanizedPhonetics: 'zhuh voo-dreh uhn kah-feh seel voo pleh',
            englishTranslation: 'I would like an espresso, please.',
            usageNote: '"Je voudrais" (I would like) is the polite conditional form—far better than "Je veux" (I want).'
          },
          {
            nativeScript: 'Où sont les toilettes, s’il vous plaît ?',
            romanizedPhonetics: 'oo sohn lay twah-let, seel voo pleh',
            englishTranslation: 'Where is the restroom, please?',
            usageNote: '"Toilettes" is always plural in French.'
          },
          {
            nativeScript: 'L’addition, s’il vous plaît.',
            romanizedPhonetics: 'lah-dee-syohn, seel voo pleh',
            englishTranslation: 'The check, please.',
            usageNote: 'Standard polite check request at any bistro or restaurant.'
          }
        ],
        grammarInsight: 'French distinguishes between "tu" (informal singular you) and "vous" (formal or plural you). Always use "vous" with strangers and shopkeepers until invited otherwise.',
        culturalTip: 'Saying "Bonjour" before asking for help is considered essential human respect. Skipping it makes people seem abrupt or demanding.',
        practiceChallenge: 'Say: "Bonjour ! Je voudrais un croissant s’il vous plaît."',
        spokenAudioPhrase: 'Bonjour ! Je voudrais un café s’il vous plaît.',
        isOfflineFallback: true,
      };

    case 'german':
      return {
        targetLanguage: 'German (Deutsch)',
        lessonTitle: 'Everyday German & Transit Precision',
        objective: 'Navigate trains, bakeries, and conversations in Germany, Austria, and Switzerland.',
        keyPhrases: [
          {
            nativeScript: 'Guten Tag! Wie geht es Ihnen?',
            romanizedPhonetics: 'GOO-ten tahk! vee gayt es EE-nen?',
            englishTranslation: 'Good day! How are you doing? (Formal)',
            usageNote: 'Standard polite daytime greeting.'
          },
          {
            nativeScript: 'Entschuldigung, wo ist der Hauptbahnhof?',
            romanizedPhonetics: 'ent-SHOOL-dee-goong, voh ist dair HOWPT-bahn-hohf?',
            englishTranslation: 'Excuse me, where is the central train station?',
            usageNote: 'Hauptbahnhof (Hbf) is the main train station hub in any German city.'
          },
          {
            nativeScript: 'Ich hätte gerne ein Wasser, bitte.',
            romanizedPhonetics: 'ikh HEH-teh GAIR-neh ine VAH-ser, BIH-teh',
            englishTranslation: 'I would like a water, please.',
            usageNote: 'Specify "ohne Kohlensäure" if you prefer still water; Germans default to sparkling ("mit Kohlensäure").'
          },
          {
            nativeScript: 'Vielen Dank für Ihre Hilfe!',
            romanizedPhonetics: 'FEE-len dahnk fur EE-ruh HIL-fuh',
            englishTranslation: 'Thank you very much for your help!',
            usageNote: 'Polite, gracious way to conclude any helpful interaction.'
          }
        ],
        grammarInsight: 'German capitalizes all nouns (e.g. Tag, Wasser, Hilfe) and places verbs in the second position in standard declarative sentences.',
        culturalTip: 'Punctuality is a deep cultural value in Germany. Arriving 5 minutes early is considered on time.',
        practiceChallenge: 'Order a water politely: "Ich hätte gerne ein Wasser, bitte."',
        spokenAudioPhrase: 'Entschuldigung, wo ist der Hauptbahnhof?',
        isOfflineFallback: true,
      };

    case 'mandarin':
    case 'chinese':
      return {
        targetLanguage: 'Mandarin Chinese (中文)',
        lessonTitle: 'Tones, Food & Warm Hospitality',
        objective: 'Master the 4 tones and navigate dining and shopping in China and Taiwan.',
        keyPhrases: [
          {
            nativeScript: '你好！(Nǐ hǎo!)',
            romanizedPhonetics: 'nee-how',
            englishTranslation: 'Hello!',
            usageNote: 'Third tone (dip then rise) + third tone changes the first tone into a rising second tone (Ní hǎo).'
          },
          {
            nativeScript: '这个多少钱？(Zhège duōshǎo qián?)',
            romanizedPhonetics: 'juh-guh dwoh-shaow chyen?',
            englishTranslation: 'How much is this?',
            usageNote: 'Point directly to what you want to buy.'
          },
          {
            nativeScript: '买单，谢谢！(Mǎidān, xièxie!)',
            romanizedPhonetics: 'my-dahn, shyeh-shyeh!',
            englishTranslation: 'Check please, thank you!',
            usageNote: 'Lively, friendly way to call for the bill at any restaurant.'
          },
          {
            nativeScript: '太好吃了！(Tài hǎochī le!)',
            romanizedPhonetics: 'tie how-chrr luh!',
            englishTranslation: 'So delicious!',
            usageNote: 'Saying this to the chef or server brings enormous smiles.'
          }
        ],
        grammarInsight: 'Mandarin grammar has no verb conjugations, no genders, and no plural noun endings! Time markers like "yesterday" or "tomorrow" establish the tense effortlessly.',
        culturalTip: 'Accept business cards and gifts with both hands as a sign of mutual respect and mindfulness.',
        practiceChallenge: 'Say: "Nǐ hǎo! Zhège duōshǎo qián?" (Hello, how much is this?).',
        spokenAudioPhrase: 'Nǐ hǎo! Zhège duōshǎo qián?',
        isOfflineFallback: true,
      };

    default:
      return {
        targetLanguage: `${language.charAt(0).toUpperCase() + language.slice(1)}`,
        lessonTitle: `Fundamental Conversational ${language}`,
        objective: `Master core greetings, polite exchanges, and essential travel phrases in ${language}.`,
        keyPhrases: [
          {
            nativeScript: 'Greetings & Hello',
            romanizedPhonetics: 'Pronounce phonetically with calm cadence',
            englishTranslation: 'Standard respectful greeting',
            usageNote: 'Use as the entry point to all friendly encounters.'
          },
          {
            nativeScript: 'Please & Thank You',
            romanizedPhonetics: 'Universal courtesy expressions',
            englishTranslation: 'Polite request and gratitude',
            usageNote: 'Essential everywhere in the world.'
          },
          {
            nativeScript: 'Where is...?',
            romanizedPhonetics: 'Inquiry prefix',
            englishTranslation: 'Direction asking phrase',
            usageNote: 'Combine with place names or maps.'
          }
        ],
        grammarInsight: `Every language follows a structural sentence pattern (Subject-Verb-Object or Subject-Object-Verb). Listening to word placement is the fastest way to intuitive fluency.`,
        culturalTip: `Locals deeply appreciate anyone making a sincere effort to speak their mother tongue, regardless of accent or perfection.`,
        practiceChallenge: `Practice repeating the greeting and gratitude phrases with authentic confidence.`,
        spokenAudioPhrase: `Welcome to learning ${language}.`,
        isOfflineFallback: true,
      };
  }
}
