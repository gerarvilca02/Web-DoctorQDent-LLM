# DoctorQDent — Plataforma web con asistente virtual "Denty"

Prototipo funcional de sitio web para **DoctorQDent**, un consultorio dental en Lima, Perú, con más de 20 años de experiencia. El sitio informa sobre servicios, planes y precios, muestra la agenda de cada dentista, permite reservar citas simuladas e incluye un asistente virtual (**Denty**) con respuestas predefinidas. Su arquitectura está lista para conectarse más adelante a un LLM.

> ⚠️ **Prototipo educativo.** Todos los datos (precios, dentistas, dirección, teléfonos, testimonios) son **ficticios**. No se procesan pagos, no se envían datos a ningún servidor y las reservas se guardan solo en el navegador del usuario.

---

## 1. Contexto del negocio

| | |
|---|---|
| **Negocio** | DoctorQDent, consultorio dental |
| **Ubicación** | Lima, Perú (dirección referencial) |
| **Experiencia** | Más de 20 años (desde 2005) |
| **Propuesta** | Servicio personalizado, precios claros y planes para estudiantes |
| **Público objetivo** | Jóvenes y estudiantes universitarios |
| **Identidad visual** | Profesional, moderna, minimalista, *material design* 2D. Azules, blancos y plateados |

### Objetivo de la plataforma
Informar a los pacientes sobre tipos de atención, planes, precios y servicios, y permitirles **agendar una cita** revisando la disponibilidad de cada dentista.

---

## 2. Funcionalidades implementadas

**Sitio web**
- Barra de navegación fija, con resaltado de la sección activa y menú tipo hamburguesa en móviles.
- Hero con propuesta de valor, contadores animados, ilustración y botones de acción.
- Franja de promociones con acceso al simulador de presupuesto.
- **Servicios** (12): tarjetas con ícono, descripción, características, beneficio, precio normal y para estudiantes. Incluye **buscador**, **filtros por categoría** y **ventana de detalle**.
- **Planes** (3): selector mensual/anual (con 2 meses gratis en el anual), **tabla comparativa** desplegable y formulario de solicitud con validación.
- **Funcionalidades**: tarjetas que abren cada herramienta (agenda, simulador, consulta de cita, comparación, chat y recomendación).
- **Agenda online** en 4 pasos: especialista (con filtro por especialidad), fecha (14 días), hora (libre u ocupada) y datos del paciente con validación. Muestra un resumen en vivo y entrega un **código de reserva** (`DQD-1234`).
- **Consulta y cancelación de citas** por código, con diálogo de confirmación.
- **Simulador de presupuesto**: elección de tratamientos, descuento universitario (15 %) y cuotas sin intereses.
- Beneficios, sección "Nosotros" y testimonios (ficticios).
- **Preguntas frecuentes** en acordeón accesible, con buscador.
- Pie de página con contacto, horarios, enlaces rápidos, redes, boletín (con validación), política de privacidad y términos (en ventanas modales).
- Notificaciones (*toasts*), estados de carga en botones, botón "volver arriba" y animaciones al hacer scroll (desactivadas si el usuario activó la opción de reducir movimiento).

**Asistente virtual Denty**
- Botón flotante con animación de pulso, contador de aviso y mensaje contextual «¿Necesitas ayuda?».
- Ventana con avatar, indicador "En línea", botones de **nueva conversación**, **minimizar** y **cerrar** (este último pide confirmación porque borra el historial).
- Burbujas diferenciadas: usuario a la derecha, asistente a la izquierda; hora en cada mensaje.
- Indicador animado "Denty está escribiendo…", desplazamiento automático y envío con **Enter** (Shift + Enter para un salto de línea).
- Sugerencias rápidas que se envían como mensaje del usuario.
- El historial se conserva al minimizar (y al recargar la pestaña, gracias a `sessionStorage`).
- En móviles, la ventana ocupa toda la pantalla sin desbordarse.

---

## 3. Tecnologías

