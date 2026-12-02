# Pay & Pray 2.0

[Dashboard](https://michalmachalik.github.io/Nasdaq100-PAYandPRAY/)

Statický český finanční dashboard, bez serveru a databáze. HTML je v kořeni kvůli zachování veřejné URL; native ES modules a CSS jsou ve frontend/. Python data engine odděluje zdroje, kalendář, validaci, archivaci a publikaci.

## Architektura

- inbox/: vstupy dvou ChatGPT reportů, pouze veřejná data.
- engine/: společné časové funkce, kalendář dokončených Nasdaq seancí, Treasury/FRED adapter, výpočet rizika, orchestrace, validace, publisher.
- scripts/: jednotlivé prověřené finanční adaptéry, zachovány jako kompatibilní vstupní body.
- config/: pravidla, zdrojový allowlist, instrumenty, redakční politika.
- schemas/: JSON Schema 2020-12.
- data/: validované snapshoty, current.json (malý frontend report), status.json (stav každého bloku).
- archive/reports.json: úplná historie; frontend ji načítá až po otevření.
- frontend/js/: ES modules common/api/news/history/report/markets/indicators/app; frontend/css/: zachovaná kaskáda tří CSS souborů.
- .github/workflows/hourly-reconcile.yml: jeden centrální zapisovací proces, pětiminutová plánovaná kontrola i po zápisu vstupu, jednotlivé zdroje se spouštějí pouze při potřebě, bez force push.
- .github/workflows/ci.yml: Ruff, ESLint, pytest, Node testy, regresní DOM testy a Playwright desktop/mobile.

## Časy a stav

Datum pozorování není datum kontroly. EU rozlišuje poslední úplnou kontrolu a poslední pokus; partial nikdy neposune timestamp úplného úspěchu. Všechny tržní hodnoty si zachovávají dataci a zdroj. Výpadek jednoho zdroje nesmí blokovat publikování validních ostatních bloků. Částečný nebo neúspěšný stav je v data/status.json a závěru workflow. GitHub plánovač nezaručuje přesné minuty.

## Lokální spuštění a kontrola

Python 3.12, Node.js 22.
```sh
python -m pip install -r requirements.txt
npm install
ruff check engine scripts tests
npm run lint
python -m pytest -q
python scripts/prepare_site.py
npm test
npx playwright install chromium
npm run test:browser
python -m http.server 8000 --bind 127.0.0.1
```
Pro offline vytvoření kompaktního snapshotu použijte `python -m engine.orchestrator --project-only` (exit 2 znamená částečná/starší data, ne chybu syntaxe). Pro běžnou aktualizaci `python -m engine.orchestrator`; spouští zdroje po stanovených intervalech. Pouze lokální pracovní kopie, bez přístupu k brokerovi.
Publikování: existující branch-based Pages je zachováno; centrální workflow po validaci explicitně požádá o build. Pokud administrátor přepne Pages Source na GitHub Actions, workflow automaticky použije oddělený validovaný artifact a deploy-pages. Nevyžaduje se nový PAT.
Zdroje a pravidla: [config/reporting.md](config/reporting.md), [config/sources.json](config/sources.json), [config/rules.json](config/rules.json). Licence [LICENSE.txt](LICENSE.txt) beze změny. GitHub je úložiště a hosting, nikoli finanční zdroj.
