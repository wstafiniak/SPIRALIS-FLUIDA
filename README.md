# SPIRALIS-FLUIDA
Generator 2d Staircase
# SPIRALIS-FLUIDA — Parametric Stair Generator

**Parametryczny generator schodów spiralnych i zabiegowych z dokumentacją 2D, rozwinięciami policzków oraz eksportem DXF dla produkcji CNC.**

SPIRALIS-FLUIDA to aplikacja do projektowania i opracowywania geometrii schodów. Łączy parametryczne generowanie stopni, obliczanie geometrii policzków, wizualizację 2D oraz przygotowanie dokumentacji technicznej i produkcyjnej.

Projekt powstaje z myślą o praktycznym zastosowaniu w stolarstwie, produkcji schodów i przygotowaniu elementów do dalszej obróbki CNC.
By prawidłowo zaprojektować schody należy uważnie przyjrzeć się przede wszystkim rzucie 2d.
To od niego zależy cała konstrukcja.
Wygląd policzków zależy od łagodnego przebiegu zwężania i rozszerzania boków stopni.
Od tego zaczęła się analiza.
Potem by wyobrazić sobie jak faktycznie człowiek będzie po nich chodził pojawiły się moduł Step.
Rozmieszczenie śladów stóp widać jak schody będą wygodne.


<img src="obraz_2026-12-18_175406551.png" alt="Podgląd kalkulatora" width="600">


## Najważniejsze funkcje

### 1. Parametryczne projektowanie schodów
- Definiowanie podstawowych wymiarów i geometrii schodów.
- Obliczanie wysokości stopni i podziału biegu.
- Generowanie stopni prostych i zabiegowych.
- Kontrola proporcji stopni według wzoru Blondela.
- Regulacja parametrów geometrii przejścia łuk–prosta.

### 2. Metody generowania geometrii
Program udostępnia dwie metody:

- **Kopyto C2** – metoda wykorzystująca ciągłą krzywą C² i strefy obrotu stopni, pozwalająca uzyskać płynne przejście pomiędzy częścią krzywoliniową a prostą.
- **Standardowa** – klasyczny układ stopni prostopadłych oraz geometria policzków oparta na przejściu promień–prosta.

### 3. Wizualizacja i rysunki 2D
- Rzut główny schodów.
- Rozwinięcie policzka zewnętrznego.
- Rozwinięcie policzka wewnętrznego.
- Widok poszczególnych stopni.
- Niezależne powiększanie i przesuwanie widoków.

### 4. Analiza płynności szerokości stopni
Program analizuje zmiany szerokości wewnętrznych i zewnętrznych boków stopni.

Wykres pozwala:
- obserwować rzeczywisty przebieg szerokości stopni;
- porównywać policzek wewnętrzny i zewnętrzny;
- wykrywać gwałtowne zmiany pomiędzy sąsiednimi stopniami;
- oceniać wpływ parametrów krzywej C2 na geometrię schodów.

### 5. Rozwinięcia policzków
- Wyznaczanie profili policzka wewnętrznego i zewnętrznego.
- Przygotowanie geometrii do dokumentacji produkcyjnej.
- Rozmieszczanie gniazd stopni i podstopnic.
- Uwzględnianie parametrów konstrukcyjnych elementów.

### 6. Dokumentacja produkcyjna i DXF
Zakładka „Rysunek DXF” służy do przygotowania elementów do dalszej obróbki.

- Osobne formatki stopni i policzków.
- Opisy i numeracja elementów.
- Wymiarowanie.
- Grupowanie powtarzających się elementów.
- Organizacja geometrii na warstwach DXF.
- Przygotowanie rysunków do wykorzystania w zewnętrznym oprogramowaniu CAD/CAM.

Program przygotowuje geometrię DXF, a nie ścieżki narzędziowe ani kod G. Strategia obróbki jest ustalana w zewnętrznym systemie CNC.

### 7. Raport PDF
Dokumentacja przeznaczona do przeglądania, drukowania i przekazania do produkcji obejmuje:
- rzut 2D;
- rozwinięcia obu policzków;
- zwymiarowane formatki;
- opisy i numerację;
- zestawienia powtarzalnych elementów.

### 8. Zapis projektów i wycena
- Zapisywanie projektów pod własnymi nazwami.
- Ponowne otwieranie zapisanych konfiguracji.
- Import i eksport danych projektu w JSON.
- Kalkulacja kosztów materiału, robocizny, obróbki, wykończenia i montażu.
- Przygotowanie wyceny do PDF.

## Architektura

Aplikacja rozwijana jest w architekturze modułowej JavaScript.

Poszczególne części odpowiadają za:
- parametry i stan projektu;
- geometrię bazową schodów;
- metody generowania stopni;
- renderowanie rzutu i rozwinięć;
- analizę płynności;
- przygotowanie formatek CNC/DXF;
- raportowanie PDF;
- kalkulację wyceny.

Modułowa budowa ułatwia rozwój poszczególnych funkcji bez konieczności przebudowy całego generatora.

## Cel projektu

Celem SPIRALIS-FLUIDA jest stworzenie praktycznego narzędzia, które łączy projektowanie geometrii schodów z przygotowaniem dokumentacji technicznej i produkcyjnej.

Projekt jest rozwijany etapami, z naciskiem na dokładność geometrii, czytelność rysunków oraz zgodność danych pomiędzy widokiem projektowym, rozwinięciami policzków i dokumentacją DXF.
Równolegle pracuję nad innymi aspektami projektowania schodów.
Wszystkie wersje znajdziesz tu:
https://schody-dcef1.web.app

**Status:** projekt w aktywnym rozwoju szukam nadal kierunku generatora by lepiej precyzować geometrie schodów.

**Technologie:** HTML, CSS, JavaScript, SVG, DXF, JSON.
