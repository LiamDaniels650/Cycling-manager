// Briefing d'avant-étape (portage fidèle de viewBriefing et gearCard) : profil et difficultés, ce qui va décider
// l'étape, météo, matériel et ravitaillement, consignes et plans d'attaque, chrono par équipes, plan de course,
// ordres conditionnels, options du direct, départ, classement général.
import { RaceSteps } from '../race/RaceBar.jsx';
import { Card, Btn, Html, Bar, RiderLink, Select } from '../ui.jsx';
import { StageProfile } from '../race/Broadcast.jsx';
import { Standings } from './StageResult.jsx';
import { Climbs, StageKeys } from './Bits.jsx';

// Ce que le matériel du jour change, en secondes, par rapport au conseil du staff (estimation sur le profil).
function GearSeconds({ spec, cur }) {
  const s = gearStageSeconds(spec, cur);
  return (
    <div className={'mt-1 text-sm ' + (s < -1 ? 'text-emerald-300' : s > 1 ? 'text-rose-300' : 'text-slate-300')}>
      ⏱️{' '}
      {Math.abs(s) <= 1
        ? 'Matériel conforme au conseil du staff.'
        : `Par rapport au conseil du staff : environ ${Math.abs(s)} s ${s < 0 ? 'gagnées' : 'perdues'} sur l'étape.`}
    </div>
  );
}
function Gear({ rc, spec }) {
  const cur = gearFor({ player: true }, rc, spec);
  const rec = autoGear(spec);
  const opts = (set, k) => Object.entries(set).map(([v, g]) => [v, g.lbl + (rec[k] === v ? ' ★' : '')]);
  const wind = spec.wind >= 3 ? '💨 vent fort' : spec.wind >= 2 ? '🌬️ vent modéré' : 'vent faible';
  const itt = isITT(spec) || isTTT(spec);
  const fp = feedPlanFor(rc, spec),
    frec = autoFeed(spec);
  return (
    <Card title="🌦️ Météo, matériel et ravitaillement" right={<Btn onClick={() => gearAuto()}>🧑‍💼 Auto</Btn>}>
      <div className="text-sm text-slate-300">
        {WX[spec.wx || 'sec']} · {wind} · régime {WX_REGIME[regimeAt(S.cal[rc.calIdx].w)]}
        {reconDone(rc) ? ' · 🗺️ parcours reconnu' : ''}
      </div>
      {(rc.sel[0] || []).some(id => isHome(rc, S.riders[id])) ? (
        <div className="mt-1 text-xs text-emerald-300">
          🏠 À domicile :{' '}
          {(rc.sel[0] || [])
            .filter(id => isHome(rc, S.riders[id]))
            .map(id => riderName(S.riders[id]))
            .join(', ')}{' '}
          — devant leur public, un peu plus motivés.
        </div>
      ) : null}
      {rc.travel ? (
        <div className="mt-1 text-xs text-amber-200">
          ✈️ Déplacement depuis une course lointaine : {rc.travel.n} coureur{rc.travel.n > 1 ? 's' : ''} arrive
          {rc.travel.n > 1 ? 'nt' : ''} avec +{rc.travel.f} de fatigue.
        </div>
      ) : null}
      {spec.wx === 'chaleur' ? (
        <div className="mt-1 text-xs text-slate-300">
          🥵 Acclimatés à la chaleur (chambre chaude) :{' '}
          {(rc.sel[0] || []).filter(id => S.riders[id].heatAcc > 0).length}/{(rc.sel[0] || []).length} — la chaleur les
          use moitié moins.
        </div>
      ) : null}
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Select
          value={cur.wheels}
          onChange={v => (setGear('wheels', v), render())}
          options={opts(GEAR.wheels, 'wheels')}
        />
        <Select value={cur.tyres} onChange={v => (setGear('tyres', v), render())} options={opts(GEAR.tyres, 'tyres')} />
        <Select
          value={cur.press || 'normale'}
          onChange={v => (setGear('press', v), render())}
          options={opts(GEAR.press, 'press')}
        />
        <Select
          value={cur.dev || 'standard'}
          onChange={v => (setGear('dev', v), render())}
          options={opts(GEAR.dev, 'dev')}
        />
        {itt ? null : (
          <Select
            value={cur.spare || 'non'}
            onChange={v => (setGear('spare', v), render())}
            options={opts(GEAR.spare, 'spare')}
          />
        )}
      </div>
      <GearSeconds spec={spec} cur={cur} />
      <div className="mt-1 text-xs text-slate-400">
        {GEAR.wheels[cur.wheels].d} · {GEAR.tyres[cur.tyres].d}
      </div>
      <div className="mt-1 text-xs text-slate-400">
        ★ conseil du staff : {GEAR.wheels[rec.wheels].lbl.toLowerCase()}, {GEAR.tyres[rec.tyres].lbl.toLowerCase()}
        {itt ? '' : `, ravitaillement ${FEED_PLANS[frec].lbl.toLowerCase()}`}.
      </div>
      {itt ? null : (
        <>
          <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-200">
            🍌 Ravitaillement
            <Select
              value={fp}
              onChange={v => (setFeed(v), save(), render())}
              options={Object.entries(FEED_PLANS).map(([v, f]) => [v, f.lbl + (frec === v ? ' ★' : '')])}
            />
          </label>
          <div className="mt-1 text-xs text-slate-400">
            {FEED_PLANS[fp].d}. Chaque coureur a aussi deux barres en poche (radio « Mange maintenant »).
          </div>
        </>
      )}
    </Card>
  );
}
function obeyPct(r) {
  return Math.round(
    clamp(
      0.62 +
        (r.dis / 100) * 0.4 +
        (r.moral - 55) / 300 -
        (r.amb / 100) * 0.18 +
        (r.trait === 'modele' ? 0.3 : 0) -
        (r.trait === 'leaderne' ? 0.12 : 0),
      0.3,
      0.99
    ) * 100
  );
}
function Orders({ rc, spec, ids }) {
  const ttt = isTTT(spec);
  const itt = isITT(spec) || ttt;
  if (ttt && (!rc.tttLeader || !ids.includes(rc.tttLeader)))
    rc.tttLeader = ids
      .slice()
      .sort(
        (a, b) => (rc.specs.length > 1 ? rc.gc[a] - rc.gc[b] : 0) || overall(S.riders[b].s) - overall(S.riders[a].s)
      )[0];
  const lead = ids.filter(id => (rc.orders[id] || {}).o === 'leader').length,
    spr = ids.filter(id => (rc.orders[id] || {}).o === 'sprint').length;
  return (
    <Card title="Consignes d'avant-course" right={<Btn onClick={() => autoMine()}>🧑‍💼 Auto</Btn>}>
      {/* le plan d'un coup d'œil, puis une ligne par coureur (pastille : énergie et forme réunies) */}
      {!ttt && !itt ? <PlanSummary rc={rc} ids={ids} /> : null}
      <div className="divide-y divide-slate-800 overflow-hidden rounded-xl bg-slate-800/40">
        {ids.map(id => {
          const r = S.riders[id];
          const o = rc.orders[id] || { o: 'protect' };
          const ob = obeyPct(r);
          const st = Math.min(rc.energy[id] ?? 100, r.forme);
          return (
            <div key={id} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-2.5 py-2">
              <div className="flex min-w-[44%] flex-1 items-center gap-2 text-sm">
                <span
                  className={
                    'inline-block h-2.5 w-2.5 shrink-0 rounded-full ' +
                    (st > 66 ? 'bg-emerald-400' : st > 40 ? 'bg-yellow-300' : 'bg-rose-500')
                  }
                  title={`Énergie ${Math.round(rc.energy[id] ?? 100)} · forme ${Math.round(r.forme)}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    <RiderLink r={r} />
                  </span>
                  <span className="block truncate text-xs text-slate-400">
                    {ARCH[r.arch].lbl} ·{' '}
                    <span
                      className={ob > 85 ? 'text-emerald-300' : ob > 70 ? 'text-sky-300' : 'text-rose-300'}
                      title="Probabilité estimée de respecter une consigne d'équipier"
                    >
                      obéit {ob} %
                    </span>
                  </span>
                </span>
              </div>
              <div className="grid min-w-[52%] flex-1 grid-cols-1 gap-1.5">
                {ttt ? (
                  <span className="text-xs text-slate-400">
                    {rc.tttLeader === id ? '⭐ leader du chrono' : 'rouleur'}
                  </span>
                ) : itt ? (
                  <span className="block">
                    <Select
                      value={TT_PACE[o.itt] ? o.itt : 'gerer'}
                      onChange={v => (setOrd(id, 'itt', v), render())}
                      options={Object.entries(TT_PACE).map(([k, p]) => [k, p.lbl])}
                    />
                    <span className="mt-0.5 block text-xs text-slate-400">
                      {TT_PACE[TT_PACE[o.itt] ? o.itt : 'gerer'].d} Conseil de l'adjoint :{' '}
                      {TT_PACE[ttAdvice(r, rc.specs[rc.si], buildProfile(rc.specs[rc.si]), 'leader')].lbl.toLowerCase()}
                      .
                    </span>
                  </span>
                ) : (
                  <>
                    <Select
                      value={o.o}
                      onChange={v => setOrd(id, 'o', v)}
                      options={Object.entries(ORDERS).map(([k, v]) => [k, v.lbl])}
                    />
                    {o.o === 'leader' || o.o === 'free' ? (
                      <Select
                        value={o.att || 'final'}
                        onChange={v => (setOrd(id, 'att', v), render())}
                        options={Object.entries(ATT)}
                      />
                    ) : null}
                    {o.o === 'sprint' ? (
                      <>
                        <Select
                          value={(rc.sprintPlan || {})[id] || 'auto'}
                          onChange={v => (
                            ((S.rc.sprintPlan = S.rc.sprintPlan || {})[id] = v === 'auto' ? null : v),
                            save(),
                            render()
                          )}
                          options={[
                            ['auto', 'Lancement : instinct'],
                            ['long', 'Long ≈ 280 m (endurant, vent de dos)'],
                            ['court', 'Court ≈ 170 m (vent de face)'],
                          ]}
                        />
                        <Select
                          value={String((rc.sprintWheel || {})[id] || '')}
                          onChange={v => (
                            ((S.rc.sprintWheel = S.rc.sprintWheel || {})[id] = v ? +v : null),
                            save(),
                            render()
                          )}
                          options={[
                            ['', 'Roue : libre'],
                            ...rivalSprinters(rc, id).map(y => [String(y.id), `Roue de ${riderName(y)} (${y.s.spr})`]),
                          ]}
                        />
                      </>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {ttt ? (
        <div className="mt-3 space-y-2">
          <h3 className="font-semibold text-slate-100">Contre-la-montre par équipes</h3>
          <p className="text-xs text-slate-400">
            Le temps de l'équipe est celui du 4e coureur. Les coureurs trop faibles pour le rythme sont lâchés et
            finissent seuls.
          </p>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            Allure
            <Select
              value={rc.tttMode === 'leader' ? 'leader' : 'bloc'}
              onChange={v => ((S.rc.tttMode = v), save(), render())}
              options={[
                ['bloc', 'À bloc (le plus vite possible)'],
                ['leader', 'Adaptée au leader (ne jamais le lâcher)'],
              ]}
            />
          </label>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            Leader{' '}
            <Select
              value={rc.tttLeader}
              onChange={v => ((S.rc.tttLeader = +v), save(), render())}
              options={ids.map(id => [id, riderName(S.riders[id])])}
            />
          </label>
        </div>
      ) : null}
      {!itt ? (
        <>
          {lead > 1 || spr > 1 ? (
            <p className="mt-2 text-sm text-amber-300">
              Attention : {lead > 1 ? lead + ' leaders' : ''} {spr > 1 ? spr + ' sprinteurs' : ''} désignés — un seul
              sera réellement protégé.
            </p>
          ) : null}
          <details className="mt-2 text-xs text-slate-400">
            <summary className="cursor-pointer py-1">Rappel des consignes</summary>
            {Object.values(ORDERS).map(v => (
              <div key={v.lbl}>
                <b className="text-slate-200">{v.lbl}</b> : {v.d}
              </div>
            ))}
            <div>
              <b className="text-slate-200">Placement</b> : leaders et sprinteurs escortés par leurs équipiers restent
              mieux placés à moindre coût — crucial avant les secteurs pavés, dans le vent et au sprint.
            </div>
          </details>
        </>
      ) : null}
    </Card>
  );
}
function Plan({ rc, ids }) {
  const pl = (rc.plan && rc.plan[0]) || { debut: 'neutre', milieu: 'neutre', final: 'neutre' };
  const f = UI.condForm || { id: ids[0], c: 'km', p: 10, a: 'attack' };
  if (!ids.includes(f.id)) f.id = ids[0];
  UI.condForm = f;
  const body = (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-100">Plan de course de l'équipe</h3>
        <Btn onClick={() => ((UI.flash = '🧑‍💼 Plan : ' + autoPlan(S.rc)), save(), render())}>🧑‍💼 Auto</Btn>
      </div>
      <div className="space-y-2">
        {[
          ['debut', 'Début (0-40 %)'],
          ['milieu', 'Milieu (40-80 %)'],
          ['final', 'Final (80-100 %)'],
        ].map(([k, l]) => (
          <label key={k} className="flex items-center justify-between gap-2 text-sm text-slate-200">
            {l}
            <Select value={pl[k]} onChange={v => (setPlan(k, v), render())} options={Object.entries(PLAN_MODES)} />
          </label>
        ))}
      </div>
      <h3 className="mt-4 font-semibold text-slate-100">Ordres conditionnels</h3>
      <p className="text-xs text-slate-400">
        Déclenchés automatiquement pendant l'étape (une fois chacun), sous réserve d'obéissance.
      </p>
      {ids.map(id => {
        const cs = (rc.conds && rc.conds[id]) || [];
        if (!cs.length) return null;
        return (
          <div key={id} className="mt-1 flex flex-wrap items-center gap-1 text-sm">
            <RiderLink r={S.riders[id]} /> :
            {cs.map((c, k) => (
              <span
                key={k}
                className="inline-flex items-center gap-1 rounded-full bg-slate-800 py-0.5 pl-2.5 text-xs text-slate-200"
              >
                {condTxt(c)}
                <button
                  type="button"
                  className="flex h-8 w-8 items-center justify-center text-rose-300"
                  onClick={() => delCond(id, k)}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        );
      })}
      <div className="mt-2 space-y-2 rounded-xl bg-slate-800/60 p-2.5 text-sm text-slate-200">
        <label className="flex items-center justify-between gap-2">
          Coureur{' '}
          <Select
            value={f.id}
            onChange={v => ((UI.condForm.id = +v), render())}
            options={ids.map(id => [id, riderName(S.riders[id])])}
          />
        </label>
        <label className="flex flex-wrap items-center justify-between gap-2">
          Si
          <span className="flex items-center gap-2">
            <Select
              value={f.c}
              onChange={v => ((UI.condForm.c = v), render())}
              options={Object.entries(COND).map(([k, v]) => [k, v.lbl])}
            />
            {COND[f.c].p ? (
              <>
                <input
                  type="number"
                  inputMode="numeric"
                  className="min-h-10 w-20 rounded-lg border border-slate-700 bg-slate-800 px-2"
                  value={f.p}
                  onChange={e => ((UI.condForm.p = +e.target.value), render())}
                />{' '}
                {COND[f.c].u}
              </>
            ) : null}
          </span>
        </label>
        <label className="flex items-center justify-between gap-2">
          alors{' '}
          <Select
            value={f.a}
            onChange={v => ((UI.condForm.a = v), render())}
            options={COND_ACT.map(a => [a, RADIO[a].lbl])}
          />
        </label>
        <Btn className="w-full" onClick={() => addCond()}>
          + Ajouter
        </Btn>
      </div>
    </>
  );
  return (
    <Card>
      {S.simple ? (
        <details>
          <summary className="cursor-pointer py-1 text-sm text-slate-300">
            ⚙️ Plan de course et ordres conditionnels — plan réglé par l'adjoint
          </summary>
          {body}
        </details>
      ) : (
        body
      )}
    </Card>
  );
}
// Ce que les directeurs adverses ont appris de vos habitudes (80-ds-learn.js) : ils s'y préparent en course.
function KnownHabits() {
  const L = dsLearnList();
  if (!L.length) return null;
  return (
    <Card title="🕵️ Vos adversaires vous connaissent">
      <ul className="space-y-1 text-sm text-slate-200">
        {L.map(h => (
          <li key={h.k}>
            Ils savent que vous aimez <b>{h.lbl}</b> ({h.lv >= 1 ? 'bien connu' : 'ils commencent à le savoir'}).
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-400">
        Ils s'y préparent en course : changer de tactique peut les surprendre.
      </p>
    </Card>
  );
}
// Pacte d'avant-course (81-pacts.js) : proposer un accord à une équipe adverse pour l'étape du jour.
function PactCard({ rc }) {
  const pc = pactOf(rc);
  const teams = S.teams
    .filter(T => !T.player && rc.sel[T.id] && rc.sel[T.id].some(id => !rc.out[id]))
    .sort((a, b) => teamRelOf(b.id) - teamRelOf(a.id) || a.name.localeCompare(b.name));
  if (!teams.length) return null;
  const pick = teams.some(T => T.id === UI.pactTeam) ? UI.pactTeam : teams[0].id;
  const mood = r => (r >= 2 ? '😊' : r >= 1 ? '🙂' : r <= -2 ? '😠' : r <= -1 ? '🙁' : '😐');
  const ask = k => ((UI.pactMsg = pactPropose(rc, pick, k)), save(), render());
  return (
    <Card title="🤝 Pacte d'avant-course">
      {pc ? (
        <div className="text-sm text-slate-200">
          Accord conclu avec <b>{pc.name}</b> : {PACT_LBL[pc.k].toLowerCase()}.
          <Btn className="ml-2 min-h-9" onClick={() => (pactCancel(rc), (UI.pactMsg = null), save(), render())}>
            Annuler
          </Btn>
        </div>
      ) : (
        <>
          <p className="mb-2 text-xs text-slate-400">
            Un accord pour l'étape du jour. L'équipe accepte selon vos relations, son intérêt aujourd'hui et le
            caractère de son directeur. Trois demandes au plus par étape.
          </p>
          <Select
            className="w-full"
            value={pick}
            onChange={v => ((UI.pactTeam = +v), (UI.pactMsg = null), render())}
            options={teams.map(T => [T.id, `${mood(teamRelOf(T.id))} ${T.name}`])}
          />
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <Btn onClick={() => ask('poursuite')}>🚴 {PACT_LBL.poursuite}</Btn>
            <Btn onClick={() => ask('echappee')}>🏃 {PACT_LBL.echappee}</Btn>
          </div>
        </>
      )}
      {UI.pactMsg ? <p className="mt-2 text-sm text-slate-200">{UI.pactMsg}</p> : null}
    </Card>
  );
}
// Le plan de course en une ligne : leader, sprinteur, carte libre, et le nombre d'équipiers par rôle.
// Réflexes de l'équipe (80-reflexes.js) : le plan de course conditionnel, proposé par l'adjoint, modifiable.
function Reflexes({ rc }) {
  const R = reflexOf(rc) || reflexAuto(rc, false);
  const set = (k, v) => (reflexSet(rc, k, v), save(), render());
  return (
    <Card
      title="⚙️ Réflexes de l'équipe"
      right={
        <Btn onClick={() => (reflexAuto(rc), (UI.flash = "🧑‍💼 Réflexes proposés par l'adjoint."), save(), render())}>
          🧑‍💼 Proposition
        </Btn>
      }
    >
      <p className="mb-2 text-xs text-slate-400">
        Le plan de course, comme au briefing : appliqué tout seul pendant l'étape, quand la situation se présente. Vos
        coureurs peuvent désobéir ; vos ordres radio restent possibles à tout moment.
      </p>
      <div className="space-y-1.5">
        {Object.entries(REFLEX).map(([k, D]) => {
          const on = R[k] != null && R[k] !== false;
          return (
            <div
              key={k}
              className={'rounded-lg px-2.5 py-2 ' + (on ? 'bg-sky-500/10 ring-1 ring-sky-400/40' : 'bg-slate-800/60')}
            >
              <label className="flex min-h-9 cursor-pointer items-start gap-2 text-sm text-slate-100">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-sky-500"
                  checked={on}
                  onChange={e => set(k, e.target.checked ? (D.p ? D.p[Math.floor(D.p.length / 2)] : true) : false)}
                />
                <span>
                  {D.ico} {D.p ? D.lbl.replace('…', `${on ? R[k] : D.p[Math.floor(D.p.length / 2)]} ${D.u}`) : D.lbl}
                </span>
              </label>
              {on && D.p ? (
                <div className="ml-7 mt-1 flex flex-wrap gap-1">
                  {D.p.map(v => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => set(k, v)}
                      className={
                        'min-h-8 rounded-full px-2.5 text-xs font-semibold ' +
                        (R[k] === v ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-200 ring-1 ring-slate-700')
                      }
                    >
                      {v} {D.u}
                    </button>
                  ))}
                </div>
              ) : null}
              <p className="ml-7 text-xs text-slate-400">{D.d}</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
function PlanSummary({ rc, ids }) {
  const by = {};
  for (const id of ids) {
    const k = (rc.orders[id] || { o: 'protect' }).o;
    (by[k] = by[k] || []).push(id);
  }
  const nm = k => (by[k] || []).map(id => riderName(S.riders[id])).join(', ');
  const parts = [];
  if (by.leader) parts.push(`👑 Leader : ${nm('leader')}`);
  if (by.sprint) parts.push(`🏁 Sprinteur : ${nm('sprint')}`);
  if (by.free) parts.push(`🎯 Carte libre : ${nm('free')}`);
  for (const [k, v] of Object.entries(by))
    if (!['leader', 'sprint', 'free'].includes(k))
      parts.push(`${v.length} ${ORDERS[k] ? ORDERS[k].lbl.toLowerCase() : k}`);
  return <div className="mb-2 rounded-lg bg-slate-800/70 px-2.5 py-2 text-sm text-slate-100">{parts.join(' · ')}</div>;
}
export function Briefing() {
  const rc = S.rc;
  const spec = rc.specs[rc.si];
  const Pf = buildProfile(spec);
  Pf.spec = spec;
  const ids = rc.sel[0].filter(id => !rc.out[id]);
  const itt = isITT(spec) || isTTT(spec);
  const go = (
    <Btn primary className="min-h-12 w-full text-base" onClick={() => startStage()}>
      {itt ? 'Lancer le chrono' : 'Départ'}
    </Btn>
  );
  return (
    <div>
      <RaceSteps step="brief" />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-bold leading-tight text-slate-50 md:text-3xl">{rc.name}</h2>
          <div className="text-sm text-slate-400">{spec.name}</div>
        </div>
        <div className="flex gap-2">
          <Btn
            onClick={() => briefAuto()}
            title="L'adjoint règle consignes, plan de course, matériel et ravitaillement"
          >
            🧑‍💼 Tout régler en auto
          </Btn>
          <Btn primary className="hidden lg:inline-flex" onClick={() => startStage()}>
            {itt ? 'Lancer le chrono' : 'Départ'}
          </Btn>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-3">
          <Card>
            <StageProfile spec={spec} Pf={Pf} />
            <Climbs Pf={Pf} />
          </Card>
          <StageKeys rc={rc} spec={spec} Pf={Pf} />
          <Orders rc={rc} spec={spec} ids={ids} />
          {!itt ? <KnownHabits /> : null}
          {!itt && !S.car ? <PactCard rc={rc} /> : null}
          {!itt ? <Reflexes rc={rc} /> : null}
          {!itt ? <Plan rc={rc} ids={ids} /> : null}
        </div>
        <aside className="min-w-0 space-y-3 lg:sticky lg:top-4">
          {S.simple ? (
            <details className="rounded-lg bg-slate-900">
              <summary className="cursor-pointer px-4 py-3 text-sm text-slate-300">
                Météo, matériel et ravitaillement : réglés par l'adjoint
              </summary>
              <div className="p-2 pt-0">
                <Gear rc={rc} spec={spec} />
              </div>
            </details>
          ) : (
            <Gear rc={rc} spec={spec} />
          )}
          <Card title="Au départ">
            <label className="flex min-h-10 items-center gap-2 text-sm text-slate-200">
              <input
                type="checkbox"
                className="h-5 w-5 accent-sky-500"
                checked={!!UI.autoPause}
                onChange={e => ((UI.autoPause = e.target.checked), render())}
              />{' '}
              Pause auto sur les événements de mon équipe
            </label>
            <label className="flex min-h-10 items-center gap-2 text-sm text-slate-200">
              <input
                type="checkbox"
                className="h-5 w-5 accent-sky-500"
                checked={!!UI.autoDS}
                onChange={e => ((UI.autoDS = e.target.checked), render())}
              />{' '}
              DS automatique (il répond aux appels de vos coureurs)
            </label>
            <p className="mb-3 mt-1 text-xs text-slate-400">
              Vos coureurs courent d'eux-mêmes selon leur consigne. Vos ordres radio priment jusqu'à ce que vous les
              leviez (« retour à la consigne »).
            </p>
            {go}
          </Card>
          {rc.si > 0 ? <Standings rc={rc} brief /> : null}
        </aside>
      </div>
    </div>
  );
}
