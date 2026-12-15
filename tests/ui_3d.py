"""Vue 3D de la course (three.js) : elle s'ouvre par le bouton « 3D » (vue par défaut quand rien n'est choisi), dessine une vraie image (route, relief,
coureurs : pas un écran uni), ne fait jamais avancer le hasard de la partie, ne lève aucune erreur (sur plat, aux
pavés, en montagne, sur ordinateur et téléphone), et le bouton ramène la 2D. Mesure aussi le temps de calcul d'une
image (hors carte graphique) et de la construction du décor.
Usage : python3 tests/ui_3d.py [--shots]   (--shots : captures dans tests/out/3d_*.png)"""
import asyncio, io, os, re, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = 'file://' + os.path.join(HERE, '..', 'dist', 'react.html')
SHOTS = '--shots' in sys.argv
# (course du calendrier, étape, étiquette, km restants à chaque arrêt)
CASES = [(0, 0, 'plat', [120, 3]), (24, 5, 'paves', [60]), (24, 8, 'sommet', [40, 7])]
ARGS = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']


def spread(png):
    """Écart des couleurs d'une capture : une image vide ou unie a un écart presque nul."""
    from PIL import Image, ImageStat
    st = ImageStat.Stat(Image.open(io.BytesIO(png)).convert('L'))
    return st.stddev[0]


