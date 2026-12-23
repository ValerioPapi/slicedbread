import type { Entries } from '../i18n.ts';

// Left column: languages, images, layers (src/Sidebar.tsx).
export default {
  // Languages
  'Search or type a code (e.g. fr-CA)': ['Cerca o scrivi un codice (es. fr-CA)', 'Busca o escribe un código (p. ej., fr-CA)'],
  'Add {code}': ['Aggiungi {code}', 'Agregar {code}'],
  'No languages found.': ['Nessuna lingua trovata.', 'No se encontró ningún idioma.'],
  'Titles start from the source language; captures need to be imported for the new language.': [
    'I titoli partono dalla lingua sorgente; le catture vanno importate per la nuova lingua.',
    'Los títulos parten del idioma de origen; las capturas se deben importar para el nuevo idioma.',
  ],
  'Languages': ['Lingue', 'Idiomas'],
  'Add language': ['Aggiungi lingua', 'Agregar idioma'],
  '{n} blocking issue': ['{n} problema bloccante', '{n} problema bloqueante'],
  '{n} blocking issues': ['{n} problemi bloccanti', '{n} problemas bloqueantes'],
  'Language actions': ['Azioni lingua', 'Acciones del idioma'],
  'Set as source': ['Imposta come sorgente', 'Usar como origen'],
  'Remove {lang} ({code})? This language’s titles and capture assignments are removed from the project.': [
    'Rimuovere {lang} ({code})? Titoli e associazioni delle catture di questa lingua vengono tolti dal progetto.',
    '¿Quitar {lang} ({code})? Los títulos y las asignaciones de capturas de este idioma se quitan del proyecto.',
  ],
  'Remove language': ['Rimuovi lingua', 'Quitar idioma'],

  // Images
  'Images': ['Immagini', 'Imágenes'],
  'Add image': ['Aggiungi immagine', 'Agregar imagen'],
  'Image {n}': ['Immagine {n}', 'Imagen {n}'],
  'Double-click to rename': ['Doppio clic per rinominare', 'Doble clic para renombrar'],
  'Move earlier': ['Sposta prima', 'Mover antes'],
  'Move later': ['Sposta dopo', 'Mover después'],
  'Delete image': ['Elimina immagine', 'Eliminar imagen'],
  'Delete the image "{name}" and the elements in it? You can undo with ⌘Z.': [
    'Eliminare l’immagine "{name}" con gli elementi che contiene? Si può annullare con ⌘Z.',
    '¿Eliminar la imagen "{name}" con los elementos que contiene? Puedes deshacerlo con ⌘Z.',
  ],

  // Layers
  'Layers': ['Livelli', 'Capas'],
  'Drag to reorder': ['Trascina per cambiare l’ordine', 'Arrastra para cambiar el orden'],
  'Part of a group: on the canvas a click selects them together (⌘-click for just one)': [
    'Fa parte di un gruppo: sulla tela un clic li seleziona insieme (⌘ clic per uno solo)',
    'Forma parte de un grupo: en el lienzo un clic los selecciona juntos (⌘ clic para uno solo)',
  ],
  'Issue in this language': ['Problema in questa lingua', 'Problema en este idioma'],
  'Duplicate (⌘D)': ['Duplica (⌘D)', 'Duplicar (⌘D)'],
  'Unlock': ['Sblocca', 'Desbloquear'],
  'Show': ['Mostra', 'Mostrar'],
  'Hide': ['Nascondi', 'Ocultar'],
  'No elements. Add one from the toolbar above.': ['Nessun elemento. Aggiungine uno dalla barra in alto.', 'No hay elementos. Agrega uno desde la barra de arriba.'],

  // Background
  'Background: click to move and resize it': ['Sfondo: clic per spostarlo e ridimensionarlo', 'Fondo: haz clic para moverlo y cambiar su tamaño'],
  'Background: click for the color, + for an image': ['Sfondo: clic per il colore, + per un’immagine', 'Fondo: clic para el color, + para una imagen'],
  'Remove background image': ['Togli l’immagine di sfondo', 'Quitar la imagen de fondo'],
  'Choose a background image': ['Scegli un’immagine di sfondo', 'Elegir una imagen de fondo'],
  'Always at the bottom: can’t be reordered': ['Sempre in fondo: non si riordina', 'Siempre al fondo: no se reordena'],
  'Lock': ['Blocca', 'Bloquear'],
} satisfies Entries;
