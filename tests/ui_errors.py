"""Capture des erreurs : une erreur de la page et un écran qui plante sont notés (journal de partie, liste des erreurs
de la session, rapport de signalement), un bandeau propose de les signaler, et l'écran planté laisse la place à un
message avec « Revenir à l'accueil » au lieu d'une page blanche.
Usage : python3 tests/ui_errors.py"""
import asyncio, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = 'file://' + os.path.join(HERE, '..', 'dist', 'react.html')


async def main():
    bad = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        await pg.goto(URL)
        await pg.evaluate(
            "()=>new Promise(r=>{try{localStorage.clear()}catch(e){}; const q=indexedDB.deleteDatabase('dsc_save'); q.onsuccess=q.onerror=q.onblocked=()=>r(1);})"
        )
        await pg.reload()
        await pg.click('text=Choisir mon équipe')
        await pg.click('text=Créer Mon Équipe')
        # 1. erreur de la page (hors affichage)
        await pg.evaluate("()=>setTimeout(()=>{ throw new Error('erreur de test A'); }, 0)")
        await pg.wait_for_timeout(400)
        if not await pg.get_by_text('Une erreur s’est produite').count() and not await pg.get_by_text("Une erreur s'est produite").count():
            bad.append('pas de bandeau après une erreur de la page')
        j = await pg.evaluate("(S.journal||[]).filter(e=>e.k==='erreur').map(e=>e.txt)")
        if not any('erreur de test A' in t for t in j):
            bad.append('erreur absente du journal de partie')
        rep = await pg.evaluate("reportBuild('test').errors.map(e=>e.msg)")
        if 'erreur de test A' not in rep:
            bad.append('erreur absente du rapport de signalement')
        await pg.get_by_role('button', name='Fermer').first.click()
        # 2. écran qui plante pendant l'affichage
        await pg.evaluate("()=>{ window.__tf = riderName; riderName = () => { throw new Error('écran de test B'); }; UI.view='team'; render(); }")
        await pg.wait_for_timeout(500)
        if not await pg.get_by_text('Cet écran a rencontré une erreur').count():
            bad.append("pas de message quand un écran plante (page blanche ?)")
        await pg.evaluate("()=>{ riderName = window.__tf; }")
        await pg.get_by_role('button', name="Revenir à l'accueil").click()
        await pg.wait_for_timeout(500)
        body = await pg.inner_text('body')
        if 'Aujourd' not in body:
            bad.append("« Revenir à l'accueil » ne rend pas la main")
        errs = await pg.evaluate("(UI.errors||[]).map(e=>e.where+': '+e.msg)")
        if not any('affichage' in e for e in errs):
            bad.append("erreur d'affichage non notée")
        await b.close()
    for x in bad:
        print('✖ ' + x)
    if not bad:
        print('✔ erreurs notées, signalables, et écran planté remplacé par un message')
    sys.exit(1 if bad else 0)


asyncio.run(main())
