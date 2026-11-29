/* Erreurs : toute erreur JavaScript (page, promesse, affichage React, Web Worker) est notée une fois par session
   (UI.errors, avec sa pile d'appels), inscrite au journal de partie et jointe au rapport de signalement
   (reportBuild) ; un bandeau propose de la signaler en un clic. Le jeu continue autant que possible : sans cela,
   un plantage chez un joueur restait inconnu (le changement d'équipe a bloqué des parties sans que personne le
   sache). Tout reste sur l'appareil du joueur : rien n'est envoyé nulle part. */

const ERR_MAX = 20;
// Note une erreur (where : page, promesse, affichage, worker ; e : Error, texte ou événement).
function errCapture(where, e) {
  try {
    const msg = String(
      (e && (e.message || (e.reason && e.reason.message) || (typeof e.reason === 'string' && e.reason))) ||
        e ||
        'erreur inconnue'
    ).slice(0, 300);
    const stack = String((e && (e.stack || (e.reason && e.reason.stack) || (e.error && e.error.stack))) || '')
      .split('\n')
      .slice(0, 8)
      .join('\n');
    UI.errors = UI.errors || [];
    if (UI.errors.some(x => x.msg === msg && x.where === where)) return; // (une fois par session)
    const E = {
      where,
      msg,
      stack,
      at: new Date().toISOString(),
      view: UI.view,
      season: S ? S.season : null,
      week: S ? S.week : null,
    };
    UI.errors.push(E);
    if (UI.errors.length > ERR_MAX) UI.errors.shift();
    if (S) journalAdd('erreur', `${where} : ${msg}`);
    UI.errBanner = E;
    if (typeof render === 'function') setTimeout(() => render(), 0);
  } catch (_) {
    // (le capteur ne doit jamais lui-même casser le jeu)
  }
}
// Branche le capteur sur la page (appelé une fois au démarrage).
function errInstall() {
  window.addEventListener('error', ev => errCapture('page', ev.error || ev.message));
  window.addEventListener('unhandledrejection', ev => errCapture('promesse', ev.reason));
}
// Signale l'erreur affichée dans le bandeau (rapport complet : état, rejeu de l'étape, journal, erreurs).
function errReport() {
  const E = UI.errBanner;
  UI.errBanner = null;
  reportExport(`Erreur automatique (${E ? E.where : '?'}) : ${E ? E.msg : ''}`);
}
