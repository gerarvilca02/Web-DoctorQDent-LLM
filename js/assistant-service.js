"use strict";

const DoctorQDent = (() => {
  const services = [
    { id: "evaluacion", name: "Evaluación dental", category: "prevencion", price: 60, icon: "tooth-blue", description: "Revisión inicial para conversar sobre tus prioridades y planificar tu atención.", details: ["Revisión general de dientes y encías", "Orientación sobre próximos pasos"] },
    { id: "limpieza", name: "Limpieza dental", category: "prevencion", price: 100, icon: "shield", description: "Una sesión de higiene en consultorio para complementar tu rutina diaria.", details: ["Higiene profesional", "Orientación para el cuidado en casa"] },
    { id: "brackets", name: "Evaluación de ortodoncia", category: "ortodoncia", price: 85, icon: "braces", description: "Consulta inicial para conocer opciones de alineación dental.", details: ["Revisión de alineación y mordida", "Conversación sobre brackets y alternativas"] },
    { id: "blanqueamiento", name: "Blanqueamiento dental", category: "estetica", price: 390, icon: "sparkles", description: "Conoce las opciones para aclarar el tono de tu sonrisa.", details: ["Evaluación previa", "Plan sujeto a evaluación profesional"] },
    { id: "restauracion", name: "Restauración con resina", category: "restauracion", price: 140, icon: "tooth-blue", description: "Consulta por opciones para recuperar la forma de una pieza dental.", details: ["Revisión previa del caso", "Precio estimado por pieza"] }
  ];

  const plans = [
    { id: "esencial", name: "Plan Esencial", price: 130, description: "Para ponerte al día con tu cuidado dental.", details: ["Evaluación dental", "Limpieza dental", "Pautas de cuidado en casa"] },
    { id: "universitario", name: "Plan Universitario", price: 99, description: "Una opción para quienes tienen carné universitario vigente.", details: ["Evaluación dental", "Limpieza dental", "Disponible con carné vigente"] },
    { id: "ortodoncia", name: "Plan Inicio Ortodoncia", price: 145, description: "Una primera evaluación para explorar alternativas de alineación.", details: ["Evaluación de ortodoncia", "Registro fotográfico inicial", "Orientación sobre opciones de tratamiento"] }
  ];

  const dentists = [
    { id: "valeria", name: "Dra. Valeria Ríos", specialty: "Prevención y odontología general", days: [1, 3, 5, 6], slots: ["09:00", "10:30", "15:00"], options: ["evaluacion", "limpieza", "restauracion", "esencial", "universitario"] },
    { id: "mateo", name: "Dr. Mateo Salazar", specialty: "Ortodoncia", days: [2, 4, 6], slots: ["10:00", "12:00", "17:00"], options: ["brackets", "ortodoncia"] },
    { id: "camila", name: "Dra. Camila Torres", specialty: "Estética y restauración dental", days: [1, 2, 4, 5], slots: ["09:30", "14:30", "16:00"], options: ["evaluacion", "limpieza", "blanqueamiento", "restauracion", "esencial", "universitario"] }
  ];

  const faq = [
    { question: "¿Cómo funciona el plan universitario?", answer: "El plan de demostración cuesta S/ 99 e incluye evaluación y limpieza. Para el ejemplo, se considera un carné universitario vigente.", keywords: /universitari|estudiant|carnet/ },
    { question: "¿Qué incluye mi primera visita?", answer: "En la primera visita puedes elegir una evaluación dental, conversar sobre tus prioridades y revisar las opciones de atención.", keywords: /primera (visita|cita|vez)/ },
    { question: "¿Los precios publicados son definitivos?", answer: "Los precios se muestran en soles y son ilustrativos. En una atención real, el costo de un tratamiento depende de la evaluación.", keywords: /definitiv|referencial|precio real/ },
    { question: "¿Cuál es el horario de atención?", answer: "El horario de ejemplo es de lunes a sábado, de 9:00 AM a 6:00 PM, hora de Lima. La disponibilidad depende del dentista.", keywords: /horario de atencion|a que hora|cuando abren/ },
    { question: "¿Mi cita de prueba queda registrada?", answer: "Una cita de prueba ocupa el horario durante la sesión actual. La agenda se reinicia al recargar la página y no contacta a ningún dentista.", keywords: /cita real|confirmacion|registrad|guardad/ }
  ];

  const registered = new Set();
  const allOptions = [...services, ...plans];
  const dayFormat = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const limaClock = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const findOption = id => allOptions.find(option => option.id === id);
  const findDentist = id => dentists.find(dentist => dentist.id === id);
  const slotKey = ({ dentist, date, time }) => [dentist, date, time].join("|");
  const formatDate = date => dayFormat.format(new Date(date + "T12:00:00Z"));

  function formatTime(time) {
    const [hour, minutes] = time.split(":");
    const hourNumber = Number(hour);
    return (hourNumber % 12 || 12) + ":" + minutes + (hourNumber < 12 ? " AM" : " PM");
  }

  function availability(dentistId, now = new Date()) {
    const dentist = findDentist(dentistId);
    if (!dentist) return [];
    const [today, currentTime] = limaClock.format(now).split(" ");
    const calendarDay = new Date(today + "T12:00:00Z");
    const openings = [];
    for (let offset = 0; offset < 14; offset += 1) {
      const date = calendarDay.toISOString().slice(0, 10);
      if (dentist.days.includes(calendarDay.getUTCDay())) {
        const times = dentist.slots.filter(time =>
          (date !== today || time > currentTime) && !registered.has(slotKey({ dentist: dentistId, date, time }))
        );
        if (times.length) openings.push({ date, times });
      }
      calendarDay.setUTCDate(calendarDay.getUTCDate() + 1);
    }
    return openings;
  }

  function reserve(appointment) {
    const dentist = findDentist(appointment.dentist);
    if (!dentist?.options.includes(appointment.option)) return false;
    const day = availability(dentist.id).find(entry => entry.date === appointment.date);
    if (!day?.times.includes(appointment.time)) return false;
    registered.add(slotKey(appointment));
    document.dispatchEvent(new CustomEvent("doctorqdent:availability"));
    return true;
  }

  return { services, plans, dentists, faq, allOptions, findOption, findDentist, formatDate, formatTime, availability, reserve };
})();