async def main():
    bad = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        for vw, dev in [((1280, 900), 'ordinateur'), ((400, 860), 'téléphone')]:
            for race, si, tag, stops in CASES if dev == 'ordinateur' else CASES[2:]:
                pg = await b.new_page(viewport={'width': vw[0], 'height': vw[1]})
                errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(URL)
                await pg.evaluate("()=>new Promise(r=>{try{localStorage.clear()}catch(e){}; const q=indexedDB.deleteDatabase('dsc_save'); q.onsuccess=q.onerror=q.onblocked=()=>r(1);})")
                # (sans choix enregistré, la 3D est la vue par défaut : on part de la 2D pour tester le bouton ; qualité
                # imposée, sinon la mesure des images du rendu logiciel la ferait baisser pendant le test)
                await pg.evaluate("()=>{ localStorage.setItem('dsc_sky3d','0'); localStorage.setItem('dsc_q3d','haute'); }")
                await pg.reload()
                await pg.click('text=Choisir mon équipe')
                await pg.click('text=Créer Mon Équipe')
                await pg.evaluate(f"()=>{{ S.tipsOff=true; prepRace({race}); confirmSel(); S.rc.si={si}; startStage(); stopTimer(); UI.sim.autoPause=false; for(let i=0;i<30;i++) simTick(UI.sim); renderLive(); }}")
                # le bouton « 3D » ouvre la vue en 3D (et le choix est gardé)
                await pg.get_by_role('button', name='3D').first.click()
                await pg.wait_for_timeout(600)
                if not await pg.evaluate("()=>document.querySelectorAll('canvas').length>=2 && !UI.sky3dOff"):
                    bad.append(f'{dev} · {tag} : la vue 3D ne s\'est pas ouverte')
                    await pg.close()
                    continue
                for k in stops:
                    await pg.evaluate(f"()=>{{ for(let i=0;i<6000&&!UI.sim.done;i++){{ simTick(UI.sim); const A=UI.sim.groups.filter(G=>G.riders.some(x=>!x.fin)).sort((a,b)=>b.pos-a.pos)[0]; if(A&&UI.sim.dist-A.pos<{k}) break;}} renderLive(); }}")
                    # l'affichage tourne seul (images successives) : le hasard ne bouge pas
                    sd0 = await pg.evaluate('()=>_sd')
                    await pg.wait_for_timeout(1500)
                    if await pg.evaluate('()=>_sd') != sd0:
                        bad.append(f'{dev} · {tag} · {k} km : la vue 3D a fait avancer le hasard')
                    cv = pg.locator('canvas').first
                    png = await cv.screenshot()
                    if SHOTS:
                        open(os.path.join(HERE, 'out', f'3d_{dev[:3]}_{tag}_{k}.png'), 'wb').write(png)
                    if spread(png) < 8:
                        bad.append(f'{dev} · {tag} · {k} km : image 3D vide ou unie')
                if dev == 'ordinateur':
                    # temps de calcul d'une image (hors carte graphique) et d'un tronçon de décor
                    t = await pg.evaluate("""()=>{ const st={}; const cv=document.createElement('canvas'); cv.width=800; cv.height=320;
                      cv.style.cssText='width:800px;height:320px;position:fixed;left:-900px'; document.body.appendChild(cv);
                      const r=createSky3DForTest(cv); if(!r) return null; let t0=performance.now(); r.draw(UI.sim,'auto',st,null);
                      const first=performance.now()-t0; t0=performance.now(); for(let i=0;i<30;i++) r.draw(UI.sim,'auto',st,null);
                      const per=(performance.now()-t0)/30; const b1=r.stats().buildMs;
                      // (le décor suivant se prépare par étapes pendant que la course avance : plus longue étape d'une image)
                      let smax=0, swaps=0, last=r.stats().stepMs; for(let k=0;k<400;k++){ if(k%2===0) simTick(UI.sim); r.draw(UI.sim,'auto',st,null); const s2=r.stats().stepMs; if(s2!==last){ swaps++; last=s2; smax=Math.max(smax,s2||0);} }
                      r.dispose(); cv.remove(); return [first, per, b1, smax, swaps]; }""")
                    if t:
                        print(f'  temps : première image {t[0]:.0f} ms (dont décor {t[2]:.0f} ms), image suivante {t[1]:.1f} ms ; décor suivant préparé par étapes ({t[4]} tronçons), étape la plus longue {t[3]:.0f} ms (rendu logiciel)')
                        if t[4] < 1:
                            bad.append(f'{dev} · {tag} : le décor suivant ne s\'est jamais préparé par étapes')
                # bouton de qualité : passe en basse puis moyenne, la vue se recrée sans erreur
                if dev == 'ordinateur' and tag == 'paves':
                    qb = pg.get_by_role('button', name=re.compile('⚙️'))
                    for want in ['Auto', 'Basse', 'Moyenne']:
                        await qb.first.click()
                        await pg.wait_for_timeout(700)
                        txt = await qb.first.inner_text()
                        if want not in txt:
                            bad.append(f'qualité : « {txt} » au lieu de {want}')
                    png = await pg.locator('canvas').first.screenshot()
                    if spread(png) < 8:
                        bad.append('qualité moyenne : image vide')
                # arrivée au sprint (course d'un jour, plat) : le sprint est rejoué en 3D au-dessus des couloirs
                if dev == 'ordinateur' and tag == 'plat':
                    await pg.evaluate("()=>{ for(let i=0;i<9000&&!UI.sim.photo&&!UI.sim.done;i++) simTick(UI.sim); renderLive(); }")
                    await pg.wait_for_timeout(1500)
                    sp = pg.locator('canvas[aria-label="Sprint rejoué en 3D"]')
                    if await pg.evaluate("()=>!!(UI.sim&&UI.sim.photo&&UI.sim.photo.kind==='sprint'&&UI.sim.photo.trace)"):
                        if not await sp.count():
                            bad.append('arrivée au sprint : pas de rejeu en 3D')
                        else:
                            png = await sp.first.locator('..').screenshot()
                            if SHOTS:
                                open(os.path.join(HERE, 'out', '3d_sprint.png'), 'wb').write(png)
                            if spread(png) < 8:
                                bad.append('arrivée au sprint : image 3D vide')
                    else:
                        print('  (pas de sprint groupé dans cette partie : rejeu 3D non vérifié)')
                # le bouton ramène la 2D
                if tag != 'plat' or dev != 'ordinateur':
                    await pg.get_by_role('button', name='3D').first.click()
                    await pg.wait_for_timeout(300)
                    if await pg.evaluate("()=>document.querySelectorAll('canvas').length") < 1 or await pg.evaluate("()=>localStorage.getItem('dsc_sky3d')") != '0':
                        bad.append(f'{dev} · {tag} : retour à la 2D impossible')
                errs += await pg.evaluate("()=>(UI.errors||[]).map(e=>e.where+' : '+e.msg)")
                for e in errs:
                    bad.append(f'{dev} · {tag} : erreur {e}')
                await pg.close()
        # retransmission plein écran (téléphone à l'horizontale) : la vue remplit l'écran, la croix ramène l'écran de
        # course
        pg = await b.new_page(viewport={'width': 393, 'height': 852})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL)
        await pg.evaluate("()=>new Promise(r=>{try{localStorage.clear()}catch(e){}; const q=indexedDB.deleteDatabase('dsc_save'); q.onsuccess=q.onerror=q.onblocked=()=>r(1);})")
        await pg.evaluate("()=>{ localStorage.setItem('dsc_sky3d','1'); localStorage.setItem('dsc_q3d','basse'); }")
        await pg.reload()
        await pg.click('text=Choisir mon équipe')
        await pg.click('text=Créer Mon Équipe')
        await pg.evaluate("()=>{ S.tipsOff=true; prepRace(0); confirmSel(); startStage(); stopTimer(); UI.sim.autoPause=false; for(let i=0;i<120;i++) simTick(UI.sim); renderLive(); }")
        await pg.wait_for_timeout(500)
        await pg.click('text=📺 Plein écran')
        await pg.set_viewport_size({'width': 852, 'height': 393})
        await pg.wait_for_timeout(1500)
        cv = pg.locator('[aria-label="Retransmission plein écran"] canvas').first
        bb = await cv.bounding_box() if await cv.count() else None
        if not bb or bb['width'] < 800 or bb['height'] < 380:
            bad.append(f'retransmission : la vue ne remplit pas l’écran ({bb})')
        elif spread(await cv.screenshot()) < 8:
            bad.append('retransmission : image vide')
        await pg.click('[aria-label="Quitter la retransmission"]')
        await pg.wait_for_timeout(300)
        if await pg.evaluate("()=>!!UI.tv"):
            bad.append('retransmission : impossible d’en sortir')
        errs += await pg.evaluate("()=>(UI.errors||[]).map(e=>e.where+' : '+e.msg)")
        for e in errs:
            bad.append(f'retransmission : erreur {e}')
        await pg.close()
        # résumé de l'étape en 3D (bilan d'étape) : une classique pavée courue jusqu'au bout, les moments décisifs
        # enchaînés dans une seule vue 3D ; « Passer » va à la séquence suivante sans casser la vue
        pg = await b.new_page(viewport={'width': 400, 'height': 860})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL)
        await pg.evaluate("()=>new Promise(r=>{try{localStorage.clear()}catch(e){}; const q=indexedDB.deleteDatabase('dsc_save'); q.onsuccess=q.onerror=q.onblocked=()=>r(1);})")
        await pg.evaluate("()=>{ localStorage.setItem('dsc_sky3d','1'); localStorage.setItem('dsc_q3d','basse'); }")
        await pg.reload()
        await pg.click('text=Choisir mon équipe')
        await pg.click('text=Créer Mon Équipe')
        await pg.evaluate("()=>{ S.tipsOff=true; const ci=S.cal.findIndex(c=>c.stagesSpec.length===1&&c.stagesSpec[0][0]==='paves'); prepRace(ci); confirmSel(); startStage(); stopTimer(); UI.sim.autoPause=false; UI.sim.autoDS=true; while(!UI.sim.done) simTick(UI.sim); finishStageUI(); }")
        await pg.wait_for_timeout(600)
        sb = pg.locator('text=Résumé de l’étape en 3D')
        if not await sb.count():
            bad.append("résumé de l'étape : bouton absent après une classique pavée")
        else:
            await sb.first.click()
            await pg.wait_for_timeout(2500)
            cv = pg.locator('canvas[aria-label="Résumé de l\'étape en 3D"]')
            if not await cv.count() or spread(await cv.first.locator('..').screenshot()) < 8:
                bad.append("résumé de l'étape : image 3D vide")
            if await pg.locator('text=Passer ⏭').count():
                await pg.click('text=Passer ⏭')
                await pg.wait_for_timeout(1500)
                if not await cv.count():
                    bad.append("résumé de l'étape : la vue disparaît à la séquence suivante")
        # la une du lendemain (une grande classique) : la carte du bilan ouvre le journal, photo 3D, hasard intact
        await pg.evaluate("()=>{ const ci=S.cal.findIndex(c=>c.cat===1&&c.stagesSpec.length===1&&!c.worlds); prepRace(ci); confirmSel(); startStage(); stopTimer(); UI.sim.autoPause=false; UI.sim.autoDS=true; while(!UI.sim.done) simTick(UI.sim); finishStageUI(); }")
        await pg.wait_for_timeout(600)
        uc = pg.locator('text=la une de demain')
        if not await uc.count():
            bad.append('une : pas de carte dans le bilan après une grande classique')
        else:
            sd0 = await pg.evaluate('()=>_sd')
            await uc.first.click()
            await pg.wait_for_timeout(2000)
            ph = pg.locator('article canvas').first
            if not await ph.count() or spread(await ph.screenshot()) < 8:
                bad.append('une : photo de l’arrivée vide')
            if await pg.evaluate('()=>_sd') != sd0:
                bad.append('une : l’ouvrir a fait avancer le hasard')
        errs += await pg.evaluate("()=>(UI.errors||[]).map(e=>e.where+' : '+e.msg)")
        for e in errs:
            bad.append(f'résumé : erreur {e}')
        await pg.close()
        await b.close()
    for x in bad:
        print('✖', x)
    print('✔ vue 3D : image dessinée, sprint rejoué, résumé de l’étape, une du journal, retransmission plein écran, hasard intact, aucune erreur, retour à la 2D' if not bad else f'{len(bad)} problème(s)')
    sys.exit(1 if bad else 0)


asyncio.run(main())
