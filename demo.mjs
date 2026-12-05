import { comicWord, connectMotionControl } from './comic.mjs';

const form = document.querySelector('#demo-form');
const dialog = document.querySelector('#result');
const photo = dialog.querySelector('#result-photo');
const audio = dialog.querySelector('#demo-track');
const status = dialog.querySelector('#demo-status');
let photoURL;
let audioURL;

connectMotionControl(dialog);
dialog.classList.add('demo-result');

form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  const name = form.querySelector('#demo-name').value;
  const imageFile = form.querySelector('#demo-photo').files[0];
  const audioFile = form.querySelector('#demo-audio').files[0];
  status.textContent = '';
  dialog.querySelector('#result-name').textContent = name;
  dialog.querySelector('#result-word').textContent = comicWord(name);
  if (imageFile) photoURL = URL.createObjectURL(imageFile);
  const source = photoURL ?? window.demoMedia?.photos[name];
  photo.hidden = !source;
  photo.alt = source ? `Foto de ${name}` : '';
  if (source) photo.src = source;
  if (audioFile) audioURL = URL.createObjectURL(audioFile);
  const track = audioURL ?? window.demoMedia?.audio;
  audio.hidden = !track;
  if (track) {
    audio.src = track;
    try { await audio.play(); }
    catch { status.textContent = 'Puedes iniciar el audio desde el reproductor.'; }
  }
  dialog.showModal();
  button.disabled = false;
});

dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  photo.removeAttribute('src');
  if (photoURL) URL.revokeObjectURL(photoURL);
  if (audioURL) URL.revokeObjectURL(audioURL);
  photoURL = audioURL = undefined;
});
