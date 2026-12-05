# Sorteo Secreto

Miniweb para un sorteo familiar con exclusiones por pareja y una revelación animada. Funciona en GitHub Pages con HTML, CSS y JavaScript, sin servidor de aplicación.

## Probar en tu computadora

Desde esta carpeta ejecuta `python -m http.server 8000` y abre `http://localhost:8000`. El navegador requiere HTTPS o localhost para usar Web Crypto. En la pantalla principal abre **Probar la animación**. Puedes cargar una foto y un audio de prueba desde el dispositivo. Ambos archivos se reproducen localmente en el navegador.

## Publicar por primera vez

1. Crea un repositorio en GitHub llamado `Intercambio` y sube a la raíz `index.html`, `styles.css`, `app.mjs`, `comic.mjs`, `draw.mjs`, `.nojekyll`, `.gitignore` y este README.
2. En **Settings → Pages**, elige **Deploy from a branch** y selecciona `main` y `/(root)`. Guarda y espera a que GitHub muestre el enlace publicado.
3. Comparte ese enlace con tu familia para que use **Inscribirme**. Cada persona escribe su nombre, elige una foto, te envía `mi-inscripcion.json` y guarda `mi-llave-privada.json` para sí misma. Si hay nombres iguales, usen un apellido o apodo.
4. En **Organizar**, carga todas las inscripciones juntas y agrega una fila por pareja. El sorteo excluye a cada persona de su propio resultado y a ambas personas de cada pareja entre sí. Cada participante queda asignado a una sola persona y aparece una sola vez como resultado.
5. Descarga `sorteo.json` y súbelo a la raíz de la misma rama. Una vez publicado, cada persona escribe su nombre en la página principal y toca **Ver quién me tocó**. En otro navegador, puede cargar su llave de respaldo.

## Privacidad del sorteo

La foto y el nombre de cada destinatario se cifran en el navegador al generar el sorteo. El sitio descarga el resultado cifrado y cada llave privada abre su propia asignación. Publica únicamente `sorteo.json` junto al código del sitio. Mantén fuera del repositorio las inscripciones con fotos y las llaves privadas.

El navegador que ejecuta el sorteo calcula las asignaciones antes de cifrarlas. Para que quien organiza tampoco pueda acceder a ese cálculo mediante herramientas de depuración, pídele a una persona de confianza que ejecute el sorteo y te entregue únicamente `sorteo.json`.
