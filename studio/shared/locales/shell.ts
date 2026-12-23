// Language picker and texts shared by several screens.
import type { Entries } from '../i18n.ts';

export default {
  'Interface language': ['Lingua dell’interfaccia', 'Idioma de la interfaz'],

  // Capture table (shared/captures.ts)
  'Wrong language': ['Lingua sbagliata', 'Idioma equivocado'],
  'Same as another language': ['Identica a un’altra lingua', 'Igual a otro idioma'],
  'Missing': ['Mancante', 'Falta'],
  'Empty': ['Vuota', 'Vacía'],
  'The capture "{scene}" is missing for {code}.': ['Manca la cattura "{scene}" per {code}.', 'Falta la captura "{scene}" para {code}.'],
  'Wrong proportions': ['Proporzioni errate', 'Proporciones incorrectas'],
  '{size} · rescaled': ['{size} · riscalata', '{size} · reescalada'],

  // Errors of the local service, translated in the editor (server/*.ts, tk)
  'No simulator is running. Open the app in the simulator and try again.': ['Nessun simulatore avviato. Avvia l’app nel simulatore e riprova.', 'No hay ningún simulador en marcha. Abre la app en el simulador y vuelve a intentarlo.'],
  'The selected simulator isn’t running.': ['Simulatore indicato non avviato.', 'El simulador indicado no está en marcha.'],
  'File too large': ['File troppo grande', 'Archivo demasiado grande'],
  'Invalid JSON': ['JSON non valido', 'JSON no válido'],
  'File not found': ['File non trovato', 'Archivo no encontrado'],
  'Host not allowed': ['Host non consentito', 'Host no permitido'],
  'Origin not allowed': ['Origine non consentita', 'Origen no permitido'],
  'Choose the folder to import': ['Indica la cartella da importare', 'Indica la carpeta que quieres importar'],
  'Folder not found': ['Cartella non trovata', 'Carpeta no encontrada'],
  'Route not found': ['Rotta non trovata', 'Ruta no encontrada'],
  'Method not allowed': ['Metodo non consentito', 'Método no permitido'],
  'Choose a project file or an image': ['Indica un file del progetto o un’immagine', 'Indica un archivo del proyecto o una imagen'],
  'No subject found in the image: use a photo with an object, person or animal that stands out clearly from the background.': ['Nessun soggetto riconosciuto nell’immagine: serve una foto con un oggetto, una persona o un animale ben distinto dallo sfondo.', 'No se reconoce ningún sujeto en la imagen: usa una foto con un objeto, una persona o un animal bien separado del fondo.'],
  'Invalid project ID': ['Identificativo progetto non valido', 'Identificador de proyecto no válido'],
  'Invalid path': ['Percorso non valido', 'Ruta no válida'],
  'No operations': ['Nessuna operazione', 'Ninguna operación'],
  'The project was changed in the meantime from another interface. Reload its state and try again.': ['Il progetto è stato modificato nel frattempo da un’altra interfaccia. Rileggi lo stato e riprova.', 'El proyecto se modificó mientras tanto desde otra interfaz. Vuelve a leer el estado e inténtalo de nuevo.'],
  'Invalid capture name: use lowercase letters, digits, "-" or "_"': ['Nome scena non valido: usa minuscole, cifre, "-" o "_"', 'Nombre de captura no válido: usa minúsculas, cifras, "-" o "_"'],
  'The capture must be a PNG file': ['La cattura deve essere un file PNG', 'La captura debe ser un archivo PNG'],
  'Unsupported image format': ['Formato immagine non supportato', 'Formato de imagen no compatible'],
  'The background must be a readable PNG, JPEG, WebP or GIF file': ['Lo sfondo deve essere un file PNG, JPEG, WebP o GIF leggibile', 'El fondo debe ser un archivo PNG, JPEG, WebP o GIF legible'],
  'Unsupported font format (ttf, otf, woff, woff2)': ['Formato font non supportato (ttf, otf, woff, woff2)', 'Formato de fuente no compatible (ttf, otf, woff, woff2)'],

  // Cutouts from the phone (shared/cutout.ts)
  'For now you can only cut pieces from a phone or an iPad': ['Per ora si stacca solo da un telefono o da un iPad', 'Por ahora solo se pueden recortar piezas de un teléfono o un iPad'],
  'The phone isn’t showing any capture': ['Il telefono non mostra nessuna cattura', 'El teléfono no muestra ninguna captura'],
  'The capture "{scene}" in {code} has no anchor "{anchor}"': ['La cattura "{scene}" in {code} non ha l’ancora "{anchor}"', 'La captura "{scene}" en {code} no tiene el ancla "{anchor}"'],
  'Give an anchor or a box {x,y,w,h} in fractions of the capture': ['Indica un’ancora oppure un riquadro {x,y,w,h} in frazioni della cattura', 'Indica un ancla o un recuadro {x,y,w,h} en fracciones de la captura'],
} satisfies Entries;
