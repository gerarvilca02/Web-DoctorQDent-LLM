/* ==========================================================================
   DoctorQDent — assistant-service.js
   --------------------------------------------------------------------------
   Capa de "servicio" del asistente. NO toca el DOM.

   Contenido:
     1. ASSISTANT_CONFIG ...... configuración del asistente (nombre, modo, API)
     2. BUSINESS_DATA ......... base de conocimiento ficticia del negocio
     3. Utils ................. normalización de texto, fechas, formato de precios
     4. MockBackend ........... agenda y reservas simuladas (localStorage)
     5. MockResponseEngine .... motor de respuestas simuladas (intenciones + flujos)
     6. ApiClient ............. comunicación FUTURA con un backend (fetch)
     7. getAssistantResponse .. punto único para obtener la respuesta del asistente

   Para conectar un LLM en el futuro basta con cambiar ASSISTANT_CONFIG.mode
   a "api" y apuntar ASSISTANT_CONFIG.api.endpoint a tu backend. La interfaz
   (chatbot.js) no necesita cambios.

   ⚠️ Nunca coloques claves de API en este archivo: todo lo que está aquí
   es público en el navegador. Las credenciales viven solo en el backend.
   ========================================================================== */
(function (global) {
  "use strict";

  const DQD = (global.DQD = global.DQD || {});

  /* ------------------------------------------------------------------------
     1. CONFIGURACIÓN DEL ASISTENTE
     ------------------------------------------------------------------------ */
  const ASSISTANT_CONFIG = Object.freeze({
    name: "Denty",
    role: "Asistente virtual de DoctorQDent",
    personality: "amable y juguetón",
    tone: "casual y amistoso",
    goal: "Informar sobre atenciones, planes, precios y servicios, y ayudar a agendar citas.",
    /** "mock" = respuestas simuladas locales | "api" = backend propio (futuro) */
    mode: "mock",
    /** Retardo artificial (ms) para simular procesamiento en modo mock */
    typingDelay: { min: 800, max: 1500 },
    maxMessageLength: 500,
    /** Cuántos mensajes del historial se enviarían al backend */
    historyWindow: 20,
    api: {
      // Ruta RELATIVA a tu backend (por ejemplo, una función serverless /api/chat).
      endpoint: "./api/chat",
      timeoutMs: 20000
    },
    welcome: {
      content:
        "¡Hola! Soy **Denty** 🦷✨, el asistente virtual de DoctorQDent.\n" +
        "Puedo contarte sobre nuestros servicios, planes y precios, y ayudarte a **agendar una cita** en minutos.\n" +
        "¿Por dónde empezamos?",
      suggestions: [
        "¿Qué servicios ofrecen?",
        "Ver planes para estudiantes",
        "Quiero agendar una cita",
        "¿Tienen promociones?",
        "Necesito una recomendación"
      ]
    }
  });

  /* ------------------------------------------------------------------------
     2. DATOS DEL NEGOCIO (ficticios)
     ------------------------------------------------------------------------ */
  const BUSINESS_DATA = {
    name: "DoctorQDent",
    founded: 2005,
    founder: "Dr. Ricardo Quiroga",
    studentDiscount: 0.15,
    address: "Calle Los Cedros 245, San Isidro, Lima (dirección referencial)",
    phone: "(01) 555-0198",
    whatsapp: "+51 900 000 123",
    email: "hola@doctorqdent.example",
    hours: [
      { days: "Lunes a viernes", time: "9:00 a. m. – 8:00 p. m." },
      { days: "Sábados", time: "9:00 a. m. – 2:00 p. m." },
      { days: "Domingos y feriados", time: "Cerrado" }
    ],
    paymentMethods: ["Efectivo", "Tarjetas de débito y crédito", "Yape", "Plin", "Hasta 6 cuotas sin intereses"],

    categories: {
      prevencion: "Prevención",
      estetica: "Estética",
      ortodoncia: "Ortodoncia",
      tratamientos: "Tratamientos"
    },

    services: [
      {
        id: "evaluacion", name: "Evaluación + radiografía digital", category: "prevencion", icon: "clipboard-check",
        short: "Revisión completa con radiografía panorámica y plan de tratamiento por escrito.",
        features: ["Examen clínico completo", "Radiografía panorámica digital", "Plan de tratamiento con precios"],
        benefit: "Sabes exactamente qué necesitas y cuánto costará, sin sorpresas.",
        price: 60, from: false, duration: "40 min", sessions: "1 sesión", badge: "Ideal para empezar",
        keywords: ["evaluacion", "chequeo", "revision", "radiografia", "diagnostico", "control", "consulta general"]
      },
      {
        id: "limpieza", name: "Limpieza dental profunda", category: "prevencion", icon: "sparkles",
        short: "Profilaxis y destartraje con ultrasonido para eliminar sarro y manchas superficiales.",
        features: ["Destartraje con ultrasonido", "Pulido y aplicación de flúor", "Consejos de higiene personalizados"],
        benefit: "Encías sanas, aliento fresco y dientes más brillantes desde la primera sesión.",
        price: 120, from: false, duration: "45 min", sessions: "1 sesión", badge: "Promo diciembre",
        keywords: ["limpieza", "profilaxis", "sarro", "destartraje", "sarro", "limpiar"]
      },
      {
        id: "resinas", name: "Curaciones con resina estética", category: "tratamientos", icon: "paintbrush",
        short: "Tratamos caries con resina del color de tu diente, sin metales visibles.",
        features: ["Resina fotocurada de alta estética", "Anestesia computarizada", "Garantía de 1 año"],
        benefit: "Detienes la caries a tiempo y nadie notará la curación.",
        price: 90, from: true, duration: "30–45 min", sessions: "1 sesión por pieza", badge: null,
        keywords: ["resina", "curacion", "caries", "empaste", "calza", "tapadura", "picado"]
      },
      {
        id: "blanqueamiento", name: "Blanqueamiento LED", category: "estetica", icon: "sun",
        short: "Aclara varios tonos tu sonrisa en una sola cita con luz LED de última generación.",
        features: ["Evaluación previa del esmalte", "Gel de concentración controlada", "Kit de mantenimiento para casa"],
        benefit: "Una sonrisa notablemente más blanca en solo 60 minutos.",
        price: 450, from: false, duration: "60 min", sessions: "1 sesión", badge: "Más pedido",
        keywords: ["blanqueamiento", "blanquear", "blancos", "amarillos", "manchas", "aclarar", "blanco"]
      },
      {
        id: "carillas", name: "Carillas de resina", category: "estetica", icon: "smile",
        short: "Corrige forma, color y pequeños espacios entre dientes de forma mínimamente invasiva.",
        features: ["Diseño de sonrisa digital", "Sin desgaste agresivo", "Resultado natural"],
        benefit: "Transformas tu sonrisa sin tratamientos largos.",
        price: 280, from: true, duration: "60 min por pieza", sessions: "1–2 sesiones", badge: null,
        keywords: ["carilla", "carillas", "diseno de sonrisa", "forma de los dientes", "espacios"]
      },
      {
        id: "brackets", name: "Ortodoncia con brackets", category: "ortodoncia", icon: "smile-plus",
        short: "Brackets metálicos o estéticos para alinear tus dientes con controles mensuales.",
        features: ["Estudio ortodóntico incluido", "Brackets metálicos o de zafiro", "Controles mensuales"],
        benefit: "Cuota inicial accesible y mensualidades desde S/ 150.",
        price: 2900, from: true, duration: "12–24 meses", sessions: "Control mensual", badge: "Financiamiento",
        keywords: ["bracket", "brackets", "ortodoncia", "frenillos", "chuecos", "torcidos", "alinear", "fierros"]
      },
      {
        id: "alineadores", name: "Alineadores invisibles", category: "ortodoncia", icon: "gem",
        short: "Ortodoncia transparente y removible, planificada digitalmente con escáner 3D.",
        features: ["Escaneo intraoral 3D", "Simulación del resultado final", "Removibles y casi invisibles"],
        benefit: "Alineas tu sonrisa sin que nadie lo note en clases o en tus fotos.",
        price: 6900, from: true, duration: "6–18 meses", sessions: "Control cada 6–8 semanas", badge: null,
        keywords: ["alineador", "alineadores", "invisalign", "invisible", "transparente", "placas transparentes"]
      },
      {
        id: "endodoncia", name: "Endodoncia", category: "tratamientos", icon: "activity",
        short: "Tratamiento de conducto para salvar piezas con caries profunda o infección.",
        features: ["Localizador apical electrónico", "Instrumentación rotatoria", "Control radiográfico"],
        benefit: "Eliminas el dolor y conservas tu diente natural.",
        price: 350, from: true, duration: "60–90 min", sessions: "1–2 sesiones", badge: null,
        keywords: ["endodoncia", "conducto", "nervio", "matar el nervio", "pulpa"]
      },
      {
        id: "cordales", name: "Extracción de muelas del juicio", category: "tratamientos", icon: "syringe",
        short: "Cirugía de terceras molares con técnica mínimamente invasiva y control del dolor.",
        features: ["Evaluación con radiografía", "Anestesia local efectiva", "Control post operatorio incluido"],
        benefit: "Evitas dolor, infecciones y que tus dientes se muevan.",
        price: 250, from: true, duration: "45–60 min", sessions: "1 sesión + control", badge: null,
        keywords: ["muela del juicio", "muelas del juicio", "cordal", "cordales", "extraccion", "sacar muela", "tercera molar"]
      },
      {
        id: "implantes", name: "Implantes dentales", category: "tratamientos", icon: "component",
        short: "Reemplaza piezas perdidas con implantes de titanio y corona de porcelana.",
        features: ["Planificación con tomografía", "Implante de titanio certificado", "Corona de porcelana"],
        benefit: "Recuperas función y estética como un diente natural.",
        price: 2800, from: true, duration: "3–6 meses", sessions: "Varias etapas", badge: null,
        keywords: ["implante", "implantes", "perdi un diente", "diente perdido", "corona", "protesis"]
      },
      {
        id: "bruxismo", name: "Placa para bruxismo", category: "tratamientos", icon: "moon",
        short: "Férula miorrelajante a medida para quienes aprietan o rechinan los dientes.",
        features: ["Diseño a medida", "Material resistente y cómodo", "Ajustes incluidos"],
        benefit: "Protege tus dientes y reduce dolores de cabeza por estrés (¡hola, exámenes finales!).",
        price: 380, from: false, duration: "2 citas", sessions: "Toma de medidas + entrega", badge: null,
        keywords: ["bruxismo", "rechino", "aprieto los dientes", "placa", "ferula", "estres"]
      },
      {
        id: "urgencias", name: "Atención de urgencias", category: "tratamientos", icon: "siren",
        short: "Espacios diarios para dolor intenso, golpes o piezas fracturadas.",
        features: ["Atención el mismo día", "Alivio inmediato del dolor", "Diagnóstico y plan de acción"],
        benefit: "No esperas días con dolor: te atendemos hoy.",
        price: 80, from: false, duration: "30–45 min", sessions: "1 sesión", badge: null,
        keywords: ["urgencia", "emergencia"]
      }
    ],

    plans: [
      {
        id: "esencial", name: "Plan Esencial U", icon: "shield", monthly: 39, featured: false,
        description: "Lo básico para mantener tu sonrisa sana todo el año.",
        features: [
          { text: "2 limpiezas profundas al año", on: true },
          { text: "Evaluación + radiografía anual", on: true },
          { text: "10% de descuento en tratamientos", on: true },
          { text: "Urgencias con 50% de descuento", on: true },
          { text: "Resinas incluidas", on: false },
          { text: "Blanqueamiento", on: false }
        ]
      },
      {
        id: "sonrisa", name: "Plan Sonrisa+", icon: "smile", monthly: 69, featured: true, ribbon: "⭐ Favorito de estudiantes",
        description: "El equilibrio perfecto entre prevención y estética.",
        features: [
          { text: "2 limpiezas profundas al año", on: true },
          { text: "Evaluaciones ilimitadas", on: true },
          { text: "2 resinas estéticas al año", on: true },
          { text: "20% de descuento en tratamientos", on: true },
          { text: "Urgencias incluidas", on: true },
          { text: "Blanqueamiento con 50% de descuento", on: true }
        ]
      },
      {
        id: "total", name: "Plan Total Pro", icon: "crown", monthly: 119, featured: false,
        description: "Cobertura completa y beneficios premium en ortodoncia.",
        features: [
          { text: "3 limpiezas profundas al año", on: true },
          { text: "Evaluaciones ilimitadas", on: true },
          { text: "4 resinas estéticas al año", on: true },
          { text: "30% de descuento en tratamientos", on: true },
          { text: "15% de descuento en ortodoncia", on: true },
          { text: "1 blanqueamiento LED al año incluido", on: true }
        ]
      }
    ],

    /** Filas de la tabla comparativa: [etiqueta, esencial, sonrisa, total] */
    planComparison: [
      ["Limpiezas profundas al año", "2", "2", "3"],
      ["Evaluación + radiografía", "Anual", "Ilimitadas", "Ilimitadas"],
      ["Resinas estéticas incluidas", false, "2", "4"],
      ["Descuento en tratamientos", "10%", "20%", "30%"],
      ["Descuento en ortodoncia", false, "10%", "15%"],
      ["Urgencias", "50% dscto.", true, true],
      ["Blanqueamiento LED", false, "50% dscto.", "1 incluido"],
      ["Prioridad en la agenda", false, false, true],
      ["Permanencia mínima", "Sin permanencia", "Sin permanencia", "Sin permanencia"]
    ],

    dentists: [
      {
        id: "lucia", name: "Dra. Lucía Paredes", specialty: "Ortodoncia", image: "./assets/images/dentist-lucia.svg",
        experience: 12, rating: 4.9, reviews: 312, workDays: [1, 3, 5, 6],
        bio: "Especialista en ortodoncia y alineadores invisibles. Fan del diseño de sonrisa digital.",
        services: ["brackets", "alineadores", "evaluacion"]
      },
      {
        id: "martin", name: "Dr. Martín Quispe", specialty: "Cirugía e implantes", image: "./assets/images/dentist-martin.svg",
        experience: 15, rating: 4.8, reviews: 268, workDays: [2, 4, 6],
        bio: "Cirujano dentista experto en implantes y muelas del juicio. Manos ligeras, cero dramas.",
        services: ["implantes", "cordales", "evaluacion", "urgencias"]
      },
      {
        id: "valeria", name: "Dra. Valeria Ríos", specialty: "Estética dental", image: "./assets/images/dentist-valeria.svg",
        experience: 9, rating: 5.0, reviews: 405, workDays: [1, 2, 4, 5],
        bio: "Blanqueamientos, carillas y resinas estéticas. Detallista hasta el último milímetro.",
        services: ["blanqueamiento", "carillas", "resinas", "limpieza"]
      },
      {
        id: "andres", name: "Dr. Andrés Salazar", specialty: "Odontología general y endodoncia", image: "./assets/images/dentist-andres.svg",
        experience: 18, rating: 4.9, reviews: 521, workDays: [1, 2, 3, 4, 5, 6],
        bio: "Odontólogo general y endodoncista. El favorito de quienes le tienen miedo al dentista.",
        services: ["evaluacion", "limpieza", "resinas", "endodoncia", "bruxismo", "urgencias"]
      }
    ]
  };

  /* ------------------------------------------------------------------------
     3. UTILIDADES
     ------------------------------------------------------------------------ */
  const DAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const DAYS_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  const Utils = {
    /** minúsculas, sin tildes, sin signos de puntuación */
    normalize(text) {
      return String(text || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9ñ:@.\-\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    },
    pad(n) { return String(n).padStart(2, "0"); },
    toISO(d) { return d.getFullYear() + "-" + Utils.pad(d.getMonth() + 1) + "-" + Utils.pad(d.getDate()); },
    fromISO(iso) { const p = iso.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); },
    formatDateShort(iso) { const d = Utils.fromISO(iso); return DAYS_SHORT[d.getDay()] + " " + d.getDate() + " " + MONTHS_SHORT[d.getMonth()]; },
    formatDateLong(iso) { const d = Utils.fromISO(iso); return DAYS_LONG[d.getDay()] + " " + d.getDate() + " de " + MONTHS_LONG[d.getMonth()]; },
    formatPrice(value) {
      return "S/ " + Number(value).toLocaleString("es-PE", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    },
    formatMoney(value) {
      return "S/ " + Number(value).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },
    priceLabel(service) { return (service.from ? "desde " : "") + Utils.formatPrice(service.price); },
    studentPrice(service) { return Math.round(service.price * (1 - BUSINESS_DATA.studentDiscount)); },
    hash(str) {
      let h = 5381;
      for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
      return h;
    },
    randomBetween(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); },
    delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); },
    pick(list) { return list[Math.floor(Math.random() * list.length)]; },
    /** ¿El texto normalizado contiene la palabra/frase clave? (respeta límites de palabra) */
    hasKeyword(normText, keyword) {
      const k = Utils.normalize(keyword);
      if (!k) return false;
      if (k.includes(" ")) return normText.includes(k);
      return new RegExp("(^|[^a-z0-9ñ])" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9ñ]|$)").test(normText);
    },
    isValidEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim()); },
    cleanPhone(v) { return String(v).replace(/[\s\-()+]/g, "").replace(/^51(?=9\d{8}$)/, ""); },
    isValidPhone(v) { return /^9\d{8}$/.test(Utils.cleanPhone(v)); },
    isValidName(v) {
      const s = String(v).trim();
      return s.length >= 3 && s.length <= 60 && /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' .-]+$/.test(s) && /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}/.test(s);
    }
  };

  /* ------------------------------------------------------------------------
     4. MOCK BACKEND — agenda y reservas simuladas
     Las reservas se guardan en localStorage del navegador (solo demo).
     En producción esto sería un endpoint del backend.
     ------------------------------------------------------------------------ */
  const MockBackend = (function () {
    const STORAGE_KEY = "dqd_bookings_v1";
    let memoryStore = [];

    function readStore() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (err) {
        return memoryStore; // modo privado o almacenamiento bloqueado
      }
    }
    function writeStore(list) {
      memoryStore = list;
      try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch (err) { /* sin persistencia */ }
    }

    function getService(id) { return BUSINESS_DATA.services.find((s) => s.id === id) || null; }
    function getDentist(id) { return BUSINESS_DATA.dentists.find((d) => d.id === id) || null; }
    function getDentistsForService(serviceId) {
      return BUSINESS_DATA.dentists.filter((d) => !serviceId || d.services.includes(serviceId));
    }

    function hoursForDay(dow) {
      if (dow === 0) return [];
      const end = dow === 6 ? 13 : 19;
      const list = [];
      for (let h = 9; h <= end; h++) list.push(Utils.pad(h) + ":00");
      return list;
    }

    function isBooked(dentistId, iso, time) {
      return readStore().some((b) => b.dentistId === dentistId && b.date === iso && b.time === time && b.status === "confirmada");
    }

    function getSlots(dentistId, iso) {
      const dentist = getDentist(dentistId);
      if (!dentist) return [];
      const date = Utils.fromISO(iso);
      const dow = date.getDay();
      if (!dentist.workDays.includes(dow)) return [];
      const now = new Date();
      const isToday = Utils.toISO(now) === iso;
      return hoursForDay(dow).map((time) => {
        const hour = parseInt(time, 10);
        const past = isToday && hour <= now.getHours();
        const preBooked = Utils.hash(dentistId + "|" + iso + "|" + time) % 100 < 38;
        return { time, available: !past && !preBooked && !isBooked(dentistId, iso, time) };
      });
    }

    function getAvailableDates(dentistId, days) {
      const dentist = getDentist(dentistId);
      const total = days || 14;
      const result = [];
      const base = new Date();
      base.setHours(0, 0, 0, 0);
      for (let i = 0; i < total; i++) {
        const d = new Date(base);
        d.setDate(base.getDate() + i);
        const iso = Utils.toISO(d);
        const works = !!dentist && dentist.workDays.includes(d.getDay());
        const free = works ? getSlots(dentistId, iso).filter((s) => s.available).length : 0;
        result.push({ iso, dow: d.getDay(), day: d.getDate(), month: d.getMonth(), works, free });
      }
      return result;
    }

    function generateCode(existing) {
      let code;
      do { code = "DQD-" + Utils.randomBetween(1000, 9999); } while (existing.some((b) => b.code === code));
      return code;
    }

    /** Crea una reserva simulada. Lanza Error si los datos no son válidos. */
    function createBooking(input) {
      const dentist = getDentist(input.dentistId);
      const service = getService(input.serviceId);
      if (!dentist) throw new Error("Especialista no válido.");
      if (!service) throw new Error("Servicio no válido.");
      if (!Utils.isValidName(input.name)) throw new Error("Nombre no válido.");
      if (input.email && !Utils.isValidEmail(input.email)) throw new Error("Correo no válido.");
      if (!Utils.isValidPhone(input.phone)) throw new Error("Celular no válido.");
      const slot = getSlots(dentist.id, input.date).find((s) => s.time === input.time);
      if (!slot || !slot.available) throw new Error("Ese horario ya no está disponible.");

      const store = readStore();
      const booking = {
        code: generateCode(store),
        dentistId: dentist.id,
        serviceId: service.id,
        date: input.date,
        time: input.time,
        name: String(input.name).trim(),
        email: input.email ? String(input.email).trim() : "",
        phone: Utils.cleanPhone(input.phone),
        student: !!input.student,
        notes: input.notes ? String(input.notes).slice(0, 300) : "",
        channel: input.channel || "web",
        status: "confirmada",
        createdAt: new Date().toISOString(),
        demo: true
      };
      store.push(booking);
      writeStore(store);
      try {
        global.dispatchEvent(new CustomEvent("dqd:bookings-changed", { detail: { type: "created", booking } }));
      } catch (err) { /* navegadores antiguos */ }
      return booking;
    }

    function findBooking(code) {
      const c = String(code || "").trim().toUpperCase();
      return readStore().find((b) => b.code === c) || null;
    }

    function cancelBooking(code) {
      const store = readStore();
      const booking = store.find((b) => b.code === String(code).trim().toUpperCase());
      if (!booking) throw new Error("No encontramos esa reserva.");
      if (booking.status === "cancelada") throw new Error("Esta reserva ya estaba cancelada.");
      booking.status = "cancelada";
      booking.cancelledAt = new Date().toISOString();
      writeStore(store);
      try {
        global.dispatchEvent(new CustomEvent("dqd:bookings-changed", { detail: { type: "cancelled", booking } }));
      } catch (err) { /* noop */ }
      return booking;
    }

    /** Estado "visible" de una reserva (pasa a "atendida" si la fecha ya pasó) */
    function bookingStatus(booking) {
      if (booking.status === "cancelada") return "cancelada";
      const when = Utils.fromISO(booking.date);
      when.setHours(parseInt(booking.time, 10) + 1);
      return when < new Date() ? "atendida" : "confirmada";
    }

    return {
      getService, getDentist, getDentistsForService, getSlots, getAvailableDates,
      createBooking, findBooking, cancelBooking, bookingStatus
    };
  })();

  /* ------------------------------------------------------------------------
     5. MOTOR DE RESPUESTAS SIMULADAS
     - Detección de intenciones por palabras clave con puntaje.
     - Flujos conversacionales con estado: reserva, recomendación,
       consulta y cancelación de citas.
     ------------------------------------------------------------------------ */
  const MockResponseEngine = (function () {
    const D = BUSINESS_DATA;
    const U = Utils;

    /** Estado de la conversación (se reinicia al iniciar una nueva) */
    let state = { flow: null, step: null, data: {}, fallbacks: 0 };

    function reset() { state = { flow: null, step: null, data: {}, fallbacks: 0 }; }

    const reply = (content, suggestions, action) => (action ? { content, suggestions: suggestions || [], action } : { content, suggestions: suggestions || [] });
    const DEMO_NOTE = "_(Demostración: no se registra ninguna cita ni operación real.)_";
    const MAIN_SUGGESTIONS = ["Quiero agendar una cita", "Ver precios", "Planes para estudiantes", "Horarios y ubicación"];

    /* ---------- Intenciones ---------- */
    const INTENTS = [
      { id: "greeting", keywords: ["hola", "holi", "buenas", "buenos dias", "buenas tardes", "buenas noches", "hey", "que tal", "saludos", "alo"] },
      { id: "thanks", keywords: ["gracias", "genial", "perfecto", "excelente", "chevere", "bacan", "super", "buenazo", "listo gracias"] },
      { id: "bye", keywords: ["adios", "chau", "chao", "hasta luego", "nos vemos", "bye", "hasta pronto"] },
      { id: "identity", keywords: ["quien eres", "eres un bot", "eres humano", "eres real", "eres ia", "inteligencia artificial", "robot", "como funcionas", "chatgpt"] },
      { id: "booking", weight: 2, keywords: ["agendar", "agenda", "reservar", "reserva", "separar", "sacar cita", "programar", "turno", "quiero una cita", "una cita", "pedir cita", "cita"] },
      { id: "lookup", weight: 3, keywords: ["estado de mi cita", "consultar mi cita", "consultar cita", "ver mi cita", "mi reserva", "mi cita", "codigo de reserva"] },
      { id: "cancel", weight: 4, keywords: ["cancelar mi cita", "cancelar cita", "anular", "reprogramar", "cambiar mi cita", "cancelar la cita"] },
      { id: "services", keywords: ["servicios", "servicio", "tratamientos", "tratamiento", "que hacen", "ofrecen", "que atienden", "especialidades"] },
      { id: "plans", weight: 2, keywords: ["plan", "planes", "membresia", "suscripcion", "afiliacion", "afiliarme", "mensualidad", "seguro dental"] },
      { id: "compare", weight: 3, keywords: ["comparar", "diferencia entre", "cual plan", "que plan", "mejor plan"] },
      { id: "prices", keywords: ["precio", "precios", "cuanto cuesta", "cuanto sale", "cuanto vale", "costo", "costos", "tarifa", "tarifas", "cuanto es", "barato", "caro"] },
      { id: "promos", weight: 2, keywords: ["promo", "promos", "promocion", "promociones", "descuento", "descuentos", "oferta", "ofertas", "estudiante", "universitario", "universitaria", "carne", "carnet"] },
      { id: "dentists", keywords: ["dentista", "dentistas", "doctor", "doctora", "doctores", "especialista", "especialistas", "odontologo", "odontologa", "quien atiende", "quien lo realiza", "quien lo hace", "equipo"] },
      { id: "schedule", keywords: ["horario", "horarios", "a que hora", "abren", "cierran", "sabado", "sabados", "domingo", "domingos", "feriado"] },
      { id: "location", keywords: ["donde", "ubicacion", "direccion", "como llego", "llegar", "quedan", "mapa", "distrito", "local"] },
      { id: "payment", keywords: ["pago", "pagar", "tarjeta", "yape", "plin", "efectivo", "cuotas", "financiamiento", "financiar", "metodos de pago"] },
      { id: "insurance", keywords: ["eps", "aseguradora", "seguro medico", "rimac", "pacifico", "mapfre"] },
      { id: "emergency", weight: 2, keywords: ["dolor", "duele", "me duele", "urgencia", "emergencia", "se me rompio", "roto", "sangra", "sangrado", "hinchado", "hinchazon", "golpe", "infeccion"] },
      { id: "recommendation", weight: 3, keywords: ["recomienda", "recomiendas", "recomendacion", "recomendar", "que me conviene", "no se que", "aconsejas", "sugerencia", "ayudame a elegir", "que necesito"] },
      { id: "contact", keywords: ["telefono", "whatsapp", "llamar", "contacto", "correo", "email", "humano", "asesor", "persona real", "una persona", "hablar con alguien"] },
      { id: "quote", weight: 2, keywords: ["simular", "simulador", "presupuesto", "cotizar", "cotizacion", "calcular"] },
      { id: "fear", weight: 2, keywords: ["miedo", "nervios", "nervioso", "nerviosa", "ansiedad", "panico", "fobia", "me da miedo"] },
      { id: "firstVisit", weight: 2, keywords: ["primera vez", "primera consulta", "primera cita", "primera visita", "que incluye la evaluacion"] },
      { id: "frequency", weight: 2, keywords: ["cada cuanto", "cada que tiempo", "con que frecuencia", "frecuencia"] },
      { id: "enamel", weight: 3, keywords: ["dana el esmalte", "danino", "seguro el blanqueamiento", "sensibilidad"] },
      { id: "about", keywords: ["experiencia", "anos", "confiable", "quienes son", "historia", "nosotros", "trayectoria"] }
    ];

    function detectIntent(norm) {
      let best = null;
      let bestScore = 0;
      INTENTS.forEach((intent) => {
        let score = 0;
        intent.keywords.forEach((k) => { if (U.hasKeyword(norm, k)) score += (k.includes(" ") ? 2 : 1); });
        if (score > 0) score *= intent.weight || 1;
        if (score > bestScore) { bestScore = score; best = intent.id; }
      });
      return best;
    }

    function detectService(norm) {
      let found = null;
      let bestLen = 0;
      D.services.forEach((s) => {
        const candidates = s.keywords.concat([s.name]);
        candidates.forEach((k) => {
          const nk = U.normalize(k);
          if (U.hasKeyword(norm, nk) && nk.length > bestLen) { found = s; bestLen = nk.length; }
        });
      });
      return found;
    }

    function detectDentist(norm) {
      return D.dentists.find((d) => {
        const parts = U.normalize(d.name).split(" ");
        const firstName = parts[1];
        const lastName = parts[2];
        return U.hasKeyword(norm, firstName) || U.hasKeyword(norm, lastName);
      }) || null;
    }

    function detectPlan(norm) {
      if (/esencial/.test(norm)) return D.plans[0];
      if (/sonrisa/.test(norm)) return D.plans[1];
      if (/total|pro\b/.test(norm)) return D.plans[2];
      return null;
    }

    const isNo = (n) => /^(no|nop|nel|nada|no gracias|ninguno|ninguna)\b/.test(n);
    const isYes = (n) => /^(si|sí|claro|dale|ok|okay|vale|confirmo|confirmar|de acuerdo|ya|por supuesto|obvio|sip)\b/.test(n);
    const isExit = (n) => /^(salir|cancelar|cancela|olvidalo|olvida|ya no|menu|volver|detener|stop)\b/.test(n);

    /* ---------- Bloques de respuesta reutilizables ---------- */
    function servicesOverview() {
      const lines = Object.keys(D.categories).map((cat) => {
        const names = D.services.filter((s) => s.category === cat).map((s) => s.name.split(" ")[0] === "Atención" ? "Urgencias" : s.name);
        return "• **" + D.categories[cat] + ":** " + names.join(", ");
      });
      return reply(
        "¡Tenemos de todo para tu sonrisa! 😁\n" + lines.join("\n") +
        "\n¿Sobre cuál quieres saber más? Te cuento precio, duración y qué incluye.",
        ["Limpieza dental", "Blanqueamiento", "Brackets", "Ver precios"]
      );
    }

    function pricesOverview() {
      const top = ["evaluacion", "limpieza", "resinas", "blanqueamiento", "brackets", "endodoncia"].map(MockBackend.getService);
      const lines = top.map((s) => "• " + s.name + ": **" + U.priceLabel(s) + "**");
      return reply(
        "Aquí van nuestros precios más consultados 💸\n" + lines.join("\n") +
        "\nCon tu **carné universitario tienes 15% de descuento** y puedes pagar hasta en 6 cuotas sin intereses.",
        ["Simular con descuento", "Planes para estudiantes", "Quiero agendar una cita"]
      );
    }

    function serviceDetail(s) {
      state.lastService = s.id;
      const student = s.from ? "desde " + U.formatPrice(U.studentPrice(s)) : U.formatPrice(U.studentPrice(s));
      let extra = "";
      if (s.id === "limpieza") extra = "\n🎁 **Promo diciembre:** limpieza + evaluación a solo S/ 99.";
      if (s.id === "brackets") extra = "\n💳 Cuota inicial accesible y mensualidades desde S/ 150.";
      return reply(
        "**" + s.name + "** 🦷\n" + s.short +
        "\n• Precio: **" + U.priceLabel(s) + "** (estudiantes: " + student + ")" +
        "\n• Duración: " + s.duration + " · " + s.sessions +
        "\n• Beneficio: " + s.benefit + extra +
        "\n¿Te separo una cita para esto?",
        ["Sí, agendar " + shortName(s), "Ver otros servicios", "¿Quién lo realiza?"]
      );
    }

    function shortName(s) {
      const map = { evaluacion: "evaluación", limpieza: "limpieza", resinas: "resina", blanqueamiento: "blanqueamiento", carillas: "carillas", brackets: "brackets", alineadores: "alineadores", endodoncia: "endodoncia", cordales: "extracción", implantes: "implante", bruxismo: "placa", urgencias: "urgencia" };
      return map[s.id] || s.name;
    }

    function plansOverview() {
      const lines = D.plans.map((p) => "• **" + p.name + "** — " + U.formatPrice(p.monthly) + "/mes: " + p.description);
      return reply(
        "Nuestros planes son como un Netflix para tus dientes 😄 (pero más sano):\n" + lines.join("\n") +
        "\nSin permanencia mínima y con **2 meses gratis** si pagas anual. ¿Quieres que te ayude a elegir?",
        ["¿Cuál plan me conviene?", "Comparar planes", "Quiero agendar una cita"]
      );
    }

    function planDetail(p) {
      const feats = p.features.filter((f) => f.on).map((f) => "• " + f.text);
      return reply(
        "**" + p.name + "** — " + U.formatPrice(p.monthly) + "/mes o " + U.formatPrice(p.monthly * 10) + "/año\n" +
        feats.join("\n") + "\nPuedes solicitarlo desde la sección **Planes** de la página. " + DEMO_NOTE,
        ["Comparar planes", "Quiero agendar una cita", "Ver precios"]
      );
    }

    function dentistsOverview() {
      const lines = D.dentists.map((d) => "• **" + d.name + "** — " + d.specialty + " (" + d.experience + " años, ⭐ " + d.rating + ")");
      return reply(
        "Te presento al equipo estrella 🌟\n" + lines.join("\n") +
        "\n¿Quieres ver la agenda de alguno?",
        D.dentists.slice(0, 3).map((d) => "Agenda de " + d.name.split(" ").slice(0, 2).join(" ")).concat(["Quiero agendar una cita"])
      );
    }

    function scheduleInfo() {
      const lines = D.hours.map((h) => "• " + h.days + ": **" + h.time + "**");
      return reply(
        "Nuestro horario de atención 🕘\n" + lines.join("\n") +
        "\nTip: las citas de **6:00 y 7:00 p. m.** son perfectas para después de clases.",
        ["Quiero agendar una cita", "¿Dónde están ubicados?"]
      );
    }

    function locationInfo() {
      return reply(
        "Estamos en **" + D.address + "** 📍\nA pocos minutos de la Vía Expresa y de las rutas hacia las principales universidades de Lima. " +
        "Hay estacionamientos cercanos y paraderos de buses a una cuadra.",
        ["Horarios de atención", "Quiero agendar una cita"]
      );
    }

    function contactInfo() {
      return reply(
        "Si prefieres hablar con una persona del equipo, estos son nuestros canales (ficticios en esta demo) 📞\n" +
        "• Teléfono: **" + D.phone + "**\n• WhatsApp: **" + D.whatsapp + "**\n• Correo: **" + D.email + "**\n" +
        "Respondemos en horario de atención.",
        ["Horarios de atención", "Quiero agendar una cita"]
      );
    }

    function promosInfo() {
      return reply(
        "¡Me encantan las promos! 🎉\n" +
        "• **15% de descuento** en todos los tratamientos con tu carné universitario vigente.\n" +
        "• **Promo diciembre:** limpieza + evaluación a **S/ 99** (precio regular S/ 180).\n" +
        "• Hasta **6 cuotas sin intereses** con tarjetas participantes.\n" +
        "• Planes anuales con **2 meses gratis**.\n" +
        "Los descuentos no son acumulables entre sí.",
        ["Agendar limpieza", "Ver planes", "Ver precios"]
      );
    }

    function paymentInfo() {
      return reply(
        "Puedes pagar como te acomode 💳\n" + D.paymentMethods.map((m) => "• " + m).join("\n") +
        "\nPara ortodoncia también hay **financiamiento directo** con cuota inicial y mensualidades.",
        ["Simular presupuesto", "Ver precios"]
      );
    }

    /* ---------- Flujo: RESERVA DE CITA ---------- */
    function startBooking(preset) {
      state.flow = "booking";
      state.data = { serviceId: preset && preset.serviceId, dentistId: preset && preset.dentistId };
      if (state.data.dentistId && !state.data.serviceId) {
        // si eligió dentista sin servicio, preguntamos el motivo entre sus servicios
        state.step = "service";
        const dentist = MockBackend.getDentist(state.data.dentistId);
        return reply(
          "¡Genial, " + dentist.name + " es lo máximo! 🙌 ¿Para qué tipo de atención es la cita?",
          dentist.services.map((id) => capitalize(MockBackend.getService(id).name)).slice(0, 4).concat(["Salir"])
        );
      }
      if (!state.data.serviceId) {
        state.step = "service";
        return reply(
          "¡Vamos a agendar tu cita! 📅 Primero, ¿para qué servicio es?",
          ["Evaluación + radiografía", "Limpieza dental", "Blanqueamiento", "Brackets", "No estoy seguro"]
        );
      }
      return askDentist();
    }

    function capitalize(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

    function askDentist() {
      const service = MockBackend.getService(state.data.serviceId);
      let options = MockBackend.getDentistsForService(service.id);
      if (state.data.dentistId && options.some((d) => d.id === state.data.dentistId)) return askDate();
      if (options.length === 0) options = D.dentists;
      if (options.length === 1) {
        state.data.dentistId = options[0].id;
        state.step = "date";
        return askDate("Para **" + service.name + "** te atenderá **" + options[0].name + "** (" + options[0].specialty + "). ");
      }
      state.step = "dentist";
      return reply(
        "Perfecto: **" + service.name + "**. ¿Con qué especialista prefieres?\n" +
        options.map((d) => "• " + d.name + " — " + d.specialty + " (⭐ " + d.rating + ")").join("\n"),
        options.map((d) => d.name).concat(["Me da igual"])
      );
    }

    function askDate(prefix) {
      state.step = "date";
      const dentist = MockBackend.getDentist(state.data.dentistId);
      const dates = MockBackend.getAvailableDates(dentist.id, 14).filter((d) => d.free > 0).slice(0, 5);
      state.data.dateOptions = dates.map((d) => d.iso);
      if (dates.length === 0) {
        state.flow = null;
        return reply("Uy 😅 " + dentist.name + " no tiene horarios libres en los próximos 14 días. ¿Probamos con otro especialista?", ["Quiero agendar una cita", "Ver especialistas"]);
      }
      return reply(
        (prefix || "") + "Estas son las próximas fechas con espacio en la agenda de **" + dentist.name + "** 🗓️ ¿Cuál te viene mejor?",
        dates.map((d) => U.formatDateShort(d.iso) + " (" + d.free + " libres)").concat(["Salir"])
      );
    }

    function matchDate(norm) {
      const options = state.data.dateOptions || [];
      const today = new Date();
      if (/\bhoy\b/.test(norm)) return options.find((iso) => iso === U.toISO(today)) || null;
      if (/\bmanana\b/.test(norm) && !/\bpasado\b/.test(norm)) {
        const t = new Date(today); t.setDate(t.getDate() + 1);
        return options.find((iso) => iso === U.toISO(t)) || null;
      }
      // coincide con la etiqueta corta (ej. "lun 7 dic") o con el día de la semana / número
      for (const iso of options) {
        const label = U.normalize(U.formatDateShort(iso));
        if (norm.startsWith(label)) return iso;
      }
      const num = norm.match(/\b(\d{1,2})\b/);
      if (num) {
        const found = options.find((iso) => U.fromISO(iso).getDate() === parseInt(num[1], 10));
        if (found) return found;
      }
      for (const iso of options) {
        const dayName = U.normalize(DAYS_LONG[U.fromISO(iso).getDay()]);
        if (U.hasKeyword(norm, dayName)) return iso;
      }
      return null;
    }

    function askTime() {
      state.step = "time";
      const slots = MockBackend.getSlots(state.data.dentistId, state.data.date).filter((s) => s.available);
      state.data.timeOptions = slots.map((s) => s.time);
      if (slots.length === 0) return askDate("Ese día se acaba de llenar 😬. ");
      return reply(
        "Para el **" + U.formatDateLong(state.data.date) + "** tengo estos horarios ⏰ ¿Cuál eliges?",
        slots.slice(0, 8).map((s) => s.time).concat(["Otra fecha"])
      );
    }

    function matchTime(norm) {
      const options = state.data.timeOptions || [];
      const m = norm.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a m|p m)?\b/);
      if (!m) return null;
      let hour = parseInt(m[1], 10);
      const suffix = (m[3] || "").replace(/\s/g, "");
      if (suffix === "pm" && hour < 12) hour += 12;
      if (!suffix && hour >= 1 && hour <= 7) hour += 12; // "a las 4" → 16:00
      const t = U.pad(hour) + ":00";
      return options.includes(t) ? t : null;
    }

    function bookingSummary() {
      const d = state.data;
      const service = MockBackend.getService(d.serviceId);
      const dentist = MockBackend.getDentist(d.dentistId);
      const price = d.student ? (service.from ? "desde " : "") + U.formatPrice(U.studentPrice(service)) + " (con 15% dscto.)" : U.priceLabel(service);
      return "• Servicio: **" + service.name + "**\n• Especialista: **" + dentist.name + "**\n• Fecha: **" + U.formatDateLong(d.date) + "** a las **" + d.time + "**\n" +
        "• Paciente: **" + d.name + "** · Cel. " + d.phone + "\n• Precio referencial: **" + price + "**";
    }

    function handleBooking(raw, norm) {
      const d = state.data;
      switch (state.step) {
        case "service": {
          let service = detectService(norm);
          if (!service && /no estoy segur|no se|otro|cualquiera|chequeo/.test(norm)) service = MockBackend.getService("evaluacion");
          if (!service) {
            return reply("Mmm, no reconocí ese servicio 🤔. Elige uno de estos o escríbelo con otras palabras:",
              ["Evaluación + radiografía", "Limpieza dental", "Blanqueamiento", "Brackets", "Endodoncia", "Salir"]);
          }
          d.serviceId = service.id;
          if (d.dentistId && !MockBackend.getDentist(d.dentistId).services.includes(service.id)) d.dentistId = null;
          return askDentist();
        }
        case "dentist": {
          const options = MockBackend.getDentistsForService(d.serviceId);
          let dentist = detectDentist(norm);
          if (!dentist && /igual|cualquier|el que sea|la que sea|primero|pronto/.test(norm)) {
            // el que tenga disponibilidad más próxima
            dentist = options.slice().sort((a, b) => {
              const fa = MockBackend.getAvailableDates(a.id, 14).findIndex((x) => x.free > 0);
              const fb = MockBackend.getAvailableDates(b.id, 14).findIndex((x) => x.free > 0);
              return (fa < 0 ? 99 : fa) - (fb < 0 ? 99 : fb);
            })[0];
          }
          if (!dentist || !options.some((o) => o.id === dentist.id)) {
            return reply("Elige a uno de los especialistas disponibles para este servicio 👇", options.map((o) => o.name).concat(["Me da igual"]));
          }
          d.dentistId = dentist.id;
          return askDate("¡Buena elección! ");
        }
        case "date": {
          const iso = matchDate(norm);
          if (!iso) return reply("No encontré esa fecha entre las disponibles 🙈. Elige una de estas:",
            (d.dateOptions || []).map((x) => U.formatDateShort(x)).concat(["Salir"]));
          d.date = iso;
          return askTime();
        }
        case "time": {
          if (/otra fecha|otro dia|cambiar fecha/.test(norm)) return askDate();
          const t = matchTime(norm);
          if (!t) return reply("Ese horario no está libre 😅. Estos sí lo están:", (d.timeOptions || []).slice(0, 8).concat(["Otra fecha"]));
          d.time = t;
          state.step = "name";
          return reply("¡Anotado: **" + d.time + "**! Ahora dime tu **nombre completo** para la reserva ✍️");
        }
        case "name": {
          if (!U.isValidName(raw)) return reply("Necesito un nombre válido (solo letras, mínimo 3 caracteres) 🙏. ¿Cómo te llamas?");
          d.name = raw.trim().replace(/\s+/g, " ");
          state.step = "phone";
          return reply("Encantado, **" + d.name.split(" ")[0] + "** 😄. ¿A qué **número de celular** (9 dígitos) te podemos contactar?\n_No compartas datos reales: esto es una demo._");
        }
        case "phone": {
          if (!U.isValidPhone(raw)) return reply("Ese número no parece válido 📵. Debe tener 9 dígitos y empezar con 9 (ej. 912 345 678).");
          d.phone = U.cleanPhone(raw);
          state.step = "student";
          return reply("¿Eres estudiante universitario o de instituto? 🎓 Si es así, tienes **15% de descuento** presentando tu carné.", ["Sí, soy estudiante", "No"]);
        }
        case "student": {
          d.student = isYes(norm) || /estudiante|universit|instituto/.test(norm);
          state.step = "confirm";
          return reply("¡Listo! Revisa tu reserva 👀\n" + bookingSummary() + "\n¿Confirmo la cita?", ["Confirmar reserva", "Cambiar horario", "Salir"]);
        }
        case "confirm": {
          if (/cambiar|otro horario|otra hora/.test(norm)) return askTime();
          if (!(isYes(norm) || /confirmar|confirmo|reserva/.test(norm))) {
            if (isNo(norm)) { state.flow = null; return reply("Sin problema, no reservé nada 👌. ¿Te ayudo con otra cosa?", MAIN_SUGGESTIONS); }
            return reply("¿Confirmamos? Responde **Confirmar** o **Cambiar horario** 🙂", ["Confirmar reserva", "Cambiar horario", "Salir"]);
          }
          try {
            const booking = MockBackend.createBooking({
              dentistId: d.dentistId, serviceId: d.serviceId, date: d.date, time: d.time,
              name: d.name, phone: d.phone, student: d.student, channel: "chat"
            });
            state.flow = null;
            state.data = {};
            return reply(
              "🎉 **¡Cita reservada!** Tu código es **" + booking.code + "**.\n" +
              "Guárdalo para consultar o cancelar tu cita desde la web o aquí conmigo.\n" +
              "Te recomendamos llegar 10 minutos antes 😉\n" + DEMO_NOTE,
              ["Consultar mi cita " + booking.code, "¿Dónde están ubicados?", "Gracias"]
            );
          } catch (err) {
            if (/disponible/.test(err.message)) {
              return askTime();
            }
            state.flow = null;
            return reply("Ups, no pude completar la reserva: " + err.message + " ¿Lo intentamos de nuevo?", ["Quiero agendar una cita"]);
          }
        }
        default:
          state.flow = null;
          return null;
      }
    }

    /* ---------- Flujo: RECOMENDACIÓN ---------- */
    const RECOMMENDATIONS = [
      { match: /blanc|amarill|mancha|color|brill/, service: "blanqueamiento", plan: "sonrisa",
        text: "Para una sonrisa más blanca te recomiendo empezar con una **limpieza profunda** y luego un **Blanqueamiento LED** ✨ (S/ 450, o 50% menos con el Plan Sonrisa+)." },
      { match: /chuec|torcid|alin|separad|espacio|bracket/, service: "alineadores", plan: "total",
        text: "Para alinear tus dientes tienes dos caminos: **brackets** (desde S/ 2,900, cuotas desde S/ 150) o **alineadores invisibles** (desde S/ 6,900). Si quieres que no se note en clases, los alineadores son top 😎. El **Plan Total Pro** te da 15% en ortodoncia." },
      { match: /dolor|sensib|duele|caries|muela/, service: "evaluacion", plan: "sonrisa",
        text: "Si tienes dolor o sensibilidad, lo primero es una **evaluación con radiografía** (S/ 60, S/ 49 estudiantes) para encontrar la causa. Si el dolor es intenso, llama al " + D.phone + " y te damos un espacio de **urgencia hoy** 🚑." },
      { match: /cheque|revis|control|nada|preven|limpi/, service: "limpieza", plan: "esencial",
        text: "¡Prevenir es lo más inteligente! 🧠 Aprovecha la **promo de limpieza + evaluación a S/ 99**. Y si quieres olvidarte del tema todo el año, el **Plan Esencial U** (S/ 39/mes) incluye 2 limpiezas." },
      { match: /presupuest|barat|econom|plata|dinero|ahorr/, service: "evaluacion", plan: "esencial",
        text: "Para cuidar tu bolsillo 💰: usa tu **15% de descuento universitario**, paga en **cuotas sin intereses** y considera el **Plan Esencial U** desde S/ 39/mes. ¡La prevención siempre sale más barata!" }
    ];

    function startRecommendation() {
      state.flow = "recommendation";
      state.step = "concern";
      return reply("¡Me encanta ayudar a elegir! 🤓 Cuéntame, ¿qué te gustaría mejorar o qué te preocupa?",
        ["Quiero dientes más blancos", "Tengo los dientes chuecos", "Tengo dolor o sensibilidad", "Solo un chequeo", "Cuidar mi presupuesto"]);
    }

    function handleRecommendation(raw, norm) {
      const rec = RECOMMENDATIONS.find((r) => r.match.test(norm));
      if (!rec) {
        return reply("Cuéntame un poquito más 🙏. Elige la opción que más se parezca a lo que buscas:",
          ["Quiero dientes más blancos", "Tengo los dientes chuecos", "Tengo dolor o sensibilidad", "Solo un chequeo", "Salir"]);
      }
      state.flow = null;
      const service = MockBackend.getService(rec.service);
      const plan = D.plans.find((p) => p.id === rec.plan);
      return reply(rec.text + "\n_Esta es una orientación general; el diagnóstico final lo da el especialista en consulta._",
        ["Agendar " + shortName(service), "Ver " + plan.name, "Ver precios"]);
    }

    /* ---------- Flujo: CONSULTA / CANCELACIÓN ---------- */
    function describeBooking(b) {
      const service = MockBackend.getService(b.serviceId);
      const dentist = MockBackend.getDentist(b.dentistId);
      const status = MockBackend.bookingStatus(b);
      const icon = status === "confirmada" ? "✅" : status === "cancelada" ? "❌" : "✔️";
      return "Encontré tu reserva **" + b.code + "** " + icon + "\n" +
        "• Estado: **" + capitalize(status) + "**\n• Servicio: " + (service ? service.name : "—") +
        "\n• Especialista: " + (dentist ? dentist.name : "—") +
        "\n• Fecha: " + U.formatDateLong(b.date) + " a las " + b.time;
    }

    function lookupByCode(code) {
      const booking = MockBackend.findBooking(code);
      state.flow = null;
      if (!booking) {
        return reply("No encontré ninguna reserva con el código **" + code + "** 🔍. Revisa que esté bien escrito (formato DQD-1234). Recuerda que en esta demo las reservas se guardan solo en este navegador.",
          ["Quiero agendar una cita", "Hablar con una persona"]);
      }
      const status = MockBackend.bookingStatus(booking);
      const sugg = status === "confirmada" ? ["Cancelar cita " + booking.code, "¿Dónde están ubicados?"] : ["Quiero agendar una cita"];
      return reply(describeBooking(booking), sugg);
    }

    function startLookup() {
      state.flow = "lookup";
      state.step = "code";
      return reply("¡Claro! Pásame tu **código de reserva** (formato DQD-1234) y la busco 🔎", ["Salir"]);
    }

    function startCancel(code) {
      state.flow = "cancel";
      if (code) {
        const b = MockBackend.findBooking(code);
        if (!b) { state.flow = null; return reply("No encontré la reserva **" + code + "** 🤔. ¿Quizás el código tiene un error?", ["Consultar mi cita"]); }
        if (MockBackend.bookingStatus(b) !== "confirmada") { state.flow = null; return reply("La reserva **" + code + "** ya no está activa, así que no hace falta cancelarla 👍.", ["Quiero agendar una cita"]); }
        state.step = "confirm";
        state.data = { code: b.code };
        return reply(describeBooking(b) + "\n¿Seguro que quieres **cancelarla**? Si solo quieres cambiar el horario, cancela y agenda una nueva 😉", ["Sí, cancelar", "No, mantenerla"]);
      }
      state.step = "code";
      return reply("Ok, para cancelar o reprogramar necesito tu **código de reserva** (DQD-1234) 🧾", ["Salir"]);
    }

    function handleLookupOrCancel(raw, norm) {
      const codeMatch = raw.toUpperCase().match(/DQD-?\s?(\d{4})/);
      if (state.step === "code") {
        if (!codeMatch) return reply("El código debe tener el formato **DQD-1234** 🙏. ¿Me lo vuelves a escribir?", ["Salir"]);
        const code = "DQD-" + codeMatch[1];
        return state.flow === "cancel" ? startCancel(code) : lookupByCode(code);
      }
      if (state.flow === "cancel" && state.step === "confirm") {
        if (isYes(norm) || /cancelar|cancela/.test(norm)) {
          try {
            const b = MockBackend.cancelBooking(state.data.code);
            state.flow = null;
            return reply("Listo, cancelé la reserva **" + b.code + "** ❌. El horario quedó libre para otro paciente. ¿Quieres agendar una nueva fecha?\n" + DEMO_NOTE,
              ["Quiero agendar una cita", "No, gracias"]);
          } catch (err) {
            state.flow = null;
            return reply("No pude cancelarla: " + err.message, ["Consultar mi cita"]);
          }
        }
        state.flow = null;
        return reply("¡Perfecto! Tu cita sigue en pie 💪. ¿Algo más en lo que te ayude?", MAIN_SUGGESTIONS);
      }
      state.flow = null;
      return null;
    }

    /* ---------- Respuestas por intención ---------- */
    function answerIntent(intent, raw, norm, service) {
      switch (intent) {
        case "greeting":
          return reply(U.pick([
            "¡Holaaa! 👋 Soy Denty. ¿En qué te ayudo hoy: precios, planes o agendar una cita?",
            "¡Hey, qué gusto! 😁 Pregúntame lo que quieras sobre tu sonrisa.",
            "¡Hola, hola! 🦷 Listo para ayudarte. ¿Qué necesitas?"
          ]), MAIN_SUGGESTIONS);
        case "thanks":
          return reply(U.pick([
            "¡De nada! 😄 Aquí estaré si necesitas algo más. ¡Sonríe bonito! ✨",
            "¡Un placer! 🦷💙 ¿Te ayudo con algo más?",
            "¡Para eso estoy! Que tengas un día brillante (como tus dientes 😉)."
          ]), ["Quiero agendar una cita", "Ver promociones"]);
        case "bye":
          return reply("¡Chau, chau! 👋 Recuerda cepillarte 3 veces al día y usar hilo dental. ¡Te esperamos en DoctorQDent!");
        case "identity":
          return reply("Soy **Denty**, el asistente virtual de DoctorQDent 🤖🦷. En esta versión de demostración respondo con **información predefinida**: no soy una inteligencia artificial conectada ni un humano. Aun así, ¡puedo ayudarte a ver precios, planes y agendar tu cita!",
            MAIN_SUGGESTIONS);
        case "booking":
          return startBooking({ serviceId: service ? service.id : null, dentistId: (detectDentist(norm) || {}).id });
        case "lookup": {
          const code = raw.toUpperCase().match(/DQD-?\s?(\d{4})/);
          return code ? lookupByCode("DQD-" + code[1]) : startLookup();
        }
        case "cancel": {
          const code = raw.toUpperCase().match(/DQD-?\s?(\d{4})/);
          return startCancel(code ? "DQD-" + code[1] : null);
        }
        case "services": return service ? serviceDetail(service) : servicesOverview();
        case "prices": return service ? serviceDetail(service) : pricesOverview();
        case "plans": {
          const plan = detectPlan(norm);
          return plan ? planDetail(plan) : plansOverview();
        }
        case "compare":
          return reply(
            "Resumen rápido 🧾\n" +
            "• **Esencial U (S/ 39):** prevención básica + 10% dscto.\n" +
            "• **Sonrisa+ (S/ 69):** suma resinas, urgencias incluidas y 20% dscto. Ideal si buscas estética.\n" +
            "• **Total Pro (S/ 119):** lo máximo: 30% dscto., 15% en ortodoncia y blanqueamiento incluido.\n" +
            "En la sección **Planes** puedes ver la tabla comparativa completa.",
            ["Necesito una recomendación", "Quiero agendar una cita"]
          );
        case "promos": return promosInfo();
        case "dentists": {
          const dentist = detectDentist(norm);
          if (dentist) {
            return reply("**" + dentist.name + "** — " + dentist.specialty + " 🩺\n" + dentist.bio +
              "\n• Experiencia: " + dentist.experience + " años · ⭐ " + dentist.rating + " (" + dentist.reviews + " reseñas)" +
              "\n• Atiende: " + dentist.workDays.map((x) => DAYS_LONG[x]).join(", "),
              ["Agendar con " + dentist.name, "Ver especialistas"]);
          }
          if (!service && state.lastService) service = MockBackend.getService(state.lastService);
          if (/quien lo realiza|quien lo hace/.test(norm) && service) {
            const ds = MockBackend.getDentistsForService(service.id);
            return reply("Para **" + service.name + "** te pueden atender: " + ds.map((x) => "**" + x.name + "**").join(", ") + " 🩺", ["Agendar " + shortName(service)]);
          }
          return dentistsOverview();
        }
        case "schedule": return scheduleInfo();
        case "location": return locationInfo();
        case "payment": return paymentInfo();
        case "insurance":
          return reply("Por ahora no trabajamos con convenios de EPS o aseguradoras 🙇, pero nuestros **planes propios** (desde S/ 39/mes) y el **15% universitario** suelen salir más a cuenta. Además te damos boleta para que solicites reembolso si tu seguro lo permite.",
            ["Ver planes", "Ver precios"]);
        case "emergency":
          return reply("¡Oh no! 😟 Si tienes **dolor intenso, sangrado o un golpe**, llámanos al **" + D.phone + "**: reservamos espacios diarios para urgencias (consulta S/ 80).\n" +
            "Mientras tanto: enjuaga con agua tibia con sal, evita alimentos muy fríos o calientes y no te automediques sin indicación.\n" +
            "_Si hay hinchazón en la cara, fiebre o dificultad para respirar, acude a emergencias de inmediato._",
            ["Agendar urgencia", "Horarios de atención"]);
        case "recommendation": return startRecommendation();
        case "contact": return contactInfo();
        case "quote":
          return reply("¡Buena idea! 🧮 Te abrí el **simulador de presupuesto**: elige los tratamientos, activa tu descuento universitario y mira cuánto pagarías en cuotas. " + DEMO_NOTE,
            ["Ver precios", "Quiero agendar una cita"], "open-quote");
        case "fear":
          return reply("¡Te entiendo totalmente! 🫶 Muchos de nuestros pacientes llegan nerviosos. Te explicamos cada paso antes de hacerlo, usamos **anestesia computarizada** (casi no se siente) y puedes levantar la mano para pausar cuando quieras. El **Dr. Andrés Salazar** es experto en pacientes con miedo 😉.",
            ["Agendar con Dr. Andrés Salazar", "¿Qué incluye la primera consulta?"]);
        case "firstVisit":
          return reply("En tu **primera consulta** (S/ 60, o **S/ 49** para estudiantes) hacemos:\n• Examen clínico completo\n• Radiografía panorámica digital\n• Plan de tratamiento por escrito con precios\nDura unos 40 minutos. ¡Trae tu carné universitario para el descuento! 🎓",
            ["Agendar evaluación", "Ver precios"]);
        case "frequency":
          return reply("Lo ideal es una **limpieza cada 6 meses** 🗓️. Si usas brackets o tienes tendencia al sarro, cada 3–4 meses. Todos nuestros planes incluyen al menos 2 limpiezas al año.",
            ["Agendar limpieza", "Ver planes"]);
        case "enamel":
          return reply("Tranqui 😌: el blanqueamiento hecho por un profesional **no daña el esmalte**. Hacemos una evaluación previa y usamos geles de concentración controlada. Puede haber algo de sensibilidad temporal de 24 a 48 horas.",
            ["Agendar blanqueamiento", "Precio del blanqueamiento"]);
        case "about":
          return reply("DoctorQDent fue fundado en **" + D.founded + "** por el " + D.founder + " 👨‍⚕️. Llevamos **más de 20 años** en Lima, con más de 15 000 pacientes atendidos y ⭐ 4.9 de valoración. Nuestra misión: que ir al dentista no dé miedo ni vacíe tu billetera 💙.",
            ["Ver especialistas", "Quiero agendar una cita"]);
        default:
          return null;
      }
    }

    function fallback() {
      state.fallbacks += 1;
      if (state.fallbacks >= 2) {
        state.fallbacks = 0;
        return reply("Creo que no te estoy entendiendo bien 😅. Recuerda que soy un asistente de demostración con respuestas predefinidas. Si prefieres, puedes escribirnos por WhatsApp al **" + D.whatsapp + "**, o elegir una de estas opciones:",
          ["Ver servicios", "Ver precios", "Quiero agendar una cita", "Hablar con una persona"]);
      }
      return reply(U.pick([
        "Hmm, esa no me la sé 🤔. Puedo ayudarte con servicios, precios, planes, horarios o agendar una cita. ¿Qué te interesa?",
        "¡Uy! No entendí del todo 🙈. ¿Podrías decírmelo con otras palabras? O elige una opción:",
        "Esa pregunta me dejó pensando 🦷💭. Prueba con algo como «precio de brackets» o «quiero agendar»."
      ]), MAIN_SUGGESTIONS);
    }

    /* ---------- Punto de entrada del motor ---------- */
    function respond(message /*, history */) {
      const raw = String(message || "").trim();
      const norm = U.normalize(raw);

      // Para probar el manejo de errores desde el chat (solo demo)
      if (raw.toLowerCase() === "#error" || norm === "error de prueba") throw new Error("Error simulado para pruebas.");

      // 1) Salir de un flujo en curso
      if (state.flow && isExit(norm)) {
        state.flow = null;
        state.data = {};
        return reply("¡Listo, cancelamos ese proceso! 👌 ¿En qué más te ayudo?", MAIN_SUGGESTIONS);
      }

      // 2) Continuar flujo activo
      if (state.flow) {
        let result = null;
        if (state.flow === "booking") result = handleBooking(raw, norm);
        else if (state.flow === "recommendation") result = handleRecommendation(raw, norm);
        else if (state.flow === "lookup" || state.flow === "cancel") result = handleLookupOrCancel(raw, norm);
        if (result) { state.fallbacks = 0; return result; }
      }

      // 3) Código de reserva escrito directamente
      const code = raw.toUpperCase().match(/DQD-?\s?(\d{4})/);
      const intent = detectIntent(norm);
      if (code && intent !== "cancel") return lookupByCode("DQD-" + code[1]);

      // 4) Intención + servicio detectados
      const service = detectService(norm);
      let result = answerIntent(intent, raw, norm, service);

      // 5) Solo se mencionó un servicio o un plan
      if (!result && service) result = serviceDetail(service);
      if (!result) { const plan = detectPlan(norm); if (plan && /plan/.test(norm)) result = planDetail(plan); }
      if (!result) { const dentist = detectDentist(norm); if (dentist) result = answerIntent("dentists", raw, norm, null); }

      if (result) { state.fallbacks = 0; return result; }
      return fallback();
    }

    return { respond, reset, getState: () => JSON.parse(JSON.stringify(state)) };
  })();

  /* ------------------------------------------------------------------------
     6. API CLIENT — integración FUTURA con un backend propio
     Arquitectura: Interfaz web → API Backend → LLM/Agente → API Backend → Interfaz
     Contrato sugerido:
       POST ./api/chat
       Body:     { "message": "...", "history": [{ "role": "user"|"assistant", "content": "..." }] }
       Response: { "reply": "...", "suggestions": ["...", "..."] }
     ------------------------------------------------------------------------ */
  const ApiClient = {
    async send(userMessage, history) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ASSISTANT_CONFIG.api.timeoutMs);
      try {
        const response = await fetch(ASSISTANT_CONFIG.api.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: userMessage,
            history: history.slice(-ASSISTANT_CONFIG.historyWindow)
          }),
          signal: controller.signal
        });
        if (!response.ok) throw new Error("El servidor respondió con estado " + response.status);
        const data = await response.json();
        if (!data || typeof data.reply !== "string") throw new Error("Respuesta del servidor con formato inválido");
        return { content: data.reply, suggestions: Array.isArray(data.suggestions) ? data.suggestions.slice(0, 5) : [] };
      } catch (err) {
        if (err.name === "AbortError") throw new Error("La solicitud tardó demasiado. Inténtalo de nuevo.");
        throw err;
      } finally {
        clearTimeout(timer);
      }
    }
  };

  /* ------------------------------------------------------------------------
     7. getAssistantResponse — ÚNICA función que la interfaz usa para obtener
     la respuesta del asistente.
     @param {string} userMessage  Mensaje del usuario
     @param {Array<{role:"user"|"assistant", content:string}>} history  Historial
     @returns {Promise<{content:string, suggestions:string[]}>}
     ------------------------------------------------------------------------ */
  async function getAssistantResponse(userMessage, history) {
    const message = String(userMessage || "").trim();
    if (!message) throw new Error("El mensaje está vacío.");
    if (message.length > ASSISTANT_CONFIG.maxMessageLength) throw new Error("El mensaje es demasiado largo.");
    const safeHistory = Array.isArray(history) ? history.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string") : [];

    if (ASSISTANT_CONFIG.mode === "api") {
      // FUTURO: el backend se encarga de llamar al LLM con sus credenciales.
      return ApiClient.send(message, safeHistory);
    }

    // Modo simulado: retardo artificial + motor local
    const { min, max } = ASSISTANT_CONFIG.typingDelay;
    await Utils.delay(Utils.randomBetween(min, max));
    return MockResponseEngine.respond(message, safeHistory);
  }

  /** Reinicia el contexto del asistente al empezar una nueva conversación */
  function resetAssistant() {
    MockResponseEngine.reset();
  }

  /* Exposición pública controlada */
  DQD.config = ASSISTANT_CONFIG;
  DQD.data = BUSINESS_DATA;
  DQD.utils = Utils;
  DQD.backend = MockBackend;
  DQD.assistant = {
    getAssistantResponse,
    resetAssistant,
    getWelcomeMessage: () => ({ content: ASSISTANT_CONFIG.welcome.content, suggestions: ASSISTANT_CONFIG.welcome.suggestions.slice() })
  };
  // Alias global, tal como se solicita en la especificación
  global.getAssistantResponse = getAssistantResponse;
})(window);