- **HTML5** semántico con atributos ARIA.
- **CSS3** con variables (*design tokens*), Grid, Flexbox y animaciones.
- **JavaScript Vanilla** (sin frameworks ni dependencias que instalar).
- **Google Fonts**: *Plus Jakarta Sans* (títulos) e *Inter* (texto).
- **Lucide Icons** por CDN. Los íconos del chatbot son SVG integrados, así que el chat funciona aunque el CDN no cargue.
- Ilustraciones **SVG locales** en `assets/`.

---

## 4. Arquitectura

```
┌──────────────────────────── Navegador ─────────────────────────────┐
│                                                                    │
│  index.html ── styles.css / chatbot.css                            │
│                                                                    │
│  main.js ............ interacciones generales (servicios, planes,  │
│       │               agenda, modales, FAQ, formularios)           │
│       │ usa                                                        │
│       ▼                                                            │
│  assistant-service.js                                              │
│   ├─ ASSISTANT_CONFIG ...... configuración del asistente           │
│   ├─ BUSINESS_DATA ......... servicios, planes, dentistas          │
│   ├─ MockBackend ........... agenda y reservas (localStorage)      │
│   ├─ MockResponseEngine .... intenciones + flujos conversacionales │
│   ├─ ApiClient ............. fetch() al backend (futuro)           │
│   └─ getAssistantResponse(message, history)  ◄── punto único       │
│       ▲                                                            │
│       │ llama                                                      │
│  chatbot.js                                                        │
│   ├─ ConversationStore ..... historial [{ role, content }]         │
│   ├─ ChatView .............. renderizado seguro (textContent)      │
│   └─ ChatController ........ captura, carga, errores, reintentos   │
└────────────────────────────────────────────────────────────────────┘
```

**Arquitectura futura con un LLM:**

```
Usuario → Interfaz web → API Backend → LLM o agente de IA → API Backend → Interfaz web
```

### Orden de carga de los scripts
```html
<script src="https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js" defer></script>
<script src="./js/assistant-service.js" defer></script>  <!-- datos + servicio -->
<script src="./js/chatbot.js" defer></script>            <!-- interfaz del chat -->
<script src="./js/main.js" defer></script>               <!-- resto del sitio -->
```

---

## 5. Estructura de carpetas

```text
proyecto/
├── index.html
├── css/
│   ├── styles.css          # estilos generales, variables y responsive
│   └── chatbot.css         # estilos del asistente virtual
├── js/
│   ├── main.js             # interacciones generales de la plataforma
│   ├── chatbot.js          # interfaz del chat e historial de conversación
│   └── assistant-service.js# motor simulado, datos y futura integración con API
├── assets/
│   ├── images/             # ilustraciones SVG (hero, consultorio, dentistas, Denty)
│   └── icons/              # logo y favicon
└── README.md
```

Todas las rutas internas son **relativas** (`./css/...`, `./assets/...`, `../assets/...` desde CSS). No hay rutas absolutas, `localhost`, ni archivos fuera del proyecto.

---

## 6. Ejecutar localmente

No requiere instalación ni compilación.

**Opción A (la más rápida):** haz doble clic en `index.html` para abrirlo en tu navegador.

**Opción B (recomendada, se comporta igual que en producción):** levanta un servidor estático en la carpeta del proyecto:

```bash
# Con Python 3
python -m http.server 8080
# Luego abre http://localhost:8080
```

o usa la extensión **Live Server** de VS Code.

> Se necesita Internet para cargar las fuentes y los íconos desde sus CDN. Sin conexión, la página sigue funcionando con fuentes del sistema.

---

## 7. Cómo funciona el chatbot simulado

1. El usuario escribe o pulsa una sugerencia → `chatbot.js` valida el mensaje (no vacío, máximo 500 caracteres) y **bloquea nuevos envíos** mientras se procesa.
2. Se guarda en el historial como `{ role: "user", content }` y se muestra con `textContent` (nunca como HTML).
3. Se llama a `getAssistantResponse(message, history)`, que en modo **mock**:
   - espera entre **800 y 1500 ms** (mientras tanto se ve el indicador de escritura);
   - normaliza el texto (minúsculas, sin tildes) y **detecta la intención** con palabras clave ponderadas (saludo, servicios, precios, planes, promociones, horarios, ubicación, pagos, urgencias, miedo al dentista, preguntas frecuentes, etc.);
   - detecta servicios, planes o dentistas mencionados;
   - gestiona **flujos con estado**: reserva de cita paso a paso, recomendación personalizada, consulta y cancelación de citas por código;
   - devuelve `{ content, suggestions, action? }`.
