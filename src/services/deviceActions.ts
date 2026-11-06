/**
 * Things the companion can do on the phone itself when asked by voice or
 * text: torch on/off, vibrate, keep the screen awake, battery level, where am I,
 * call / text / WhatsApp someone, navigate, search, play on YouTube, copy or
 * share the last reply, full screen and connection status.
 *
 * Phrases are matched on-device first (works offline). When online, the cloud
 * AI can also trigger an action by adding a hidden [[do:action]] tag to its
 * reply for requests worded in ways the patterns below don't catch.
 */

export interface ActionReply {
  response: string;
  spoken?: string;
  notice?: string;
}

// ---------------------------------------------------------------- torch

let torchStream: MediaStream | null = null;

export function isTorchOn(): boolean {
  return !!torchStream;
}

async function setTorch(on: boolean): Promise<ActionReply> {
  if (!on) {
    if (!torchStream) return { response: "The torch is already off." };
    torchStream.getTracks().forEach((t) => t.stop());
    torchStream = null;
    return { response: 'Torch off.', notice: '🔦 Torch off' };
  }
  if (torchStream) return { response: "It's already on." };
  if (!navigator.mediaDevices?.getUserMedia) {
    return { response: "This browser won't let me reach the torch. Try opening me in Chrome on your phone." };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    const track = stream.getVideoTracks()[0];
    const caps: any = (track as any).getCapabilities?.() || {};
    if (!caps.torch) {
      stream.getTracks().forEach((t) => t.stop());
      return {
        response:
          "I can't switch the torch on from here. Your phone's browser doesn't let apps control the flash (iPhones never do), so you'll have to use the torch in your quick settings.",
      };
    }
    await track.applyConstraints({ advanced: [{ torch: true } as any] });
    torchStream = stream;
    // If the system takes the camera back (e.g. another app), forget the stream.
    track.addEventListener('ended', () => {
      if (torchStream === stream) torchStream = null;
    });
    return { response: 'Torch on.', notice: '🔦 Torch on. Say "torch off" when you\'re done' };
  } catch (err: any) {
    if (err?.name === 'NotAllowedError') {
      return { response: 'I need camera permission to use the torch. Allow it when your phone asks, then try again.' };
    }
    return { response: "I couldn't get the torch to turn on. The camera might be busy in another app." };
  }
}

// ---------------------------------------------------------------- screen

let wakeLock: any = null;

async function keepScreenOn(on: boolean): Promise<ActionReply> {
  if (!on) {
    if (wakeLock) {
      await wakeLock.release().catch(() => {});
      wakeLock = null;
    }
    return { response: "Okay, your screen can go to sleep normally again." };
  }
  try {
    wakeLock = await (navigator as any).wakeLock.request('screen');
    wakeLock.addEventListener?.('release', () => (wakeLock = null));
    return { response: "Done, I'll keep your screen awake while I'm open.", notice: '☀️ Screen stays on' };
  } catch {
    return { response: "Your browser won't let me keep the screen on, sorry." };
  }
}

async function toggleFullscreen(on: boolean): Promise<ActionReply> {
  try {
    if (on) {
      await document.documentElement.requestFullscreen?.();
      return { response: 'Full screen.' };
    }
    if (document.fullscreenElement) await document.exitFullscreen();
    return { response: 'Back to normal.' };
  } catch {
    return { response: "Full screen isn't available here." };
  }
}

// ---------------------------------------------------------------- info

async function batteryLevel(): Promise<ActionReply> {
  try {
    const b = await (navigator as any).getBattery();
    const pct = Math.round(b.level * 100);
    const charging = b.charging ? " and it's charging" : '';
    const tip = !b.charging && pct <= 20 ? ' Might be time to plug in.' : '';
    return { response: `You're on ${pct}% battery${charging}.${tip}` };
  } catch {
    return { response: "Your browser doesn't tell me the battery level, sorry. Check the top of your screen." };
  }
}

function whereAmI(): Promise<ActionReply> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ response: "I can't get your location on this device." });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const lat = latitude.toFixed(5);
        const lon = longitude.toFixed(5);
        const text = `You're at about ${lat}, ${lon} (within ${Math.round(accuracy)} metres).`;
        if (navigator.onLine) {
          openUrl(`https://www.google.com/maps?q=${lat},${lon}`);
          resolve({ response: `${text} I've opened it on the map.`, spoken: "Got it. I've opened your location on the map." });
        } else {
          resolve({ response: `${text} Maps need internet, but you can save those coordinates.`, spoken: "I've got your coordinates. They're on screen." });
        }
      },
      () => resolve({ response: 'I need location permission for that. Allow it when your phone asks, then try again.' }),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  });
}

