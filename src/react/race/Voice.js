// Commentateur à la voix : les lignes du commentateur (🎙️) et les moments forts de votre équipe sont lus à voix haute
// par la synthèse vocale du navigateur (voix française de l'appareil, aucun fichier son). Deux phrases en attente au
// plus : en accéléré, on n'accumule pas de retard sur la course. Le choix est gardé (dsc_voice). Affichage seulement.
const KEY = 'dsc_voice';
let QUEUE = [];
let SEEN = null;
let SIM = null;
let VOICE = null;
export function voiceAvailable() {
  return (
    typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
  );
}
export function voiceOn() {
  if (UI.voice == null) {
    try {
      UI.voice = localStorage.getItem(KEY) === '1';
    } catch (e) {
      UI.voice = false;
    }
  }
  return !!UI.voice && voiceAvailable();
}
export function voiceSet(on) {
  UI.voice = !!on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch (e) {}
  if (!on && voiceAvailable()) {
    QUEUE = [];
    window.speechSynthesis.cancel();
  } else if (on) say('Bonjour à tous, bienvenue sur la course.');
}
const clean = t =>
  String(t)
    .replace(/<[^>]*>/g, '')
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/\s+/g, ' ')
    .replace(/^\s*[:·-]\s*/, '')
    .trim();
function pickVoice() {
  if (VOICE) return VOICE;
  const vs = window.speechSynthesis.getVoices() || [];
  VOICE = vs.find(v => /^fr(-|_)FR/i.test(v.lang)) || vs.find(v => /^fr/i.test(v.lang)) || null;
  return VOICE;
}
function next() {
  const ss = window.speechSynthesis;
  if (ss.speaking || ss.pending || !QUEUE.length) return;
  const u = new SpeechSynthesisUtterance(QUEUE.shift());
  u.lang = 'fr-FR';
  const v = pickVoice();
  if (v) u.voice = v;
  u.rate = 1.07;
  u.onend = () => next();
  ss.speak(u);
}
function say(txt) {
  if (!voiceAvailable()) return;
  const t = clean(txt);
  if (!t) return;
  QUEUE.push(t);
  if (QUEUE.length > 2) QUEUE = QUEUE.slice(-2);
  next();
}
// À chaque rendu de la course : les nouvelles lignes à lire
export function voiceTick(sim) {
  if (!sim || !voiceOn()) return;
  // (nouvelle course, ou voix activée en cours de route : on ne relit pas ce qui s'est déjà passé)
  if (SIM !== sim || SEEN == null) {
    SIM = sim;
    SEEN = sim.log.length;
    return;
  }
  const L = sim.log;
  for (let i = SEEN; i < L.length; i++) {
    const l = L[i];
    const txt = l.txt || '';
    if (/^🎙️/.test(txt) || (l.cls === 'me' && /^📻/.test(txt)) || /^(⚡|🌬️ BORDURE|✂️|🏆)/.test(txt)) say(txt);
  }
  SEEN = L.length;
  next();
}