4. Si no reconoce la consulta, responde con un mensaje genérico y opciones. Tras dos intentos fallidos, ofrece canales de contacto.
5. Si ocurre un error, se muestra un mensaje con el botón **Reintentar**. Para probarlo, escribe `#error` en el chat.

Las reservas hechas desde el chat usan la misma agenda simulada que la web: aparecen como ocupadas en la sección Agenda y se pueden consultar con su código.

Escribe «salir» o «cancelar» en cualquier momento para abandonar un flujo. Ejemplos para probar: *"¿cuánto cuesta el blanqueamiento?"*, *"quiero agendar con la Dra. Valeria"*, *"me duele una muela"*, *"tengo miedo al dentista"*, *"DQD-1234"*, *"quiero simular un presupuesto"*.

---

## 8. Publicar en GitHub

### 8.1 Crear el repositorio
1. Entra a [github.com](https://github.com) e inicia sesión.
2. Haz clic en **New repository**.
3. Ponle un nombre (por ejemplo `doctorqdent-web`), elige *Public* o *Private* y **no** agregues README (ya existe).
4. Pulsa **Create repository**.

### 8.2 Subir los archivos

**Opción A: desde la web.** En el repositorio vacío, pulsa **uploading an existing file**, arrastra **el contenido** de la carpeta del proyecto (que `index.html` quede en la raíz) y pulsa **Commit changes**.

**Opción B: con Git.**
```bash
cd ruta/a/la/carpeta-del-proyecto
git init
git add .
git commit -m "Primera versión del sitio DoctorQDent"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/doctorqdent-web.git
git push -u origin main
```

---

## 9. Desplegar en Vercel

1. Entra a [vercel.com](https://vercel.com) e inicia sesión con tu cuenta de GitHub.
2. Pulsa **Add New… → Project** e importa el repositorio `doctorqdent-web`.
3. Configura:

| Opción | Valor |
|---|---|
| Framework Preset | **Other** |
| Root Directory | `./` |
| Build Command | *(vacío)* |
| Output Directory | `.` |
| Install Command | *(vacío)* |
| Environment Variables | *(ninguna)* |

4. Pulsa **Deploy**. En unos segundos tendrás una URL tipo `https://doctorqdent-web.vercel.app` con HTTPS.

No se necesita `package.json` ni `vercel.json`: es un sitio 100 % estático.

> **Sobre el plan gratuito:** el plan **Vercel Hobby** está pensado para proyectos personales y **no comerciales**. Sirve para este prototipo educativo dentro de los límites de ese plan. Para un uso comercial real, el consultorio debería pasar a un plan de pago (por ejemplo, Pro).

### Actualizar la página después de publicarla
Cada `push` a la rama `main` dispara un nuevo despliegue automático:
```bash
git add .
git commit -m "Actualizo precios de servicios"
git push
```
Si subes cambios desde la web de GitHub, el despliegue también es automático. Puedes seguir el estado en el panel de Vercel (pestaña *Deployments*).

---

## 10. Reemplazar las respuestas simuladas por un LLM

La interfaz **no necesita cambios**. Solo se modifica la capa de servicio y se crea un backend.

### Paso 1: crear un backend
Crea un endpoint propio (por ejemplo, una *Vercel Serverless Function* en `api/chat.js`, o un servidor en Node, Python u otro lenguaje) con este contrato:

```http
POST /api/chat
Content-Type: application/json

{
  "message": "¿Cuánto cuesta el blanqueamiento?",
  "history": [
    { "role": "user", "content": "Hola" },
    { "role": "assistant", "content": "¡Hola! Soy Denty..." }
  ]
}
```

Respuesta esperada:
```json
{
  "reply": "El blanqueamiento LED cuesta S/ 450...",
  "suggestions": ["Agendar blanqueamiento", "Ver planes"]
}
```

El backend:
1. Lee la clave del proveedor desde una **variable de entorno** (nunca desde el frontend).
2. Construye el *system prompt* con la identidad de Denty (`ASSISTANT_CONFIG`) y los datos del negocio (`BUSINESS_DATA`, idealmente desde una base de datos).
3. Envía `history` + `message` al LLM. El historial ya tiene el formato `role` / `content` con roles `user` y `assistant`, y empieza siempre con un mensaje del usuario (la bienvenida local no se incluye).
4. Opcionalmente expone *tools* al modelo (consultar disponibilidad, crear o cancelar reservas) que llaman a tu base de datos real.
5. Devuelve `{ reply, suggestions }`.

Ejemplo mínimo de función serverless (pseudocódigo orientativo):
```js
// api/chat.js  (se ejecuta en el servidor, NO en el navegador)
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { message, history = [] } = req.body || {};
  if (typeof message !== "string" || !message.trim() || message.length > 500) {
    return res.status(400).json({ error: "Mensaje inválido" });
  }
  const reply = await callYourLLM({
    apiKey: process.env.LLM_API_KEY,          // variable de entorno en Vercel
    system: "Eres Denty, asistente de DoctorQDent...",
    messages: [...history.slice(-20), { role: "user", content: message }]
  });
  res.status(200).json({ reply, suggestions: [] });
}
```

### Paso 2: activar el modo API en el frontend
En `js/assistant-service.js`:
```js
const ASSISTANT_CONFIG = Object.freeze({
  // ...
  mode: "api",                       // antes: "mock"
  api: { endpoint: "./api/chat", timeoutMs: 20000 }
});
```
Con eso, `getAssistantResponse()` usa `ApiClient.send()`, que hace el `fetch()` con *timeout*, valida la respuesta y lanza errores que la interfaz ya sabe mostrar (con el botón Reintentar). El indicador de escritura, el historial y las sugerencias siguen funcionando igual.

> Si agregas `api/` con funciones serverless, Vercel las detecta solas. A partir de ese momento, sí tendrás que configurar las variables de entorno del proveedor del LLM en el panel de Vercel.

---

## 11. Seguridad

**En este prototipo**
- No hay claves de API, tokens ni credenciales en el código.
- No se usan datos personales reales y no se piden datos financieros ni sensibles.
- Todo el texto dinámico (mensajes del usuario y del asistente, resultados) se inserta con `textContent` o `createElement`. Nunca se usa `innerHTML` con datos del usuario.
- Los formularios validan nombre, correo, celular peruano (9 dígitos), campos obligatorios y aceptación de la política.
- Todas las operaciones (reservas, cancelaciones, solicitudes de plan, boletín) están señaladas como **demostración**.
- Cada módulo de `main.js` se inicia de forma aislada (`safeInit`), para que un error en uno no rompa el resto de la página.

**Para la futura integración con un LLM**
- Guarda las credenciales del proveedor **solo en el backend** (variables de entorno), nunca en archivos JavaScript del navegador.
- Valida y limita en el servidor la longitud del mensaje y del historial (por ejemplo, los últimos 20 mensajes).
- Aplica *rate limiting* por IP o por sesión para evitar abusos y costos inesperados.
- Configura CORS para aceptar solo el dominio del sitio.
- Trata la salida del modelo como texto no confiable: sigue mostrándola con `textContent`.
- Usa *prompts* de sistema que limiten al asistente al dominio del consultorio y le impidan dar diagnósticos médicos definitivos.
- Si el asistente crea reservas reales, valida cada operación en el backend (disponibilidad y datos) y no confíes solo en el modelo.
- Cumple la **Ley N.° 29733** de Protección de Datos Personales del Perú: informa qué datos se guardan, con qué fin y cuánto tiempo.

---

## 12. Lista de verificación

- [x] `index.html` en la raíz y rutas relativas en todos los recursos internos.
- [x] Sin dependencias de compilación, instalación ni variables de entorno.
- [x] Compatible con Vercel (preset *Other*) y GitHub Pages.
- [x] Diseño responsive (escritorio, tablet y móvil).
- [x] Chatbot: abrir, minimizar (conserva historial), cerrar, nueva conversación, indicador de escritura, Enter para enviar, sin envíos vacíos ni duplicados, manejo de errores.
- [x] Sin credenciales ni datos personales reales.

---

© DoctorQDent: prototipo con fines educativos y demostrativos.
