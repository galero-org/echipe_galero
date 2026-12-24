# Plan de migrare Galero pe Raspberry Pi

## Scop și limite

Mutăm aplicația Astro de pe Netlify pe un Raspberry Pi accesibil printr-un domeniu public cu HTTPS. Supabase rămâne găzduit în cloud; nu mutăm baza de date, autentificarea sau datele utilizatorilor. Netlify rămâne disponibil pentru revenire până când noua găzduire este verificată.

Planul presupune Raspberry Pi OS pe 64 de biți și Node.js 20.x. Nu publica serviciul până nu sunt aplicate actualizările de securitate și restricțiile de rețea din pașii de mai jos.

## Înainte de migrare

- Raspberry Pi 4 sau 5, ideal cu cel puțin 4 GB RAM și stocare SSD.
- Raspberry Pi OS Lite pe 64 de biți; alimentare stabilă și rezervare DHCP pentru Pi.
- Domeniu controlat de operator și posibilitate de a configura DNS.
- Confirmă că conexiunea la internet permite trafic public către server. Dacă ISP-ul folosește CGNAT, port forwarding nu va funcționa; folosește un tunel securizat administrat sau cere IP public.
- Acces administrativ la Netlify și la proiectul Supabase.
- Păstrează valorile curente de configurare într-un manager de secrete sau într-un loc securizat, nu în Git ori în loguri.

## Etapa 1 — Pregătește aplicația pentru Node.js

1. Creează o ramură de migrare și păstrează ramura/deploy-ul Netlify funcționale pentru rollback.
2. În `astro.config.mjs`, înlocuiește adapterul Netlify cu adapterul Node deja prezent în dependențe:

   ```js
   import node from "@astrojs/node";

   // În configurația existentă:
   adapter: node({ mode: "standalone" }),
   ```

   Elimină importul și configurarea `@astrojs/netlify`. Nu schimba `output: "server"`, integrarea React sau configurația PWA.
3. Elimină `@astrojs/netlify` din `package.json` dacă nu mai este folosit în altă parte. Rulează `npm install` și comite manifestele rezultate, inclusiv `package-lock.json`, ca instalările viitoare să fie reproductibile.
4. Configurează `.env.production` local, înainte de build. Codul citește aceste valori prin `import.meta.env`, așadar trebuie să fie prezente la build:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (numai pentru codul server-side care îl cere; nu-l expune clientului)
   - `PUBLIC_SUPABASE_REDIRECT` cu URL-ul callback public al aplicației, de exemplu `https://galero.example.ro/api/auth/callback`
5. Rulează `npm run test:smoke` și `npm run build`. Verifică existența `dist/server/entry.mjs` și pornește build-ul local cu Node pentru a confirma că adapterul standalone servește aplicația.
6. Revizuiește diff-ul: niciun secret sau fișier `.env.production` nu trebuie să ajungă în commit.

**Gata când:** aplicația trece smoke tests și build-ul Node standalone pornește local, fără Netlify.

## Etapa 2 — Pregătește Raspberry Pi

1. Instalează Raspberry Pi OS Lite pe 64 de biți, actualizează sistemul și verifică arhitectura și Node:

   ```sh
   uname -m
   node --version
   ```

   Arhitectura trebuie să fie pe 64 de biți (`aarch64`), iar Node `v20.x`. Instalează o versiune ARM64 compatibilă dacă lipsește sau nu corespunde.
2. Configurează o adresă IP locală rezervată în router și acces SSH cu cheie. Dezactivează autentificarea SSH cu parolă după ce verifici accesul cu cheia.
3. Creează un utilizator de sistem dedicat, fără drepturi administrative, pentru aplicație. Clonează repository-ul într-un director precum `/opt/galero` folosind o cheie de deploy cu acces minim.
4. Activează firewall-ul: permite numai SSH din rețeaua/VPN-ul administrativ și porturile publice 80/443. Nu expune portul Astro `4321` sau portul bazei de date în internet.
5. Configurează DNS-ul domeniului să pointeze la IP-ul public. Dacă folosești port forwarding, mapează routerul doar 80/443 către Pi; nu mapează SSH. Dacă ești în CGNAT, folosește o soluție de tunel securizată, nu încerca să ocolești CGNAT-ul cu port forwarding.

**Gata când:** Pi-ul este actualizat, accesibil prin SSH securizat și nu expune încă aplicația public.

## Etapa 3 — Build și serviciu pe Pi

1. Checkout pe Pi la commit-ul verificat din etapa 1. Configurează `.env.production` cu proprietar utilizatorul aplicației și permisiunea `600`; nu-l stoca în repository.
2. Instalează dependențele și construiește aplicația cu Node 20:

   ```sh
   npm ci
   npm run build
   ```

   Build-ul trebuie să folosească aceleași valori `.env.production` ca în etapa 1.
