import type { Entries } from '../i18n.ts';

// Common screens: project list (src/App.tsx), new project
// (src/NewProject.tsx), preview (src/PreviewModal.tsx), captures
// (src/Captures.tsx, src/RegionPicker.tsx, src/Composition.tsx), shared
// controls (src/ui.tsx) and client messages (src/store.ts, src/api.ts).
export default {
  // Project list
  'Store screenshots: one layout, every language.': ['Screenshot per gli store: un layout, tutte le lingue.', 'Capturas de pantalla para las tiendas: un diseño, todos los idiomas.'],
  'Projects': ['Progetti', 'Proyectos'],
  'No projects yet. Create one to get started.': ['Nessun progetto ancora. Creane uno qui accanto.', 'Aún no hay proyectos. Crea uno para empezar.'],
  '{n} image': ['{n} immagine', '{n} imagen'],
  '{n} images': ['{n} immagini', '{n} imágenes'],
  'Edited {date}': ['Modificato {date}', 'Modificado {date}'],
  'Move to project trash': ['Sposta nel cestino dei progetti', 'Mover a la papelera de proyectos'],
  'Move "{name}" to the project trash? The folder can still be recovered from projects/.cestino.': [
    'Spostare "{name}" nel cestino dei progetti? La cartella resta recuperabile in projects/.cestino.',
    '¿Mover "{name}" a la papelera de proyectos? La carpeta se puede recuperar en projects/.cestino.',
  ],
  'New project': ['Nuovo progetto', 'Nuevo proyecto'],
  'Start from a ready-made template or a blank project.': ['Parti da un modello pronto oppure da un progetto vuoto.', 'Empieza con una plantilla lista o con un proyecto vacío.'],
  'Back to projects': ['Torna ai progetti', 'Volver a los proyectos'],
  'Your projects': ['I tuoi progetti', 'Tus proyectos'],
  'Search projects': ['Cerca nei progetti', 'Buscar proyectos'],
  'Sort by': ['Ordina per', 'Ordenar por'],
  'Recent': ['Recenti', 'Recientes'],
  'From a template or blank': ['Da un modello o vuoto', 'Desde una plantilla o vacío'],
  'No projects match “{q}”.': ['Nessun progetto con «{q}».', 'Ningún proyecto coincide con «{q}».'],

  // New project
  'Saved from one of your projects · {format}': ['Salvato da un tuo progetto · {format}', 'Guardada desde uno de tus proyectos · {format}'],
  'Delete this template': ['Elimina questo modello', 'Eliminar esta plantilla'],
  'Step {step} of 2': ['Passo {step} di 2', 'Paso {step} de 2'],
  'Where do you want to start?': ['Da dove vuoi partire?', '¿Desde dónde quieres empezar?'],
  'Project details': ['Dettagli del progetto', 'Detalles del proyecto'],
  'Close (Esc)': ['Chiudi (Esc)', 'Cerrar (Esc)'],
  'Your templates': ['I tuoi modelli', 'Tus plantillas'],
  'Delete the template "{name}"? Projects already created from it won’t change.': [
    'Eliminare il modello "{name}"? I progetti già creati da questo modello non cambiano.',
    '¿Eliminar la plantilla "{name}"? Los proyectos ya creados con ella no cambian.',
  ],
  'Ready-made templates': ['Modelli pronti', 'Plantillas listas'],
  'Templates use placeholder screens: your captures replace them. Everything stays editable. To save your own: in the editor, with nothing selected, “Save as template”.': [
    'I modelli usano schermate finte: le tue catture le sostituiscono. Tutto resta modificabile. Per salvarne uno tuo: nell’editor, senza nulla selezionato, «Salva come modello».',
    'Las plantillas usan pantallas de ejemplo: tus capturas las reemplazan. Todo sigue siendo editable. Para guardar una propia: en el editor, sin nada seleccionado, «Guardar como plantilla».',
  ],
  'Continue with “{name}”': ['Continua con “{name}”', 'Continuar con «{name}»'],
  'Name': ['Nome', 'Nombre'],
  'App name': ['Nome dell’app', 'Nombre de la app'],
  'Format': ['Formato', 'Formato'],
  'The format comes from the template: positions are saved in pixels.': ['Il formato è quello del modello: le posizioni sono salvate in pixel.', 'El formato es el de la plantilla: las posiciones se guardan en píxeles.'],
  'Source language': ['Lingua sorgente', 'Idioma de origen'],
  'Other languages': ['Altre lingue', 'Otros idiomas'],
  '⌘-click to choose more than one. You can add more later.': ['⌘-clic per sceglierne più d’una. Se ne possono aggiungere altre dopo.', '⌘-clic para elegir más de uno. Puedes agregar más después.'],
  'Template: {name}': ['Modello: {name}', 'Plantilla: {name}'],
  'Creating…': ['Creo…', 'Creando…'],
  'Create project': ['Crea progetto', 'Crear proyecto'],

  // Preview
  'Product page': ['Pagina prodotto', 'Página del producto'],
  'Search results': ['Risultati di ricerca', 'Resultados de búsqueda'],
  'Single image': ['Singola immagine', 'Imagen individual'],
  'Gap the store shows between images. It varies between views: try a few.': [
    'Spazio che lo store mostra fra le immagini. Varia fra le viste: provane diversi.',
    'Espacio que la tienda muestra entre las imágenes. Varía según la vista: prueba varios.',
  ],
  'Gap': ['Spazio', 'Espacio'],
  'Light': ['Chiaro', 'Claro'],
  'Dark': ['Scuro', 'Oscuro'],
  'App subtitle': ['Sottotitolo dell’app', 'Subtítulo de la app'],
  'Get': ['Ottieni', 'Obtener'],
  'Gap at 0 = images join as in the composition. The real gap depends on the store view; if an element spanning two images looks broken, adjust “Compensated gap” in the project.': [
    'Spazio a 0 = le immagini combaciano come nella composizione. Lo spazio reale dipende dalla vista dello store; se un elemento a cavallo di due immagini appare spezzato, regola “Spazio compensato” nel progetto.',
    'Espacio en 0 = las imágenes se unen como en la composición. El espacio real depende de la vista de la tienda; si un elemento entre dos imágenes se ve cortado, ajusta «Espacio compensado» en el proyecto.',
  ],
  'Search results show the first three images at this size: titles must work on their own.': [
    'Nei risultati di ricerca compaiono le prime tre immagini a questa grandezza: i titoli devono reggere da soli.',
    'En los resultados de búsqueda aparecen las tres primeras imágenes a este tamaño: los títulos deben funcionar por sí solos.',
  ],
  'Previous': ['Precedente', 'Anterior'],
  'Next': ['Successiva', 'Siguiente'],

  // Shared controls: colors and fills
  'Color opacity': ['Opacità del colore', 'Opacidad del color'],
  'Type': ['Tipo', 'Tipo'],
  'Solid': ['Tinta', 'Sólido'],
  'Linear': ['Lineare', 'Lineal'],
  'Linear gradient': ['Gradiente lineare', 'Degradado lineal'],
  'Radial': ['Radiale', 'Radial'],
  'From center to edges: with a transparent last color it makes a glow': [
    'Dal centro ai bordi: con l’ultimo colore trasparente dà un alone',
    'Del centro a los bordes: con el último color transparente crea un halo',
  ],
  'Color': ['Colore', 'Color'],
  'Angle': ['Angolo', 'Ángulo'],
  'Position along the gradient': ['Posizione lungo il gradiente', 'Posición a lo largo del degradado'],
  'Remove color': ['Rimuovi colore', 'Quitar color'],
  '+ Add color': ['+ Aggiungi colore', '+ Agregar color'],

  // Client messages
  'Operation failed': ['Operazione non riuscita', 'La operación falló'],
  'Change not applied: the same element was changed in the meantime from another interface. The state is up to date.': [
    'Modifica non applicata: lo stesso elemento è stato cambiato nel frattempo da un’altra interfaccia. Lo stato è aggiornato.',
    'Cambio no aplicado: el mismo elemento se modificó mientras tanto desde otra interfaz. El estado está actualizado.',
  ],
  'Couldn’t save': ['Salvataggio non riuscito', 'No se pudo guardar'],
  'Can’t undo anymore: the project has changed.': ['Non più annullabile: il progetto è cambiato.', 'Ya no se puede deshacer: el proyecto cambió.'],
  'Can’t redo anymore: the project has changed.': ['Non più ripetibile: il progetto è cambiato.', 'Ya no se puede rehacer: el proyecto cambió.'],
  'Local service unreachable. Is it still running?': ['Servizio locale non raggiungibile. È ancora avviato?', 'Servicio local no disponible. ¿Sigue en marcha?'],
  'Error {status}': ['Errore {status}', 'Error {status}'],

  // Captures
  '{what}: {status}. Click or drag a PNG to replace it.': ['{what}: {status}. Clic o trascina un PNG per sostituirla.', '{what}: {status}. Haz clic o arrastra un PNG para reemplazarla.'],
  '{what}: {status}. Click or drag a PNG to upload it.': ['{what}: {status}. Clic o trascina un PNG per caricarla.', '{what}: {status}. Haz clic o arrastra un PNG para subirla.'],
  'Take from the simulator for {lang}': ['Scatta dal simulatore per {lang}', 'Tomar del simulador para {lang}'],
  'Remove the {lang} capture': ['Rimuovi la cattura di {lang}', 'Quitar la captura de {lang}'],
  'Captures must be PNG: the other files were ignored': ['Le catture devono essere PNG: gli altri file sono stati ignorati', 'Las capturas deben ser PNG: los demás archivos se ignoraron'],
  'Invalid name: use lowercase letters, numbers and hyphens': ['Nome non valido: usa lettere minuscole, numeri e trattini', 'Nombre no válido: usa minúsculas, números y guiones'],
  '{n} to fix': ['{n} da sistemare', '{n} por corregir'],
  'All present': ['Tutte presenti', 'Todas presentes'],
  'Add files…': ['Aggiungi file…', 'Agregar archivos…'],
  'A capture is a screen of the app: it needs <b>one image per language</b>. Drag a PNG onto a cell. To upload many at once, drag them onto a language, a capture or anywhere: they’re assigned by name (for example {first} or {second}).': [
    'Una cattura è una schermata dell’app: serve <b>un’immagine per ogni lingua</b>. Trascina un PNG su una casella. Per caricarne tanti insieme trascinali su una lingua, su una cattura o in un punto qualsiasi: vengono assegnati dal nome (per esempio {first} o {second}).',
    'Una captura es una pantalla de la app: necesita <b>una imagen por idioma</b>. Arrastra un PNG a una casilla. Para subir muchas a la vez, arrástralas a un idioma, a una captura o a cualquier lugar: se asignan por el nombre (por ejemplo {first} o {second}).',
  ],
  'No captures. Create one below.': ['Nessuna cattura. Creane una qui sotto.', 'No hay capturas. Crea una aquí abajo.'],
  'new-capture-name': ['nome-nuova-cattura', 'nombre-nueva-captura'],
  'Add capture': ['Aggiungi cattura', 'Agregar captura'],
  'Files to assign': ['File da assegnare', 'Archivos por asignar'],
  'Their names don’t say where they go: choose capture and language.': ['Dal nome non si capisce dove vanno: scegli cattura e lingua.', 'El nombre no indica dónde van: elige captura e idioma.'],
  'Capture…': ['Cattura…', 'Captura…'],
  'Language…': ['Lingua…', 'Idioma…'],
  'Assign': ['Assegna', 'Asignar'],
  'Discard file': ['Scarta il file', 'Descartar el archivo'],
  'Drop {lang} PNGs here: the capture is taken from the file name': [
    'Trascina qui i PNG di {lang}: la cattura si ricava dal nome del file',
    'Arrastra aquí los PNG de {lang}: la captura se deduce del nombre del archivo',
  ],
  'Source': ['Sorgente', 'Origen'],
  'Drop the PNGs for "{scene}" here: the language is taken from the file name': [
    'Trascina qui i PNG di "{scene}": la lingua si ricava dal nome del file',
    'Arrastra aquí los PNG de "{scene}": el idioma se deduce del nombre del archivo',
  ],
  'Used by {names}': ['Usata da {names}', 'Usada por {names}'],
  'Not used by any device': ['Non usata da nessun dispositivo', 'Ningún dispositivo la usa'],
  'Delete': ['Elimina', 'Eliminar'],
  'The capture {code}/{scene} is missing.': ['Manca la cattura {code}/{scene}.', 'Falta la captura {code}/{scene}.'],
  'Missing capture': ['Cattura mancante', 'Falta la captura'],
  'no capture': ['nessuna scena', 'sin captura'],
} satisfies Entries;
