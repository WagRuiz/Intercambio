import { normalize, register, validateCard, draw, reveal } from './draw.mjs';
import { comicWord, connectMotionControl } from './comic.mjs';

const $ = selector => document.querySelector(selector);
const storageKey = name => `regalo-secreto:v1:${normalize(name)}`;
const downloads = new WeakMap();

function navigate() {
  const route = ['#registro', '#organizar'].includes(location.hash) ? location.hash : '#revelar';
  for (const panel of document.querySelectorAll('.panel')) panel.hidden = `#${panel.id}` !== route;
  for (const link of document.querySelectorAll('header a')) {
    if (link.hash === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', navigate);
navigate();

function status(form, message = '', error = false) {
  const target = form.querySelector('.status');
  target.textContent = message;
  target.classList.toggle('error', error);
}

function submit(selector, action) {
  const form = $(selector);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector(':scope > button');
    button.disabled = true;
    status(form);
    try {
      if (!globalThis.crypto?.subtle) throw new Error('Abre la página mediante HTTPS o localhost para usar el cifrado.');
      await action(form);
    } catch (error) {
      status(form, error.message || 'No se pudo completar la operación.', true);
    } finally {
      button.disabled = false;
    }
  });
}

async function readJson(file, maxSize) {
  if (file.size > maxSize) throw new Error('El archivo seleccionado es demasiado grande.');
  try { return JSON.parse(await file.text()); }
  catch { throw new Error('Revisa que el archivo seleccionado sea un JSON válido.'); }
}

function download(link, filename, data) {
  const previous = downloads.get(link);
  if (previous) URL.revokeObjectURL(previous);
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  downloads.set(link, url);
  link.href = url;
  link.download = filename;
}

async function preparePhoto(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Elige una foto de hasta 20 MB.');
  const image = new Image();
  const url = URL.createObjectURL(file);
  image.src = url;
  try {
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 360;
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#faf5e8';
    context.fillRect(0, 0, 360, 360);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 360, 360);
    return canvas.toDataURL('image/jpeg', .8);
  } catch {
    throw new Error('No pude abrir esa foto. Prueba con una imagen JPG, PNG o WebP.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

submit('#register-form', async form => {
  $('#registration-files').hidden = true;
  const name = $('#register-name').value.trim();
  if (!normalize(name)) throw new Error('Escribe tu nombre.');
  const photo = await preparePhoto($('#register-photo').files[0]);
  const { card, secret } = await register(name, photo);
  try {
    const key = storageKey(name);
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify([secret, ...saved]));
    status(form, 'Tu llave quedó guardada en este navegador. Descárgala también como respaldo.');
  } catch {
    status(form, 'Descarga tu llave privada para poder abrir el resultado.');
  }
  download($('#card-link'), 'mi-inscripcion.json', card);
  download($('#key-link'), 'mi-llave-privada.json', secret);
  $('#registration-files').hidden = false;
});

let cards = [];
let fileSelection = 0;
const entries = $('#entries');
const pairList = $('#pair-list');
entries.addEventListener('change', async () => {
  const selection = ++fileSelection;
  const form = $('#draw-form');
  const button = form.querySelector(':scope > button');
  button.disabled = true;
  cards = [];
  pairList.replaceChildren();
  $('#couples').hidden = $('#draw-download').hidden = true;
  status(form);
  try {
    const files = [...entries.files];
    if (!files.length) return;
    if (files.length > 60) throw new Error('Puedes incluir hasta 60 participantes.');
    const loaded = await Promise.all(files.map(async file => validateCard(await readJson(file, 300000))));
    if (selection !== fileSelection) return;
    if (new Set(loaded.map(card => normalize(card.name))).size !== loaded.length) {
      throw new Error('Hay nombres repetidos. Pide que una de esas personas se inscriba con un apellido o apodo.');
    }
    if (new Set(loaded.map(card => card.id)).size !== loaded.length) throw new Error('Hay inscripciones con la misma llave.');
    cards = loaded;
    $('#couples').hidden = cards.length < 2;
    status(form, `${cards.length} ${cards.length === 1 ? 'inscripción cargada' : 'inscripciones cargadas'}.`);
  } catch (error) {
    if (selection === fileSelection) status(form, error.message, true);
  } finally {
    if (selection === fileSelection) button.disabled = false;
  }
});

$('#add-pair').addEventListener('click', () => {
  $('#draw-download').hidden = true;
  const row = document.createElement('div');
  row.className = 'pair';
  for (const label of ['Primera persona', 'Segunda persona']) {
    const select = document.createElement('select');
    select.required = true;
    select.setAttribute('aria-label', label);
    select.add(new Option('Elige…', ''));
    for (const card of cards) select.add(new Option(card.name, card.id));
    row.append(select);
  }
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'link';
  remove.textContent = 'Quitar';
  remove.addEventListener('click', () => {
    row.remove();
    $('#draw-download').hidden = true;
  });
  row.append(remove);
  pairList.append(row);
  row.querySelector('select').focus();
});
pairList.addEventListener('change', () => { $('#draw-download').hidden = true; });

submit('#draw-form', async form => {
  $('#draw-download').hidden = true;
  if (cards.length < 2) throw new Error('Carga al menos dos inscripciones válidas.');
  const pairs = [...pairList.children].map(row => [...row.querySelectorAll('select')].map(select => select.value));
  const controls = [entries, $('#couples')];
  for (const control of controls) control.disabled = true;
  try {
    const result = await draw(cards, pairs);
    download($('#draw-link'), 'sorteo.json', result);
    $('#draw-download').hidden = false;
    status(form, 'Sorteo listo. Las asignaciones y las fotos quedaron cifradas.');
  } finally {
    for (const control of controls) control.disabled = false;
  }
});

submit('#reveal-form', async () => {
  const name = normalize($('#reveal-name').value);
  if (!name) throw new Error('Escribe el nombre que usaste al inscribirte.');
  const file = $('#reveal-key').files[0];
  let secrets = [];
  if (file) {
    secrets = [await readJson(file, 10000)];
  } else {
    try { secrets = JSON.parse(localStorage.getItem(storageKey(name)) || '[]'); }
    catch { /* The recovery file also works without browser storage. */ }
  }
  const keys = secrets.filter(secret => secret?.version === 1 && secret.type === 'llave-privada' &&
    typeof secret.name === 'string' && normalize(secret.name) === name && secret.privateKey?.d);
  if (!keys.length) throw new Error('Carga la llave privada de la inscripción que hiciste con ese nombre.');
  const response = await fetch('./sorteo.json', { cache: 'no-store' });
  if (response.status === 404) throw new Error('El sorteo todavía no se ha publicado.');
  if (!response.ok) throw new Error('No se pudo cargar el sorteo. Inténtalo de nuevo.');
  const results = await response.json();
  const attempts = await Promise.allSettled(keys.map(key => reveal(results, key)));
  const match = attempts.find(attempt => attempt.status === 'fulfilled');
  if (!match) throw attempts[0].reason;
  showResult(match.value);
});

const dialog = $('#result');
connectMotionControl(dialog);
function showResult({ name, photo }, demo = false) {
  dialog.classList.toggle('demo-result', demo);
  $('#result-label').textContent = demo ? 'Así se verá tu resultado' : 'Te tocó';
  $('#result-name').textContent = name;
  $('#result-word').textContent = comicWord(name);
  $('#result-caption').textContent = demo ? 'Vista de prueba del sorteo.' : 'Este resultado es solo para ti.';
  const image = $('#result-photo');
  if (photo) image.src = photo;
  image.alt = photo ? `Foto de ${name}` : '';
  image.hidden = !photo;
  const confetti = dialog.querySelector('.confetti');
  const colors = ['#9e2b40', '#22634b', '#e8ae43', '#e98c76'];
  const pieces = Array.from({ length: 22 }, (_, index) => {
    const piece = document.createElement('i');
    piece.style.setProperty('--left', `${Math.random() * 100}%`);
    piece.style.setProperty('--delay', `${Math.random() * .45}s`);
    piece.style.setProperty('--drift', `${Math.random() * 120 - 60}px`);
    piece.style.setProperty('--color', colors[index % colors.length]);
    return piece;
  });
  confetti.replaceChildren(...pieces);
  dialog.showModal();
}

const demoTrack = $('#demo-track');
let demoPhotoURL;
let demoAudioURL;
submit('#demo-form', async form => {
  const photo = $('#demo-photo').files[0];
  const audio = $('#demo-audio').files[0];
  if (photo) demoPhotoURL = URL.createObjectURL(photo);
  demoTrack.hidden = !audio;
  if (audio) {
    demoAudioURL = URL.createObjectURL(audio);
    demoTrack.src = demoAudioURL;
    try { await demoTrack.play(); }
    catch { status(form, 'El audio no inició. Prueba otro archivo o usa el reproductor.', true); }
  }
  showResult({ name: 'Sofía', photo: demoPhotoURL }, true);
});
dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  demoTrack.pause();
  demoTrack.removeAttribute('src');
  demoTrack.load();
  demoTrack.hidden = true;
  if (demoPhotoURL) URL.revokeObjectURL(demoPhotoURL);
  if (demoAudioURL) URL.revokeObjectURL(demoAudioURL);
  demoPhotoURL = demoAudioURL = undefined;
  $('#result-photo').removeAttribute('src');
  $('#result-name').textContent = '';
});
