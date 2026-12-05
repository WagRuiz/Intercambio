import { comicWord, connectMotionControl } from './comic.mjs';
import { register, validateCard, draw, reveal } from './draw.mjs';

const $ = selector => document.querySelector(selector);
const button = $('#join');
const status = $('#participation-status');
const dialog = $('#result');
const audio = $('#demo-track');
const storageKey = 'sorteo-secreto:invitacion-prueba-wag:v1';
const access = new URLSearchParams(location.hash.slice(1)).get('familia');
let media;
let ownResult;

connectMotionControl(dialog);
dialog.classList.add('demo-result');

function updateButton() {
  button.textContent = ownResult ? 'Ver quién me tocó' : 'Soy yo';
  button.disabled = !media;
}

async function start() {
  if (!/^[A-Za-z0-9_-]{43}$/.test(access ?? '')) {
    status.textContent = 'Abre el enlace completo de la invitación.';
    return;
  }
  status.textContent = 'Cargando la invitación…';
  try {
    const raw = Uint8Array.from(atob(access.replace(/-/g, '+').replace(/_/g, '/') + '='), character => character.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const response = await fetch('./familia-cifrada.bin');
    if (!response.ok) throw new Error();
    const packet = new Uint8Array(await response.arrayBuffer());
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(0, 12) }, key, packet.slice(12));
    media = JSON.parse(new TextDecoder().decode(plaintext));
    let saved;
    try { saved = JSON.parse(localStorage.getItem(storageKey)); }
    catch { /* The test can still run without persisted storage. */ }
    if (saved?.packet && saved?.secret) ownResult = await reveal(saved.packet, saved.secret);
    status.textContent = '';
    updateButton();
  } catch {
    status.textContent = 'No se pudo cargar la prueba. Reabre el enlace completo.';
  }
}

async function confirmIdentity() {
  const names = Object.keys(media.photos);
  const pairs = [['Gilberth','Juani'], ['Osva','Paz'], ['Jefry','Raque'], ['Wag','Key']];
  const participant = await register('Wag', media.photos.Wag);
  // Temporary keys make this a self-contained test on a single phone.
  const others = await Promise.all(names.filter(name => name !== 'Wag').map(name => register(name, media.photos[name])));
  const cards = await Promise.all([participant, ...others].map(({card}) => validateCard(card)));
  const ids = new Map(cards.map(card => [card.name, card.id]));
  const all = await draw(cards, pairs.map(pair => pair.map(name => ids.get(name))));
  const myId = ids.get('Wag');
  const packet = { version: all.version, results: { [myId]: all.results[myId] } };
  ownResult = await reveal(packet, participant.secret);
  try { localStorage.setItem(storageKey, JSON.stringify({ packet, secret: participant.secret })); }
  catch { status.textContent = 'La elección se conservará mientras esta pestaña esté abierta.'; }
}

$('#demo-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!media) return;
  if (!ownResult) {
    button.disabled = true;
    status.textContent = 'Creando tu llave de prueba…';
    try {
      await confirmIdentity();
      if (status.textContent === 'Creando tu llave de prueba…') status.textContent = 'Ya puedes ver tu resultado de prueba.';
    } catch { status.textContent = 'No se pudo crear la llave. Vuelve a intentar.'; }
    updateButton();
    return;
  }
  const image = $('#result-photo');
  image.src = ownResult.photo;
  image.alt = `Foto de ${ownResult.name}`;
  $('#result-name').textContent = ownResult.name;
  $('#result-word').textContent = comicWord(ownResult.name);
  audio.src = media.audio;
  audio.hidden = false;
  void audio.play().catch(() => {});
  dialog.showModal();
});

dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  $('#result-photo').removeAttribute('src');
  $('#result-name').textContent = '';
});

void start();
