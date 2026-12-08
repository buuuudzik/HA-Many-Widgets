export const languages = {en:'English',pl:'Polski',de:'Deutsch',es:'Español',fr:'Français',it:'Italiano',pt:'Português'}
const labels = {
  addToHA:['Add to Home Assistant','Dodaj do Home Assistant','Zu Home Assistant hinzufügen','Añadir a Home Assistant','Ajouter à Home Assistant','Aggiungi a Home Assistant','Adicionar ao Home Assistant'],
  socket:['Power socket','Gniazdko z pomiarem','Messsteckdose','Enchufe con medidor','Prise avec mesure','Presa con misurazione','Tomada com medição'],
  icon:['Home Assistant icon','Ikona Home Assistant','Home-Assistant-Symbol','Icono de Home Assistant','Icône Home Assistant','Icona Home Assistant','Ícone Home Assistant'],
  optional:['Optional','Opcjonalne','Optional','Opcional','Facultatif','Facoltativo','Opcional'],
  cardName:['Card name','Nazwa karty','Kartenname','Nombre','Nom de la carte','Nome della scheda','Nome do cartão'],
  socketSwitch:['Switch','Przełącznik','Schalter','Interruptor','Interrupteur','Interruttore','Interruptor'],
  powerSensor:['Power','Moc','Leistung','Potencia','Puissance','Potenza','Potência'],
  energyDisplay:['Energy shown on card','Energia wyświetlana na karcie','Energieanzeige auf der Karte','Energía mostrada en la tarjeta','Énergie affichée sur la carte','Energia mostrata sulla scheda','Energia apresentada no cartão'],
  energyTotal:['Total energy','Energia całkowita','Gesamtenergie','Energía total','Énergie totale','Energia totale','Energia total'],
  energyToday:['Energy today','Energia dzisiaj','Energie heute','Energía de hoy','Énergie du jour','Energia di oggi','Energia de hoje'],
  energySensor:['Energy','Energia','Energie','Energía','Énergie','Energia','Energia'],
  currentSensor:['Current','Prąd','Strom','Corriente','Courant','Corrente','Corrente'],
  voltageSensor:['Voltage','Napięcie','Spannung','Tensión','Tension','Tensione','Tensão'],
  showChart:['Show today’s power chart','Pokaż wykres mocy z dzisiaj','Heutigen Leistungsverlauf anzeigen','Mostrar potencia de hoy','Afficher la puissance du jour','Mostra la potenza di oggi','Mostrar a potência de hoje'],
  resource:['Resource URL','Adres zasobu','Ressourcen-URL','URL del recurso','URL de la ressource','URL della risorsa','URL do recurso'],
  copyResource:['Copy resource URL','Kopiuj adres zasobu','Ressourcen-URL kopieren','Copiar URL del recurso','Copier l’URL de la ressource','Copia URL della risorsa','Copiar URL do recurso'],
  copiedResource:['Resource URL copied','Skopiowano adres zasobu','Ressourcen-URL kopiert','URL del recurso copiada','URL de la ressource copiée','URL della risorsa copiato','URL do recurso copiado'],
  manualResource:['Copy the selected URL.','Skopiuj zaznaczony adres.','Die markierte URL kopieren.','Copia la URL seleccionada.','Copiez l’URL sélectionnée.','Copia l’URL selezionato.','Copie o URL selecionado.'],
  installWidget:['Install','Zainstaluj','Installieren','Instalar','Installer','Installa','Instalar'],
  uninstall:['Uninstall','Odinstaluj','Deinstallieren','Desinstalar','Désinstaller','Disinstalla','Desinstalar'],
  uninstallPrompt:['Remove the dashboard resource? Existing cards will stop loading until you reinstall it.','Usunąć zasób dashboardu? Dodane karty przestaną działać do czasu ponownej instalacji.','Dashboard-Ressource entfernen? Vorhandene Karten funktionieren erst nach einer Neuinstallation wieder.','¿Quitar el recurso? Las tarjetas dejarán de funcionar hasta reinstalarlo.','Supprimer la ressource ? Les cartes ne fonctionneront plus avant sa réinstallation.','Rimuovere la risorsa? Le schede smetteranno di funzionare fino alla reinstallazione.','Remover o recurso? Os cartões deixam de funcionar até reinstalar.'],
  resourceReady:['Dashboard resource installed. Reload the dashboard if it is already open.','Zasób dashboardu jest zainstalowany. Odśwież dashboard, jeśli jest już otwarty.','Dashboard-Ressource installiert. Ein bereits geöffnetes Dashboard neu laden.','Recurso instalado. Recarga el panel si está abierto.','Ressource installée. Rechargez le tableau de bord s’il est ouvert.','Risorsa installata. Ricarica il dashboard se è già aperto.','Recurso instalado. Recarregue o painel se estiver aberto.'],
  resourceHelp:['For custom cards, add this JavaScript module once in Dashboard resources. Restart Home Assistant if this is your first www directory.','Dla kart własnych dodaj ten moduł JavaScript raz w zasobach dashboardów. Jeśli jest to pierwszy katalog www, uruchom ponownie Home Assistant.','Für eigene Karten dieses JavaScript-Modul einmal in den Dashboard-Ressourcen hinzufügen. Beim ersten www-Ordner Home Assistant neu starten.','Añade el módulo JavaScript una vez en los recursos del panel. Si es tu primera carpeta www, reinicia Home Assistant.','Ajoutez ce module JavaScript une fois dans les ressources du tableau de bord. Redémarrez Home Assistant si www est nouveau.','Aggiungi il modulo JavaScript una volta nelle risorse del dashboard. Se www è una nuova cartella, riavvia Home Assistant.','Adicione o módulo JavaScript uma vez nos recursos do painel. Se www for uma pasta nova, reinicie o Home Assistant.'],
  catalog:['Catalog','Katalog','Katalog','Catálogo','Catalogue','Catalogo','Catálogo'],
  guide:['Documentation','Dokumentacja','Dokumentation','Documentación','Documentation','Documentazione','Documentação'],
  settings:['Settings','Ustawienia','Einstellungen','Ajustes','Paramètres','Impostazioni','Definições'],
  language:['Language','Język','Sprache','Idioma','Langue','Lingua','Idioma'],
  automatic:['Home Assistant language','Język Home Assistant','Sprache von Home Assistant','Idioma de Home Assistant','Langue de Home Assistant','Lingua di Home Assistant','Idioma do Home Assistant'],
  heading:['Dashboard cards','Karty do dashboardów','Dashboard-Karten','Tarjetas para paneles','Cartes de tableau de bord','Schede per dashboard','Cartões para painéis'],
  intro:['Find a card, try it with sample data, and copy its YAML into Home Assistant.','Znajdź kartę, sprawdź demo i skopiuj jej YAML do Home Assistant.','Karte finden, mit Beispieldaten ausprobieren und ihr YAML in Home Assistant kopieren.','Busca una tarjeta, pruébala con datos de ejemplo y copia su YAML en Home Assistant.','Trouvez une carte, essayez-la avec des exemples et copiez son YAML dans Home Assistant.','Trova una scheda, provala con dati di esempio e copia il suo YAML in Home Assistant.','Encontre um cartão, experimente-o com dados de exemplo e copie o YAML para o Home Assistant.'],
  search:['Search cards, types or entities','Szukaj kart, typów lub encji','Karten, Typen oder Entitäten suchen','Buscar tarjetas, tipos o entidades','Rechercher des cartes, types ou entités','Cerca schede, tipi o entità','Pesquisar cartões, tipos ou entidades'],
  demo:['Demo','Demo','Demo','Demo','Démo','Demo','Demo'],
  configure:['Configure','Konfiguruj','Konfigurieren','Configurar','Configurer','Configura','Configurar'],
  copy:['Copy YAML','Kopiuj YAML','YAML kopieren','Copiar YAML','Copier le YAML','Copia YAML','Copiar YAML'],
  close:['Close','Zamknij','Schließen','Cerrar','Fermer','Chiudi','Fechar'],
  copied:['YAML copied','Skopiowano YAML','YAML kopiert','YAML copiado','YAML copié','YAML copiato','YAML copiado'],
  manualCopy:['Select and copy the YAML below.','Zaznacz i skopiuj YAML poniżej.','YAML unten markieren und kopieren.','Selecciona y copia el YAML de abajo.','Sélectionnez et copiez le YAML ci-dessous.','Seleziona e copia il YAML qui sotto.','Selecione e copie o YAML abaixo.'],
  empty:['No matching cards','Brak pasujących kart','Keine passenden Karten','No hay tarjetas coincidentes','Aucune carte correspondante','Nessuna scheda corrispondente','Nenhum cartão correspondente'],
  invalidEntity:['Enter an entity ID with the domain shown in the example.','Wpisz identyfikator encji z domeną widoczną w przykładzie.','Eine Entitäts-ID mit der Domäne aus dem Beispiel eingeben.','Introduce un ID con el dominio del ejemplo.','Saisissez un ID avec le domaine de l’exemple.','Inserisci un ID con il dominio dell’esempio.','Introduza um ID com o domínio do exemplo.'],
  sample:['Sample data','Dane przykładowe','Beispieldaten','Datos de ejemplo','Données d’exemple','Dati di esempio','Dados de exemplo'],
  onShort:['On','Wł.','An','Sí','On','On','Lig.'],
  offShort:['Off','Wył.','Aus','No','Off','Off','Desl.'],
  on:['On','Włączone','An','Encendido','Activé','Acceso','Ligado'],
  off:['Off','Wyłączone','Aus','Apagado','Désactivé','Spento','Desligado'],
  install:['Add a card to Home Assistant','Dodawanie karty do Home Assistant','Karte zu Home Assistant hinzufügen','Añadir una tarjeta a Home Assistant','Ajouter une carte à Home Assistant','Aggiungi una scheda a Home Assistant','Adicionar um cartão ao Home Assistant'],
  step1:['Open a card in the catalog and enter the entity IDs from your Home Assistant.','Otwórz kartę w katalogu i wpisz identyfikatory encji ze swojego Home Assistant.','Karte im Katalog öffnen und die Entitäts-IDs aus Home Assistant eingeben.','Abre una tarjeta del catálogo e introduce tus ID de entidad.','Ouvrez une carte du catalogue et saisissez vos ID d’entité.','Apri una scheda del catalogo e inserisci i tuoi ID entità.','Abra um cartão do catálogo e introduza os seus IDs de entidade.'],
  step2:['Copy YAML. In your dashboard editor choose Add card, then Manual. Paste the YAML and save.','Skopiuj YAML. W edytorze dashboardu wybierz Dodaj kartę, potem Ręczna. Wklej YAML i zapisz.','YAML kopieren. Im Dashboard-Editor Karte hinzufügen und Manuell wählen. YAML einfügen und speichern.','Copia el YAML. En el editor del panel, elige Añadir tarjeta y luego Manual. Pega y guarda el YAML.','Copiez le YAML. Dans l’éditeur, choisissez Ajouter une carte puis Manuel. Collez le YAML et enregistrez.','Copia il YAML. Nell’editor del dashboard scegli Aggiungi scheda, poi Manuale. Incolla e salva.','Copie o YAML. No editor do painel, escolha Adicionar cartão e depois Manual. Cole e guarde.'],
  permissions:['Examples use sample values. On your dashboard, Home Assistant handles the real entity data and actions.','Demo używa przykładowych wartości. Dane encji i akcje na dashboardzie obsługuje Home Assistant.','Demos nutzen Beispieldaten. Auf dem Dashboard verarbeitet Home Assistant die echten Daten und Aktionen.','Las demos usan datos de ejemplo. En el panel, Home Assistant gestiona los datos y las acciones reales.','Les démos utilisent des exemples. Sur le tableau de bord, Home Assistant gère les données et actions réelles.','Le demo usano dati di esempio. Nel dashboard, Home Assistant gestisce dati e azioni reali.','As demos usam dados de exemplo. No painel, o Home Assistant gere os dados e ações reais.'],
}

export function resolveLanguage(value) {
  const code = value?.toLowerCase().split(/[-_]/)[0]
  return Object.hasOwn(languages,code) ? code : 'en'
}
export function translate(key, language) {
  return labels[key]?.[Object.keys(languages).indexOf(language)] ?? labels[key]?.[0] ?? key
}
