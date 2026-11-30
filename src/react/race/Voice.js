// Commentateur à la voix : les lignes du commentateur (🎙️) et les moments forts de votre équipe sont lus à voix haute
// par la synthèse vocale du navigateur (voix française de l'appareil, aucun fichier son). Deux phrases en attente au
// plus : en accéléré, on n'accumule pas de retard sur la course. Le choix est gardé (dsc_voice). Affichage seulement.
const KEY = 'dsc_voice';
let QUEUE = [];
let SEEN = null;
let SIM = null;
let VOICE = null;
let KEEP = []; // (phrases en cours gardées en mémoire : Safari abandonne parfois une phrase qui n'est plus référencée)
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
export function voiceSet(on, cb) {
  UI.voice = !!on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch (e) {}
  if (!on && voiceAvailable()) {
    QUEUE = [];
    window.speechSynthesis.cancel();
  } else if (on)
    // (première phrase lue tout de suite, dans le geste qui active la voix : sur iPhone, c'est ce qui « déverrouille »
    // la synthèse vocale ; le compte rendu dit si l'appareil a bien commencé à parler)
    voiceTest(cb || (() => {}));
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
  // (sur iPhone, la liste des voix arrive après coup : on ne retient une voix que si on l'a trouvée)
  VOICE = vs.find(v => /^fr(-|_)FR/i.test(v.lang)) || vs.find(v => /^fr/i.test(v.lang)) || null;
  return VOICE;
}
function next() {
  const ss = window.speechSynthesis;
  // (Safari met parfois la synthèse en pause d'elle-même : on la relance)
  if (ss.paused) ss.resume();
  if (ss.speaking || !QUEUE.length) return;
  const u = new SpeechSynthesisUtterance(QUEUE.shift());
  u.lang = 'fr-FR';
  const v = pickVoice();
  if (v) u.voice = v;
  u.rate = 1.07;
  KEEP.push(u);
  const fin = () => {
    KEEP = KEEP.filter(w => w !== u);
    next();
  };
  u.onend = fin;
  u.onerror = fin;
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
// À chaque rendu de la course : les nouvelles lignes à lire. Le journal de course garde 400 lignes au plus (les plus
// anciennes s'effacent) : on se repère à la dernière ligne lue, pas à leur nombre (sinon, journal plein, plus rien
// n'était lu).
export function voiceTick(sim) {
  if (!sim || !voiceOn()) return;
  const L = sim.log;
  // (nouvelle course, ou voix activée en cours de route : on ne relit pas ce qui s'est déjà passé)
  if (SIM !== sim || SEEN == null) {
    SIM = sim;
    SEEN = L[L.length - 1] || null;
    return;
  }
  let i = SEEN ? L.lastIndexOf(SEEN) + 1 : 0;
  if (SEEN && i === 0) i = Math.max(0, L.length - 3); // (ligne lue effacée entre-temps : les plus récentes)
  for (; i < L.length; i++) {
    const l = L[i];
    const txt = l.txt || '';
    if (/^🎙️/.test(txt) || (l.cls === 'me' && /^📻/.test(txt)) || /^(⚡|🌬️ BORDURE|✂️|🏆)/.test(txt)) say(txt);
  }
  SEEN = L[L.length - 1] || SEEN;
  next();
}
// Essai de la voix (bouton) : une phrase lue tout de suite, et ce que l'appareil répond, pour comprendre un silence
export function voiceTest(done) {
  if (!voiceAvailable()) return done('Ce navigateur ne propose pas de synthèse vocale.');
  const ss = window.speechSynthesis;
  const n = (ss.getVoices() || []).length;
  const fr = pickVoice();
  ss.cancel();
  QUEUE = [];
  const u = new SpeechSynthesisUtterance('Essai de la voix du commentateur. Le peloton est groupé.');
  u.lang = 'fr-FR';
  if (fr) u.voice = fr;
  KEEP.push(u);
  let started = false;
  u.onstart = () => {
    started = true;
    done(
      `🔊 Lecture en cours (${fr ? fr.name : 'voix par défaut'}, ${n} voix sur l'appareil). Rien entendu ? Vérifiez le volume et le bouton silencieux.`
    );
  };
  u.onerror = e => done(`La voix a échoué : ${e.error || 'erreur inconnue'} (${n} voix sur l'appareil).`);
  u.onend = () => (KEEP = KEEP.filter(v => v !== u));
  ss.speak(u);
  if (ss.paused) ss.resume();
  setTimeout(() => {
    if (!started)
      done(
        `La lecture n'a pas démarré (${n} voix sur l'appareil, ${fr ? 'voix française trouvée' : 'pas de voix française'}).`
      );
  }, 2500);
}
