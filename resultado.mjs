import { comicWord } from './comic.mjs';

const $ = selector => document.querySelector(selector);
const params = new URLSearchParams(location.hash.slice(1));
const token = params.get('clave');
const mediaKey = params.get('familia');
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const button = $('#join');
const status = $('#participation-status');
const dialog = $('#result');
const audio = $('#demo-track');
const toggle = $('#audio-toggle');
let photo;
let soundtrack;
let assigned;

function decodeKey(value) {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='), char => char.charCodeAt(0));
}

async function decrypt(packet, rawKey) {
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(0, 12) }, key, packet.slice(12));
  return JSON.parse(new TextDecoder().decode(plaintext).replace(/\0+$/, ''));
}

async function load() {
  if (!tokenPattern.test(token ?? '') || !tokenPattern.test(mediaKey ?? '')) {
    status.textContent = 'Abre el enlace privado completo que te enviaron.';
    return;
  }
  status.textContent = 'Cargando tu resultado…';
  try {
    const rawKey = decodeKey(token);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', rawKey));
    const id = btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const [resultResponse, mediaResponse] = await Promise.all([
      fetch('./resultados-familia.json'), fetch('./familia-cifrada.bin'),
    ]);
    if (!resultResponse.ok || !mediaResponse.ok) throw new Error();
    const encrypted = (await resultResponse.json()).results[id];
    if (!encrypted) throw new Error();
    const packet = Uint8Array.from(atob(encrypted), char => char.charCodeAt(0));
    const [result, media] = await Promise.all([
      decrypt(packet, rawKey),
      mediaResponse.arrayBuffer().then(data => decrypt(new Uint8Array(data), decodeKey(mediaKey))),
    ]);
    photo = media.photos[result.recipient];
    soundtrack = media.audio;
    if (typeof result.participant !== 'string' || !photo || !soundtrack) throw new Error();
    assigned = result.recipient;
    $('#title').textContent = `Tu enlace, ${result.participant}`;
    button.disabled = false;
    status.textContent = '';
  } catch {
    status.textContent = 'No se pudo abrir el resultado. Revisa que tengas el enlace completo.';
  }
}

$('#demo-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!assigned) return;
  const image = $('#result-photo');
  image.src = photo;
  image.alt = `Foto de ${assigned}`;
  $('#result-name').textContent = assigned;
  $('#result-word').textContent = comicWord(assigned);
  audio.src = soundtrack;
  void audio.play().catch(updateAudioButton);
  dialog.showModal();
});

function updateAudioButton() {
  toggle.textContent = audio.paused ? 'Reanudar audio' : 'Pausar audio';
}

for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, updateAudioButton);
toggle.addEventListener('click', () => {
  if (audio.paused) void audio.play().catch(() => {});
  else audio.pause();
});
dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  $('#result-photo').removeAttribute('src');
  $('#result-name').textContent = '';
  $('#result-word').textContent = '';
});

void load();
