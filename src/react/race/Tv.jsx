// Retransmission plein écran : la vue 3D (ou 2D) sur tout l'écran, téléphone tourné à l'horizontale, habillée comme à
// la télévision : course et kilomètres restants, écarts des groupes en tête d'écran, profil de l'étape avec la position
// des groupes en bas, dernière phrase du commentateur (lue à voix haute si la voix est activée). Les appels radio de
// vos coureurs s'affichent par-dessus ; tout le reste se règle en quittant la retransmission. Affichage seulement.
import { useEffect } from 'react';
import { Sky } from './Sky.jsx';
import { Decisions } from './Controls.jsx';
import { voiceAvailable, voiceOn, voiceSet, voiceTick } from './Voice.js';

function Chips({ sim }) {
  const L = sim.groups.filter(G => G.riders.some(x => !x.fin && !x.dnf)).sort((a, b) => b.pos - a.pos);
  if (!L.length) return null;
  const H = L[0];
  const pel = sim.pel && L.includes(sim.pel) ? sim.pel : H;
  return (
    <div className="flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none]">
      {L.slice(0, 5).map(G => {
        const xs = G.riders.filter(x => !x.fin && !x.dnf);
        const mine = xs.some(x => x.player);
        const nm =
          xs.length === 1 ? riderName(xs[0].r) : G === H && G !== pel ? 'Tête' : G === pel ? 'Peloton' : 'Groupe';
        return (
          <span
            key={G.id}
            className={
              'shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums backdrop-blur ' +
              (mine
                ? 'bg-pink-600/80 text-white'
                : G === H
                  ? 'bg-amber-300/90 text-slate-950'
                  : 'bg-slate-950/70 text-slate-100')
            }
          >
            {nm} · {xs.length}
            {G === H ? '' : ' ' + boardGapTxt(sim, H, G)}
          </span>
        );
      })}
    </div>
  );
}
// profil de l'étape en bandeau, avec les groupes (rose : vos coureurs)
function MiniProfile({ sim }) {
  const P = sim.P;
  const W = 600,
    H = 40;
  let mn = 1e9,
    mx = -1e9;
  for (let i = 0; i < P.n; i++) {
    mn = Math.min(mn, P.alt[i]);
    mx = Math.max(mx, P.alt[i]);
  }
  const rng = Math.max(300, mx - mn);
  const X = km => (km / sim.dist) * W,
    Y = a => H - 4 - ((a - mn) / rng) * (H - 10);
  const step = Math.max(1, Math.floor(P.n / 200));
  let pts = `0,${H} `;
  for (let i = 0; i < P.n; i += step) pts += `${X(i * STEP).toFixed(1)},${Y(P.alt[i]).toFixed(1)} `;
  pts += `${W},${Y(P.alt[P.n - 1])} ${W},${H}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-full" preserveAspectRatio="none" aria-hidden="true">
      <polygon
        points={pts}
        fill="rgba(56,189,248,.35)"
        stroke="#7dd3fc"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      {sim.groups
        .filter(G => G.riders.some(x => !x.fin && !x.dnf))
        .map(G => (
          <line
            key={G.id}
            x1={X(Math.min(G.pos, sim.dist))}
            x2={X(Math.min(G.pos, sim.dist))}
            y1="0"
            y2={H}
            stroke={G.riders.some(x => x.player) ? '#f472b6' : '#f8fafc'}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        ))}
    </svg>
  );
}
export function TvMode({ sim, rc }) {
  voiceTick(sim);
  useEffect(() => {
    // (Échap pour quitter, sur ordinateur)
    const k = e => e.key === 'Escape' && ((UI.tv = false), renderLive());
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const H = sim.groups.find(G => G.riders.some(x => !x.fin));
  const kmL = H ? Math.max(0, sim.dist - H.pos) : 0;
  const com = sim.log
    .slice(-30)
    .reverse()
    .find(l => /^🎙️/.test(l.txt || ''));
  // (conseil de tourner le téléphone : les cinq premières secondes seulement)
  if (!UI.tvT0) UI.tvT0 = Date.now();
  const portrait =
    typeof window !== 'undefined' && window.innerHeight > window.innerWidth && Date.now() - UI.tvT0 < 5000;
  const playing = !!UI.speed;
  const btn =
    'flex h-9 min-w-9 items-center justify-center rounded-full bg-slate-950/70 px-2 text-sm text-slate-100 ring-1 ring-white/15 backdrop-blur';
  return (
    <div
      className="fixed inset-0 z-40 h-[100dvh] w-screen bg-black"
      role="dialog"
      aria-label="Retransmission plein écran"
    >
      <Sky sim={sim} tv />
      {/* haut : la course, les écarts ; commandes à droite (sous le bandeau dessiné par la vue) */}
      <div className="pointer-events-none absolute inset-x-0 top-8 flex items-start justify-between gap-2 px-2 pt-[env(safe-area-inset-top)]">
        <div className="pointer-events-auto min-w-0 space-y-1">
          <div className="w-fit rounded-md bg-slate-950/70 px-2 py-0.5 text-[11px] text-slate-300 backdrop-blur">
            {rc.name} · {sim.spec.name} ·{' '}
            <b className="text-slate-50">{kmL < 10 ? kmL.toFixed(1) : Math.round(kmL)} km</b>
          </div>
          <Chips sim={sim} />
        </div>
        <div className="pointer-events-auto flex shrink-0 gap-1">
          {voiceAvailable() ? (
            <button
              type="button"
              className={btn}
              aria-label={voiceOn() ? 'Couper la voix du commentateur' : 'Activer la voix du commentateur'}
              onClick={() => (voiceSet(!voiceOn(), m => ((UI.voiceMsg = m), renderLive())), renderLive())}
            >
              {voiceOn() ? '🔊' : '🔇'}
            </button>
          ) : null}
          <button
            type="button"
            className={btn}
            aria-label={playing ? 'Pause' : 'Lecture'}
            onClick={() => setSpeed(playing ? 0 : UI.baseSpeed || 2)}
          >
            {playing ? '⏸' : '▶'}
          </button>
          <button
            type="button"
            className={btn + ' tabular-nums'}
            aria-label="Vitesse"
            onClick={() => {
              const k = ((UI.speed || 1) % (SPEEDS.length - 1)) + 1;
              UI.autoPace = false;
              setSpeed(k);
            }}
          >
            ×{fmtDec(SPEEDS[UI.speed || UI.baseSpeed || 2] * 30, 0)}
          </button>
          <button
            type="button"
            className={btn}
            aria-label="Quitter la retransmission"
            onClick={() => ((UI.tv = false), (UI.tvT0 = 0), renderLive())}
          >
            ✕
          </button>
        </div>
      </div>
      {/* bas : appel radio de vos coureurs, sinon la phrase du commentateur ; profil de l'étape */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 px-2 pb-[max(env(safe-area-inset-bottom),6px)]">
        {UI.voiceMsg ? (
          <button
            type="button"
            className="pointer-events-auto mb-1 block w-fit max-w-full rounded-md bg-sky-900/85 px-2.5 py-1 text-left text-[12px] text-slate-100"
            onClick={() => ((UI.voiceMsg = null), renderLive())}
          >
            {UI.voiceMsg}
          </button>
        ) : null}
        {sim.ask || (!S.car && sim.allyOffer) ? (
          <div className="pointer-events-auto mb-1">
            <Decisions sim={sim} />
          </div>
        ) : com ? (
          <div className="mb-1 w-fit max-w-full rounded-md bg-slate-950/75 px-2.5 py-1 text-[13px] leading-snug text-slate-100 backdrop-blur">
            {com.txt.replace(/^🎙️\s*/, '')}
          </div>
        ) : null}
        <div className="rounded-md bg-slate-950/50 px-1 backdrop-blur">
          <MiniProfile sim={sim} />
        </div>
      </div>
      {portrait ? (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 flex justify-center">
          <span className="rounded-full bg-slate-950/75 px-3 py-1 text-xs text-slate-200">
            ↻ Tournez le téléphone pour le grand écran
          </span>
        </div>
      ) : null}
    </div>
  );
}
