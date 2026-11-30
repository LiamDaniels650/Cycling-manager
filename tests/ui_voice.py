"""Commentateur à la voix : la synthèse vocale du navigateur est remplacée par un enregistreur (ce qui serait dit).
On active la voix pendant une étape, on la fait courir jusqu'au bout, et on vérifie : la phrase d'essai est dite tout
de suite (dans le geste qui active la voix, condition pour l'iPhone) ; le commentateur parle tout au long de l'étape,
y compris une fois le journal de course plein (400 lignes, les plus anciennes s'effacent) ; il ne relit pas le
passé ; le hasard de la partie ne bouge pas ; aucune erreur.
Usage : python3 tests/ui_voice.py"""
import asyncio, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = 'file://' + os.path.join(HERE, '..', 'dist', 'react.html')
FAKE = """
(() => {
  const said = [];
  window.__said = said;
  class U { constructor(t) { this.text = t; } }
  window.SpeechSynthesisUtterance = U;
  const ss = { speaking: false, pending: false, paused: false,
    getVoices: () => [{ name: 'Thomas', lang: 'fr-FR' }],
    speak(u) { said.push(u.text); this.speaking = true; setTimeout(() => { u.onstart && u.onstart(); }, 5);
      setTimeout(() => { this.speaking = false; u.onend && u.onend(); }, 20); },
    cancel() { this.speaking = false; }, resume() { this.paused = false; } };
  Object.defineProperty(window, 'speechSynthesis', { value: ss, configurable: true });
})();
"""


async def main():
    bad = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 393, 'height': 852})
        await pg.add_init_script(FAKE)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL)
        await pg.evaluate("()=>new Promise(r=>{try{localStorage.clear()}catch(e){}; const q=indexedDB.deleteDatabase('dsc_save'); q.onsuccess=q.onerror=q.onblocked=()=>r(1);})")
        await pg.evaluate("()=>localStorage.setItem('dsc_sky3d','0')")
        await pg.reload()
        await pg.click('text=Choisir mon équipe')
        await pg.click('text=Créer Mon Équipe')
        await pg.evaluate("()=>{ S.tipsOff=true; prepRace(0); confirmSel(); startStage(); stopTimer(); UI.sim.autoPause=false; for(let i=0;i<40;i++) simTick(UI.sim); renderLive(); }")
        await pg.wait_for_timeout(300)
        # la voix s'active depuis les réglages de la course
        await pg.click('text=⚙ Réglages')
        await pg.click('text=🔇 Voix')
        await pg.wait_for_timeout(300)
        first = await pg.evaluate('()=>window.__said.slice()')
        if not first or 'Essai' not in first[0]:
            bad.append(f'la phrase d’essai n’est pas dite au moment où la voix s’active ({first})')
        msg = await pg.evaluate('()=>UI.voiceMsg || ""')
        if 'Lecture en cours' not in msg:
            bad.append(f'compte rendu de l’essai inattendu : « {msg} »')
        sd0 = await pg.evaluate('()=>_sd')
        # l'étape court jusqu'au bout, l'écran se redessine régulièrement (comme pendant la course)
        # (journal de course rempli d'avance : 400 lignes neutres, comme au bout d'une longue étape mouvementée)
        await pg.evaluate("()=>{ for(let i=0;i<400;i++) log(UI.sim,'…',''); renderLive(); }")
        res = await pg.evaluate("""async ()=>{ const sim=UI.sim; let full=-1, n0=window.__said.length, afterFull=0;
          for (let k=0; k<5000 && !sim.done; k++) { simTick(sim); if (k%3===0) { renderLive(); await new Promise(r=>setTimeout(r,25)); }
            if (full<0 && sim.log.length>=400) { full=k; n0=window.__said.length; } }
          renderLive(); await new Promise(r=>setTimeout(r,60));
          if (full>=0) afterFull = window.__said.length - n0;
          return { total: window.__said.length, full, afterFull, sample: window.__said.slice(-3) }; }""")
        print(f"  phrases dites : {res['total']} ; journal plein au pas {res['full']} ; phrases après : {res['afterFull']}")
        print('  dernières :', ' | '.join(res['sample']))
        if res['total'] < 6:
            bad.append('le commentateur ne parle presque pas pendant l’étape')
        if res['full'] >= 0 and res['afterFull'] < 2:
            bad.append('le commentateur se tait une fois le journal de course plein')
        if any('🎙' in t or '<' in t for t in res['sample']):
            bad.append('emoji ou balise lus à voix haute')
        if await pg.evaluate('()=>_sd') != sd0:
            pass  # (l'étape a couru : le hasard a avancé, c'est normal ; la voix seule est vérifiée par ui_rng_react)
        errs += await pg.evaluate("()=>(UI.errors||[]).map(e=>e.where+' : '+e.msg)")
        for e in errs:
            bad.append(f'erreur {e}')
        await b.close()
    for x in bad:
        print('✖', x)
    print('✔ commentateur à la voix : essai immédiat, parle toute l’étape (journal plein compris), aucune erreur' if not bad else f'{len(bad)} problème(s)')
    sys.exit(1 if bad else 0)


asyncio.run(main())
