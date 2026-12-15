// La une du lendemain (83-une.js) : une page de journal, papier crème et typographie de presse, avec la photo de
// l'arrivée rejouée en 3D (image fixe) quand elle a été gardée. S'ouvre en panneau depuis le bilan de la course et
// depuis les archives (onglet « Unes »).
import { Flag } from '../ui.jsx';
import { Still3D, filmSim, sky3dPref } from '../race/Sky.jsx';

export function UnePage({ u }) {
  if (!u) return null;
  const sim = u.photo && sky3dPref() ? filmSim(u.photo.spec, 'une:' + u.s + ':' + u.key, u.race) : null;
  return (
    <article className="-mx-4 bg-[#f3eee2] px-4 pb-5 pt-3 font-serif text-[#1b1b1b] sm:mx-0 sm:rounded-lg">
      {/* manchette */}
      <header className="border-b-4 border-double border-[#1b1b1b] pb-1 text-center">
        <div className="text-[30px] font-black leading-none tracking-tight sm:text-[38px]">{u.j}</div>
        <div className="mt-1 flex justify-between text-[10px] uppercase tracking-widest text-[#555]">
          <span>Saison {u.s}</span>
          <span>Semaine {u.w}</span>
          <span>Édition spéciale</span>
        </div>
      </header>
      <div className="mt-3 text-[11px] font-bold uppercase tracking-widest text-[#b4232a]">{u.kicker}</div>
      <h1 className="mt-1 text-[30px] font-black uppercase leading-[1.02] tracking-tight sm:text-[42px]">{u.title}</h1>
      {sim ? (
        <figure className="mt-3">
          <Still3D sim={sim} tr={u.photo.tr} className="h-48 sm:h-64" />
          <figcaption className="mt-1 text-[11px] italic text-[#555]">{u.caption}</figcaption>
        </figure>
      ) : null}
      <p
        className={
          'mt-3 text-[15px] font-semibold leading-snug ' +
          // (lettrine, sauf devant une initiale de prénom : « A. Tessier »)
          (/^\p{Lu}\./u.test(u.lead[0] || '')
            ? ''
            : 'first-letter:float-left first-letter:mr-1.5 first-letter:text-[42px] first-letter:font-black first-letter:leading-[0.85]')
        }
      >
        {u.lead[0]}
      </p>
      {u.lead.length > 1 ? (
        <div className="mt-2 text-[14px] leading-snug sm:columns-2 sm:gap-6">
          {u.lead.slice(1).map((l, i) => (
            <p key={i} className="mb-1.5">
              {l}
            </p>
          ))}
        </div>
      ) : null}
      <section className="mt-3 border-t border-[#1b1b1b] pt-2">
        <h2 className="text-[11px] font-bold uppercase tracking-widest">Le podium</h2>
        <ol className="mt-1 text-[14px]">
          {u.pod.map((p, i) => (
            <li key={p.id} className="flex items-baseline gap-2">
              <b className="w-5">{i + 1}.</b>
              <span>
                <Flag nat={p.nat} />
                {p.n}
              </span>
              <span className="text-[12px] text-[#555]">{p.t}</span>
            </li>
          ))}
        </ol>
      </section>
      {u.others.length ? (
        <section className="mt-3 border-t border-[#1b1b1b] pt-2">
          <h2 className="text-[11px] font-bold uppercase tracking-widest">Les autres titres</h2>
          <ul className="mt-1 space-y-1 text-[13px] leading-snug">
            {u.others.map((t, i) => (
              <li key={i}>▪ {t}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
// Liste des unes gardées (archives)
export function UneList() {
  const L = S.unes || [];
  if (!L.length)
    return (
      <p className="text-sm text-slate-400">
        Les journaux feront leur une après chaque grande course (grands tours, monuments) et après chaque victoire de
        votre équipe.
      </p>
    );
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {L.map((u, i) => (
        <button
          key={i}
          type="button"
          onClick={() => ((UI.modal = { type: 'une', i }), renderModal())}
          className="rounded-lg bg-[#f3eee2] p-3 text-left font-serif text-[#1b1b1b] ring-1 ring-black/10"
        >
          <div className="text-[10px] uppercase tracking-widest text-[#555]">
            {u.j} · saison {u.s}, semaine {u.w}
          </div>
          <div className="mt-1 text-[17px] font-black uppercase leading-tight">{u.title}</div>
          <div className="mt-0.5 text-[11px] text-[#b4232a]">{u.kicker}</div>
        </button>
      ))}
    </div>
  );
}
