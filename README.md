# ManyWidgets

A Home Assistant app for finding, previewing, configuring, and copying dashboard cards. The catalog currently includes one compact power socket card with an interactive sample-data demo.

[![Add ManyWidgets to Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbuuuudzik%2FHA-Many-Widgets)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/buuuudzik)

[English](#english) · [Polski](#polski) · [Deutsch](#deutsch) · [Español](#español) · [Français](#français) · [Italiano](#italiano) · [Português](#português)

## English

1. Use the installation button above, then install and start **ManyWidgets** in the Home Assistant app store.
2. Open **ManyWidgets** in Home Assistant. Search or filter the catalog, open a demo, and enter your entity IDs.
3. For **Power socket**, select **Install** from an administrator account to register its dashboard resource.
4. In the dashboard editor, select **Add card → Manual**, paste the YAML, and save.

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

The dashboard card uses the current Home Assistant session for readings, history, and switching. The ManyWidgets app serves the catalog and copies static card assets. It does not proxy entity operations.

## Polski

Użyj przycisku instalacji powyżej, a następnie zainstaluj i uruchom **ManyWidgets** w Home Assistant. W katalogu wyszukaj kartę, sprawdź demo i wpisz encje. Przy własnej karcie pomiarowej administrator klika **Zainstaluj** raz. Potem wybierz **Kopiuj YAML** i wklej go w edytorze dashboardu przez **Dodaj kartę → Ręczna**.

Karta pomiarowa pokazuje moc w W oraz wybrany odczyt energii w kWh. Opcjonalna encja energii dzisiaj pozwala pokazać zużycie od początku dnia. W przewijanych szczegółach widać moc, oba skonfigurowane odczyty energii, prąd i napięcie. **×** zamyka panel. Encja `switch.*` jest opcjonalna. Po jej pominięciu ikona w prawym górnym rogu wskazuje licznik i nie steruje zasilaniem. Możesz nadać nazwę, podać ikonę `mdi:` i wyłączyć wykres dzisiejszej mocy. Aktualizacja dodatku podmienia pliki pod tym samym adresem. Po aktualizacji odśwież dashboard. Jeśli zasoby są zarządzane w YAML, dopisz jednorazowo moduł `/local/manywidgets/dashboard.js`.

## Deutsch

ManyWidgets über die Schaltfläche oben zum Home-Assistant-App-Store hinzufügen, installieren und starten. Im Katalog eine Karte suchen, die Demo öffnen und Entitäten eintragen. Für die Messsteckdose einmal als Administrator **Installieren** wählen. Dann das YAML kopieren und über **Karte hinzufügen → Manuell** einfügen.

Die Karte zeigt Leistung in W und wahlweise die Gesamtenergie oder den heutigen Verbrauch in kWh. Beide konfigurierten Energiewerte stehen in den scrollbaren Details. Das Info-Symbol öffnet die Ansicht für Strom und Spannung, **×** schließt sie. Schalter, Name, `mdi:`-Symbol und Tagesdiagramm sind optional. Nach App-Updates das Dashboard neu laden. Bei YAML-Ressourcen das Modul `/local/manywidgets/dashboard.js` einmal hinzufügen.

## Español

Añade ManyWidgets a Home Assistant con el botón de arriba, instala la aplicación e iníciala. Busca una tarjeta, prueba la demo e introduce las entidades. Para el enchufe con medidor selecciona **Instalar** una vez con una cuenta de administrador. Copia el YAML y pégalo en **Añadir tarjeta → Manual**.

La tarjeta muestra potencia en W y permite elegir la energía total o la del día en kWh. Ambas lecturas configuradas aparecen en los detalles desplazables. El icono de información abre la vista de corriente y tensión y **×** la cierra. El interruptor, el nombre, el icono `mdi:` y el gráfico diario son opcionales. Recarga el panel tras actualizar la aplicación. En configuración YAML, añade el módulo `/local/manywidgets/dashboard.js` una sola vez.

## Français

Ajoutez ManyWidgets à Home Assistant avec le bouton ci-dessus, installez l’application et démarrez-la. Recherchez une carte, essayez la démo et renseignez les entités. Pour la prise avec mesure, cliquez une fois sur **Installer** avec un compte administrateur. Copiez le YAML dans **Ajouter une carte → Manuel**.

La carte affiche la puissance en W et, au choix, l’énergie totale ou celle du jour en kWh. Les deux valeurs configurées figurent dans les détails défilants. L’icône d’information ouvre la vue du courant et de la tension, et **×** la ferme. L’interrupteur, le nom, l’icône `mdi:` et le graphique du jour sont facultatifs. Rechargez le tableau de bord après une mise à jour. Pour les ressources YAML, ajoutez le module `/local/manywidgets/dashboard.js` une seule fois.

## Italiano

Aggiungi ManyWidgets a Home Assistant con il pulsante in alto, installa l’app e avviala. Cerca una scheda, prova la demo e inserisci le entità. Per la presa con misurazione seleziona **Installa** una volta da amministratore. Copia lo YAML e incollalo in **Aggiungi scheda → Manuale**.

La scheda mostra la potenza in W e, a scelta, l’energia totale o quella di oggi in kWh. Entrambe le letture configurate appaiono nei dettagli scorrevoli. L’icona delle informazioni apre la vista di corrente e tensione, **×** la chiude. Interruttore, nome, icona `mdi:` e grafico giornaliero sono facoltativi. Ricarica il dashboard dopo gli aggiornamenti. Per le risorse YAML, aggiungi il modulo `/local/manywidgets/dashboard.js` una sola volta.

## Português

Use o botão acima para adicionar ManyWidgets ao Home Assistant, instale a aplicação e inicie-a. Pesquise um cartão, experimente a demo e introduza as entidades. Para a tomada com medição, escolha **Instalar** uma vez com uma conta de administrador. Copie o YAML e cole em **Adicionar cartão → Manual**.

O cartão mostra potência em W e permite escolher a energia total ou a do dia em kWh. Ambas as leituras configuradas aparecem nos detalhes roláveis. O ícone de informação abre a vista de corrente e tensão e **×** fecha-a. O interruptor, o nome, o ícone `mdi:` e o gráfico diário são opcionais. Recarregue o painel após atualizar a aplicação. Para recursos YAML, adicione o módulo `/local/manywidgets/dashboard.js` uma única vez.