3. Creează `/etc/systemd/system/galero.service` (înlocuiește `galero` cu utilizatorul și calea reale, dacă diferă):

   ```ini
   [Unit]
   Description=Galero Astro app
   After=network.target

   [Service]
   Type=simple
   User=galero
   Group=galero
   WorkingDirectory=/opt/galero
   EnvironmentFile=/opt/galero/.env.production
   Environment=HOST=127.0.0.1
   Environment=PORT=4321
   ExecStart=/usr/bin/node /opt/galero/dist/server/entry.mjs
   Restart=on-failure
   NoNewPrivileges=true
   PrivateTmp=true

   [Install]
   WantedBy=multi-user.target
   ```

4. Activează serviciul și verifică local:

   ```sh
   sudo systemctl enable --now galero
   sudo systemctl status galero
   curl -I http://127.0.0.1:4321/
   ```

**Gata când:** serviciul pornește după reboot și răspunde numai local pe Pi.

## Etapa 4 — HTTPS și domeniu

1. Instalează Caddy din sursa oficială pentru Raspberry Pi OS/Debian. Editează `/etc/caddy/Caddyfile` astfel încât domeniul să trimită traficul către Astro:

   ```caddy
   galero.example.ro {
       reverse_proxy 127.0.0.1:4321
   }
   ```

   Caddy trebuie să poată obține și reînnoi certificatele HTTPS. Pentru emiterea obișnuită a certificatelor, DNS-ul trebuie să pointeze corect și porturile publice 80/443 să ajungă la Caddy.
2. Validează configurația și reîncarcă Caddy:

   ```sh
   sudo caddy validate --config /etc/caddy/Caddyfile
   sudo systemctl reload caddy
   ```

3. Testează întâi cu un subdomeniu de verificare dacă este posibil. Verifică redirecționarea HTTP→HTTPS, certificatul, paginile publice, autentificarea, API-urile și încărcarea manifestului/service worker-ului PWA.
4. În Supabase Auth, adaugă URL-ul public nou al aplicației în lista de redirect URL-uri permise. Actualizează `PUBLIC_SUPABASE_REDIRECT` la URL-ul de callback al aplicației și verifică fluxurile de email/parolă și Google OAuth. URI-ul providerului Google rămâne callback-ul Supabase, nu URL-ul aplicației.
5. Verifică din afara rețelei locale că doar HTTPS este public, iar portul `4321` și SSH nu sunt accesibile public.

**Gata când:** HTTPS funcționează, redirect-urile Supabase sunt corecte și aplicația e accesibilă în siguranță pe domeniul de test.

## Etapa 5 — Trecerea traficului și confirmare

1. Scade TTL-ul DNS cu cel puțin o zi înainte de schimbare, dacă furnizorul DNS permite.
2. Rulează o ultimă verificare: pagină de autentificare, login/logout cu un cont de test, rute protejate, operații Supabase uzuale, imagini/fișiere și instalarea PWA pe mobil. Nu folosi parole de producție în loguri sau teste automatizate.
3. Actualizează DNS-ul domeniului principal către noua găzduire (IP-ul Pi sau endpoint-ul tunelului). Păstrează deploy-ul Netlify și vechile URL-uri de redirect Supabase active pe durata verificării.
4. Verifică site-ul atât din LAN, cât și prin conexiune mobilă, plus logurile `systemd`/Caddy. Confirmă că niciun secret nu apare în loguri și că serviciile pornesc după un reboot controlat.
5. Monitorizează funcționarea cel puțin câteva zile. Abia după acceptare elimină URL-urile vechi din allowlist-ul Supabase și dezactivează Netlify.

## Rollback

1. Dacă login-ul, API-urile sau HTTPS nu funcționează, schimbă DNS-ul înapoi la Netlify și păstrează URL-ul Netlify permis în Supabase.
2. Nu există migrare de date de inversat: Supabase a rămas sursa de date unică.
3. Repară problema pe Pi și repetă verificările pe subdomeniul de test înainte de o nouă trecere.

## Riscuri de urmărit

- CGNAT sau IP public dinamic împiedică accesul direct; folosește IP public fix/dinamic cu DNS actualizat ori tunel securizat.
- Întreruperea alimentării sau uzura cardului SD pot opri Pi-ul; preferă SSD și alimentare stabilă, iar datele rămân în Supabase.
- Valori `import.meta.env` greșite intră în build; verifică domeniul, URL-ul Supabase și callback-urile înainte de publicare.
- Expunerea service-role key ar compromite proiectul Supabase; păstreaz-o exclusiv server-side și limitează accesul la fișierul de environment.
