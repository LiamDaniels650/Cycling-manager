// Écran de course en direct : retransmission, final, groupes, mes coureurs et actions, radio-course, commandes.
// Dans les 15 derniers km, l'écran bascule en mode « final » : le décompte, la carte des groupes jusqu'à la ligne
// et mes ordres passent en haut ; la retransmission complète, le détail des groupes et la radio sont repliés.
import { useEffect } from 'react';
import { Card, noLead } from '../ui.jsx';
import { RaceHeader, Clock, StageProfile, GapChart, VirtualLeader, VerticalProfile } from './Broadcast.jsx';
import { Finale, inFinale } from './Finale.jsx';
import { FinalActions } from './FinalActions.jsx';
import { Peloton } from './Peloton.jsx';
import { MyTeam, Nego } from './Team.jsx';
import { RadioFeed, Dock } from './Controls.jsx';
import { Situation, MomentPanel } from './Situation.jsx';
import { Sky } from './Sky.jsx';
import { RaceBar, RaceSteps } from './RaceBar.jsx';
import { TvMode } from './Tv.jsx';
import { voiceTick } from './Voice.js';

function Fold({ title, children }) {
  return (
    <details className="rounded-lg bg-slate-900">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-display text-base font-semibold text-slate-200">
        {noLead(title)}
      </summary>
      <div className="space-y-3 p-2 pt-0">{children}</div>
    </details>
  );
}
// Écran allumé pendant la course en direct (téléphone) : verrou de mise en veille demandé à l'entrée, repris quand
// on revient sur l'onglet (le navigateur le relâche quand la page est masquée), relâché en quittant la course.
// Sans effet si le navigateur ne le permet pas.
function useWakeLock() {
  useEffect(() => {
    let lock = null,
      alive = true;
    const ask = () => {
      if (!alive || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
      navigator.wakeLock.request('screen').then(
        l => {
          if (alive) lock = l;
          else l.release().catch(() => {});
        },
        () => {}
      );
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', ask);
      if (lock) lock.release().catch(() => {});
    };
  }, []);
}
export function LiveRace() {
  useWakeLock();
  // à l'entrée dans le final, l'écran change de disposition : on remonte en haut une seule fois
  const fin = UI.sim ? inFinale(UI.sim) : false;
  const photo = !!(UI.sim && UI.sim.photo);
  useEffect(() => {
    if (fin) window.scrollTo(0, 0);
  }, [fin, photo]);
  const sim = UI.sim;
  const rc = S.rc;
  const frac = UI.acc || 0;
  // retransmission plein écran (jusqu'à l'arrivée ; la photo-finish revient à l'écran normal)
  if (UI.tv && sim && !sim.photo) return <TvMode sim={sim} rc={rc} />;
  voiceTick(sim);
  const phone = typeof window !== 'undefined' && window.innerWidth < 1280;
  if (inFinale(sim) && phone && !sim.photo) return <FinaleMobile sim={sim} rc={rc} frac={frac} />;
  if (inFinale(sim))
    return (
      <div className="space-y-3 pb-36">
        <div className="flex items-baseline justify-between gap-2 px-1 text-sm text-slate-300">
          <b className="truncate text-slate-100">
            {rc.name} · {sim.spec.name}
          </b>
          <span className="shrink-0 tabular-nums">{fmtTime(Math.max(0, sim.t * 60 - 30 + frac * 30))}</span>
        </div>
        {/* sur grand écran : le final à gauche, le détail à droite */}
        <div className="space-y-3 xl:grid xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:items-start xl:gap-3 xl:space-y-0">
          <div className="space-y-3">
            <MomentPanel sim={sim} />
            {sim.photo ? null : <Sky sim={sim} compact />}
            <Finale sim={sim}>{sim.photo ? null : <FinalActions sim={sim} />}</Finale>
            {sim.photo ? null : (
              <div className="space-y-2 empty:hidden">
                <Nego sim={sim} />
              </div>
            )}
          </div>
          <div className="space-y-3">
            <Fold title="📺 Retransmission complète (profil, écarts)">
              <Card>
                <RaceHeader sim={sim} rc={rc} />
                <Clock sim={sim} frac={frac} />
                <StageProfile spec={sim.spec} Pf={UI.Pf} sim={sim} frac={frac} />
                <GapChart sim={sim} />
                <VirtualLeader sim={sim} />
              </Card>
            </Fold>
            <Fold title="👥 Tous mes coureurs et ordres d'équipe">
              <MyTeam sim={sim} />
            </Fold>
            <Fold title="🚴 Détail des groupes">
              <Peloton sim={sim} />
            </Fold>
            <Fold title="📻 Radio-course">
              <RadioFeed sim={sim} />
            </Fold>
          </div>
        </div>
        <Dock sim={sim} />
      </div>
    );
  // téléphone et tablette : la retransmission reste en haut, le reste passe en onglets (un seul ouvert à la fois),
  // au lieu d'une colonne d'une dizaine de blocs à faire défiler
  if (phone) return <LiveMobile sim={sim} rc={rc} frac={frac} />;
  return (
    <div className="space-y-3 pb-36 xl:grid xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] xl:items-start xl:gap-3 xl:space-y-0">
      {/* sur grand écran : la retransmission et les groupes à gauche, mes coureurs et la radio à droite */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h1 className="font-display text-2xl font-bold leading-tight text-slate-50">{rc.name}</h1>
          <span className="flex items-center gap-2 text-sm text-slate-400">
            {sim.spec.name}
            <TvButton />
          </span>
        </div>
        <RaceSteps step="live" />
        <RaceBar sim={sim} />
        <MomentPanel sim={sim} />
        {UI.momOpen == null ? <Situation sim={sim} /> : null}
        <Sky sim={sim} />
        <Peloton sim={sim} />
        <Card>
          <RaceHeader sim={sim} rc={rc} />
          <Clock sim={sim} frac={frac} />
          <StageProfile spec={sim.spec} Pf={UI.Pf} sim={sim} frac={frac} />
          <GapChart sim={sim} />
          <div className="min-h-5">
            <VirtualLeader sim={sim} />
          </div>
        </Card>
      </div>
      <div className="space-y-3">
        <MyTeam sim={sim} />
        <RadioFeed sim={sim} />
      </div>
      <Dock sim={sim} />
    </div>
  );
}
// Barre d'onglets collée en haut pendant le défilement ; pastille rose : quelque chose de neuf dans l'onglet.
function TabBar({ tabs, tab, go, dot }) {
  return (
    <div className="sticky top-[57px] z-10 -mx-1 bg-slate-950/95 px-1 py-1 backdrop-blur md:top-0" role="tablist">
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => go(k)}
            className={
              'relative min-h-10 rounded-md px-1 text-[12px] font-semibold leading-tight ' +
              (tab === k ? 'bg-slate-800 text-slate-50 shadow-[inset_0_-3px_0_#f2c94c]' : 'bg-slate-900 text-slate-400')
            }
          >
            {l}
            {dot(k) ? <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-rose-500" /> : null}
          </button>
        ))}
      </div>
    </div>
  );
}
// Pastilles communes : un de mes coureurs a faim ou une fringale ; un message radio nouveau qui me concerne.
function alerts(sim, tab) {
  const nLog = sim.log.length;
  if (tab === 'radio') UI.liveLogSeen = nLog;
  return {
    team: sim.runners.some(x => x.player && !x.fin && !x.dnf && (x.hungry || x.bonk)),
    radio:
      tab !== 'radio' &&
      nLog > (UI.liveLogSeen || 0) &&
      sim.log.slice(UI.liveLogSeen || 0).some(l => l.cls === 'me' || l.cls === 'bad'),
  };
}
const FIN_TABS = [
  ['ordres', 'Mes ordres'],
  ['groupes', 'Groupes'],
  ['equipe', 'Équipe'],
  ['radio', 'Radio'],
  ['ecarts', 'Profil'],
];
// Le final sur téléphone : en haut, le décompte et la route jusqu'à la ligne (toujours visibles), la vue du ciel
// réduite ; dessous, un onglet à la fois. « Mes ordres » est ouvert d'office : c'est là qu'on joue le final.
function FinaleMobile({ sim, rc, frac }) {
  const tab = FIN_TABS.some(t => t[0] === UI.finTab) ? UI.finTab : 'ordres';
  const al = alerts(sim, tab);
  const go = k => ((UI.finTab = k), renderLive());
  return (
    <div className="space-y-2 pb-36">
      <div className="flex items-baseline justify-between gap-2 px-1 text-sm text-slate-300">
        <b className="truncate text-slate-100">
          {rc.name} · {sim.spec.name}
        </b>
        <span className="shrink-0 tabular-nums">{fmtTime(Math.max(0, sim.t * 60 - 30 + frac * 30))}</span>
      </div>
      <MomentPanel sim={sim} />
      <Finale sim={sim} part="head" />
      <Sky sim={sim} compact short />
      <TabBar tabs={FIN_TABS} tab={tab} go={go} dot={k => (k === 'equipe' && al.team) || (k === 'radio' && al.radio)} />
      {tab === 'ordres' ? (
        <>
          <FinalActions sim={sim} compact />
          <div className="space-y-2 empty:hidden">
            <Nego sim={sim} />
          </div>
        </>
      ) : null}
      {tab === 'groupes' ? <Finale sim={sim} part="detail" /> : null}
      {tab === 'equipe' ? <MyTeam sim={sim} compact /> : null}
      {tab === 'radio' ? <RadioFeed sim={sim} /> : null}
      {tab === 'ecarts' ? <PhoneProfile sim={sim} rc={rc} frac={frac} /> : null}
      <Dock sim={sim} />
    </div>
  );
}
const LIVE_TABS = [
  ['equipe', 'Mon équipe'],
  ['groupes', 'Groupes'],
  ['radio', 'Radio'],
  ['ecarts', 'Profil'],
];
// Disposition téléphone : bandeau, moment décisif et vue du ciel en haut ; onglets collés en haut pendant le
// défilement ; un seul panneau ouvert. Pastille : un de mes coureurs a faim ou une fringale, un message radio nouveau.
function LiveMobile({ sim, rc, frac }) {
  const tab = LIVE_TABS.some(t => t[0] === UI.liveTab) ? UI.liveTab : 'equipe';
  const { team: alertTeam, radio: newRadio } = alerts(sim, tab);
  const go = k => ((UI.liveTab = k), renderLive());
  return (
    <div className="space-y-2 pb-36">
      <div className="flex items-baseline justify-between gap-x-3">
        <h1 className="truncate font-display text-xl font-bold leading-tight text-slate-50">{rc.name}</h1>
        <span className="flex shrink-0 items-center gap-2 text-xs text-slate-400">
          {sim.spec.name}
          <TvButton />
        </span>
      </div>
      <RaceBar sim={sim} flat />
      <MomentPanel sim={sim} />
      {/* d'abord comprendre : la situation et le conseil (avec son bouton), puis la retransmission ; pendant le rejeu
          d'un moment décisif, la vue du ciel le montre : elle remonte juste sous le panneau */}
      {UI.momOpen == null ? <Situation sim={sim} /> : null}
      <Sky sim={sim} lite />
      <TabBar
        tabs={LIVE_TABS}
        tab={tab}
        go={go}
        dot={k => (k === 'equipe' && alertTeam) || (k === 'radio' && newRadio)}
      />
      {tab === 'equipe' ? <MyTeam sim={sim} compact /> : null}
      {tab === 'groupes' ? <Peloton sim={sim} /> : null}
      {tab === 'radio' ? <RadioFeed sim={sim} /> : null}
      {tab === 'ecarts' ? <PhoneProfile sim={sim} rc={rc} frac={frac} /> : null}
      <Dock sim={sim} />
    </div>
  );
}
// Onglet « Profil » du téléphone : le profil vertical en direct (groupes, écarts, vos coureurs), puis l'écart dans le
// temps et le maillot virtuel ; le profil complet de l'étape, à l'horizontale, reste à portée dans un repli.
function PhoneProfile({ sim, rc, frac }) {
  return (
    <Card>
      <RaceHeader sim={sim} rc={rc} />
      <Clock sim={sim} frac={frac} />
      <VerticalProfile spec={sim.spec} Pf={UI.Pf} sim={sim} frac={frac} />
      <GapChart sim={sim} />
      <div className="min-h-5">
        <VirtualLeader sim={sim} />
      </div>
      <details className="mt-2 rounded-lg bg-slate-800/50">
        <summary className="flex min-h-10 cursor-pointer items-center px-3 text-sm text-slate-300">
          Profil complet de l'étape
        </summary>
        <div className="px-1 pb-2">
          <StageProfile spec={sim.spec} Pf={UI.Pf} sim={sim} frac={frac} />
        </div>
      </details>
    </Card>
  );
}
// Bouton de la retransmission plein écran
function TvButton() {
  return (
    <button
      type="button"
      onClick={() => ((UI.tv = true), (UI.tvT0 = 0), renderLive(), window.scrollTo(0, 0))}
      className="flex min-h-9 items-center gap-1 rounded-full bg-sky-500 px-3 text-xs font-semibold text-slate-950"
    >
      📺 Plein écran
    </button>
  );
}
