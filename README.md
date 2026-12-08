# ManyWidgets

A Home Assistant app for finding, previewing, configuring, and copying dashboard cards. The catalog includes a compact power socket card and 12 native card templates. Demos use sample data.

[![Add ManyWidgets to Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbuuuudzik%2FHA-Many-Widgets)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/buuuudzik)

[English](#english) · [Polski](#polski) · [Deutsch](#deutsch) · [Español](#español) · [Français](#français) · [Italiano](#italiano) · [Português](#português)

## English

1. Use the installation button above, then install and start **ManyWidgets** in the Home Assistant app store.
2. Open **ManyWidgets** in Home Assistant. Search or filter the catalog, open a demo, and enter your entity IDs.
3. For **Power socket**, select **Install** from an administrator account to register its dashboard resource. For native templates, go straight to **Copy YAML**.
4. In the dashboard editor, select **Add card → Manual**, paste the YAML, and save.

Power socket shows live power in W and the energy total in kWh. **?** opens a current/voltage overlay with **×** to close. Supply a switch to enable the lower-left On/Off button. Omit it for an energy-only card. You can set a title, an icon such as `mdi:meter-electric-outline`, and whether to show the power chart since midnight in the Home Assistant timezone. The chart uses Recorder history for the power sensor.

| YAML field | Purpose |
| --- | --- |
| `type: custom:manywidgets-socket` | Selects the card |
| `power_entity`, `energy_entity` | Required power and energy sensors |
| `entity` | Optional `switch.*` for On/Off |
| `current_entity`, `voltage_entity` | Optional sensors for the measurement overlay |
| `name`, `icon` | Optional name and Home Assistant icon |
| `show_chart: false` | Hides the daily power chart |

If resources are managed in YAML or the install button is unavailable, register `/local/manywidgets/dashboard.js` once as a JavaScript module in dashboard resources. If this is the first time Home Assistant has a `www` directory, restart Home Assistant. ManyWidgets installs new card files when the app starts after an update. Reload the dashboard to load them under the same resource URL. **Uninstall** unregisters the custom card resource. Existing cards stay in dashboard configuration and load again if you reinstall the resource.

The dashboard card uses the current Home Assistant session for readings, history, and switching. The ManyWidgets app serves the catalog and copies static card assets. It does not proxy entity operations.

## Polski

Użyj przycisku instalacji powyżej, a następnie zainstaluj i uruchom **ManyWidgets** w Home Assistant. W katalogu wyszukaj kartę, sprawdź demo i wpisz encje. Przy własnej karcie pomiarowej administrator klika **Zainstaluj** raz. Potem wybierz **Kopiuj YAML** i wklej go w edytorze dashboardu przez **Dodaj kartę → Ręczna**. Szablony natywne można wkleić od razu.

Karta pomiarowa pokazuje moc w W i energię w kWh. **?** otwiera okno z prądem i napięciem, a **×** je zamyka. Encja `switch.*` jest opcjonalna. Po jej pominięciu karta działa jako licznik bez przycisku Wł/Wył. Możesz nadać nazwę, podać ikonę `mdi:` i wyłączyć wykres dzisiejszej mocy. Aktualizacja dodatku podmienia pliki pod tym samym adresem. Po aktualizacji odśwież dashboard. Jeśli zasoby są zarządzane w YAML, dopisz jednorazowo moduł `/local/manywidgets/dashboard.js`.

## Deutsch

ManyWidgets über die Schaltfläche oben zum Home-Assistant-App-Store hinzufügen, installieren und starten. Im Katalog eine Karte suchen, die Demo öffnen und Entitäten eintragen. Für die Messsteckdose einmal als Administrator **Installieren** wählen. Dann das YAML kopieren und über **Karte hinzufügen → Manuell** einfügen. Native Karten können direkt eingefügt werden.

Die Karte zeigt Leistung in W und Energie in kWh. **?** öffnet die Ansicht für Strom und Spannung, **×** schließt sie. Schalter, Name, `mdi:`-Symbol und Tagesdiagramm sind optional. Nach App-Updates das Dashboard neu laden. Bei YAML-Ressourcen das Modul `/local/manywidgets/dashboard.js` einmal hinzufügen.

## Español

Añade ManyWidgets a Home Assistant con el botón de arriba, instala la aplicación e iníciala. Busca una tarjeta, prueba la demo e introduce las entidades. Para el enchufe con medidor selecciona **Instalar** una vez con una cuenta de administrador. Copia el YAML y pégalo en **Añadir tarjeta → Manual**. Las tarjetas nativas se pueden pegar directamente.

La tarjeta muestra potencia en W y energía en kWh. **?** abre la vista de corriente y tensión y **×** la cierra. El interruptor, el nombre, el icono `mdi:` y el gráfico diario son opcionales. Recarga el panel tras actualizar la aplicación. En configuración YAML, añade el módulo `/local/manywidgets/dashboard.js` una sola vez.

## Français

Ajoutez ManyWidgets à Home Assistant avec le bouton ci-dessus, installez l’application et démarrez-la. Recherchez une carte, essayez la démo et renseignez les entités. Pour la prise avec mesure, cliquez une fois sur **Installer** avec un compte administrateur. Copiez le YAML dans **Ajouter une carte → Manuel**. Les cartes natives peuvent être collées directement.

La carte affiche la puissance en W et l’énergie en kWh. **?** ouvre la vue du courant et de la tension, et **×** la ferme. L’interrupteur, le nom, l’icône `mdi:` et le graphique du jour sont facultatifs. Rechargez le tableau de bord après une mise à jour. Pour les ressources YAML, ajoutez le module `/local/manywidgets/dashboard.js` une seule fois.

## Italiano

Aggiungi ManyWidgets a Home Assistant con il pulsante in alto, installa l’app e avviala. Cerca una scheda, prova la demo e inserisci le entità. Per la presa con misurazione seleziona **Installa** una volta da amministratore. Copia lo YAML e incollalo in **Aggiungi scheda → Manuale**. Le schede native si possono incollare direttamente.

La scheda mostra la potenza in W e l’energia in kWh. **?** apre la vista di corrente e tensione, **×** la chiude. Interruttore, nome, icona `mdi:` e grafico giornaliero sono facoltativi. Ricarica il dashboard dopo gli aggiornamenti. Per le risorse YAML, aggiungi il modulo `/local/manywidgets/dashboard.js` una sola volta.

## Português

Use o botão acima para adicionar ManyWidgets ao Home Assistant, instale a aplicação e inicie-a. Pesquise um cartão, experimente a demo e introduza as entidades. Para a tomada com medição, escolha **Instalar** uma vez com uma conta de administrador. Copie o YAML e cole em **Adicionar cartão → Manual**. Os cartões nativos podem ser colados diretamente.

O cartão mostra potência em W e energia em kWh. **?** abre a vista de corrente e tensão e **×** fecha-a. O interruptor, o nome, o ícone `mdi:` e o gráfico diário são opcionais. Recarregue o painel após atualizar a aplicação. Para recursos YAML, adicione o módulo `/local/manywidgets/dashboard.js` uma única vez.
