// Warnings from the checks (shared/checks.ts, shared/quality.ts).
import type { Entries } from '../i18n.ts';

export default {
  'The device "{element}" has no capture assigned.': [
    'Il dispositivo "{element}" non ha una cattura associata.',
    'El dispositivo "{element}" no tiene una captura asignada.',
  ],
  'The lens "{element}" has no capture assigned.': [
    'La lente "{element}" non ha una cattura associata.',
    'La lupa "{element}" no tiene una captura asignada.',
  ],
  'The cutout "{element}" has no capture assigned.': [
    'Il ritaglio "{element}" non ha una cattura associata.',
    'El recorte "{element}" no tiene una captura asignada.',
  ],
  'The background image is enlarged {scale}× from the file ({width}×{height}): it may look blurry in the export. Use a file of at least {minWidth}×{minHeight} px.': [
    'L’immagine di sfondo è ingrandita {scale} volte rispetto al file ({width}×{height}): nell’export può risultare sgranata. Serve un file di almeno {minWidth}×{minHeight} px.',
    'La imagen de fondo está ampliada {scale} veces respecto al archivo ({width}×{height}): puede verse borrosa al exportar. Usa un archivo de al menos {minWidth}×{minHeight} px.',
  ],
  'The capture "{scene}" is missing for {lang} ({code}).': [
    'Manca la cattura "{scene}" per {lang} ({code}).',
    'Falta la captura "{scene}" para {lang} ({code}).',
  ],
  'The capture {code}/{scene} is {width}×{height}: it doesn’t have the proportions of an Apple Watch screen.': [
    'La cattura {code}/{scene} è {width}×{height}: non ha le proporzioni di uno schermo Apple Watch.',
    'La captura {code}/{scene} mide {width}×{height}: no tiene las proporciones de una pantalla de Apple Watch.',
  ],
  'The capture {code}/{scene} is {width}×{height}: its proportions differ from the {formatWidth}×{formatHeight} format.': [
    'La cattura {code}/{scene} è {width}×{height}: proporzioni diverse dal formato {formatWidth}×{formatHeight}.',
    'La captura {code}/{scene} mide {width}×{height}: sus proporciones no coinciden con el formato {formatWidth}×{formatHeight}.',
  ],
  'The capture {code}/{scene} is {width}×{height} and the format is {formatWidth}×{formatHeight}: it will be rescaled.': [
    'La cattura {code}/{scene} è {width}×{height}, il formato è {formatWidth}×{formatHeight}: verrà riscalata.',
    'La captura {code}/{scene} mide {width}×{height} y el formato es {formatWidth}×{formatHeight}: se reescalará.',
  ],
  'The capture {code}/{scene} was taken in "{declared}": wrong language.': [
    'La cattura {code}/{scene} è stata acquisita in "{declared}": lingua sbagliata.',
    'La captura {code}/{scene} se tomó en "{declared}": idioma equivocado.',
  ],
  'The capture {code}/{scene} is identical to the one for {other}: either it’s in the wrong language, or the app isn’t translated. In the second case, accept this issue.': [
    'La cattura {code}/{scene} è identica a quella di {other}: è nella lingua sbagliata, oppure l’app non è tradotta. Nel secondo caso conferma l’avviso.',
    'La captura {code}/{scene} es idéntica a la de {other}: está en el idioma equivocado o la app no está traducida. En el segundo caso, confirma el aviso.',
  ],
  '"{element}" still shows the area chosen for the template’s sample app: with your capture it may cut a card in half. Point it at a whole piece or tie it to an anchor.': [
    '"{element}" mostra ancora la zona scelta per l’app di esempio del modello: con la tua cattura può tagliare a metà una card. Puntalo su un pezzo intero o legalo a un’ancora.',
    '"{element}" todavía muestra la zona elegida para la app de ejemplo de la plantilla: con tu captura puede cortar una tarjeta por la mitad. Apúntalo a una pieza entera o vincúlalo a un ancla.',
  ],
  'The text "{element}" in {lang} ({code}) is a made-up claim from the template: “{text}”. Write a true one or remove the element.': [
    'Il testo "{element}" in {lang} ({code}) è un dato inventato del modello: «{text}». Scrivi un dato vero oppure togli l’elemento.',
    'El texto "{element}" en {lang} ({code}) es un dato inventado de la plantilla: «{text}». Escribe un dato real o quita el elemento.',
  ],
  'The text "{element}" in {lang} ({code}) is still the template’s sample text: write one for your app.': [
    'Il testo "{element}" in {lang} ({code}) è ancora quello di esempio del modello: scrivilo per la tua app.',
    'El texto "{element}" en {lang} ({code}) sigue siendo el de ejemplo de la plantilla: escríbelo para tu app.',
  ],
  'The capture {code}/{scene} has no anchor "{anchor}": the cutout "{element}" shows the source language’s area, which may contain something else in {lang}. Add anchors to the capture or check it by eye.': [
    'La cattura {code}/{scene} non ha l’ancora "{anchor}": il ritaglio "{element}" mostra il riquadro della lingua sorgente, che in {lang} può contenere altro. Aggiungi le ancore alla cattura o controlla a vista.',
    'La captura {code}/{scene} no tiene el ancla "{anchor}": el recorte "{element}" muestra el área del idioma de origen, que en {lang} puede contener otra cosa. Agrega las anclas a la captura o revísalo a ojo.',
  ],
  'The cutout "{element}" in {lang} ({code}) is cut by the edge between images {left} and {right}: if that’s intended set allowSplit, otherwise move it.': [
    'Il ritaglio "{element}" in {lang} ({code}) è tagliato dal bordo fra le immagini {left} e {right}: se è voluto imposta allowSplit, altrimenti spostalo.',
    'El recorte "{element}" en {lang} ({code}) queda cortado por el borde entre las imágenes {left} y {right}: si es intencional activa allowSplit; si no, muévelo.',
  ],
  'The text "{element}" is empty in {lang} ({code}).': [
    'Il testo "{element}" è vuoto in {lang} ({code}).',
    'El texto "{element}" está vacío en {lang} ({code}).',
  ],
  'The text "{element}" in {lang} ({code}) is the same as in the source language: needs translating?': [
    'Il testo "{element}" in {lang} ({code}) è uguale alla lingua sorgente: da tradurre?',
    'El texto "{element}" en {lang} ({code}) es igual al del idioma de origen: ¿falta traducirlo?',
  ],
  'In the text "{element}" in {lang} ({code}) a * isn’t closed on the same line and stays visible: accents work within one line, so close and reopen the asterisks at each line break.': [
    'Nel testo "{element}" in {lang} ({code}) un * non si chiude sulla stessa riga e resta scritto: l’evidenza vale dentro una riga, chiudi e riapri gli asterischi a ogni a capo.',
    'En el texto "{element}" en {lang} ({code}) un * no se cierra en la misma línea y queda escrito: el resaltado vale dentro de una línea, cierra y vuelve a abrir los asteriscos en cada salto de línea.',
  ],
  'The text "{element}" in {lang} ({code}) overflows its box: shorten or rephrase it.': [
    'Il testo "{element}" in {lang} ({code}) esce dal suo riquadro: accorcia o riformula.',
    'El texto "{element}" en {lang} ({code}) se sale de su recuadro: acórtalo o reformúlalo.',
  ],
  'The text "{element}" in {lang} ({code}) is cut by the edge between two images.': [
    'Il testo "{element}" in {lang} ({code}) è tagliato dal bordo fra due immagini.',
    'El texto "{element}" en {lang} ({code}) queda cortado por el borde entre dos imágenes.',
  ],
  'The text "{element}" in {lang} ({code}) partly falls outside the exported images.': [
    'Il testo "{element}" in {lang} ({code}) finisce in parte fuori dalle immagini esportate.',
    'El texto "{element}" en {lang} ({code}) queda en parte fuera de las imágenes exportadas.',
  ],
  'The title "{element}" in {lang} is {size} px: in search results, where the image is about 115 points wide, it can’t be read. At least {min} px; usually between {low} and {high} px.': [
    'Il titolo "{element}" in {lang} è di {size} px: nei risultati di ricerca, dove l’immagine è larga circa 115 punti, non si legge. Almeno {min} px; di solito fra {low} e {high} px.',
    'El título "{element}" en {lang} mide {size} px: en los resultados de búsqueda, donde la imagen mide unos 115 puntos de ancho, no se lee. Al menos {min} px; normalmente entre {low} y {high} px.',
  ],
  'The text "{element}" in {lang} is {size} px: even on the product page it stays under 7 points. At least {min} px, or remove it.': [
    'Il testo "{element}" in {lang} è di {size} px: anche nella pagina dell’app resta sotto i 7 punti. Almeno {min} px, oppure toglilo.',
    'El texto "{element}" en {lang} mide {size} px: incluso en la página del producto queda por debajo de 7 puntos. Al menos {min} px, o quítalo.',
  ],
  'In {lang} the text "{element}" was shrunk to {size} px (set to {set}) to fit: consider a shorter translation or a tweak for this language only.': [
    'In {lang} il testo "{element}" è stato ridotto a {size} px (impostato {set}) per entrare: valuta una traduzione più corta o un ritocco solo per questa lingua.',
    'En {lang} el texto "{element}" se redujo a {size} px (configurado en {set}) para que quepa: considera una traducción más corta o un ajuste solo para este idioma.',
  ],
  'The text "{element}" in {lang} covers the screen of "{device}": it hides the app. If it’s intended (a sticker on the edge) accept the warning, otherwise move it.': [
    'Il testo "{element}" in {lang} copre lo schermo di "{device}": nasconde l’app. Se è voluto (un adesivo sul bordo) accetta l’avviso, altrimenti spostalo.',
    'El texto "{element}" en {lang} cubre la pantalla de "{device}": oculta la app. Si es intencional (una pegatina en el borde) acepta el aviso; si no, muévelo.',
  ],
  'In {lang} the text "{element}" overlaps "{other}".': [
    'In {lang} il testo "{element}" si sovrappone a "{other}".',
    'En {lang} el texto "{element}" se superpone a "{other}".',
  ],
  'In {lang} the title of image {frame} ("{element}", {size} px) is much smaller than the largest one ({max} px): in the gallery, titles of different sizes look messy.': [
    'In {lang} il titolo dell’immagine {frame} ("{element}", {size} px) è molto più piccolo del più grande ({max} px): nella galleria i titoli di misura diversa sembrano disordinati.',
    'En {lang} el título de la imagen {frame} ("{element}", {size} px) es mucho más pequeño que el más grande ({max} px): en la galería, los títulos de distinto tamaño se ven desordenados.',
  ],
  'The text "{element}" in {lang} has low contrast with the background behind it ({ratio}:1, needs at least {min}:1): change its color, add a line background or a shadow, or move it to a more even area.': [
    'Il testo "{element}" in {lang} ha poco contrasto con il fondo dietro ({ratio}:1, servono almeno {min}:1): cambia colore, aggiungi un fondo per riga, un’ombra o spostalo su una zona più uniforme.',
    'El texto "{element}" en {lang} tiene poco contraste con el fondo ({ratio}:1, se necesita al menos {min}:1): cambia el color, agrega un fondo por línea o una sombra, o muévelo a una zona más uniforme.',
  ],
  '{file} is {got}, but it should be {want}.': ['{file} misura {got}, ma dovrebbe misurare {want}.', '{file} mide {got}, pero debería medir {want}.'],
} satisfies Entries;