// ---------------------------------------------------------------- links

function openUrl(url: string) {
  const w = window.open(url, '_blank', 'noopener');
  if (!w) window.location.href = url;
}

const digits = (s: string) => s.replace(/[^\d+]/g, '');
const isNumber = (s: string) => digits(s).replace('+', '').length >= 5;

/** Phone numbers saved from earlier chats ("Mum's number is 0803..."). */
function savedContacts(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem('companion_contacts_v1') || '{}');
  } catch {
    return {};
  }
}

function saveContact(name: string, number: string) {
  const all = savedContacts();
  all[name.toLowerCase()] = number;
  try {
    localStorage.setItem('companion_contacts_v1', JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

function resolveContact(who: string): string | null {
  if (isNumber(who)) return digits(who);
  const c = savedContacts();
  const key = who.toLowerCase().replace(/^(my|the)\s+/, '').trim();
  return c[key] || c[`my ${key}`] || null;
}

// ---------------------------------------------------------------- vibrate / find

function vibrate(): ActionReply {
  if (!navigator.vibrate?.([400, 150, 400, 150, 400])) {
    return { response: "Your phone's browser won't let me vibrate it." };
  }
  return { response: 'Bzzz.' };
}

async function flashSos(): Promise<ActionReply> {
  const r = await setTorch(true);
  if (!torchStream) return r;
  const track = torchStream.getVideoTracks()[0];
  const pattern = [200, 200, 200, 200, 200, 600, 600, 200, 600, 200, 600, 600, 200, 200, 200, 200, 200, 600];
  let on = true;
  (async () => {
    for (const ms of pattern) {
      on = !on;
      await track.applyConstraints({ advanced: [{ torch: on } as any] }).catch(() => {});
      await new Promise((res) => setTimeout(res, ms));
    }
    await setTorch(false);
  })();
  navigator.vibrate?.([200, 200, 200, 200, 200, 600, 600, 200, 600, 200, 600]);
  return { response: 'Flashing SOS with the torch.', notice: '🆘 SOS' };
}

// ---------------------------------------------------------------- matching

export interface ActionContext {
  lastReply?: string;
}

const clean = (s: string) => s.trim().replace(/[.!?]+$/, '').trim();

/** Matches a spoken/typed device command. Returns null if it isn't one. */
export async function runDeviceAction(input: string, ctx: ActionContext = {}): Promise<ActionReply | null> {
  const t = clean(input.toLowerCase()).replace(/^(?:hey |ok(?:ay)? )?(?:please |can you |could you |would you |pls )?/, '').replace(/\s+please$/, '');
  const torchWord = '(?:torch(?:light)?|flash ?light|flash|light)';
  // Recover the user's original capitalisation for names, places and searches.
  const orig = (part: string) => {
    const i = input.toLowerCase().indexOf(part);
    return i >= 0 ? input.slice(i, i + part.length) : part;
  };

  if (new RegExp(`\\b(?:sos|s\\.o\\.s)\\b`).test(t) && /\b(flash|torch|light|signal)\b/.test(t)) return flashSos();
  if (new RegExp(`^(?:turn|switch|put) (?:on )?(?:the |my )?${torchWord}(?: on)?$|^${torchWord} on$|^(?:on|open) (?:the )?${torchWord}$|^i need (?:some )?light$|^it'?s (?:too )?dark(?: here| in here)?$`).test(t) && !/\boff\b/.test(t)) return setTorch(true);
  if (new RegExp(`^(?:turn|switch|put) (?:off )?(?:the |my )?${torchWord}(?: off)?$|^${torchWord} off$|^(?:off|close) (?:the )?${torchWord}$`).test(t) && /\boff\b|close/.test(t)) return setTorch(false);
  if (new RegExp(`^(?:toggle|flip) (?:the )?${torchWord}$`).test(t)) return setTorch(!torchStream);

  if (/^(?:vibrate|buzz)(?: (?:my |the )?phone)?$|^make (?:my |the )?phone (?:vibrate|buzz)$/.test(t)) return vibrate();
  if (/\b(?:keep|leave) (?:the |my )?screen (?:on|awake)\b|\bdon'?t let (?:the |my )?screen (?:sleep|turn off)\b|^stay awake$/.test(t)) return keepScreenOn(true);
  if (/\b(?:let (?:the |my )?screen (?:sleep|turn off)|stop keeping (?:the )?screen on|screen can sleep)\b/.test(t)) return keepScreenOn(false);
  if (/^(?:go |make it |enter )?full ?screen$/.test(t)) return toggleFullscreen(true);
  if (/^(?:exit|leave|close) full ?screen$/.test(t)) return toggleFullscreen(false);

  if (/\b(?:battery|charge) (?:level|percentage|left|status)\b|\bhow much (?:battery|charge)\b|^(?:what'?s|check) (?:my |the )?battery\b|^battery$/.test(t)) return batteryLevel();
  if (/^(?:where am i|what'?s my location|(?:show|find|get) my location|where are we)$/.test(t)) return whereAmI();
  if (/^(?:am i (?:online|offline|connected)|(?:do i|is there) (?:have )?(?:internet|data|network)|check (?:my )?(?:internet|connection))$/.test(t)) {
    return { response: navigator.onLine ? "Yep, you're online." : "You're offline right now. Most of what I do still works though." };
  }

  // "X's number is 0803..." — remember it for calls and texts.
  let m = t.match(/^(?:save |remember )?(?:my )?([a-z][a-z ]{0,25}?)'?s (?:phone )?number is ([+\d][\d\s-]{4,})$/);
  if (m) {
    saveContact(m[1].trim(), digits(m[2]));
    return { response: `Saved. Say "call ${m[1].trim()}" any time.` };
  }

  m = t.match(/^(?:call|ring|phone|dial)(?: up)? (.+)$/);
  if (m && !/^(?:me|you|it|this|that)\b/.test(m[1])) {
    const who = m[1].replace(/\s+(?:now|for me)$/, '').trim();
    const num = resolveContact(who);
    if (!num) return { response: `I don't have a number for ${who} yet. Tell me "${who}'s number is …" and I'll remember it.` };
    window.location.href = `tel:${num}`;
    return { response: `Calling ${isNumber(who) ? num : who}.` };
  }

  m = t.match(/^(?:text|sms|message|send (?:a )?(?:text|message|sms) to)\s+(.+?)(?:\s+(?:saying|that|to say)\s+(.+))?$/);
  if (m && !/^(?:me|on whatsapp)/.test(m[1])) {
    const onWhatsApp = /\bon whatsapp\b/.test(m[1]) || /whatsapp/.test(t);
    const who = m[1].replace(/\s*on whatsapp\b/, '').trim();
    const body = m[2] ? input.slice(input.toLowerCase().lastIndexOf(m[2])).replace(/[.!?]+$/, '') : '';
    const num = resolveContact(who);
    if (onWhatsApp) {
      openUrl(`https://wa.me/${num ? num.replace(/^\+/, '') : ''}${body ? `?text=${encodeURIComponent(body)}` : ''}`);
      return { response: `Opening WhatsApp${num ? ` for ${who}` : ''}.` };
    }
    if (!num) return { response: `I don't have a number for ${who} yet. Tell me "${who}'s number is …" and I'll remember it.` };
    window.location.href = `sms:${num}${body ? `?body=${encodeURIComponent(body)}` : ''}`;
    return { response: `Opening a text to ${who}${body ? ` that says "${body}"` : ''}. Just hit send.` };
  }
  m = t.match(/^(?:whatsapp|open whatsapp)(?: (.+))?$/);
  if (m) {
    const num = m[1] ? resolveContact(m[1]) : null;
    openUrl(num ? `https://wa.me/${num.replace(/^\+/, '')}` : 'https://wa.me/');
    return { response: 'Opening WhatsApp.' };
  }

  m =
    t.match(/^(?:navigate|directions|give me directions)(?: me)?(?: to)? (.+)$/) ||
    t.match(/^(?:take|get|drive|walk) me (?:to|home to) (.+)$/) ||
    t.match(/^how do i get to (.+)$/);
  if (m && m[1]) {
    if (!navigator.onLine) return { response: 'Directions need internet. Turn your data on and ask me again.' };
    openUrl(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(orig(m[1]))}`);
    return { response: `Opening directions to ${orig(m[1])}.` };
  }
  m = t.match(/^(?:play|put on) (.+?) on youtube$/) || t.match(/^youtube (.+)$/) || t.match(/^search youtube for (.+)$/);
  if (m) {
    if (!navigator.onLine) return { response: 'YouTube needs internet. Turn your data on and ask again.' };
    openUrl(`https://www.youtube.com/results?search_query=${encodeURIComponent(orig(m[1]))}`);
    return { response: `Finding ${orig(m[1])} on YouTube.` };
  }
  m = t.match(/^(?:google|search (?:google |the web |online )?for|look up online) (.+)$/);
  if (m) {
    if (!navigator.onLine) return { response: "I can't search the web offline, but ask me and I'll answer from what I know." };
    openUrl(`https://www.google.com/search?q=${encodeURIComponent(orig(m[1]))}`);
    return { response: `Searching for ${orig(m[1])}.` };
  }
  m = t.match(/^(?:email|send an email to|mail) ([^\s]+@[^\s]+)$/);
  if (m) {
    window.location.href = `mailto:${m[1]}`;
    return { response: `Opening an email to ${m[1]}.` };
  }

  if (/^(?:copy (?:that|this|it|your (?:last )?(?:reply|answer|message))|copy to clipboard)$/.test(t)) {
    if (!ctx.lastReply) return { response: "There's nothing to copy yet." };
    try {
      await navigator.clipboard.writeText(ctx.lastReply);
      return { response: 'Copied.' };
    } catch {
      return { response: "Your browser blocked the clipboard, sorry." };
    }
  }
  if (/^share (?:that|this|it|your (?:last )?(?:reply|answer|message))$/.test(t)) {
    if (!ctx.lastReply) return { response: "There's nothing to share yet." };
    try {
      await navigator.share({ text: ctx.lastReply });
      return { response: 'Shared.' };
    } catch {
      return { response: "Sharing isn't available here." };
    }
  }

  if (/^(?:turn|switch) (?:on|off) (?:the |my )?(?:wi-?fi|bluetooth|airplane mode|mobile data|hotspot)\b|^(?:turn|put) (?:the )?(?:volume|brightness) (?:up|down)\b|^(?:increase|decrease|raise|lower) (?:the )?(?:volume|brightness)\b/.test(t)) {
    return {
      response:
        "I wish I could, but phones don't let web apps change Wi-Fi, Bluetooth, volume or brightness. Swipe down for quick settings. I can do the torch, vibration, keeping the screen on, calls, texts, maps and more.",
    };
  }

  return null;
}

/** Actions the cloud AI may trigger by tag. */
const TAG_ACTIONS: Record<string, string> = {
  torch_on: 'turn on the torch',
  torch_off: 'turn off the torch',
  vibrate: 'vibrate',
  screen_on: 'keep screen on',
  screen_sleep: 'let screen sleep',
  battery: 'battery level',
  location: 'where am i',
  sos: 'flash sos',
};

export const DEVICE_ACTIONS_PROMPT = `You can control a few things on the user's phone. If the user asks for one of these (however they phrase it, e.g. "it's pitch black in here"), do it by adding the tag at the very end of your reply, and keep the reply short, like "Got it." The user never sees the tag.
[[do:torch_on]] [[do:torch_off]] [[do:vibrate]] [[do:screen_on]] (keep screen awake) [[do:screen_sleep]] [[do:battery]] [[do:location]] [[do:sos]] (flash SOS with the torch)
Only use a tag when the user clearly wants that action. You can't change Wi-Fi, Bluetooth, volume or brightness.`;

/** Pulls [[do:...]] tags out of an AI reply and runs them. Returns the cleaned text. */
export async function runTaggedActions(reply: string, ctx: ActionContext = {}): Promise<{ text: string; extra?: ActionReply }> {
  const tags = [...reply.matchAll(/\[\[do:([a-z_]+)\]\]/g)].map((m) => m[1]);
  const text = reply.replace(/\s*\[\[do:[a-z_]+\]\]\s*/g, ' ').trim();
  let extra: ActionReply | undefined;
  for (const tag of tags) {
    const phrase = TAG_ACTIONS[tag];
    if (!phrase) continue;
    const r = await runDeviceAction(phrase, ctx).catch(() => null);
    if (r && (tag === 'battery' || tag === 'location' || /can't|couldn't|won't|need/.test(r.response))) extra = r;
    else if (r?.notice) extra = { ...r, response: '' };
  }
  return { text, extra };
}
