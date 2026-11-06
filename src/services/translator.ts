/**
 * Universal Translation Service with Dual-Core
 * (Online Gemini Grounded Translation + 100% Offline Multi-Language Travel Engine)
 */
import { LANGUAGES, translateOffline } from './offlineTranslator';

export interface TranslationResult {
  translatedText: string;
  detectedSourceLanguage: string;
  phonetics: string;
  travelTip?: string;
  isOfflineFallback?: boolean;
}

// Built-in offline travel dictionary for essential languages when disconnected abroad
const OFFLINE_TRAVEL_LEXICON: Record<string, Record<string, { trans: string; phonetic: string; tip: string }>> = {
  spanish: {
    'hello': { trans: 'Hola', phonetic: 'OH-lah', tip: 'Universal greeting across all Spanish-speaking countries.' },
    'hi': { trans: 'Hola', phonetic: 'OH-lah', tip: 'Friendly universal greeting.' },
    'good morning': { trans: 'Buenos días', phonetic: 'BWEH-nohs DEE-ahs', tip: 'Used until early afternoon.' },
    'good evening': { trans: 'Buenas noches', phonetic: 'BWEH-nahs NOH-chehs', tip: 'Used for both greeting and goodbye after sunset.' },
    'goodbye': { trans: 'Adiós / Hasta luego', phonetic: 'ah-DYOHS / AHS-tah LWEH-goh', tip: '"Hasta luego" (see you later) is most common.' },
    'where is the train station': { trans: '¿Dónde está la estación de tren?', phonetic: 'DON-deh es-TAH lah es-tah-see-OHN deh tren', tip: 'Useful at airports and transit hubs.' },
    'where is the station': { trans: '¿Dónde está la estación?', phonetic: 'DON-deh es-TAH lah es-tah-see-OHN', tip: 'Standard transit inquiry.' },
    'where is the bathroom': { trans: '¿Dónde está el baño?', phonetic: 'DON-deh es-TAH el BAHN-yoh', tip: 'Standard polite question anywhere.' },
    'where is the toilet': { trans: '¿Dónde están los servicios?', phonetic: 'DON-deh es-TAHN lohs sehr-VEE-see-ohs', tip: 'Very polite in Spain.' },
    'where is the hotel': { trans: '¿Dónde está el hotel?', phonetic: 'DON-deh es-TAH el oh-TEL', tip: 'Have the address written on paper or phone.' },
    'how much does this cost': { trans: '¿Cuánto cuesta esto?', phonetic: 'KWAHN-toh KWEHS-tah EHS-toh', tip: 'Essential for local markets and shops.' },
    'how much': { trans: '¿Cuánto es?', phonetic: 'KWAHN-toh ehs', tip: 'Short, natural price question.' },
    'the bill please': { trans: 'La cuenta, por favor', phonetic: 'lah KWEHN-tah pohr fah-VOHR', tip: 'Waiters in Spain won’t bring it until requested.' },
    'thank you': { trans: 'Gracias', phonetic: 'GRAH-see-ahs', tip: 'Always appreciated.' },
    'thank you very much': { trans: 'Muchas gracias', phonetic: 'MOO-chahs GRAH-see-ahs', tip: 'Standard polite gratitude.' },
    'please': { trans: 'Por favor', phonetic: 'pohr fah-VOHR', tip: 'Polite addition to any request.' },
    'excuse me': { trans: 'Disculpe / Perdón', phonetic: 'dees-KOOL-peh / pehr-DOHN', tip: '"Disculpe" to get attention; "Perdón" for passing by.' },
    'help': { trans: '¡Ayuda! / ¡Socorro!', phonetic: 'ah-YOO-dah / soh-KOHR-roh', tip: 'Universal emergency cry.' },
    'water': { trans: 'Agua', phonetic: 'AH-gwah', tip: 'Ask for "agua sin gas" for still water.' },
    'yes': { trans: 'Sí', phonetic: 'see', tip: 'Affirmative.' },
    'no': { trans: 'No', phonetic: 'noh', tip: 'Negative.' },
    'do you speak english': { trans: '¿Habla inglés?', phonetic: 'AH-blah een-GLEHS', tip: 'Polite inquiry before switching languages.' },
    'i need a doctor': { trans: 'Necesito un médico', phonetic: 'neh-seh-SEE-toh oon MEH-dee-koh', tip: 'Critical for medical assistance.' }
  },
  japanese: {
    'hello': { trans: 'こんにちは (Konnichiwa)', phonetic: 'kohn-nee-chee-wah', tip: 'Standard daytime greeting.' },
    'hi': { trans: 'どうも (Doumo)', phonetic: 'doh-moh', tip: 'Casual friendly greeting or thank you.' },
    'good morning': { trans: 'おはようございます (Ohayou gozaimasu)', phonetic: 'oh-hah-yoh goh-zigh-moss', tip: 'Used until about 11 AM.' },
    'good evening': { trans: 'こんばんは (Konbanwa)', phonetic: 'kohn-bahn-wah', tip: 'Used after dark.' },
    'goodbye': { trans: 'さようなら (Sayounara) / じゃあまた (Jaa mata)', phonetic: 'sah-yoh-nah-rah / jah mah-tah', tip: '"Jaa mata" (see you) is much more natural among peers.' },
    'where is the train station': { trans: '駅はどこですか？ (Eki wa doko desu ka?)', phonetic: 'eh-kee wah doh-koh dess kah', tip: 'Stations are the lifeblood of Japanese transit.' },
    'where is the station': { trans: '駅はどこですか？ (Eki wa doko desu ka?)', phonetic: 'eh-kee wah doh-koh dess kah', tip: 'Look for the train icon signage.' },
    'where is the bathroom': { trans: 'お手洗いはどこですか？ (Otearai wa doko desu ka?)', phonetic: 'oh-teh-ah-rah-ee wah doh-koh dess kah', tip: 'Otearai is the most polite term.' },
    'where is the hotel': { trans: 'ホテルはどこですか？ (Hoteru wa doko desu ka?)', phonetic: 'hoh-teh-roo wah doh-koh dess kah', tip: 'Show the address map if needed.' },
    'how much does this cost': { trans: 'これはいくらですか？ (Kore wa ikura desu ka?)', phonetic: 'koh-reh wah ee-koo-rah dess kah', tip: 'Tax is almost always included in listed prices.' },
    'how much': { trans: 'いくらですか？ (Ikura desu ka?)', phonetic: 'ee-koo-rah dess kah', tip: 'Quick price inquiry.' },
    'the bill please': { trans: 'お会計をお願いします (Okaikei o onegaishimasu)', phonetic: 'oh-kye-kay oh oh-neh-guy-she-moss', tip: 'You can make an X shape with your fingers.' },
    'thank you': { trans: 'ありがとうございます (Arigatou gozaimasu)', phonetic: 'ah-ree-gah-toh goh-zigh-moss', tip: 'Bowing slightly while saying this shows deep respect.' },
    'thank you very much': { trans: 'どうもありがとうございます (Doumo arigatou gozaimasu)', phonetic: 'doh-moh ah-ree-gah-toh goh-zigh-moss', tip: 'Highest formal gratitude.' },
    'please': { trans: 'お願いします (Onegaishimasu)', phonetic: 'oh-neh-guy-she-moss', tip: 'Used when asking for a service or handing something.' },
    'excuse me': { trans: 'すみません (Sumimasen)', phonetic: 'soo-mee-mah-sen', tip: 'The ultimate multipurpose polite phrase in Japan.' },
    'help': { trans: '助けてください！ (Tasukete kudasai!)', phonetic: 'tah-soo-keh-teh koo-dah-sigh', tip: 'Urgent call for assistance.' },
    'water': { trans: 'お水 (Omizu)', phonetic: 'oh-mee-zoo', tip: 'Complimentary at almost all Japanese eateries.' },
    'delicious': { trans: '美味しい！ (Oishii!)', phonetic: 'oy-shee', tip: 'Saying this to the chef is highly appreciated.' },
    'do you speak english': { trans: '英語を話せますか？ (Eigo o hanasemasu ka?)', phonetic: 'ay-goh oh hah-nah-seh-moss kah', tip: 'Polite inquiry.' }
  },
  french: {
    'hello': { trans: 'Bonjour', phonetic: 'bohn-zhoor', tip: 'Always say this first when entering any French establishment.' },
    'hi': { trans: 'Salut', phonetic: 'sah-loo', tip: 'Informal, for friends.' },
    'good evening': { trans: 'Bonsoir', phonetic: 'bohn-swahr', tip: 'Used after 6 PM.' },
    'goodbye': { trans: 'Au revoir', phonetic: 'oh ruh-vwahr', tip: 'Universal polite goodbye.' },
    'where is the train station': { trans: 'Où est la gare ?', phonetic: 'oo eh lah gahr', tip: 'Gare is train station; station is for metro.' },
    'where is the bathroom': { trans: 'Où sont les toilettes ?', phonetic: 'oo sohn lay twah-let', tip: 'Toilettes is always plural in French.' },
    'where is the hotel': { trans: 'Où est l’hôtel ?', phonetic: 'oo eh loh-tel', tip: 'Silent "h".' },
    'how much does this cost': { trans: 'Combien ça coûte ?', phonetic: 'kohm-byan sah koot', tip: 'Standard question for prices.' },
    'the bill please': { trans: 'L’addition, s’il vous plaît', phonetic: 'lah-dee-syohn seel voo pleh', tip: 'Standard request at restaurants.' },
    'thank you': { trans: 'Merci', phonetic: 'mair-see', tip: 'Universal gratitude.' },
    'thank you very much': { trans: 'Merci beaucoup', phonetic: 'mair-see boh-koo', tip: 'Deep gratitude.' },
    'please': { trans: 'S’il vous plaît', phonetic: 'seel voo pleh', tip: 'Formal polite phrase.' },
    'excuse me': { trans: 'Excusez-moi / Pardon', phonetic: 'ek-skew-zay mwah / pahr-dohn', tip: 'Always use when getting someone’s attention.' },
    'water': { trans: 'Une carafe d’eau', phonetic: 'ewn kah-rahf doh', tip: 'Ask for this for free tap water in French restaurants.' }
  },
  german: {
    'hello': { trans: 'Hallo / Guten Tag', phonetic: 'HAH-loh / GOO-ten tahk', tip: 'Standard polite daytime greeting.' },
    'good morning': { trans: 'Guten Morgen', phonetic: 'GOO-ten MOHR-gen', tip: 'Morning greeting.' },
    'good evening': { trans: 'Guten Abend', phonetic: 'GOO-ten AH-bent', tip: 'Evening greeting.' },
    'goodbye': { trans: 'Auf Wiedersehen / Tschüss', phonetic: 'owf VEE-der-zay-en / chooss', tip: '"Tschüss" is common and friendly.' },
    'where is the train station': { trans: 'Wo ist der Bahnhof?', phonetic: 'voh ist der BAHN-hohf', tip: 'Bahnhof is central train station.' },
    'where is the bathroom': { trans: 'Wo ist die Toilette?', phonetic: 'voh ist dee twah-LET-teh', tip: 'Clear and universally understood.' },
    'how much does this cost': { trans: 'Wie viel kostet das?', phonetic: 'vee feel KOS-tet dahs', tip: 'Essential for shopping.' },
    'the bill please': { trans: 'Die Rechnung, bitte', phonetic: 'dee REKH-noong BIH-teh', tip: 'Standard bill request.' },
    'thank you': { trans: 'Danke schön', phonetic: 'DAHN-keh shurn', tip: 'Polite thank you.' },
    'please': { trans: 'Bitte', phonetic: 'BIH-teh', tip: 'Means please, you are welcome, or here you go.' },
    'water': { trans: 'Wasser ohne Kohlensäure', phonetic: 'VAHS-ser OH-neh KOH-len-zoy-ruh', tip: 'Specify still water; default is carbonated.' }
  },
  italian: {
    'hello': { trans: 'Buongiorno / Ciao', phonetic: 'bwon-JOHR-noh / chow', tip: 'Buongiorno by day; Ciao with friends.' },
    'good evening': { trans: 'Buonasera', phonetic: 'bwoh-nah-SEH-rah', tip: 'Used late afternoon onwards.' },
    'goodbye': { trans: 'Arrivederci / Ciao', phonetic: 'ah-ree-veh-DARE-chee', tip: 'Polite goodbye.' },
    'where is the train station': { trans: 'Dov’è la stazione?', phonetic: 'doh-VEH lah staht-see-OH-neh', tip: 'Stazione Ferroviaria is train station.' },
    'where is the bathroom': { trans: 'Dov’è il bagno?', phonetic: 'doh-VEH eel BAHN-yoh', tip: 'Standard polite question.' },
    'how much does this cost': { trans: 'Quanto costa questo?', phonetic: 'KWAHN-toh KOHS-tah KWEHS-toh', tip: 'Standard price question.' },
    'the bill please': { trans: 'Il conto, per favore', phonetic: 'eel KOHN-toh pair fah-VOH-reh', tip: 'Ask when you are ready to pay.' },
    'thank you': { trans: 'Grazie mille', phonetic: 'GRAHT-see-eh MEEL-leh', tip: 'Thanks a thousand.' },
    'please': { trans: 'Per favore', phonetic: 'pair fah-VOH-reh', tip: 'Always polite.' }
  },
  mandarin: {
    'hello': { trans: '你好 (Nǐ hǎo)', phonetic: 'nee-how', tip: 'Standard greeting across China and Taiwan.' },
    'good morning': { trans: '早上好 (Zǎoshang hǎo)', phonetic: 'zaow-shahng how', tip: 'Morning greeting.' },
    'goodbye': { trans: '再见 (Zàijiàn)', phonetic: 'zye-jyen', tip: 'Literally means "see you again".' },
    'where is the train station': { trans: '火车站怎么走？ (Huǒchēzhàn zěnme zǒu?)', phonetic: 'hwoh-chuh-jahn dzun-muh dzoh', tip: 'Huochezhan is train station.' },
    'where is the bathroom': { trans: '洗手间在哪里？ (Xǐshǒujiān zài nǎlǐ?)', phonetic: 'shee-show-jyen zye nah-lee', tip: 'Xishoujian is the polite restroom term.' },
    'how much does this cost': { trans: '这个多少钱？ (Zhège duōshǎo qián?)', phonetic: 'juh-guh dwoh-shaow chyen', tip: 'Essential shopping phrase.' },
    'the bill please': { trans: '买单！ (Mǎidān!)', phonetic: 'my-dahn', tip: 'Standard call for check at restaurants.' },
    'thank you': { trans: '谢谢 (Xièxie)', phonetic: 'shyeh-shyeh', tip: 'Universal gratitude.' },
    'please': { trans: '请 (Qǐng)', phonetic: 'ching', tip: 'Polite honorific prefix.' }
  },
  korean: {
    'hello': { trans: '안녕하세요 (Annyeonghaseyo)', phonetic: 'ahn-nyong-hah-seh-yoh', tip: 'Universal polite greeting.' },
    'goodbye': { trans: '안녕히 계세요 (Annyeonghi gyeseyo)', phonetic: 'ahn-nyong-hee geh-seh-yoh', tip: 'Said when you are leaving and the host is staying.' },
    'where is the train station': { trans: '기차역이 어디예요? (Gichayeogi eodiyeyo?)', phonetic: 'gee-chah-yuhg-ee oh-dee-yeh-yoh', tip: 'Gichayeok is train station.' },
    'where is the bathroom': { trans: '화장실이 어디예요? (Hwajangsil-i eodiyeyo?)', phonetic: 'hwah-jahng-sheel-ee oh-dee-yeh-yoh', tip: 'Restroom location inquiry.' },
    'how much does this cost': { trans: '이거 얼마예요? (Igeo eolmayeyo?)', phonetic: 'ee-guh uhl-mah-yeh-yoh', tip: 'Price inquiry.' },
    'the bill please': { trans: '계산서 주세요 (Gyesanseo juseyo)', phonetic: 'kyeh-sahn-suh joo-seh-yoh', tip: 'Check please.' },
    'thank you': { trans: '감사합니다 (Gamsahamnida)', phonetic: 'gahm-sah-hahm-nee-dah', tip: 'Most polite gratitude.' }
  }
};

