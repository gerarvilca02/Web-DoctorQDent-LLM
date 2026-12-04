"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const catalog = DoctorQDent;
  const form = $("booking-form");
  const attention = $("atencion");
  const dentist = $("dentista");
  const date = $("fecha");
  const time = $("hora");
  const alias = $("alias");
  const status = $("booking-status");
  const dialog = $("dialog");

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function icon(name) {
    const tile = element("span", "", "tile");
    const image = document.createElement("img");
    image.src = "./assets/icons/" + name + ".svg";
    image.alt = "";
    image.width = 23;
    image.height = 23;
    tile.append(image);
    return tile;
  }

  function button(label, action, className = "btn secondary") {
    const node = element("button", label, className);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  function showDialog(title, paragraphs, actions = []) {
    $("dialog-title").textContent = title;
    $("dialog-body").replaceChildren(...paragraphs.map(text => element("p", text)));
    $("dialog-actions").replaceChildren(...actions);
    if (!dialog.open) dialog.showModal();
  }

  function selectOptions(control, placeholder, choices, preferred = "") {
    control.replaceChildren(new Option(placeholder, ""), ...choices.map(({ value, label }) => new Option(label, value)));
    control.value = choices.some(choice => choice.value === preferred) ? preferred : "";
    control.disabled = !choices.length;
  }

  function syncTimes(preferred = "") {
    const available = catalog.availability(dentist.value).find(day => day.date === date.value);
    const choices = (available?.times ?? []).map(value => ({ value, label: catalog.formatTime(value) }));
    selectOptions(time, "Selecciona un horario", choices, preferred);
  }

  function syncDates(preferredDate = "", preferredTime = "") {
    const available = catalog.availability(dentist.value);
    selectOptions(date, "Selecciona una fecha", available.map(day => ({
      value: day.date,
      label: catalog.formatDate(day.date)
    })), preferredDate);
    status.textContent = dentist.value && !available.length ? "Sin horarios de prueba en los próximos 14 días." : "";
    syncTimes(preferredTime);
  }

  function syncDentists(preferred = "") {
    const available = catalog.dentists.filter(person => person.options.includes(attention.value));
    selectOptions(dentist, "Selecciona un dentista", available.map(person => ({
      value: person.id,
      label: person.name
    })), preferred);
    syncDates();
  }

  function goToBooking(option, person = "") {
    if (dialog.open) dialog.close();
    attention.value = option;
    syncDentists(person);
    window.location.hash = "agenda";
    $("agenda").scrollIntoView();
    const next = person ? date : dentist;
    (next.disabled ? attention : next).focus({ preventScroll: true });
  }

  function showService(service) {
    showDialog(service.name, [
      service.description,
      ...service.details,
      "Desde S/ " + service.price + " · Precio referencial de demostración."
    ], [button("Consultar horarios", () => goToBooking(service.id), "btn")]);
  }

  function renderServices(category = "todos") {
    const matching = catalog.services.filter(service => category === "todos" || service.category === category);
    const cards = matching.map(service => {
      const card = element("article", "", "card");
      card.append(icon(service.icon), element("h3", service.name), element("p", service.description),
        element("p", "Desde S/ " + service.price, "price"),
        button("Ver detalles", () => showService(service)));
      card.querySelector("button").setAttribute("aria-label", "Ver detalles de " + service.name);
      return card;
    });
    $("service-cards").replaceChildren(...cards);
    $("filter-status").textContent = matching.length + " servicios disponibles en el filtro.";
  }

  const filters = Array.from(document.querySelectorAll("[data-filter]"));
  for (const control of filters) {
    control.addEventListener("click", () => {
      for (const filter of filters) filter.setAttribute("aria-pressed", String(filter === control));
      renderServices(control.dataset.filter);
    });
  }

  function renderPlans() {
    $("plan-cards").append(...catalog.plans.map(plan => {
      const card = element("article", "", plan.id === "universitario" ? "card plan-feature" : "card");
      const features = element("ul");
      features.append(...plan.details.map(detail => element("li", detail)));
      card.append(element("h3", plan.name), element("p", plan.description), features,
        element("p", "S/ " + plan.price, "price"), button("Elegir plan", () => goToBooking(plan.id)));
      card.querySelector("button").setAttribute("aria-label", "Elegir " + plan.name);
      return card;
    }));
  }

  function renderDentists() {
    $("dentist-cards").append(...catalog.dentists.map(person => {
      const card = element("article", "", "card");
      const action = button("Ver agenda", () => {
        const first = catalog.availability(person.id)[0];
        const summary = first
          ? "Próxima fecha de prueba · " + catalog.formatDate(first.date) + " · " + first.times.map(catalog.formatTime).join(", ")
          : "Sin horarios en los próximos 14 días.";
        const options = person.options.map(id => {
          const option = catalog.findOption(id);
          return button(option.name, () => goToBooking(option.id, person.id));
        });
        showDialog(person.name, [person.specialty, summary, "Elige la atención o plan para abrir la agenda."], options);
      }, "btn secondary card-cta");
      action.setAttribute("aria-label", "Ver agenda de " + person.name);
      card.append(icon("user"), element("h3", person.name), element("p", person.specialty), action);
      return card;
    }));
  }

  for (const item of catalog.faq) {
    const detail = element("details");
    detail.name = "dental-faq";
    detail.append(element("summary", item.question), element("p", item.answer));
    $("faq-items").append(detail);
  }

  selectOptions(attention, "Selecciona una atención", catalog.allOptions.map(option => ({
    value: option.id,
    label: option.name
  })));
  syncDentists();
  attention.addEventListener("change", () => syncDentists());
  dentist.addEventListener("change", () => syncDates());
  date.addEventListener("change", () => syncTimes());
  alias.addEventListener("input", () => alias.setCustomValidity(""));
  document.addEventListener("doctorqdent:availability", () => syncDates(date.value, time.value));

  form.addEventListener("submit", event => {
    event.preventDefault();
    const name = alias.value.trim();
    alias.setCustomValidity(name.length < 2 ? "Escribe un alias de al menos dos caracteres." : "");
    if (!form.reportValidity()) return;

    const appointment = { option: attention.value, dentist: dentist.value, date: date.value, time: time.value };
    if (!appointment.dentist || !appointment.date || !appointment.time) {
      status.textContent = "Selecciona dentista, fecha y horario para continuar.";
      (dentist.disabled ? attention : date.disabled ? dentist : time).focus();
      return;
    }
    const service = catalog.findOption(appointment.option).name;
    const provider = catalog.findDentist(appointment.dentist).name;
    const when = catalog.formatDate(appointment.date) + " · " + catalog.formatTime(appointment.time) + " (Lima)";
    showDialog("Revisa tu cita de prueba", [
      "Alias: " + name,
      service + " con " + provider,
      when,
      "Esta operación es simulada."
    ], [
      button("Confirmar cita de prueba", () => {
        if (!catalog.reserve(appointment)) {
          syncDates();
          showDialog("Horario no disponible", ["Elige otro horario para continuar con tu cita de prueba."],
            [button("Entendido", () => dialog.close(), "btn")]);
          dialog.querySelector("#dialog-close").focus();
          return;
        }
        alias.value = "";
        status.textContent = "Cita de prueba confirmada para el " + when + ".";
        showDialog("Cita de prueba confirmada", [service + " con " + provider, when, "La cita se simuló en esta sesión."],
          [button("Entendido", () => dialog.close(), "btn")]);
        dialog.querySelector("#dialog-close").focus();
      }, "btn"),
      button("Volver a editar", () => dialog.close())
    ]);
  });

  const policies = {
    privacy: ["Privacidad", "El prototipo mantiene la cita y el chat en memoria durante esta sesión. Al recargar, ambos se reinician. Usa un alias y evita compartir información personal."],
    terms: ["Términos y condiciones", "Sitio de demostración. Los precios, perfiles y horarios publicados son ilustrativos. Las consultas, planes y reservas son simulados."],
    social: ["Redes sociales", "Los perfiles oficiales estarán disponibles cuando se habiliten para el consultorio."]
  };
  for (const trigger of document.querySelectorAll("[data-policy]")) {
    trigger.addEventListener("click", () => {
      const [title, content] = policies[trigger.dataset.policy];
      showDialog(title, [content], [button("Entendido", () => dialog.close(), "btn")]);
    });
  }
  $("dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });

  const toggle = document.querySelector(".menu-toggle");
  const nav = $("navegacion");
  function setMenu(open) {
    nav.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  }
  toggle.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  nav.addEventListener("click", event => {
    if (event.target.closest("a")) setMenu(false);
  });
  for (const target of [nav, toggle]) {
    target.addEventListener("keydown", event => {
      if (event.key === "Escape" && nav.classList.contains("open")) {
        setMenu(false);
        toggle.focus();
      }
    });
  }

  renderServices();
  renderPlans();
  renderDentists();
  $("year").textContent = new Date().getFullYear();
})();
