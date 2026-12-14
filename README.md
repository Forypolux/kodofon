# Kódofon – webová verze

Multiplayerová párty hra pro programátory: Štafeta, Tichá pošta, Kreslíř a Závod, v kódu i s bloky.
Běží jako obyčejná stránka v prohlížeči, hráči nepotřebují žádný účet.

## Dostat hru na internet (zdarma)

Potřebuješ účet na GitHubu a na Renderu. Oba jsou zdarma a Render nechce platební kartu.

### 1. Nahraj soubory na GitHub

1. Na github.com klikni vpravo nahoře na **+** a pak **New repository**.
2. Pojmenuj ho `kodofon`, nech **Public** a klikni **Create repository**.
3. Na stránce prázdného repozitáře klikni na odkaz **uploading an existing file**.
4. Přetáhni tam všechny soubory z téhle složky (`index.html`, `server.js`, `package.json`, `render.yaml`, `README.md`) a klikni **Commit changes**.

### 2. Spusť hru na Renderu

1. Na render.com se zaregistruj přes GitHub.
2. Klikni **+ New**, vyber **Web Service**, zvol repozitář `kodofon` a klikni **Connect**.
3. Nastav: Language **Node**, Build Command `npm install`, Start Command `node server.js` a plán **Free**.
4. Klikni **Deploy** a počkej, až se u služby objeví **Live** (1–2 minuty).
5. Na stránce služby je adresa typu `https://kodofon-xxxx.onrender.com`. To je tvoje hra.

Místo kroků 2–3 jde použít i **+ New → Blueprint**: Render si nastavení vezme ze souboru `render.yaml`.

## Hraní

Otevři adresu hry, založ místnost a v ní klikni na **Kopírovat odkaz**. Kamarádi odkaz otevřou a jsou rovnou v místnosti.

## Dobré vědět

- Na plánu Free server po 15 minutách bez hráčů usne. Další otevření pak trvá asi minutu; stránka mezitím ukazuje „Připojuji se k serveru hry…“.
- Rozehrané hry si server drží jen v paměti. Když usne nebo se restartuje, zmizí.
- Když na GitHubu změníš nějaký soubor, Render hru sám znovu nasadí.

## Hraní jen v domácí síti

Na počítači s Node.js 18+ spusť ve složce `node server.js` a otevři http://localhost:8080.
Kamarádi ve stejné Wi-Fi otevřou adresu, kterou server vypíše. Když se Windows zeptá na firewall, povol přístup v soukromé síti.
