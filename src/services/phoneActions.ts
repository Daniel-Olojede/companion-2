/**
 * Phone control: lets the companion carry out tasks on the device when asked
 * ("call 0803…", "text Mum I'm on my way", "turn on the flashlight", "open
 * WhatsApp", "navigate to the airport", "what's my battery?"). Everything uses
 * standard phone links and browser features, so it works offline too
 * (calls, texts, flashlight, apps and battery need no data at all).
 *
 * A web app can't press buttons inside other apps or change system settings,
 * so for anything outside its reach it says so honestly.
 */

export interface PhoneActionReply {
  response: string;
  skill: string;
  /** Run immediately (inside the user's tap or voice command). */
  run?: () => void | Promise<void>;
  /** Shown as a button when the phone needs a tap to confirm (e.g. dialing). */
  action?: { label: string; run: () => void };
}

const openUrl = (url: string) => {
  try {
    const a = document.createElement('a');
    a.href = url;
    a.target = url.startsWith('http') ? '_blank' : '_self';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    window.location.href = url;
  }
};

const isAndroid = () => /Android/i.test(navigator.userAgent || '');
const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || '');

// ---------------------------------------------------------------- flashlight

let torchStream: MediaStream | null = null;

async function setTorch(on: boolean): Promise<boolean> {
  try {
    if (!on) {
      torchStream?.getTracks().forEach((t) => t.stop());
      torchStream = null;
      return true;
    }
    if (!torchStream) {
      torchStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    }
    const track = torchStream.getVideoTracks()[0];
    const caps: any = (track as any).getCapabilities?.() || {};
    if (!caps.torch) {
      torchStream.getTracks().forEach((t) => t.stop());
      torchStream = null;
      return false;
    }
    await track.applyConstraints({ advanced: [{ torch: true } as any] });
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- contacts

/** Lets the user pick a contact (Android Chrome); returns a phone number. */
async function pickContactNumber(): Promise<string | null> {
  const c = (navigator as any).contacts;
  if (!c?.select) return null;
  try {
    const [person] = await c.select(['name', 'tel'], { multiple: false });
    return person?.tel?.[0] || null;
  } catch {
    return null;
  }
}

const PHONE_RE = /(\+?\d[\d\s().-]{5,}\d)/;
const cleanNumber = (n: string) => n.replace(/[^\d+]/g, '');

// ---------------------------------------------------------------- apps

const APPS: Record<string, { android?: string; ios?: string; web: string }> = {
  whatsapp: { android: 'intent://send#Intent;scheme=whatsapp;package=com.whatsapp;end', ios: 'whatsapp://', web: 'https://web.whatsapp.com' },
  youtube: { android: 'intent://www.youtube.com/#Intent;scheme=https;package=com.google.android.youtube;end', ios: 'youtube://', web: 'https://www.youtube.com' },
  instagram: { android: 'intent://instagram.com/#Intent;scheme=https;package=com.instagram.android;end', ios: 'instagram://', web: 'https://www.instagram.com' },
  facebook: { android: 'intent://facebook.com/#Intent;scheme=https;package=com.facebook.katana;end', ios: 'fb://', web: 'https://www.facebook.com' },
  tiktok: { android: 'intent://www.tiktok.com/#Intent;scheme=https;package=com.zhiliaoapp.musically;end', ios: 'tiktok://', web: 'https://www.tiktok.com' },
  twitter: { android: 'intent://twitter.com/#Intent;scheme=https;package=com.twitter.android;end', ios: 'twitter://', web: 'https://x.com' },
  x: { android: 'intent://twitter.com/#Intent;scheme=https;package=com.twitter.android;end', ios: 'twitter://', web: 'https://x.com' },
  spotify: { android: 'intent://open.spotify.com/#Intent;scheme=https;package=com.spotify.music;end', ios: 'spotify://', web: 'https://open.spotify.com' },
  telegram: { android: 'intent://resolve#Intent;scheme=tg;package=org.telegram.messenger;end', ios: 'tg://', web: 'https://web.telegram.org' },
  gmail: { android: 'intent://#Intent;scheme=googlegmail;package=com.google.android.gm;end', ios: 'googlegmail://', web: 'https://mail.google.com' },
  maps: { android: 'geo:0,0', ios: 'maps://', web: 'https://maps.google.com' },
  'google maps': { android: 'geo:0,0', ios: 'comgooglemaps://', web: 'https://maps.google.com' },
  snapchat: { android: 'intent://#Intent;scheme=snapchat;package=com.snapchat.android;end', ios: 'snapchat://', web: 'https://www.snapchat.com' },
  netflix: { android: 'intent://www.netflix.com/#Intent;scheme=https;package=com.netflix.mediaclient;end', ios: 'nflx://', web: 'https://www.netflix.com' },
  phone: { android: 'tel:', ios: 'tel:', web: 'tel:' },
  dialer: { android: 'tel:', ios: 'tel:', web: 'tel:' },
  messages: { android: 'sms:', ios: 'sms:', web: 'sms:' },
  calendar: { android: 'intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.APP_CALENDAR;end', ios: 'calshow://', web: 'https://calendar.google.com' },
  camera: { android: 'intent://#Intent;action=android.media.action.STILL_IMAGE_CAMERA;end', web: '' },
  settings: { android: 'intent://#Intent;action=android.settings.SETTINGS;end', ios: 'App-prefs:', web: '' },
  'wifi settings': { android: 'intent://#Intent;action=android.settings.WIFI_SETTINGS;end', ios: 'App-prefs:WIFI', web: '' },
  'bluetooth settings': { android: 'intent://#Intent;action=android.settings.BLUETOOTH_SETTINGS;end', ios: 'App-prefs:Bluetooth', web: '' },
  clock: { android: 'intent://#Intent;action=android.intent.action.SHOW_ALARMS;end', ios: 'clock-alarm://', web: '' },
  alarms: { android: 'intent://#Intent;action=android.intent.action.SHOW_ALARMS;end', ios: 'clock-alarm://', web: '' },
};

function appUrl(name: string): string | null {
  const app = APPS[name];
  if (!app) return null;
  if (isAndroid() && app.android) return app.android;
  if (isIOS() && app.ios) return app.ios;
  return app.web || app.android || null;
}

// ---------------------------------------------------------------- entry point

const strip = (s: string) => s.trim().replace(/^["'“]|["'”]$/g, '').replace(/[.!?]+$/, '').trim();

/** Returns a phone action for the request, or null if it isn't one. */
export function parsePhoneAction(input: string): PhoneActionReply | null {
  const t = input.trim();
  const low = t.toLowerCase().replace(/[.!?]+$/, '');

  // Flashlight / torch
  const torch = low.match(/\b(?:turn|switch|put)\s+(on|off)\s+(?:the\s+|my\s+)?(?:flash ?light|torch|flash)\b|\b(?:flash ?light|torch)\s+(on|off)\b/);
  if (torch) {
    const on = (torch[1] || torch[2]) === 'on';
    return {
      response: on ? 'Turning the flashlight on.' : 'Flashlight off.',
      skill: 'Phone control',
      run: async () => {
        const ok = await setTorch(on);
        if (!ok && on) alert("This phone's browser won't let me control the flashlight. You can swipe down and tap Torch.");
      },
    };
  }

  // Calls
  const call = t.match(/^(?:please\s+)?(?:call|phone|ring|dial)\s+(.+)$/i);
  if (call && !/^(?:me|it|this|that|them|him|her)\b/i.test(call[1])) {
    const target = strip(call[1]);
    const num = target.match(PHONE_RE)?.[1];
    if (num) {
      const n = cleanNumber(num);
      return {
        response: `Calling ${num.trim()}. Tap the button if your phone doesn't open the dialer by itself.`,
        skill: 'Phone control',
        run: () => openUrl(`tel:${n}`),
        action: { label: `Call ${num.trim()}`, run: () => openUrl(`tel:${n}`) },
      };
    }
    const canPick = !!(navigator as any).contacts?.select;
    return {
      response: canPick
        ? `Tap the button to pick ${target} from your contacts and I'll call them.`
        : `I can't read your contacts from here. Tell me ${target}'s number ("call 0803 123 4567"), or tap the button to open your dialer.`,
      skill: 'Phone control',
      action: canPick
        ? {
            label: `Pick ${target}`,
            run: async () => {
              const n = await pickContactNumber();
              if (n) openUrl(`tel:${cleanNumber(n)}`);
            },
          }
        : { label: 'Open dialer', run: () => openUrl('tel:') },
    };
  }

  // Text messages / WhatsApp
  const msg = t.match(/^(?:please\s+)?(?:text|sms|message|send (?:a )?(?:text|message|sms)(?: to)?|whatsapp|send (?:a )?whatsapp(?: message)?(?: to)?)\s+(.+?)(?:\s+(?:saying|that says|that|to say|:)\s+(.+))?$/i);
  if (msg) {
    const viaWhatsApp = /whatsapp/i.test(t);
    const who = strip(msg[1]);
    const body = msg[2] ? strip(msg[2]) : '';
    if (!body && who.split(/\s+/).length > 4) return null;
    const num = who.match(PHONE_RE)?.[1];
    const enc = encodeURIComponent(body);
    const smsUrl = (n: string) => (isIOS() ? `sms:${n}&body=${enc}` : `sms:${n}?body=${enc}`);
    const waUrl = (n: string) => `https://wa.me/${n.replace(/^\+/, '')}?text=${enc}`;
    const go = (n: string) => openUrl(viaWhatsApp ? (n ? waUrl(cleanNumber(n)) : `https://wa.me/?text=${enc}`) : smsUrl(n ? cleanNumber(n) : ''));
    const canPick = !!(navigator as any).contacts?.select;
    if (num || viaWhatsApp || !canPick) {
      return {
        response: `${viaWhatsApp ? 'Opening WhatsApp' : 'Opening your messages'}${body ? ` with "${body}" ready to send` : ''}${
          num ? ` to ${num.trim()}` : ''
        }. You just hit send.`,
        skill: 'Phone control',
        run: () => go(num || ''),
        action: { label: viaWhatsApp ? 'Open WhatsApp' : 'Open messages', run: () => go(num || '') },
      };
    }
    return {
      response: `Tap the button to pick ${who} from your contacts${body ? ` and I'll get "${body}" ready to send` : ''}.`,
      skill: 'Phone control',
      action: {
        label: `Pick ${who}`,
        run: async () => {
          const n = await pickContactNumber();
          if (n) go(n);
        },
      },
    };
  }

  // Email
  const mail = t.match(/^(?:send an? )?e-?mail\s+(?:to\s+)?(\S+@\S+)(?:\s+(?:about|saying|subject)\s+(.+))?$/i);
  if (mail) {
    const url = `mailto:${mail[1]}${mail[2] ? `?subject=${encodeURIComponent(strip(mail[2]))}` : ''}`;
    return { response: `Opening an email to ${mail[1]}.`, skill: 'Phone control', run: () => openUrl(url), action: { label: 'Open email', run: () => openUrl(url) } };
  }

  // Navigation / maps
  const nav = t.match(/^(?:navigate|directions|take me|give me directions|how do i get|show me the way)\s+(?:to\s+)?(.+)$/i) || t.match(/^(?:find|show)\s+(.+?)\s+on (?:the )?map$/i);
  if (nav) {
    const place = strip(nav[1]);
    const q = encodeURIComponent(place);
    const url = isAndroid() ? `geo:0,0?q=${q}` : isIOS() ? `maps://?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
    return { response: `Opening maps for ${place}.`, skill: 'Phone control', run: () => openUrl(url), action: { label: 'Open maps', run: () => openUrl(url) } };
  }

  // Open an app
  const open = low.match(/^(?:please\s+)?(?:open|launch|start|go to)\s+(?:the\s+|my\s+)?(.+?)(?:\s+app)?$/);
  if (open) {
    const name = open[1].trim();
    const url = appUrl(name);
    if (url) {
      return { response: `Opening ${name}.`, skill: 'Phone control', run: () => openUrl(url), action: { label: `Open ${name}`, run: () => openUrl(url) } };
    }
    if (/^https?:\/\/|\.\w{2,}(\/|$)/.test(name)) {
      const href = name.startsWith('http') ? name : `https://${name}`;
      return { response: `Opening ${name}.`, skill: 'Phone control', run: () => openUrl(href) };
    }
  }

  // Web search (needs data, but the app handles the hand-off)
  const search = low.match(/^(?:google|search (?:google )?for|look up)\s+(.+)$/);
  if (search && !/online|the web/.test(low)) {
    const url = `https://www.google.com/search?q=${encodeURIComponent(search[1])}`;
    return { response: `Searching for "${search[1]}".`, skill: 'Phone control', run: () => openUrl(url) };
  }

  // Battery
  if (/\b(?:my|phone'?s?|the phone'?s?) battery\b|\bbattery (?:level|percentage|life left)\b|\bhow much charge\b/.test(low)) {
    return {
      response: 'Checking your battery…',
      skill: 'Phone control',
      run: async () => {
        const b = await (navigator as any).getBattery?.().catch(() => null);
        alert(
          b
            ? `Battery: ${Math.round(b.level * 100)}%${b.charging ? ', charging' : ''}.`
            : "This browser doesn't share the battery level with me. You can see it in your status bar."
        );
      },
    };
  }

  // Vibrate / find my phone
  if (/^(?:vibrate|buzz|make (?:the|my) phone vibrate|find my phone|where is my phone)/.test(low)) {
    return { response: 'Bzzz!', skill: 'Phone control', run: () => void navigator.vibrate?.([400, 150, 400, 150, 400]) };
  }

  // Keep screen on
  const wake = low.match(/\b(keep|stop keeping) (?:the )?screen (?:on|awake)\b/);
  if (wake) {
    const on = wake[1] === 'keep';
    return {
      response: on ? "I'll keep the screen on while I'm open." : 'Okay, the screen can sleep again.',
      skill: 'Phone control',
      run: async () => {
        try {
          if (on) (window as any).__wakeLock = await (navigator as any).wakeLock?.request('screen');
          else await (window as any).__wakeLock?.release?.();
        } catch {
          /* not supported */
        }
      },
    };
  }

  // Fullscreen
  if (/\b(go |enter )?full ?screen\b/.test(low) && !/exit|leave/.test(low)) {
    return { response: 'Going fullscreen.', skill: 'Phone control', run: () => void document.documentElement.requestFullscreen?.().catch(() => {}) };
  }

  // Copy / share
  const copy = t.match(/^copy\s+(.+?)(?:\s+to (?:the |my )?clipboard)?$/i);
  if (copy) {
    const text = strip(copy[1]);
    return { response: `Copied "${text}".`, skill: 'Phone control', run: () => void navigator.clipboard?.writeText(text).catch(() => {}) };
  }
  const share = t.match(/^share\s+(.+)$/i);
  if (share && (navigator as any).share) {
    const text = strip(share[1]);
    return { response: 'Opening the share menu.', skill: 'Phone control', run: () => void navigator.share({ text }).catch(() => {}) };
  }

  // Alarms map onto reminders
  const alarm = t.match(/^(?:set|make|create)\s+(?:an?\s+)?alarm\s+(?:for\s+)?(.+)$/i);
  if (alarm) return null; // handled by the reminder tool via rewriteAlarm()

  // Things a web app genuinely can't do
  if (/\b(turn|switch)\s+(on|off)\s+(?:the\s+)?(wi-?fi|bluetooth|data|airplane mode|hotspot)\b|\b(volume|brightness)\s+(up|down)\b|\b(take a screenshot|restart|reboot|shut down|power off)\b/.test(low)) {
    const settings = appUrl('settings');
    return {
      response:
        "That one's a system switch I'm not allowed to flip from inside an app, sadly. I can open your settings so it's one tap away though.",
      skill: 'Phone control',
      action: settings ? { label: 'Open settings', run: () => openUrl(settings) } : undefined,
    };
  }
  return null;
}

/** "set an alarm for 7am" -> "remind me at 7am to wake up" for the reminder tool. */
export function rewriteAlarm(input: string): string | null {
  const m = input.trim().match(/^(?:set|make|create)\s+(?:an?\s+)?alarm\s+(?:for\s+)?(.+?)(?:\s+(?:to|for)\s+(.+))?[.!]?$/i);
  if (!m) return null;
  const when = m[1].trim();
  const what = m[2]?.trim() || 'wake up';
  return /^\d|^in\b|^at\b|tomorrow/i.test(when) ? `remind me ${/^(in|at)\b/i.test(when) ? '' : /^\d/.test(when) ? 'at ' : ''}${when} to ${what}` : null;
}