export async function translateText(
  text: string,
  targetLanguage: string = 'Spanish',
  sourceLanguage: string = 'Auto-detect',
  onProgress?: (stage: string) => void
): Promise<TranslationResult> {
  const clean = text.trim();
  let offlineError = '';

  // 1. Try Online server route if internet/data is active
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        // Fail fast on weak/captive connections so the offline engine takes over.
        signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          targetLanguage,
          sourceLanguage,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.translatedText) {
          return {
            translatedText: data.translatedText,
            detectedSourceLanguage: data.detectedSourceLanguage || sourceLanguage,
            phonetics: data.phonetics || '',
            travelTip: data.travelTip || `Translated into ${targetLanguage}.`,
            isOfflineFallback: false,
          };
        }
      }
    } catch (err) {
      console.warn('Online translation route unreachable, falling back to offline lexicon:', err);
    }
  }

  // 2. Offline neural translation (language packs saved on the phone).
  try {
    const out = await translateOffline(clean, targetLanguage, sourceLanguage === 'Auto-detect' ? undefined : sourceLanguage, onProgress);
    if (out.text.trim()) {
      return {
        translatedText: out.text,
        detectedSourceLanguage: LANGUAGES[out.from]?.name || out.from,
        phonetics: '',
        travelTip: `Translated on this phone from ${LANGUAGES[out.from]?.name || out.from}, no internet needed.`,
        isOfflineFallback: true,
      };
    }
  } catch (err: any) {
    offlineError = err?.message || '';
  }

  // 3. Built-in phrasebook for common travel phrases.
  const langKey = targetLanguage.toLowerCase().replace(/[^a-z]/g, '');
  const lexicon = OFFLINE_TRAVEL_LEXICON[langKey];
  const query = clean.toLowerCase().replace(/[?!.,]/g, '').trim();

  if (lexicon) {
    // Exact match
    if (lexicon[query]) {
      const match = lexicon[query];
      return {
        translatedText: match.trans,
        detectedSourceLanguage: 'English',
        phonetics: match.phonetic,
        travelTip: `${match.tip} (100% Offline Mode)`,
        isOfflineFallback: true,
      };
    }

    // Fuzzy / Partial containment match
    for (const [key, item] of Object.entries(lexicon)) {
      if (query.includes(key) || key.includes(query)) {
        return {
          translatedText: item.trans,
          detectedSourceLanguage: 'English',
          phonetics: item.phonetic,
          travelTip: `${item.tip} (Matched: "${key}" in 100% Offline Mode)`,
          isOfflineFallback: true,
        };
      }
    }
  }

  // 4. Nothing available offline for this language yet.
  return {
    translatedText: offlineError || `I can't translate that into ${targetLanguage} offline yet.`,
    detectedSourceLanguage: sourceLanguage,
    phonetics: '',
    travelTip: offlineError ? '' : 'Say "languages" to see which languages work offline.',
    isOfflineFallback: true,
  };
}

/**
 * Checks if a chat message is a translation command
 */
export function parseTranslationIntent(text: string): { targetLang: string; phrase: string } | null {
  // Pattern 1: translate to [language]: [text]
  const p1 = text.match(/translate (?:this )?(?:to|into) ([a-zA-Z]+)[:\s]+(.+)/i);
  if (p1 && p1[1] && p1[2]) {
    return { targetLang: p1[1].trim(), phrase: p1[2].trim() };
  }

  // Pattern 2: how do you say [text] in [language]
  const p2 = text.match(/how (?:do you|would you) say (.+) in ([a-zA-Z]+)/i);
  if (p2 && p2[1] && p2[2]) {
    return { targetLang: p2[2].trim(), phrase: p2[1].trim() };
  }

  // Pattern 3: translate [text] to [language]
  const p3 = text.match(/translate (.+) (?:to|into) ([a-zA-Z]+)/i);
  if (p3 && p3[1] && p3[2]) {
    return { targetLang: p3[2].trim(), phrase: p3[1].trim() };
  }

  return null;
}
