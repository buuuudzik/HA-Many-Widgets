# ManyWidgets

A Home Assistant app for finding, previewing, configuring, and copying dashboard cards. The catalog includes Power Socket, Energy Monitor, Energy Mini, Nice Pie Chart, Server Usage, Smart Kettle, and Wi-Fi Share. Each card has a demo with sample data.

[![Add ManyWidgets to Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbuuuudzik%2FHA-Many-Widgets)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/buuuudzik)

[English](#english) · [Polski](#polski) · [Deutsch](#deutsch) · [Español](#español) · [Français](#français) · [Italiano](#italiano) · [Português](#português)

## English

**[Thermomix TM7](screenshots/thermomix-tm7.png)** · `/local/manywidgets/thermomix-tm7.js`

Animated cooking progress, temperature and messages. Select the cooking state sensor. Network tracker and integration update are optional.

```yaml
type: custom:thermomix-tm7
entity: sensor.kuchnia_thermomix_tm7_cooking_state
update: update.thermomix
```

**Tesla Model Y Performance 3D** · `/local/manywidgets/tesla-model-y.js`

In `entities`, map `battery_level` to a percentage sensor and `charge_limit` to a number entity. Tap 80%, 85%, 90%, 95% or 100% or release the slider to set the limit.

Odometer (km) · `entities.odometer` → `sensor.my_car_odometer`

External charger / Onboard charger (W, kW) · `entities.external_charger_power` / `entities.charger_power`

Estimated energy from wall power and energy added according to the car (1 / 6 / 24 h) · `entities.external_charger_power` (W, kW) / `entities.charge_energy_added` (Wh, kWh)

Battery change and wall draw during preparation or battery heating, including simultaneous charging · `entities.energy_remaining`, `entities.preconditioning_enabled`, `entities.battery_heater`

Optional temperature sensors for 1, 6 or 24 hours of Home Assistant history · `outside_temperature`, `inside_temperature`, `battery_min`, `battery_max`.

Drag to rotate. Door and charging states come from Tessie. Speed controls wheel rotation. Requires WebGL 2 for 3D.

**Driveway gate** · `/local/manywidgets/driveway-gate.js`

One button sends the same step command on every tap. The illustration is static. No position sensor is needed. Only use switches with automatic shutoff.

`button.*` · `input_button.*` · `script.*` · `switch.*`

```yaml
type: custom:driveway-gate
grayscale: true
title: Driveway gate
entity: button.gate_step
```

**Jura Z10** · [Jura Connect](https://github.com/makefu/jura-connect-hass) · `/local/manywidgets/jura-z10.js`

Select the status sensor. The card finds matching sensors automatically.

```yaml
type: custom:jura-z10
entity: sensor.jura_status
```

Tap a bean for strength. Enter glass capacity and fit the recipe with 10% headroom. Estimated volume only. Optional YAML defaults below. Calibrate milk and foam separately by dividing measured ml by dispensing seconds.

```yaml
cup_ml: 250
milk_ml_per_s: 6
foam_ml_per_s: 8
cups:
  - {name: "Espresso", ml: 80, icon: espresso}
  - {name: "Cappuccino", ml: 250, icon: mug}
  - {name: "Latte", ml: 350, icon: latte}
```

Place a cup, select a drink and confirm. The card detects Jura Connect drink buttons and uses saved recipes. The animation illustrates brewing. The catalog demo only simulates it. `button.<slug>_brew_<drink>`

Choose a tile and enable **Customize this drink** for one brew using profile defaults. Milk and foam are measured in seconds.

Selecting a tile shows a profile estimate. Saved recipes may differ. Cups created on the card are local to this user and browser. Share presets through YAML. Drink statistics use the machine counters. Jura Connect 1.7.0 does not expose Cold Brew mode.

Add drinks to the queue, reorder them and save favorites. Queue, favorites and the history of commands accepted by Home Assistant are stored locally per user, machine and browser. Completion is not verified; a canceled or failed command stays in the queue. Customized recipes retain their settings; machine recipes use the machine's current settings.

`cups[].icon` · `espresso` / `mug` / `glass` / `latte` / `travel`

In Nice Pie Chart, use the same `group` on multiple entries for one slice. The legend lists each contribution in parentheses.

Nice Pie Chart accepts `switch.*` and `light.*` alongside power sensors. Set `power_w` for each lamp. The chart counts its full configured power while on (even when dimmed), 0 W while off and a dash when unavailable. Use a power unit such as W or kW.

```yaml
type: custom:nice-pie-chart
unit: " W"
entities:
  - entity: switch.desk_lamp
    group: "Lighting"
    power_w: 9.5
  - entity: light.hall
    group: "Lighting"
    power_w: 12
  - entity: sensor.pc_power
```

The animated kettle shows the last hour of water temperature. Set the target and keep-warm time, start or stop heating and toggle keep-warm mode. Enable approximate water level during heating with the rated power and capacity. In debug mode enter the actual litres for the last measured cycle to calibrate in this browser. [YAML](#smart-kettle)

`custom:entrance-door` — Entrance door requires a lock and door contact. Auto-lock needs an existing automation.

**Wi-Fi Share** opens a dialog with the network name, password, optional notes, and a connection QR code generated on the device. Copy the name, password, or all details. Anyone who can view the card can reveal its password.

Each catalog card has an inline preview with sample readings and local chart data. Open **Demo · Configure** for the full card.

1. Use the installation button above, then install and start **ManyWidgets** in the Home Assistant app store.
2. Open **ManyWidgets** in Home Assistant. Search the catalog, open a demo, and enter your entity IDs.
3. Select **Install** next to each card you want to use. An administrator account can register the resource directly.
4. To check pasted or generated configuration, open **Test YAML** in the card configurator. The preview reads your Home Assistant data when available and uses sample data otherwise. It leaves the dashboard unchanged and disables device controls.
5. In the dashboard editor, select **Add card → Manual**, paste the YAML, and save.

Power socket shows live power in W and your choice of total or today’s energy in kWh, with an optional chart at the bottom. The information icon opens a scrollable panel with live power, both configured energy readings, current, and voltage. Press **×** to close it. If a switch entity is configured, the top-right button shows its icon and On/Off state and lets you switch the socket. You can set a title, an icon such as `mdi:meter-electric-outline`, and whether to show the power chart since midnight in the Home Assistant timezone. The chart uses Recorder history for the power sensor.

| YAML field | Purpose |
| --- | --- |
| `type: custom:manywidgets-socket` | Selects the card |
| `power_entity`, `energy_entity` | Required power and energy sensors |
| `energy_today_entity` | Optional sensor that reports energy used today |
| `energy_display: today` | Shows today’s energy on the card. The default is `total`. |
| `entity` | Optional `switch.*` for On/Off |
| `current_entity`, `voltage_entity` | Optional sensors for the measurement overlay |
| `name`, `icon` | Optional name and Home Assistant icon |
| `show_chart: false` | Hides the daily power chart |

If resources are managed in YAML or the install button is unavailable, register `/local/manywidgets/dashboard.js` once as a JavaScript module in dashboard resources. If this is the first time Home Assistant has a `www` directory, restart Home Assistant. ManyWidgets installs new card files when the app starts after an update. Reload the dashboard to load them under the same resource URL. **Uninstall** unregisters the custom card resource. Existing cards stay in dashboard configuration and load again if you reinstall the resource.

### Socket size in Sections

The socket defaults to 6 columns by 2 rows. In dashboard edit mode, use the card’s **Layout** tab or add this to its YAML. Match both numbers to the card beside it.

```yaml
grid_options:
  columns: 6
  rows: 2
```

### More cards

| Card | Configuration |
| --- | --- |
| Energy Monitor | Live power, meter readings, temperature and phase measurements. Set `entities.power`, `energy`, `temperature`, and `total_energy`. Expand **Phase sensors** to override L1–L3 through `entities.phases`. Blank fields keep the example entity IDs. The power and energy charts use Recorder history and statistics. |
| Energy Mini | Live power, energy, voltage and current from `entities`. Expand **Phase sensors** to add up to three `phases` and `price_per_kwh` with `currency` for estimated costs. |
| Nice Pie Chart | Set display names and a unit, such as W, kW, or kWh. With a main meter in `sum`, the positive difference appears as **Other**. Numeric states without a unit are treated as already using the chosen unit. |
| Server Usage | Uptime, disk usage, CPU, RAM, temperatures, power status and fan speed. The disk shows seven days of Recorder history by default. CPU and RAM show 24 hours. |

For YAML-managed resources use the URL shown for each card in ManyWidgets. If a standalone copy of one of these cards is already registered, remove its old resource before installing the ManyWidgets copy. Both versions use the same card type.

The dashboard card uses the current Home Assistant session for readings, history, and switching. The ManyWidgets app serves the catalog and copies static card assets. It does not proxy entity operations.

### Server Usage

When you provide an `entities` mapping, the card displays only the selected metrics. Leave a field blank in the configurator to hide it. With `power_status` and no `last_boot`, uptime starts when the binary sensor changes to `on` and stops showing elapsed time when it goes offline. A `problem` sensor continues to show fault status.

- **PL** · Wpisz tylko używane encje. Bez `last_boot` czas pracy liczy się od przejścia `power_status` na `on`.
- **DE** · Gib nur die benötigten Entitäten an. Ohne `last_boot` zählt die Laufzeit ab dem Wechsel von `power_status` auf `on`.
- **ES** · Incluye solo las entidades que uses. Sin `last_boot`, el tiempo de actividad empieza cuando `power_status` cambia a `on`.
- **FR** · Indiquez uniquement les entités utilisées. Sans `last_boot`, la durée de fonctionnement commence quand `power_status` passe à `on`.
- **IT** · Inserisci solo le entità che usi. Senza `last_boot`, il tempo di attività parte quando `power_status` passa a `on`.
- **PT** · Indique apenas as entidades utilizadas. Sem `last_boot`, o tempo de atividade começa quando `power_status` passa para `on`.

Install the card from the catalog or register `/local/manywidgets/server-usage.js` as a JavaScript module. The configurator generates the entity mapping for your server. Set `name` to change the heading. Existing `title` settings still work. Set `temperature_view: chart` for one chart of the last hour with live markers and a legend, or keep the default `list`. In list view, enable temperature backgrounds individually under `charts`. Use the card’s `1h` and `1d` buttons to switch the temperature charts between the last hour (default) and the last 24 hours.

```yaml
type: custom:server-usage
name: NAS
disk_history: week
load_history: max_5m
temperature_view: chart
charts:
  cpu_temperature: true
  disk_temperature: true
  pi_temperature: true
```

Set `disk_history` to `day`, `week` (default), or `month` for the last 24 hours, 7 days, or 30 days. For CPU and RAM, `load_history: raw` (default) shows every reading. Use `max_5m` to keep short spikes visible with fewer points, or `max_15m`, `max_30m`, or `max_1h` for a coarser view. Use `max_1d` to show the highest value from the entire 24-hour window. When a fan sensor is available, the heading shows its live speed next to the power icon. Older YAML with `charts.fan` still loads. `entities.pi_temperature` remains the configuration key for an optional board temperature sensor on any host. Recorder must include each sensor you want to chart.

## Polski

**[Thermomix TM7](screenshots/thermomix-tm7.png)** · `/local/manywidgets/thermomix-tm7.js`

Animowany postęp gotowania, temperatura i komunikaty. Wybierz czujnik stanu gotowania. Tracker sieciowy i aktualizacja integracji są opcjonalne.

```yaml
type: custom:thermomix-tm7
entity: sensor.kuchnia_thermomix_tm7_cooking_state
update: update.thermomix
```

**Tesla Model Y Performance 3D** · `/local/manywidgets/tesla-model-y.js`

W `entities` przypisz do `battery_level` czujnik procentowy, a do `charge_limit` encję number. Dotknij 80%, 85%, 90%, 95% lub 100% albo puść suwak, aby ustawić limit.

Przebieg (km) · `entities.odometer` → `sensor.my_car_odometer`

Ładowarka zewnętrzna / Ładowarka wewnętrzna (W, kW) · `entities.external_charger_power` / `entities.charger_power`

Energia oszacowana z mocy ładowarki oraz energia dodana według auta (1 / 6 / 24 h) · `entities.external_charger_power` (W, kW) / `entities.charge_energy_added` (Wh, kWh)

Zmiana energii w baterii oraz pobór z sieci w czasie przygotowania auta lub grzania baterii, łącznie z równoczesnym ładowaniem · `entities.energy_remaining`, `entities.preconditioning_enabled`, `entities.battery_heater`

Opcjonalne czujniki temperatury dla wykresów z ostatnich 1, 6 lub 24 godzin historii Home Assistanta · `outside_temperature`, `inside_temperature`, `battery_min`, `battery_max`.

Przeciągnij, aby obrócić model. Karta odczytuje drzwi i ładowanie z Tessie. Prędkość steruje obrotem kół. Widok 3D wymaga WebGL 2.

**Brama wjazdowa** · `/local/manywidgets/driveway-gate.js`

Każde naciśnięcie wysyła to samo polecenie krok po kroku. Ilustracja jest statyczna. Czujnik położenia nie jest potrzebny. Używaj tylko przełączników z automatycznym wyłączeniem.

`button.*` · `input_button.*` · `script.*` · `switch.*`

```yaml
type: custom:driveway-gate
grayscale: true
title: Brama wjazdowa
entity: button.gate_step
```

![Jura Z10 – demo](screenshots/jura-recipes.png)

**Jura Z10** · [Jura Connect](https://github.com/makefu/jura-connect-hass) · `/local/manywidgets/jura-z10.js`

Wybierz czujnik stanu. Karta automatycznie wykryje czujniki z tym samym prefiksem.

```yaml
type: custom:jura-z10
entity: sensor.jura_status
```

Dotknij ziarenka, aby wybrać moc. Wpisz pojemność szklanki i wybierz **Dopasuj do szklanki**. Karta zostawia co najmniej 10% zapasu według szacunku. Opcjonalne wartości poniżej możesz dopisać do YAML. Aby skalibrować mleko i piankę, dla każdego składnika osobno podziel zmierzoną objętość w ml przez czas dozowania w sekundach.

```yaml
cup_ml: 250
milk_ml_per_s: 6
foam_ml_per_s: 8
cups:
  - {name: "Espresso", ml: 80, icon: espresso}
  - {name: "Cappuccino", ml: 250, icon: mug}
  - {name: "Latte", ml: 350, icon: latte}
```

Podstaw filiżankę, wybierz napój i potwierdź. Karta wykrywa przyciski Jura Connect i używa zapisanych receptur. Animacja jest poglądowa. Demo w katalogu tylko symuluje parzenie. `button.<slug>_brew_<drink>`

Wybierz kafelek i włącz **Dostosuj ten napój**. Ustawienia dotyczą jednego parzenia i zaczynają się od wartości domyślnych z profilu. Mleko i piankę ustawiasz w sekundach.

Kliknięcie napoju pokazuje szacowaną objętość z profilu. Zapisana receptura może się różnić. W sekcji **Moje szklanki** dodaj nazwę, pojemność i ikonę. Kliknij szklankę, aby sprawdzić, ile miejsca zostanie. Szklanki z edytora są zapisane dla danego użytkownika w tej przeglądarce. Szklanki z YAML są wspólne dla urządzeń. **Statystyki napojów** pokazują liczniki ekspresu. Jura Connect 1.7.0 nie udostępnia trybu Cold Brew.

Dodawaj napoje do kolejki, zmieniaj ich kolejność i zapisuj ulubione. Kolejka, ulubione i historia poleceń przyjętych przez Home Assistant są zapisywane lokalnie dla użytkownika, ekspresu i przeglądarki. Zakończenie parzenia nie jest sprawdzane; anulowane lub nieudane polecenie pozostaje w kolejce. Własne przepisy zachowują ustawienia, a przepisy ekspresu używają jego bieżącej konfiguracji.

`cups[].icon` · `espresso` / `mug` / `glass` / `latte` / `travel`

Wpisz tę samą nazwę w polu **Grupa** (`group`), aby połączyć kilka encji w jeden segment wykresu. Legenda pokazuje sumę grupy oraz nazwy i wartości składników w nawiasie. Puste pole pozostawia encję osobno.

Na wykresie kołowym możesz łączyć czujniki mocy z encjami `switch.*` i `light.*`. Dla każdej lampy wpisz **Moc po włączeniu (W)**. Włączona lampa wnosi pełną wartość `power_w` również po przyciemnieniu, wyłączona 0 W, a przy braku danych pojawia się kreska. Wybierz jednostkę mocy, np. W lub kW.

```yaml
type: custom:nice-pie-chart
unit: " W"
entities:
  - entity: switch.desk_lamp
    group: "Oświetlenie"
    power_w: 9.5
  - entity: light.hall
    group: "Oświetlenie"
    power_w: 12
  - entity: sensor.pc_power
```

Animowany czajnik pokazuje temperaturę wody z ostatniej godziny. Ustaw temperaturę docelową i czas podtrzymania, włącz lub zatrzymaj grzanie i przełącz podtrzymywanie ciepła. Włącz szacowanie poziomu wody podczas grzania i podaj moc oraz pojemność. W trybie debugowania wpisz liczbę litrów z ostatniego zmierzonego cyklu, aby zapisać kalibrację w tej przeglądarce. [YAML](#smart-kettle)

`custom:entrance-door` — Drzwi wejściowe wymagają zamka i kontaktronu. Autozamykanie wymaga istniejącej automatyzacji.

**Udostępnianie Wi-Fi** otwiera okno z nazwą sieci, hasłem, opcjonalnymi notatkami i lokalnie generowanym kodem QR. Możesz skopiować nazwę, hasło lub komplet danych. Każdy, kto widzi kartę, może odsłonić hasło.

Każda karta w katalogu ma podgląd z przykładowymi odczytami i lokalnymi danymi wykresów. Pełną kartę otworzysz przez **Demo · Konfiguruj**.

Katalog zawiera kartę gniazdka, Monitor energii, Miernik energii mini i Wykres kołowy. W konfiguratorze rozwiń **Testuj YAML**, aby wkleić ustawienia i sprawdzić je na podglądzie. W **Encjach faz** ustawisz sensory L1–L3. Na wykresie kołowym możesz podać nazwy serii, jednostkę i licznik główny. Dodatnia różnica trafia do **Pozostałych**. Domyślny rozmiar gniazdka w sekcjach to 6 kolumn na 2 wiersze. Każda karta ma demo, osobny przycisk instalacji i własny adres zasobu. Jeśli karta była wcześniej instalowana ręcznie, usuń stary zasób przed dodaniem wersji z ManyWidgets.

Użyj przycisku instalacji powyżej, a następnie zainstaluj i uruchom **ManyWidgets** w Home Assistant. W katalogu wyszukaj kartę, sprawdź demo i wpisz encje. Przy własnej karcie pomiarowej administrator klika **Zainstaluj** raz. Potem wybierz **Kopiuj YAML** i wklej go w edytorze dashboardu przez **Dodaj kartę → Ręczna**.

Karta pomiarowa pokazuje moc w W oraz wybrany odczyt energii w kWh. Opcjonalna encja energii dzisiaj pozwala pokazać zużycie od początku dnia. W przewijanych szczegółach widać moc, oba skonfigurowane odczyty energii, prąd i napięcie. **×** zamyka panel. Encja `switch.*` jest opcjonalna. Po jej pominięciu ikona w prawym górnym rogu wskazuje licznik i nie steruje zasilaniem. Możesz nadać nazwę, podać ikonę `mdi:` i wyłączyć wykres dzisiejszej mocy. Aktualizacja dodatku podmienia pliki pod tym samym adresem. Po aktualizacji odśwież dashboard. Jeśli zasoby są zarządzane w YAML, dopisz jednorazowo moduł `/local/manywidgets/dashboard.js`.

Karta **Wykorzystanie serwera** pokazuje m.in. wykres zajętości dysku z ostatnich 7 dni. Ustaw `disk_history` na `day`, `week` lub `month`, aby wybrać 24 godziny, 7 dni lub 30 dni. Włącz wybrane wykresy temperatur w tle w konfiguratorze lub ustaw `true` pod `charts` dla `cpu_temperature`, `disk_temperature` lub `pi_temperature`. Bieżąca prędkość wentylatora jest w nagłówku obok ikony zasilania. Historia pochodzi z Recorder. Zasób karty to `/local/manywidgets/server-usage.js`. Opcja `name` nadaje nazwę karcie. Opcja `temperature_view: chart` pokazuje wspólny wykres temperatur z bieżącymi wartościami w legendzie. Na karcie wybierz `1h` (domyślnie) lub `1d`, aby przełączyć wykresy temperatur między ostatnią godziną a ostatnimi 24 godzinami. W `load_history` wybierz `raw` lub maksima `max_5m`, `max_15m`, `max_30m`, `max_1h` i `max_1d`. Ostatni tryb pokazuje maksimum z całych 24 godzin.

## Deutsch

**[Thermomix TM7](screenshots/thermomix-tm7.png)** · `/local/manywidgets/thermomix-tm7.js`

Animierter Kochfortschritt, Temperatur und Meldungen. Kochstatussensor auswählen. Netzwerkgerät und Integrationsupdate sind optional.

```yaml
type: custom:thermomix-tm7
entity: sensor.kuchnia_thermomix_tm7_cooking_state
update: update.thermomix
```

**Tesla Model Y Performance 3D** · `/local/manywidgets/tesla-model-y.js`

Unter `entities` einen Prozentsensor für `battery_level` und eine number-Entität für `charge_limit` wählen. Zum Einstellen 80%, 85%, 90%, 95% oder 100% antippen oder den Regler loslassen.

Kilometerstand (km) · `entities.odometer` → `sensor.my_car_odometer`

Externe Ladestation / Bordladegerät (W, kW) · `entities.external_charger_power` / `entities.charger_power`

Geschätzte Energie aus Ladeleistung und geladene Energie laut Fahrzeug (1 / 6 / 24 h) · `entities.external_charger_power` (W, kW) / `entities.charge_energy_added` (Wh, kWh)

Batterieänderung und Netzbezug während Vorklimatisierung oder Batterieheizung inklusive Ladung · `entities.energy_remaining`, `entities.preconditioning_enabled`, `entities.battery_heater`

Optionale Temperatursensoren für 1, 6 oder 24 Stunden Home-Assistant-Verlauf · `outside_temperature`, `inside_temperature`, `battery_min`, `battery_max`.

Zum Drehen ziehen. Tür- und Ladestatus stammen von Tessie. Die Geschwindigkeit steuert die Räder. 3D erfordert WebGL 2.

**Einfahrtstor** · `/local/manywidgets/driveway-gate.js`

Jeder Tastendruck sendet denselben Impuls. Die Abbildung ist statisch. Kein Positionssensor erforderlich. Nur Schalter mit automatischer Abschaltung verwenden.

`button.*` · `input_button.*` · `script.*` · `switch.*`

```yaml
type: custom:driveway-gate
grayscale: true
title: Einfahrtstor
entity: button.gate_step
```

**Jura Z10** · [Jura Connect](https://github.com/makefu/jura-connect-hass) · `/local/manywidgets/jura-z10.js`

Statussensor auswählen. Die Karte erkennt passende Sensoren automatisch.

```yaml
type: custom:jura-z10
entity: sensor.jura_status
```

Bohne für die Stärke antippen. Glasgröße eingeben und Rezept mit 10 % Reserve anpassen. Geschätztes Volumen. Optionale YAML-Werte unten. Milch und Schaum separat in ml pro Sekunde messen.

```yaml
cup_ml: 250
milk_ml_per_s: 6
foam_ml_per_s: 8
cups:
  - {name: "Espresso", ml: 80, icon: espresso}
  - {name: "Cappuccino", ml: 250, icon: mug}
  - {name: "Latte", ml: 350, icon: latte}
```

Tasse unterstellen, Getränk wählen und bestätigen. Die Karte erkennt Jura Connect-Tasten und nutzt gespeicherte Rezepte. Die Animation ist illustrativ. Die Demo simuliert den Bezug. `button.<slug>_brew_<drink>`

Kachel wählen und **Getränk anpassen** aktivieren. Die Profilwerte gelten als Ausgangspunkt für einen Bezug. Milch und Schaum in Sekunden.

Die Kachel zeigt einen Profil-Schätzwert. Gespeicherte Rezepte können abweichen. Tassen werden lokal pro Benutzer und Browser gespeichert. Gemeinsame Tassen über YAML konfigurieren. Die Statistik nutzt Gerätezähler. Jura Connect 1.7.0 bietet keinen Cold-Brew-Modus.

Getränke zur Warteschlange hinzufügen, sortieren und als Favoriten speichern. Warteschlange, Favoriten und die von Home Assistant angenommenen Befehle werden lokal je Benutzer, Gerät und Browser gespeichert. Der Abschluss wird nicht geprüft; abgebrochene oder fehlgeschlagene Befehle bleiben in der Warteschlange. Angepasste Rezepte behalten ihre Einstellungen, Geräterezepte nutzen die aktuellen Einstellungen der Maschine.

`cups[].icon` · `espresso` / `mug` / `glass` / `latte` / `travel`

Einträge mit derselben `group` bilden ein Segment. Die Legende zeigt die Einzelwerte in Klammern.

Im Kreisdiagramm zählt für `switch.*` und `light.*` bei eingeschaltetem Gerät die feste Leistung `power_w` in Watt, auch bei gedimmtem Licht. Ausgeschaltet sind es 0 W.

Der animierte Wasserkocher zeigt die Wassertemperatur der letzten Stunde. Zieltemperatur und Warmhaltezeit lassen sich einstellen, Heizung und Warmhaltefunktion ein- und ausschalten. Für die Wasserstandsschätzung beim Erhitzen Leistung und Fassungsvermögen angeben. Im Diagnosemodus die tatsächliche Literzahl des letzten gemessenen Vorgangs zur lokalen Kalibrierung im Browser eingeben. [YAML](#smart-kettle)

`custom:entrance-door` — Die Haustür benötigt Schloss und Türkontakt. Automatisches Verriegeln benötigt eine Automatisierung.

**WLAN teilen** öffnet einen Dialog mit Netzwerkname, Passwort, optionalen Notizen und einem lokal erzeugten QR-Code. Name, Passwort und alle Daten lassen sich kopieren. Wer die Karte sieht, kann das Passwort anzeigen.

Jede Karte im Katalog zeigt eine Vorschau mit lokalen Beispieldaten. Die vollständige Karte öffnest du über **Demo · Konfigurieren**.

Der Katalog enthält Messsteckdose, Energiemonitor, Energiemesser Mini und Kreisdiagramm. Jede Karte hat eine Demo und eine eigene Ressource.

ManyWidgets über die Schaltfläche oben zum Home-Assistant-App-Store hinzufügen, installieren und starten. Im Katalog eine Karte suchen, die Demo öffnen und Entitäten eintragen. Für die Messsteckdose einmal als Administrator **Installieren** wählen. Dann das YAML kopieren und über **Karte hinzufügen → Manuell** einfügen.

Die Karte zeigt Leistung in W und wahlweise die Gesamtenergie oder den heutigen Verbrauch in kWh. Beide konfigurierten Energiewerte stehen in den scrollbaren Details. Das Info-Symbol öffnet die Ansicht für Strom und Spannung, **×** schließt sie. Schalter, Name, `mdi:`-Symbol und Tagesdiagramm sind optional. Nach App-Updates das Dashboard neu laden. Bei YAML-Ressourcen das Modul `/local/manywidgets/dashboard.js` einmal hinzufügen.

**Serverauslastung** zeigt die Datenträgerbelegung der letzten sieben Tage. Mit `disk_history` kannst du `day`, `week` oder `month` auswählen. Hintergrunddiagramme für Temperaturen lassen sich unter `charts` mit `cpu_temperature`, `disk_temperature` und `pi_temperature` einzeln aktivieren. Für CPU und RAM zeigt `load_history` alle Messwerte (`raw`) oder die Maxima je 5 bzw. 15 Minuten (`max_5m`, `max_15m`). Mit `name` benennst du die Karte. `temperature_view: chart` zeigt alle Temperaturen im selben Diagramm mit `1h` oder `1d`. Weitere Maxima sind `max_30m`, `max_1h` und `max_1d`.

## Español

**[Thermomix TM7](screenshots/thermomix-tm7.png)** · `/local/manywidgets/thermomix-tm7.js`

Progreso animado, temperatura y mensajes. Selecciona el sensor de cocción. El rastreador de red y la actualización son opcionales.

```yaml
type: custom:thermomix-tm7
entity: sensor.kuchnia_thermomix_tm7_cooking_state
update: update.thermomix
```

**Tesla Model Y Performance 3D** · `/local/manywidgets/tesla-model-y.js`

En `entities`, asigna un sensor porcentual a `battery_level` y una entidad number a `charge_limit`. Pulsa 80%, 85%, 90%, 95% o 100% o suelta el control para fijar el límite.

Kilometraje (km) · `entities.odometer` → `sensor.my_car_odometer`

Cargador externo / Cargador interno (W, kW) · `entities.external_charger_power` / `entities.charger_power`

Energía estimada del cargador y añadida según el coche (1 / 6 / 24 h) · `entities.external_charger_power` (W, kW) / `entities.charge_energy_added` (Wh, kWh)

Cambio de batería y consumo durante la preparación o calefacción de batería, incluida la carga · `entities.energy_remaining`, `entities.preconditioning_enabled`, `entities.battery_heater`

Sensores de temperatura opcionales para 1, 6 o 24 horas de historial de Home Assistant · `outside_temperature`, `inside_temperature`, `battery_min`, `battery_max`.

Arrastra para girar. Tessie indica puertas y carga. La velocidad controla las ruedas. La vista 3D requiere WebGL 2.

**Portón de entrada** · `/local/manywidgets/driveway-gate.js`

Cada pulsación envía el mismo impulso. La imagen es estática. No requiere sensor de posición. Usa solo interruptores con apagado automático.

`button.*` · `input_button.*` · `script.*` · `switch.*`

```yaml
type: custom:driveway-gate
grayscale: true
title: Portón de entrada
entity: button.gate_step
```

**Jura Z10** · [Jura Connect](https://github.com/makefu/jura-connect-hass) · `/local/manywidgets/jura-z10.js`

Selecciona el sensor de estado. La tarjeta detecta los demás automáticamente.

```yaml
type: custom:jura-z10
entity: sensor.jura_status
```

Toca un grano para elegir la intensidad. Ajusta la receta al vaso con un margen del 10 %. Volumen estimado. Valores YAML opcionales. Mide leche y espuma por separado en ml/s.

```yaml
cup_ml: 250
milk_ml_per_s: 6
foam_ml_per_s: 8
cups:
  - {name: "Espresso", ml: 80, icon: espresso}
  - {name: "Cappuccino", ml: 250, icon: mug}
  - {name: "Latte", ml: 350, icon: latte}
```

Coloca una taza, elige una bebida y confirma. La tarjeta detecta botones de Jura Connect y usa recetas guardadas. La animación es ilustrativa. La demo simula la preparación. `button.<slug>_brew_<drink>`

Elige una bebida y activa **Personalizar bebida** para una preparación con los valores iniciales del perfil. Leche y espuma en segundos.

El volumen estimado del perfil puede diferir de la receta guardada. Las tazas se guardan por usuario y navegador. Comparte las tazas mediante YAML. Las estadísticas usan los contadores de la máquina. Jura Connect 1.7.0 no ofrece el modo Cold Brew.

Añade bebidas a la cola, cambia su orden y guarda favoritas. La cola, los favoritos y el historial de órdenes aceptadas por Home Assistant se guardan localmente por usuario, máquina y navegador. No se verifica la finalización; las órdenes canceladas o fallidas permanecen en la cola. Las recetas personalizadas conservan sus ajustes y las de la máquina usan los ajustes actuales.

`cups[].icon` · `espresso` / `mug` / `glass` / `latte` / `travel`

Las entradas con la misma `group` forman un sector. La leyenda muestra los valores individuales entre paréntesis.

El gráfico circular usa la potencia fija `power_w` en vatios para `switch.*` y `light.*` encendidos, incluso con luz atenuada. Apagados aportan 0 W.

El hervidor animado muestra la temperatura del agua durante la última hora. Ajusta la temperatura y el tiempo de mantenimiento, inicia o detén el calentamiento y activa o desactiva el mantenimiento del calor. Activa la estimación del nivel durante el calentamiento con la potencia y la capacidad. En diagnóstico, introduce los litros reales del último ciclo medido para calibrar en este navegador. [YAML](#smart-kettle)

`custom:entrance-door` — La puerta de entrada requiere cerradura y contacto. El bloqueo automático requiere una automatización.

**Compartir Wi-Fi** abre un cuadro con el nombre de la red, la contraseña, notas opcionales y un código QR generado localmente. Puedes copiar el nombre, la contraseña o todos los datos. Quien pueda ver la tarjeta puede mostrar la contraseña.

Cada tarjeta del catálogo incluye una vista previa con datos de ejemplo locales. Abre **Demo · Configurar** para ver la tarjeta completa.

El catálogo incluye enchufe con medidor, monitor de energía, medidor mini y gráfico circular. Cada tarjeta tiene una demo y su propio recurso.

Añade ManyWidgets a Home Assistant con el botón de arriba, instala la aplicación e iníciala. Busca una tarjeta, prueba la demo e introduce las entidades. Para el enchufe con medidor selecciona **Instalar** una vez con una cuenta de administrador. Copia el YAML y pégalo en **Añadir tarjeta → Manual**.

La tarjeta muestra potencia en W y permite elegir la energía total o la del día en kWh. Ambas lecturas configuradas aparecen en los detalles desplazables. El icono de información abre la vista de corriente y tensión y **×** la cierra. El interruptor, el nombre, el icono `mdi:` y el gráfico diario son opcionales. Recarga el panel tras actualizar la aplicación. En configuración YAML, añade el módulo `/local/manywidgets/dashboard.js` una sola vez.

**Uso del servidor** muestra el uso del disco de los últimos siete días. Configura `disk_history` como `day`, `week` o `month`. Activa los gráficos de fondo de temperatura por separado en `charts` con `cpu_temperature`, `disk_temperature` y `pi_temperature`. Para CPU y RAM, `load_history` muestra todas las lecturas (`raw`) o los máximos de cada 5 o 15 minutos (`max_5m`, `max_15m`). Usa `name` para nombrar la tarjeta y `temperature_view: chart` para combinar las temperaturas en un gráfico con `1h` o `1d`. También puedes usar `max_30m`, `max_1h` o `max_1d`.

## Français

**[Thermomix TM7](screenshots/thermomix-tm7.png)** · `/local/manywidgets/thermomix-tm7.js`

Progression animée, température et messages. Sélectionnez le capteur de cuisson. Le suivi réseau et la mise à jour sont facultatifs.

```yaml
type: custom:thermomix-tm7
entity: sensor.kuchnia_thermomix_tm7_cooking_state
update: update.thermomix
```

**Tesla Model Y Performance 3D** · `/local/manywidgets/tesla-model-y.js`

Dans `entities`, associez un capteur en pourcentage à `battery_level` et une entité number à `charge_limit`. Touchez 80%, 85%, 90%, 95% ou 100% ou relâchez le curseur pour régler la limite.

Kilométrage (km) · `entities.odometer` → `sensor.my_car_odometer`

Chargeur externe / Chargeur embarqué (W, kW) · `entities.external_charger_power` / `entities.charger_power`

Énergie estimée de la borne et ajoutée selon la voiture (1 / 6 / 24 h) · `entities.external_charger_power` (W, kW) / `entities.charge_energy_added` (Wh, kWh)

Variation de batterie et consommation pendant la préparation ou le chauffage batterie, recharge comprise · `entities.energy_remaining`, `entities.preconditioning_enabled`, `entities.battery_heater`

Capteurs de température facultatifs pour 1, 6 ou 24 heures d’historique Home Assistant · `outside_temperature`, `inside_temperature`, `battery_min`, `battery_max`.

Faites glisser pour tourner. Tessie fournit les états des portes et de la charge. La vitesse anime les roues. La vue 3D nécessite WebGL 2.

**Portail** · `/local/manywidgets/driveway-gate.js`

Chaque appui envoie la même impulsion. L’image est fixe. Aucun capteur de position requis. Utilisez uniquement des interrupteurs à arrêt automatique.

`button.*` · `input_button.*` · `script.*` · `switch.*`

```yaml
type: custom:driveway-gate
grayscale: true
title: Portail
entity: button.gate_step
```

**Jura Z10** · [Jura Connect](https://github.com/makefu/jura-connect-hass) · `/local/manywidgets/jura-z10.js`

Choisissez le capteur d’état. La carte détecte automatiquement les capteurs associés.

```yaml
type: custom:jura-z10
entity: sensor.jura_status
```

Touchez un grain pour choisir l’intensité. Adaptez la recette au verre avec 10 % de marge. Volume estimé. Valeurs YAML facultatives. Mesurez séparément le lait et la mousse en ml/s.

```yaml
cup_ml: 250
milk_ml_per_s: 6
foam_ml_per_s: 8
cups:
  - {name: "Espresso", ml: 80, icon: espresso}
  - {name: "Cappuccino", ml: 250, icon: mug}
  - {name: "Latte", ml: 350, icon: latte}
```

Placez une tasse, choisissez une boisson et confirmez. La carte détecte les boutons Jura Connect et utilise les recettes enregistrées. L’animation est indicative. La démo simule la préparation. `button.<slug>_brew_<drink>`

Choisissez une vignette et activez **Personnaliser la boisson** pour une préparation à partir des valeurs du profil. Lait et mousse en secondes.

Le volume estimé du profil peut différer de la recette enregistrée. Les tasses sont locales à chaque utilisateur et navigateur. Partagez-les via YAML. Les statistiques utilisent les compteurs de la machine. Jura Connect 1.7.0 ne propose pas le mode Cold Brew.

Ajoutez des boissons à la file, changez leur ordre et enregistrez des favoris. La file, les favoris et l’historique des commandes acceptées par Home Assistant sont stockés localement par utilisateur, machine et navigateur. La fin n’est pas vérifiée ; une commande annulée ou échouée reste dans la file. Les recettes personnalisées conservent leurs réglages ; celles de la machine utilisent ses réglages actuels.

`cups[].icon` · `espresso` / `mug` / `glass` / `latte` / `travel`

Les entrées ayant le même champ `group` forment un secteur. La légende affiche les valeurs individuelles entre parenthèses.

Le diagramme circulaire utilise la puissance fixe `power_w` en watts pour `switch.*` et `light.*` allumés, même à luminosité réduite. Éteints, ils comptent pour 0 W.

La bouilloire animée affiche la température de l’eau sur la dernière heure. Réglez la température cible et la durée du maintien au chaud, puis commandez la chauffe et le maintien au chaud. Pour estimer le niveau pendant la chauffe, indiquez la puissance et la capacité. En mode diagnostic, saisissez les litres réels du dernier cycle mesuré pour étalonner dans ce navigateur. [YAML](#smart-kettle)

`custom:entrance-door` — La porte d’entrée nécessite une serrure et un contact. Le verrouillage automatique nécessite une automatisation.

**Partager le Wi-Fi** ouvre une fenêtre avec le nom du réseau, le mot de passe, des notes facultatives et un code QR généré localement. Copiez le nom, le mot de passe ou toutes les informations. Toute personne qui voit la carte peut afficher le mot de passe.

Chaque carte du catalogue affiche un aperçu avec des données locales. Ouvrez **Démo · Configurer** pour afficher la carte complète.

Le catalogue propose une prise avec mesure, un suivi énergétique, un compteur mini et un diagramme circulaire. Chaque carte a une démo et sa propre ressource.

Ajoutez ManyWidgets à Home Assistant avec le bouton ci-dessus, installez l’application et démarrez-la. Recherchez une carte, essayez la démo et renseignez les entités. Pour la prise avec mesure, cliquez une fois sur **Installer** avec un compte administrateur. Copiez le YAML dans **Ajouter une carte → Manuel**.

La carte affiche la puissance en W et, au choix, l’énergie totale ou celle du jour en kWh. Les deux valeurs configurées figurent dans les détails défilants. L’icône d’information ouvre la vue du courant et de la tension, et **×** la ferme. L’interrupteur, le nom, l’icône `mdi:` et le graphique du jour sont facultatifs. Rechargez le tableau de bord après une mise à jour. Pour les ressources YAML, ajoutez le module `/local/manywidgets/dashboard.js` une seule fois.

**Utilisation du serveur** affiche l’utilisation du disque sur sept jours. Choisissez `day`, `week` ou `month` dans `disk_history`. Activez les graphiques de température individuellement dans `charts` avec `cpu_temperature`, `disk_temperature` et `pi_temperature`. Pour le CPU et la RAM, `load_history` affiche toutes les mesures (`raw`) ou les maxima sur 5 ou 15 minutes (`max_5m`, `max_15m`). Utilisez `name` pour nommer la carte et `temperature_view: chart` pour regrouper les températures sur un graphique avec `1h` ou `1d`. Les modes `max_30m`, `max_1h` et `max_1d` sont aussi disponibles.

## Italiano

**[Thermomix TM7](screenshots/thermomix-tm7.png)** · `/local/manywidgets/thermomix-tm7.js`

Avanzamento animato, temperatura e messaggi. Seleziona il sensore di cottura. Monitoraggio di rete e aggiornamento sono facoltativi.

```yaml
type: custom:thermomix-tm7
entity: sensor.kuchnia_thermomix_tm7_cooking_state
update: update.thermomix
```

**Tesla Model Y Performance 3D** · `/local/manywidgets/tesla-model-y.js`

In `entities`, assegna un sensore percentuale a `battery_level` e un’entità number a `charge_limit`. Tocca 80%, 85%, 90%, 95% o 100% oppure rilascia il cursore per impostare il limite.

Chilometraggio (km) · `entities.odometer` → `sensor.my_car_odometer`

Caricatore esterno / Caricatore di bordo (W, kW) · `entities.external_charger_power` / `entities.charger_power`

Energia stimata dalla colonnina e aggiunta secondo l’auto (1 / 6 / 24 h) · `entities.external_charger_power` (W, kW) / `entities.charge_energy_added` (Wh, kWh)

Variazione della batteria e prelievo durante preparazione o riscaldamento batteria, ricarica inclusa · `entities.energy_remaining`, `entities.preconditioning_enabled`, `entities.battery_heater`

Sensori di temperatura opzionali per 1, 6 o 24 ore di cronologia di Home Assistant · `outside_temperature`, `inside_temperature`, `battery_min`, `battery_max`.

Trascina per ruotare. Tessie indica porte e ricarica. La velocità controlla le ruote. La vista 3D richiede WebGL 2.

**Cancello** · `/local/manywidgets/driveway-gate.js`

Ogni pressione invia lo stesso impulso. L’immagine è statica. Non serve un sensore di posizione. Usa solo interruttori con spegnimento automatico.

`button.*` · `input_button.*` · `script.*` · `switch.*`

```yaml
type: custom:driveway-gate
grayscale: true
title: Cancello
entity: button.gate_step
```

**Jura Z10** · [Jura Connect](https://github.com/makefu/jura-connect-hass) · `/local/manywidgets/jura-z10.js`

Seleziona il sensore di stato. La scheda rileva automaticamente gli altri sensori.

```yaml
type: custom:jura-z10
entity: sensor.jura_status
```

Tocca un chicco per scegliere l’intensità. Adatta la ricetta al bicchiere con un margine del 10%. Volume stimato. Valori YAML facoltativi. Misura latte e schiuma separatamente in ml/s.

```yaml
cup_ml: 250
milk_ml_per_s: 6
foam_ml_per_s: 8
cups:
  - {name: "Espresso", ml: 80, icon: espresso}
  - {name: "Cappuccino", ml: 250, icon: mug}
  - {name: "Latte", ml: 350, icon: latte}
```

Posiziona una tazza, scegli una bevanda e conferma. La scheda rileva i pulsanti Jura Connect e usa le ricette salvate. L’animazione è indicativa. La demo simula la preparazione. `button.<slug>_brew_<drink>`

Scegli una bevanda e attiva **Personalizza bevanda** per una preparazione a partire dai valori del profilo. Latte e schiuma in secondi.

Il volume stimato dal profilo può differire dalla ricetta salvata. Le tazze sono locali per utente e browser. Condividile tramite YAML. Le statistiche usano i contatori della macchina. Jura Connect 1.7.0 non espone la modalità Cold Brew.

Aggiungi bevande alla coda, cambia l’ordine e salva i preferiti. Coda, preferiti e cronologia dei comandi accettati da Home Assistant sono salvati localmente per utente, macchina e browser. Il completamento non è verificato; i comandi annullati o falliti restano in coda. Le ricette personalizzate mantengono le impostazioni; quelle della macchina usano le impostazioni correnti.

`cups[].icon` · `espresso` / `mug` / `glass` / `latte` / `travel`

Le voci con lo stesso valore di `group` formano un settore. La legenda mostra i valori singoli tra parentesi.

Nel grafico a torta, `switch.*` e `light.*` accesi valgono la potenza fissa `power_w` in watt anche a luminosità ridotta. Da spenti valgono 0 W.

Il bollitore animato mostra la temperatura dell’acqua nell’ultima ora. Regola la temperatura e la durata del mantenimento in caldo e controlla il riscaldamento e il mantenimento in caldo. Per stimare il livello durante il riscaldamento indica potenza e capacità. In diagnostica inserisci i litri effettivi dell’ultimo ciclo misurato per calibrare in questo browser. [YAML](#smart-kettle)

`custom:entrance-door` — La porta d’ingresso richiede serratura e contatto. Il blocco automatico richiede un’automazione.

**Condividi Wi-Fi** apre una finestra con nome della rete, password, note facoltative e un codice QR generato in locale. Puoi copiare il nome, la password o tutti i dati. Chi vede la scheda può mostrare la password.

Ogni scheda del catalogo mostra un’anteprima con dati di esempio locali. Apri **Demo · Configura** per vedere la scheda completa.

Il catalogo include presa con misurazione, monitor energia, misuratore mini e grafico a torta. Ogni scheda ha una demo e una propria risorsa.

Aggiungi ManyWidgets a Home Assistant con il pulsante in alto, installa l’app e avviala. Cerca una scheda, prova la demo e inserisci le entità. Per la presa con misurazione seleziona **Installa** una volta da amministratore. Copia lo YAML e incollalo in **Aggiungi scheda → Manuale**.

La scheda mostra la potenza in W e, a scelta, l’energia totale o quella di oggi in kWh. Entrambe le letture configurate appaiono nei dettagli scorrevoli. L’icona delle informazioni apre la vista di corrente e tensione, **×** la chiude. Interruttore, nome, icona `mdi:` e grafico giornaliero sono facoltativi. Ricarica il dashboard dopo gli aggiornamenti. Per le risorse YAML, aggiungi il modulo `/local/manywidgets/dashboard.js` una sola volta.

**Utilizzo del server** mostra l’utilizzo del disco negli ultimi sette giorni. Imposta `disk_history` su `day`, `week` o `month`. Attiva singolarmente i grafici di temperatura in `charts` con `cpu_temperature`, `disk_temperature` e `pi_temperature`. Per CPU e RAM, `load_history` mostra tutti i valori (`raw`) o i massimi ogni 5 o 15 minuti (`max_5m`, `max_15m`). Usa `name` per dare un nome alla scheda e `temperature_view: chart` per riunire le temperature in un grafico con `1h` o `1d`. Sono disponibili anche `max_30m`, `max_1h` e `max_1d`.

## Português

**[Thermomix TM7](screenshots/thermomix-tm7.png)** · `/local/manywidgets/thermomix-tm7.js`

Progresso animado, temperatura e mensagens. Selecione o sensor de cozedura. O rastreador de rede e a atualização são opcionais.

```yaml
type: custom:thermomix-tm7
entity: sensor.kuchnia_thermomix_tm7_cooking_state
update: update.thermomix
```

**Tesla Model Y Performance 3D** · `/local/manywidgets/tesla-model-y.js`

Em `entities`, associe um sensor percentual a `battery_level` e uma entidade number a `charge_limit`. Toque em 80%, 85%, 90%, 95% ou 100% ou solte o cursor para definir o limite.

Quilometragem (km) · `entities.odometer` → `sensor.my_car_odometer`

Carregador externo / Carregador interno (W, kW) · `entities.external_charger_power` / `entities.charger_power`

Energia estimada do carregador e adicionada segundo o carro (1 / 6 / 24 h) · `entities.external_charger_power` (W, kW) / `entities.charge_energy_added` (Wh, kWh)

Variação da bateria e consumo na preparação ou aquecimento da bateria, incluindo a carga · `entities.energy_remaining`, `entities.preconditioning_enabled`, `entities.battery_heater`

Sensores de temperatura opcionais para 1, 6 ou 24 horas de histórico do Home Assistant · `outside_temperature`, `inside_temperature`, `battery_min`, `battery_max`.

Arraste para rodar. A Tessie indica portas e carregamento. A velocidade controla as rodas. A vista 3D requer WebGL 2.

**Portão** · `/local/manywidgets/driveway-gate.js`

Cada toque envia o mesmo impulso. A imagem é estática. Não é necessário um sensor de posição. Use apenas interruptores com desligamento automático.

`button.*` · `input_button.*` · `script.*` · `switch.*`

```yaml
type: custom:driveway-gate
grayscale: true
title: Portão
entity: button.gate_step
```

**Jura Z10** · [Jura Connect](https://github.com/makefu/jura-connect-hass) · `/local/manywidgets/jura-z10.js`

Selecione o sensor de estado. O cartão deteta automaticamente os restantes sensores.

```yaml
type: custom:jura-z10
entity: sensor.jura_status
```

Toque num grão para escolher a intensidade. Ajuste a receita ao copo com 10% de margem. Volume estimado. Valores YAML opcionais. Meça o leite e a espuma separadamente em ml/s.

```yaml
cup_ml: 250
milk_ml_per_s: 6
foam_ml_per_s: 8
cups:
  - {name: "Espresso", ml: 80, icon: espresso}
  - {name: "Cappuccino", ml: 250, icon: mug}
  - {name: "Latte", ml: 350, icon: latte}
```

Coloque uma chávena, escolha uma bebida e confirme. O cartão deteta botões Jura Connect e usa receitas guardadas. A animação é ilustrativa. A demonstração simula a preparação. `button.<slug>_brew_<drink>`

Escolha uma bebida e ative **Personalizar bebida** para uma preparação com os valores iniciais do perfil. Leite e espuma em segundos.

O volume estimado do perfil pode diferir da receita guardada. As chávenas são locais por utilizador e navegador. Partilhe-as via YAML. As estatísticas usam os contadores da máquina. Jura Connect 1.7.0 não disponibiliza o modo Cold Brew.

Adicione bebidas à fila, altere a ordem e guarde favoritos. A fila, os favoritos e o histórico de comandos aceites pelo Home Assistant são guardados localmente por utilizador, máquina e navegador. A conclusão não é verificada; comandos cancelados ou falhados permanecem na fila. As receitas personalizadas mantêm as definições; as da máquina usam as definições atuais.

`cups[].icon` · `espresso` / `mug` / `glass` / `latte` / `travel`

As entradas com o mesmo valor de `group` formam um setor. A legenda mostra os valores individuais entre parênteses.

No gráfico circular, `switch.*` e `light.*` ligados usam a potência fixa `power_w` em watts mesmo com brilho reduzido. Desligados contam como 0 W.

A chaleira animada mostra a temperatura da água na última hora. Ajuste a temperatura e o tempo de conservação do calor e controle o aquecimento e a manutenção da temperatura. Para estimar o nível durante o aquecimento, indique a potência e a capacidade. No diagnóstico, introduza os litros reais do último ciclo medido para calibrar neste navegador. [YAML](#smart-kettle)

`custom:entrance-door` — A porta de entrada requer fechadura e contacto. O bloqueio automático requer uma automatização.

**Partilhar Wi-Fi** abre uma janela com o nome da rede, a palavra-passe, notas opcionais e um código QR gerado localmente. Copie o nome, a palavra-passe ou todos os dados. Quem vê o cartão pode revelar a palavra-passe.

Cada cartão do catálogo inclui uma pré-visualização com dados de exemplo locais. Abra **Demo · Configurar** para ver o cartão completo.

O catálogo inclui tomada com medição, monitor de energia, medidor mini e gráfico circular. Cada cartão tem uma demo e o seu próprio recurso.

Use o botão acima para adicionar ManyWidgets ao Home Assistant, instale a aplicação e inicie-a. Pesquise um cartão, experimente a demo e introduza as entidades. Para a tomada com medição, escolha **Instalar** uma vez com uma conta de administrador. Copie o YAML e cole em **Adicionar cartão → Manual**.

O cartão mostra potência em W e permite escolher a energia total ou a do dia em kWh. Ambas as leituras configuradas aparecem nos detalhes roláveis. O ícone de informação abre a vista de corrente e tensão e **×** fecha-a. O interruptor, o nome, o ícone `mdi:` e o gráfico diário são opcionais. Recarregue o painel após atualizar a aplicação. Para recursos YAML, adicione o módulo `/local/manywidgets/dashboard.js` uma única vez.

**Utilização do servidor** mostra a utilização do disco nos últimos sete dias. Defina `disk_history` como `day`, `week` ou `month`. Ative os gráficos de temperatura individualmente em `charts` com `cpu_temperature`, `disk_temperature` e `pi_temperature`. Para CPU e RAM, `load_history` mostra todas as leituras (`raw`) ou os máximos de cada 5 ou 15 minutos (`max_5m`, `max_15m`). Use `name` para nomear o cartão e `temperature_view: chart` para combinar as temperaturas num gráfico com `1h` ou `1d`. Também pode escolher `max_30m`, `max_1h` ou `max_1d`.

## Energy Mini power history

Set `optimized: true` to simplify the power chart in the green panel. It removes small fluctuations while keeping significant changes, history gaps and the original minimum and maximum. The default chart uses all recorded points.

- **PL** · Ustaw `optimized: true`, aby uprościć wykres mocy, zachowując większe skoki, przerwy w danych oraz min i max.
- **DE** · Mit `optimized: true` lässt sich der Leistungsverlauf vereinfachen. Spitzen, Lücken sowie Minimum und Maximum bleiben sichtbar.
- **ES** · Usa `optimized: true` para simplificar el gráfico de potencia y conservar picos, huecos, mínimo y máximo.
- **FR** · Utilisez `optimized: true` pour simplifier le graphique de puissance tout en conservant les pics, les lacunes et les extrêmes.
- **IT** · Usa `optimized: true` per semplificare il grafico della potenza mantenendo picchi, lacune, minimo e massimo.
- **PT** · Use `optimized: true` para simplificar o gráfico de potência e preservar picos, lacunas, mínimo e máximo.

## Device Stability

Add the card from the catalog or register `/local/manywidgets/device-stability.js` as a JavaScript module in the dashboard. Use an `input_boolean` or `binary_sensor` that is `on` when the device is online and `off` when it is offline. The selector switches between rolling windows of 24 hours, 7 days and 30 days. Set `default_range` to `24h`, `7d` or `30d`. The default is `24h`.

```yaml
type: custom:device-stability
name: Router Salon
entity: binary_sensor.salon_deco_deco_online
default_range: 7d
show_legend: false
```

Uptime is the online share of the time with a known state and is shown with up to two decimal places. Set `show_legend: false` to hide the chart legend. Missing history and unavailable readings appear separately. An interruption is a recorded transition from online to offline. Downtime and longest outage include only the portions visible within the selected window.

- **PL** · Podaj jedną encję logiczną. `on` oznacza online, a `off` offline. Zakresy 24 godziny, 7 dni i 30 dni można zmieniać na karcie. Opcja `default_range` ustala pierwszy widok. Ustaw `show_legend: false`, aby ukryć legendę.
- **DE** · Gib eine boolesche Entität an. `on` bedeutet online und `off` offline. Wähle 24 Stunden, 7 oder 30 Tage. `default_range` legt die Startansicht fest.
- **ES** · Indica una entidad booleana. `on` significa en línea y `off` sin conexión. Elige 24 horas, 7 o 30 días. `default_range` define la vista inicial.
- **FR** · Indiquez une entité booléenne. `on` signifie en ligne et `off` hors ligne. Choisissez 24 heures, 7 ou 30 jours. `default_range` définit la vue initiale.
- **IT** · Indica un’entità booleana. `on` significa online e `off` offline. Scegli 24 ore, 7 o 30 giorni. `default_range` imposta la vista iniziale.
- **PT** · Indique uma entidade booleana. `on` significa online e `off` offline. Selecione 24 horas, 7 ou 30 dias. `default_range` define a vista inicial.

## Presence House

Install **Presence House** from the catalog or register `/local/manywidgets/presence-house.js` as a JavaScript module. The card uses the live entity states available to the signed-in Home Assistant user. The generated YAML supports common floors, outdoor areas and an optional front gate. Add mezzanines, additional floors or multiple sensors directly in YAML.

```yaml
type: custom:presence-house
title: Obecność w domu
zones:
  - name: Parter
    floor: 0
    entities:
      - binary_sensor.salon_presence
      - binary_sensor.kuchnia_presence
  - name: Półpiętro
    floor: "0-1"
    entity: binary_sensor.schody_presence
  - name: Przód
    type: outdoor
    position: front
    entity: binary_sensor.podjazd_presence
    gate_entity: binary_sensor.brama_zamknieta
```

Use `floor: basement`, a floor number from `0` to `4`, or a mezzanine between adjacent floors such as `"0-1"`. Outdoor positions are `front`, `back` and `garden`. Any matching sensor marks the zone occupied. The default `active_state` is `on`; set `active_state: home` for a person entity. For a front gate, `on` means closed by default. Use `gate_inverted: true` to reverse it.

- **PL** · Karta pokazuje obecność na piętrach, półpiętrach i na zewnątrz. Strefa może mieć kilka czujników, a strefa przed domem może pokazywać bramę.
- **DE** · Die Karte zeigt Anwesenheit auf Etagen, Zwischenebenen und im Außenbereich. Pro Zone sind mehrere Sensoren möglich. Vor dem Haus kann auch das Tor angezeigt werden.
- **ES** · La tarjeta muestra presencia en plantas, entreplantas y zonas exteriores. Cada zona admite varios sensores. La zona delantera puede mostrar el portón.
- **FR** · La carte affiche la présence aux étages, aux demi-niveaux et à l’extérieur. Chaque zone accepte plusieurs capteurs. La zone avant peut afficher le portail.
- **IT** · La scheda mostra la presenza ai piani, ai mezzanini e all’esterno. Ogni zona può usare più sensori. La zona frontale può mostrare il cancello.
- **PT** · O cartão mostra presença nos pisos, meios-pisos e áreas exteriores. Cada zona pode usar vários sensores. A zona frontal pode mostrar o portão.


## Wi-Fi Share configuration

Install the card from the catalog or register `/local/manywidgets/wifi-share.js` as a JavaScript module.

```yaml
type: custom:wifi-share
ssid: "Guest Wi-Fi"
password: "example-guest-2026"
notes: "Guest network on the ground floor."
show_qr: true
```

Set `name` for a custom card title, omit `password` for an open network, or use `show_qr: false` to hide the QR code. The card stores the credentials in its dashboard configuration.

## Smart Kettle

![Light](screenshots/kettle.png) ![Dark](screenshots/kettle-dark.png)

```yaml
type: custom:smart-kettle
estimate_water: false
capacity_l: 1.7
power_w: 2200
debug: false
entities:
  temperature: sensor.czajnik_current_temperature
  target: number.czajnik_temperatura
  duration: number.czajnik_heat_preservation_time
  keepWarm: switch.czajnik_heat_preservation
  start: switch.czajnik_start
  status: sensor.czajnik_status
```


### Model Y · 3D credits

[“Tesla Model Y 2021” by 763468712](https://sketchfab.com/3d-models/tesla-model-y-2021-c0a86cac582d4b33aba0fb1b1912d970), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), obtained via Objaverse. The adapted body in `model-y.bin` was simplified, recolored and split into moving parts. Custom wheels and spoiler approximate the 2022 Performance trim.
