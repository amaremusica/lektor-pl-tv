# Lektor PL na telewizor

Dodatek do TizenBrew. Uruchamia telewizyjną wersję YouTube i czyta polski tekst głosem Marek (Home Assistant Cloud) na tle ściszonego oryginału.

**Stan: wersja 0.1, sprawdzona na Macu na zwykłej stronie YouTube. Na telewizorze jeszcze nieuruchamiana.**

## Jak działa
1. Jeśli film gra z polskim dubbingiem YouTube, przełącza go na oryginalny dźwięk.
2. Bierze polskie napisy filmu, a gdy ich nie ma, tłumaczenie YouTube. Czyta tylko to, co odtwarzacz sam pobrał.
3. Program pomocniczy na telewizorze (`service.js`) pobiera głos z Home Assistant. Gdy Marek zawiedzie 3 razy z rzędu, przez 30 minut czyta Piper.

Pilot działa jak zwykle. **Żółty przycisk** włącza i wyłącza lektora.

## Instalacja (kolejność ma znaczenie)
1. Opublikować ten folder w publicznym repozytorium GitHub. TizenBrew wczytuje dodatki tylko z internetu. W kodzie nie ma żadnych haseł, adresów ani danych domu.
2. Na telewizorze: Aplikacje → wpisać `12345` → tryb deweloperski **włączony** → adres IP Maca → uruchomić telewizor ponownie.
3. Z Maca wgrać TizenBrew programem TizenBrew Installer Desktop.
4. W trybie deweloperskim zmienić adres na `127.0.0.1` i znów uruchomić telewizor ponownie. TizenBrew wymaga tego do wczytywania dodatków.
5. W TizenBrew dodać moduł GitHub `użytkownik/repozytorium` i uruchomić go.
6. W Home Assistant utworzyć osobnego użytkownika **bez uprawnień administratora**, a na jego koncie token: profil → Zabezpieczenia → Tokeny dostępu.
7. Telewizor pokaże adres i PIN. Otworzyć ten adres na telefonie i wpisać PIN, adres Home Assistant i token.

## Dobrze wiedzieć
- Token zapisuje się tylko na telewizorze (`/home/owner/share/lektorPL.json`). Można go w każdej chwili unieważnić w Home Assistant.
- Pod adresem z kroku 7 jest też zapis działania, dostępny tylko w sieci domowej. Zawiera identyfikatory filmów.
- Nieoficjalne uruchamianie YouTube może naruszać jego regulamin i przestać działać po zmianach.

## Usunięcie
Odinstalować TizenBrew, wyłączyć tryb deweloperski i usunąć token oraz użytkownika w Home Assistant. Zwykła aplikacja YouTube zostaje nietknięta.
