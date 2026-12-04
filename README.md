# DoctorQDent

Prototipo web de un consultorio dental de Lima, Perú, con más de 20 años de experiencia. Está dirigido a jóvenes y estudiantes universitarios que desean conocer atenciones, comparar precios en soles y revisar horarios por dentista antes de agendar.

Los nombres del equipo, los precios, los horarios y el correo de contacto son ilustrativos. La fotografía es una imagen generada para el prototipo. La agenda y el chat funcionan en la sesión del navegador. Recargar la página reinicia ambos.

## Qué puedes probar

- Filtrar el catálogo por prevención, ortodoncia, estética o restauración y abrir el detalle de cada servicio.
- Comparar tres planes, incluido un plan universitario, y abrir la agenda con el plan ya seleccionado.
- Consultar la disponibilidad por dentista en hora de Lima durante los próximos 14 días. Cada dentista tiene los horarios y atenciones de su perfil de ejemplo.
- Simular una cita desde el formulario con un alias o completar el recorrido con Denty. Un horario confirmado en cualquiera de los dos recorridos deja de estar disponible en ambos durante esa sesión.
- Consultar el acordeón de preguntas frecuentes y abrir los avisos de privacidad, términos y redes sociales.

## Ejecutar en local

Descomprime `doctorqdent.zip` en una carpeta propia. Puedes abrir `index.html` directamente en el navegador. Para servirlo por HTTP y probarlo en condiciones similares a un hosting, instala la versión LTS de [Node.js](https://nodejs.org/en/download/) y abre una terminal en la carpeta que contiene `index.html`.

En Windows, si usas PowerShell, estos comandos comprueban la instalación y arrancan el servidor local.

```powershell
node --version
npm.cmd --version
npx.cmd --yes serve . --listen 3000
```

En macOS o Linux usa `npx --yes serve . --listen 3000`. La primera ejecución puede descargar el servidor de desarrollo. Abre [localhost:3000](http://localhost:3000/) y presiona `Ctrl+C` en la terminal para detenerlo. Node.js y `serve` se usan únicamente para esta opción de prueba local.

## Arquitectura y archivos

El sitio usa HTML5, CSS3 y JavaScript Vanilla con scripts clásicos y rutas relativas. El navegador carga los recursos estáticos y gestiona la simulación en memoria. El sitio puede abrirse por HTTP, desde un subdirectorio o directamente como archivo.

| Archivo o carpeta | Responsabilidad |
| --- | --- |
| `index.html` | Estructura semántica de la página, navegación, formulario, diálogo y chat |
| `css/styles.css` | Paleta, tipografía, componentes generales y diseño adaptable |
| `css/chatbot.css` | Botón flotante, panel, burbujas e indicador de escritura |
| `js/main.js` | Catálogo, planes, agenda, validación, diálogos y menú móvil |
| `js/chatbot.js` | Interfaz de conversación, historial, acciones rápidas y feedback de carga |
| `js/assistant-service.js` | Datos de ejemplo, agenda compartida, configuración de Denty y respuestas simuladas |
| `assets/images/` | Fotografía ilustrativa optimizada en WebP |
| `assets/icons/` | Iconos locales en SVG |
| `README.md` | Uso, publicación y futura integración |

Denty identifica palabras clave, normaliza acentos y responde con información del catálogo y las preguntas frecuentes. Puedes elegir sugerencias, escribir una pregunta o enviar con Enter. Mientras prepara la respuesta, el botón de envío se desactiva durante un intervalo de 800 a 1500 ms. El historial conserva mensajes con `role` (`user` o `assistant`) y `content`. Minimizar o cerrar conserva la conversación abierta. El botón de reinicio comienza una conversación nueva y deja las citas de prueba de la sesión en la agenda.

## Subir a GitHub desde la terminal

Instala [Git](https://git-scm.com/install/windows) y [GitHub CLI](https://cli.github.com/). En Windows también puedes instalarlos con Winget. Abre una nueva terminal al terminar para actualizar el PATH.

```powershell
winget install --id Git.Git -e
winget install --id GitHub.cli -e
```

Desde la carpeta de `index.html`, inicia sesión en GitHub y configura la firma de tus commits. En el asistente de `gh auth login`, selecciona GitHub.com, HTTPS y la autenticación en navegador.

```bash
git --version
gh --version
gh auth login
gh auth setup-git
git config --global user.name "Tu nombre"
git config --global user.email "tu-correo-de-commits"
git init -b main
git add .
git commit -m "Crea el prototipo de DoctorQDent"
gh repo create doctorqdent --private --source=. --remote=origin --push
```

Usa tu correo verificado de GitHub o el correo privado de tipo `noreply` que GitHub muestra en la configuración de tu cuenta. El comando crea el repositorio remoto con los archivos del ZIP en la raíz. Consulta las opciones de visibilidad en el [manual de GitHub CLI](https://cli.github.com/manual/gh_repo_create).

## Publicar en Vercel

En el panel de Vercel, selecciona **Add New → Project**, conecta tu cuenta de GitHub y elige **Import** en el repositorio `doctorqdent`. Autoriza el acceso de la integración al repositorio si GitHub lo solicita. Configura el proyecto como sigue y presiona **Deploy**.

| Campo | Valor |
| --- | --- |
| Framework Preset | Other |
| Root Directory | Raíz del repositorio (`./`) |
| Build Command | Activa Override y deja el campo vacío |
| Output Directory | `.` |
| Install Command | Deja el campo vacío |
| Environment Variables | Ninguna |

Verifica la URL HTTPS del despliegue y comprueba que la rama de producción sea `main`. Consulta la [configuración de build](https://vercel.com/docs/builds/configure-a-build) y la [integración con Git](https://vercel.com/docs/git).

Vercel Hobby está reservado para uso personal o no comercial. Este prototipo educativo puede utilizar dicho plan dentro de sus límites. Para usar el sitio en la operación comercial de un consultorio, revisa el plan correspondiente y los [términos de Vercel](https://vercel.com/legal/terms).

Para publicar cambios, edita los archivos y ejecuta estos comandos desde la raíz. Vercel desplegará la nueva versión si la integración está activa y `main` sigue configurada como rama de producción.

```bash
git add .
git commit -m "Actualiza DoctorQDent"
git push origin main
```

Para GitHub Pages, en un repositorio y plan que admitan Pages, selecciona **Settings → Pages → Deploy from a branch** y usa `main` con `/(root)`. Las rutas relativas mantienen la carga de recursos bajo el subdirectorio del repositorio.

## Conectar Denty a un LLM

El punto de integración es `getAssistantResponse(message, history, session)` en `js/assistant-service.js`. `history` incluye el mensaje que se acaba de enviar. El contrato de respuesta tiene `content` como texto, `suggestions` como arreglo de textos, `session` como estado opcional del flujo de citas y `appointment` como la solicitud opcional de confirmar una cita de prueba.

En la siguiente etapa, crea un endpoint de backend que reciba la conversación y el estado necesarios. Sustituye el transporte simulado de `getAssistantResponse` por una solicitud `fetch` a ese endpoint. Si frontend y backend se publican bajo el mismo prefijo, una ruta como `./api/chat` puede resolverse desde la raíz del prototipo. Valida la respuesta y transforma los datos al contrato que consume `chatbot.js`. Para una primera integración, puedes conservar el flujo local de citas y usar el modelo para las consultas informativas. Una agenda real requeriría un backend que verifique vacantes, autorice cada operación y confirme la cita de forma transaccional.

Guarda las credenciales del proveedor en el backend. Aplica límites de solicitudes y de tamaño, valida los mensajes y cualquier acción propuesta por el modelo, y minimiza los datos enviados y almacenados. El navegador presenta las respuestas como texto.