const DentyConfig = Object.freeze({
  welcome: "¡Hola! Soy Denty 🦷. Puedo ayudarte a explorar servicios, comparar planes y agendar una cita de prueba. ¿Por dónde empezamos?",
  quickReplies: ["Ver servicios", "Comparar planes", "Ver plan universitario", "Agendar cita"]
});

function normalizeMessage(message) {
  return message.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function getMockResponse(message, history, session) {
  const catalog = DoctorQDent;
  const query = normalizeMessage(message);
  const reply = (content, suggestions = [], nextSession = null, appointment = null) =>
    ({ content, suggestions, session: nextSession, appointment });
  const numbered = choices => choices.map((choice, index) => (index + 1) + ". " + choice.label).join("\n");
  const step = (prompt, stage, appointment, choices) => reply(
    prompt + "\n" + numbered(choices),
    choices.map(choice => choice.label),
    { stage, appointment, choices }
  );
  const startBooking = () => step(
    "¡Hagamos una cita de prueba! Elige la atención o plan.",
    "option",
    {},
    catalog.allOptions.map(option => ({ value: option.id, label: option.name }))
  );
  const offerTimes = appointment => {
    const choices = catalog.availability(appointment.dentist).slice(0, 3).flatMap(day =>
      day.times.map(time => ({
        value: { date: day.date, time },
        label: catalog.formatDate(day.date) + " · " + catalog.formatTime(time)
      }))
    );
    return choices.length
      ? step("Estos son los próximos horarios en Lima. Elige uno.", "time", appointment, choices)
      : reply("Este dentista no tiene horarios en los próximos 14 días. Puedes iniciar otra búsqueda.", ["Agendar cita"]);
  };

  if (/\b(cancelar|salir)\b/.test(query) && session) {
    return reply("Listo, saliste de la agenda de prueba.", DentyConfig.quickReplies);
  }
  if (/\b(agendar|reservar|sacar)\b/.test(query) || query === "cita") return startBooking();

  if (session) {
    const choice = /^\d+$/.test(query)
      ? session.choices[Number(query) - 1]
      : session.choices.find(item => normalizeMessage(item.label) === query);
    if (!choice) {
      return step("Elige una opción de la lista o escribe su número. Puedes escribir «cancelar» para volver.", session.stage, session.appointment, session.choices);
    }
    const appointment = session.appointment;
    if (session.stage === "option") {
      const matching = catalog.dentists.filter(dentist => dentist.options.includes(choice.value));
      return step("¿Con qué dentista te gustaría probar la agenda?", "dentist", { option: choice.value },
        matching.map(dentist => ({ value: dentist.id, label: dentist.name })));
    }
    if (session.stage === "dentist") return offerTimes({ ...appointment, dentist: choice.value });
    if (session.stage === "time") {
      const next = { ...appointment, ...choice.value };
      return step("Resumen de prueba\n" + catalog.findOption(next.option).name + " con " +
        catalog.findDentist(next.dentist).name + "\n" + choice.label,
        "confirm", next,
        [{ value: "confirm", label: "Confirmar cita de prueba" }, { value: "change", label: "Cambiar horario" }]);
    }
    if (session.stage === "confirm") {
      if (choice.value === "change") return offerTimes(appointment);
      return reply("¡Listo! Tu cita de prueba quedó simulada para el " + catalog.formatDate(appointment.date) +
        " a las " + catalog.formatTime(appointment.time) + " (Lima).", ["Ver servicios", "Agendar cita"], null, appointment);
    }
  }

  const faqMatch = catalog.faq.find(item => item.keywords.test(query));
  if (faqMatch) return reply(faqMatch.answer, ["Comparar planes", "Agendar cita"]);

  const service = catalog.services.find(item => query.includes(normalizeMessage(item.name))) ||
    catalog.services.find(item => query.includes(item.id === "brackets" ? "ortodoncia" : item.id));
  const plan = catalog.plans.find(item => query.includes(normalizeMessage(item.name)));
  const item = plan || service;
  if (item) return reply(item.name + " · " + (plan ? "S/ " : "Desde S/ ") + item.price +
    " (referencial). " + item.description + "\n" + item.details.join(" · "), ["Agendar cita"]);

  if (/\b(planes?|promociones?|beneficios?|descuentos?)\b/.test(query)) {
    return reply("Estos son los planes de prueba\n" + catalog.plans.map(plan => plan.name + " · S/ " + plan.price).join("\n"),
      catalog.plans.map(plan => plan.name));
  }
  if (/\b(horarios?|turnos?|agenda|disponibilidad|dentistas?)\b/.test(query)) {
    return reply("Puedes consultar los horarios de " + catalog.dentists.map(dentist => dentist.name).join(", ") +
      ". Elige «Agendar cita» para ver las próximas fechas disponibles.", ["Agendar cita"]);
  }
  if (/recomiend|recomenda|empezar|opcion/.test(query)) {
    return reply("Si quieres conocer las opciones de atención, puedes empezar por la evaluación dental desde S/ 60. Si estudias, el Plan Universitario de ejemplo incluye evaluación y limpieza por S/ 99.", ["Evaluación dental", "Plan Universitario", "Agendar cita"]);
  }
  const previousQuestion = history.filter(entry => entry.role === "user").at(-2);
  if (/^(y cuanto|y el precio|cuanto cuesta)\??$/.test(query) && previousQuestion) {
    const previous = normalizeMessage(previousQuestion.content);
    const option = catalog.allOptions.find(item => previous.includes(normalizeMessage(item.name)));
    if (option) return reply(option.name + " tiene un precio referencial de S/ " + option.price + ".", ["Agendar cita"]);
  }
  if (/\b(servicios?|atenciones?|tratamientos?|precios?|costos?|cuanto|tarifas?)\b/.test(query)) {
    return reply("Estos son los precios referenciales\n" + catalog.services.map(service => service.name + " · desde S/ " + service.price).join("\n"),
      ["Comparar planes", "Agendar cita"]);
  }
  if (/\b(contacto|correo|donde|ubicacion)\b/.test(query)) {
    return reply("DoctorQDent está situado en Lima, Perú. En este prototipo, hola@doctorqdent.example es el correo ilustrativo.", ["Agendar cita"]);
  }
  if (/\b(hola|buenas|buenos)\b/.test(query)) return reply(DentyConfig.welcome, DentyConfig.quickReplies);
  if (/^gracias\b/.test(query)) return reply("¡Con gusto! Aquí estoy si quieres seguir explorando.", DentyConfig.quickReplies);
  return reply("Puedo ayudarte con servicios, precios, planes y citas de prueba. Elige una opción para continuar.", DentyConfig.quickReplies);
}

async function getAssistantResponse(message, history, session = null) {
  const delay = 800 + Math.floor(Math.random() * 701);
  await new Promise(resolve => setTimeout(resolve, delay));
  return getMockResponse(message, history, session);
}
