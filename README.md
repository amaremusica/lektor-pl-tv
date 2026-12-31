# Lektor PL na telewizor

Dodatek do TizenBrew. Uruchamia telewizyjną wersję YouTube i czyta polski tekst głosem z Home Assistant (domyślnie Marek z Home Assistant Cloud) na tle ściszonego oryginału.

**Stan: wersja 0.5.0. Wersja 0.3 działa na telewizorze Samsung z 2021 roku (Tizen 6.0).**

## Jak działa
1. Jeśli film gra z polskim dubbingiem YouTube, przełącza go na oryginalny dźwięk.
2. Bierze polskie napisy filmu, a gdy ich nie ma, tłumaczenie YouTube. Czyta tylko to, co odtwarzacz sam pobrał.
3. Program pomocniczy na telewizorze (`service.js`) pobiera głos z Home Assistant. Gdy wybrany głos zawiedzie, zdanie czyta Marek, a potem Piper. Po 3 błędach z rzędu zastępstwo trwa 30 minut.

Pilot działa jak zwykle. **Żółty przycisk** włącza i wyłącza lektora.

## Ustawienia
Strona `http://ADRES-TELEWIZORA:8097`, dostępna w sieci domowej, gdy dodatek jest uruchomiony. Zmiany działają od następnego zdania.

- **Głos lektora** – Marek, Zofia, Agnieszka, Piper albo jeden z 30 głosów Google. Przycisk **Posłuchaj** odtwarza próbkę na telefonie lub komputerze.
- **Szybkość głosu** – zwykłe tempo czytania (80–130%).
- **Nadganianie filmu** – o ile lektor może przyspieszyć, gdy nie nadąża (0–50%, domyślnie 20%).
- **Głośność filmu pod lektorem** – 0–100%, domyślnie 45%.
- **Głośność lektora** – 30–100%.

Ustawienia nie wymagają PIN-u, więc może je zmienić każdy w sieci domowej.

## Głosy Google (opcjonalnie)
Wymagają konta Google Cloud z włączonymi płatnościami. Pierwszy milion znaków miesięcznie jest bezpłatny, kolejny kosztuje 30 USD (stan na grudzień 2026).

1. Na https://console.cloud.google.com utworzyć projekt i włączyć w nim płatności.
2. Włączyć **Cloud Text-to-Speech API**.
3. Utworzyć konto usługi bez żadnej roli, a w jego zakładce **Keys** klucz typu **JSON**.
4. W Home Assistant: Ustawienia → Urządzenia i usługi → Dodaj integrację → **Google Cloud** i wgrać ten plik.

Dodatek liczy znaki i po 900 000 w miesiącu wraca do Marka. **Liczy zużycie swoje i lektora w Stremio na tym samym telewizorze**: jeśli z tego samego konta Google korzysta coś jeszcze, limit skończy się wcześniej. Usunięcie danych dodatku zeruje licznik.

## Instalacja (kolejność ma znaczenie)
1. Opublikować ten folder w publicznym repozytorium GitHub. TizenBrew wczytuje dodatki tylko z internetu. W kodzie nie ma żadnych haseł, adresów ani danych domu.
2. Na telewizorze: Aplikacje → wpisać `12345` → tryb deweloperski **włączony** → adres IP Maca → uruchomić telewizor ponownie.
3. Z Maca wgrać TizenBrew programem TizenBrew Installer Desktop.
4. W trybie deweloperskim zmienić adres na `127.0.0.1` i znów uruchomić telewizor ponownie. TizenBrew wymaga tego do wczytywania dodatków.
5. W TizenBrew dodać moduł GitHub `użytkownik/repozytorium` i uruchomić go.
6. W Home Assistant utworzyć osobnego użytkownika **bez uprawnień administratora**, a na jego koncie token: profil → Zabezpieczenia → Tokeny dostępu.
7. Telewizor pokaże adres i PIN. Otworzyć ten adres na telefonie i wpisać PIN, adres Home Assistant (z cyframi, telewizor zwykle nie zna nazw `.local`) i token.

## Dobrze wiedzieć
- Token zapisuje się tylko na telewizorze (`/home/owner/share/lektorPL.json`). Można go w każdej chwili unieważnić w Home Assistant.
- Pod adresem z kroku 7 jest też zapis działania, dostępny tylko w sieci domowej. Zawiera identyfikatory filmów.
- Nieoficjalne uruchamianie YouTube może naruszać jego regulamin i przestać działać po zmianach.

## Usunięcie
Odinstalować TizenBrew, wyłączyć tryb deweloperski i usunąć token oraz użytkownika w Home Assistant. Zwykła aplikacja YouTube zostaje nietknięta.

## Pomijanie sponsorów

Dodatek przeskakuje reklamy wplecione w film, jeśli widzowie oznaczyli je w otwartej bazie [SponsorBlock](https://sponsor.ajay.app). Do bazy trafiają tylko 4 znaki skrótu identyfikatora filmu. Każdą wstawkę pomija raz, więc po cofnięciu można ją obejrzeć. Wyłącznik jest na stronie ustawień (port 8097), w polu „Pomijanie sponsorów w filmach”.

## Kto mówi: kobieta czy mężczyzna

Tłumaczenie YouTube zwykle używa form męskich. Gdy mówi kobieta, dodatek zmienia je na żeńskie („zrobiłem” na „zrobiłam”). Rozpoznaje to po wysokości i barwie głosu, na samym telewizorze, z dźwięku pobranego już przez odtwarzacz. Niczego nie wysyła. Automat czasem się myli, więc w ustawieniach (port 8097) można wybrać: Automatycznie, Kobieta, Mężczyzna albo Bez zmian. Opcja „Głos dla kobiet” pozwala czytać kobiety innym głosem; domyślnie jest wyłączona.

## Naturalne tłumaczenie (opcjonalnie)

Jeśli na komputerze z Home Assistant działa też serwer lektora (port 8100) z kluczem DeepSeek, dodatek tłumaczy przez niego filmy angielskie. Film rusza od razu na tłumaczeniu YouTube, a po chwili lektor przechodzi na lepszy tekst. Do DeepSeek trafiają tytuł i napisy filmu, a koszt pokrywa właściciel klucza. Gdy serwer nie odpowiada, zostaje tłumaczenie YouTube. Wyłącznik: port 8097, pole „Tłumaczenie filmów”.

## Amerykańskie miary

Lektor czyta stopy, cale, jardy, mile, funty, uncje, galony, akry i stopnie Fahrenheita jako metry, kilogramy, litry, hektary i stopnie Celsjusza, w przybliżeniu. Przelicza też ceny „za galon” i „za funt” oraz spalanie. Przekątne ekranów i rozmiary kół zostają w calach. Funty jako pieniądze zostają bez zmian. Napisy nie zawsze mówią, o co chodzi, więc automat czasem się pomyli. Wyłącznik jest na stronie ustawień (port 8097), w polu „Amerykańskie miary”.

## Liczebniki

Dodatek zamienia część liczb zapisanych cyframi na słowa w odpowiedniej formie, na przykład „2 godziny” na „dwie godziny”. Liczby, których odmiany nie jest pewien, zostawia bez zmian.

## Włączanie i wyłączanie lektora

Lektora można włączyć i wyłączyć na trzy sposoby: przyciskiem **Lektor** w menu odtwarzacza YouTube (obok napisów), żółtym przyciskiem na pilocie albo na stronie ustawień (port 8097). Wszystkie zmieniają ten sam stan i telewizor go pamięta.
