# LOCAL-CI: audyt bezpieczeństwa Apple Calendar

Instrukcja dotyczy wyłącznie izolowanego runnera LOCAL-CI. Nie upoważnia do instalacji, logowania Apple, zmian produkcyjnych ani publikacji.

## Warunki wstępne
- Zweryfikuj bazę gałęzi fix/security-hardening-20261203: ee7c15c6c0efffaf536a7a6c40e3dd49d6604d51.
- Przed uruchomieniem wygeneruj i sprawdź kompletny package-lock.json dla zależności runtime i development. Zweryfikuj integrity, pochodzenie npm i skrót tarballa z dependency-provenance.json. Na obecnej gałęzi brak kompletnego lockfile — nie uruchamiaj testów do jego przeglądu.
- Użyj jednorazowego kontenera/VM bez sekretów, konta Apple, trwałych mountów i socketu Dockera; użytkownik bez uprawnień, limity CPU/RAM/czasu. Zależności pobierz z zatwierdzonego, niezmiennego mirroru z wyłączonymi skryptami; testy uruchom bez sieci.
- Nie ustawiaj ICLOUD_INTEGRATION=1 i nie udostępniaj danych Apple.

## Generowanie lockfile (przed testami)
W jednorazowym środowisku przygotowania zależności, bez skryptów lifecycle:
npm install --package-lock-only --ignore-scripts --no-audit --fund=false
Następnie przejrzyj cały lockfile, integrity i provenance; nie uruchamiaj testów na tym etapie.

## Polecenia po spełnieniu warunków
npm ci --ignore-scripts --no-audit --fund=false
npm run typecheck
npm test -- --exclude test/integration/**
npm run build
npm pack --dry-run

Uruchom również jawnie security-hardening.test.ts, parser-security.regression.test.ts, config.security.test.ts oraz sanitize.test.ts. Skrypt plugin-inspector używa npx --yes; nie uruchamiaj, dopóki inspector nie będzie przypięty i dostępny lokalnie. Zapisz SHA commita, wersje narzędzi, kody wyjścia i logi po redakcji sekretów. PASS testów nie oznacza zgody na instalację.
