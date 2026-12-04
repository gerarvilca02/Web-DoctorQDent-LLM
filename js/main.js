/* ==========================================================================
   DoctorQDent — main.js
   Interacciones generales de la plataforma (no incluye el chatbot).
   Depende de: assistant-service.js (datos del negocio y agenda simulada)
               chatbot.js (API window.DQDChat para abrir el asistente)
   ========================================================================== */
(function (global) {
  "use strict";

  const DQD = global.DQD || {};
  const DATA = DQD.data;
  const U = DQD.utils;
  const backend = DQD.backend;

  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

  /** Crea un elemento con atributos y texto de forma segura */
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([key, value]) => {
        if (value === null || value === undefined || value === false) return;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key === "dataset") Object.assign(node.dataset, value);
        else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? "" : value);
      });
    }
    (Array.isArray(children) ? children : children ? [children] : []).forEach((child) => {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  const icon = (name) => el("i", { "data-lucide": name, "aria-hidden": "true" });

  /** Convierte <i data-lucide> en SVG (si la librería cargó) */
  function refreshIcons() {
    try {
      if (global.lucide && typeof global.lucide.createIcons === "function") global.lucide.createIcons();
    } catch (err) {
      console.warn("No se pudieron cargar los íconos:", err);
    }
  }

  /** Ejecuta un módulo aislando sus errores para no romper el resto de la página */
  function safeInit(name, fn) {
    try { fn(); } catch (err) { console.error("[DoctorQDent] Error al iniciar " + name + ":", err); }
  }

  /* ------------------------------------------------------------------------
     NOTIFICACIONES (toasts)
     ------------------------------------------------------------------------ */
  const Toast = {
    show(type, title, message, timeout) {
      const region = $("#toastRegion");
      if (!region) return;
      const symbols = { success: "✓", error: "!", info: "i" };
      const toast = el("div", { class: "toast toast--" + type, role: type === "error" ? "alert" : "status" }, [
        el("span", { class: "toast-icon", "aria-hidden": "true", text: symbols[type] || "i" }),
        el("div", { class: "toast-body" }, [el("strong", { text: title }), message ? el("span", { text: message }) : null]),
        el("button", { class: "toast-close", type: "button", "aria-label": "Cerrar notificación", text: "×", onclick: () => dismiss() })
      ]);
      region.appendChild(toast);
      let timer = setTimeout(dismiss, timeout || 4500);
      function dismiss() {
        clearTimeout(timer);
        toast.classList.add("is-leaving");
        setTimeout(() => toast.remove(), 260);
      }
    },
    success(t, m) { this.show("success", t, m); },
    error(t, m) { this.show("error", t, m, 6000); },
    info(t, m) { this.show("info", t, m); }
  };

  /* ------------------------------------------------------------------------
     MODALES (con pila, foco atrapado y cierre con Esc)
     ------------------------------------------------------------------------ */
  const Modal = (function () {
    const stack = [];
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function open(id, trigger) {
      const modal = document.getElementById(id);
      if (!modal || !modal.hidden) return;
      modal.hidden = false;
      stack.push({ modal, trigger: trigger || document.activeElement });
      document.body.classList.add("no-scroll");
      refreshIcons();
      const first = modal.querySelector(".modal-dialog input, .modal-dialog select") || modal.querySelector(FOCUSABLE);
      setTimeout(() => first && first.focus(), 60);
    }

    function close(id) {
      const index = id ? stack.findIndex((s) => s.modal.id === id) : stack.length - 1;
      if (index < 0) return;
      const [{ modal, trigger }] = stack.splice(index, 1);
      modal.hidden = true;
      modal.dispatchEvent(new CustomEvent("modal:closed"));
      const chatFullscreen = document.querySelector(".chatbot.is-open") && global.matchMedia("(max-width: 640px)").matches;
      if (stack.length === 0 && !chatFullscreen) document.body.classList.remove("no-scroll");
      if (trigger && typeof trigger.focus === "function" && document.contains(trigger)) trigger.focus({ preventScroll: true });
    }

    function top() { return stack.length ? stack[stack.length - 1].modal : null; }

    function init() {
      document.addEventListener("click", (e) => {
        const opener = e.target.closest("[data-open-modal]");
        if (opener) { e.preventDefault(); open(opener.dataset.openModal, opener); return; }
        const closer = e.target.closest("[data-close-modal]");
        if (closer) { const m = closer.closest(".modal"); if (m) close(m.id); }
      });
      document.addEventListener("keydown", (e) => {
        const current = top();
        if (!current) return;
        if (e.key === "Escape") { e.preventDefault(); close(current.id); return; }
        if (e.key === "Tab") {
          const items = $$(FOCUSABLE, current).filter((n) => n.offsetParent !== null);
          if (!items.length) return;
          const first = items[0];
          const last = items[items.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      });
    }

    /** Diálogo de confirmación que devuelve una promesa booleana */
    function confirm(options) {
      return new Promise((resolve) => {
        const modal = $("#confirmModal");
        $("#confirmTitle").textContent = options.title || "¿Confirmar?";
        $("#confirmText").textContent = options.text || "";
        const ok = $("#confirmOk");
        const cancel = $("#confirmCancel");
        ok.textContent = options.okLabel || "Confirmar";
        cancel.textContent = options.cancelLabel || "Volver";
        let settled = false;
        const finish = (value) => {
          if (settled) return;
          settled = true;
          ok.removeEventListener("click", onOk);
          cancel.removeEventListener("click", onCancel);
          modal.removeEventListener("modal:closed", onClosed);
          if (!modal.hidden) close("confirmModal");
          resolve(value);
        };
        const onOk = () => finish(true);
        const onCancel = () => finish(false);
        const onClosed = () => finish(false);
        ok.addEventListener("click", onOk);
        cancel.addEventListener("click", onCancel);
        modal.addEventListener("modal:closed", onClosed);
        open("confirmModal");
        setTimeout(() => cancel.focus(), 80);
      });
    }

    return { init, open, close, confirm };
  })();

  /* ------------------------------------------------------------------------
     VALIDACIÓN DE FORMULARIOS
     ------------------------------------------------------------------------ */
  function setFieldError(input, message) {
    const field = input.closest(".form-field") || input.closest("form");
    const errorEl = field ? field.querySelector(".field-error") : null;
    if (field && field.classList.contains("form-field")) {
      field.classList.toggle("has-error", !!message);
      field.classList.toggle("is-valid", !message && !!input.value);
    }
    if (errorEl) errorEl.textContent = message || "";
    input.setAttribute("aria-invalid", message ? "true" : "false");
    return !message;
  }

  const validators = {
    name: (v) => (!v.trim() ? "Ingresa tu nombre." : !U.isValidName(v) ? "Usa solo letras (mínimo 3 caracteres)." : ""),
    email: (v) => (!v.trim() ? "Ingresa tu correo." : !U.isValidEmail(v) ? "Revisa el formato del correo (ej. nombre@correo.com)." : ""),
    phone: (v) => (!v.trim() ? "Ingresa tu celular." : !U.isValidPhone(v) ? "Debe tener 9 dígitos y empezar con 9." : ""),
    required: (v) => (!String(v).trim() ? "Este campo es obligatorio." : "")
  };

  function withLoading(button, ms) {
    button.classList.add("is-loading");
    button.disabled = true;
    return U.delay(ms).then(() => {
      button.classList.remove("is-loading");
      button.disabled = false;
    });
  }

  /* ------------------------------------------------------------------------
     HEADER Y NAVEGACIÓN
     ------------------------------------------------------------------------ */
  function initHeader() {
    const header = $("#siteHeader");
    const toggle = $("#menuToggle");
    const nav = $("#mainNav");
    const backToTop = $("#backToTop");

    const onScroll = () => {
      const y = global.scrollY;
      header.classList.toggle("is-scrolled", y > 10);
      backToTop.classList.toggle("is-visible", y > 700);
    };
    global.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const setMenu = (open) => {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
    };
    toggle.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
    nav.addEventListener("click", (e) => { if (e.target.closest("a, button")) setMenu(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("is-open")) { setMenu(false); toggle.focus(); } });
    document.addEventListener("click", (e) => {
      if (nav.classList.contains("is-open") && !e.target.closest("#mainNav, #menuToggle")) setMenu(false);
    });
    global.addEventListener("resize", () => { if (global.innerWidth > 960) setMenu(false); });

    backToTop.addEventListener("click", () => global.scrollTo({ top: 0, behavior: "smooth" }));

    // Enlace activo según la sección visible
    const links = $$(".nav-link");
    const sections = links.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
    if ("IntersectionObserver" in global) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            links.forEach((a) => {
              const active = a.getAttribute("href") === "#" + entry.target.id;
              a.classList.toggle("is-active", active);
              if (active) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
            });
          }
        });
      }, { rootMargin: "-45% 0px -50% 0px" });
      sections.forEach((s) => observer.observe(s));
    }

    // Enlaces dentro de modales que navegan: cierran el modal primero
    document.addEventListener("click", (e) => {
      const link = e.target.closest("[data-close-on-nav]");
      if (link) { const m = link.closest(".modal"); if (m) Modal.close(m.id); }
    });
  }

  /* ------------------------------------------------------------------------
     ANIMACIONES: aparición al hacer scroll y contadores
     ------------------------------------------------------------------------ */
  function initReveal() {
    const items = $$(".reveal");
    if (!("IntersectionObserver" in global) || global.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      items.forEach((i) => i.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const delay = parseInt(entry.target.dataset.revealDelay || "0", 10);
        setTimeout(() => entry.target.classList.add("is-visible"), delay);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    items.forEach((i) => observer.observe(i));
  }

  function initCounters() {
    const counters = $$("[data-count]");
    const format = (value, decimals) => value.toLocaleString("es-PE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const animate = (node) => {
      const target = parseFloat(node.dataset.count);
      const decimals = parseInt(node.dataset.decimals || "0", 10);
      const suffix = node.dataset.suffix || "";
      const duration = 1400;
      const start = performance.now();
      const step = (now) => {
        const p = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        node.textContent = format(target * eased, decimals) + (p === 1 ? suffix : "");
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    if (!("IntersectionObserver" in global)) { counters.forEach(animate); return; }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { animate(e.target); observer.unobserve(e.target); } });
    }, { threshold: 0.6 });
    counters.forEach((c) => observer.observe(c));
  }

  /* ------------------------------------------------------------------------
     SERVICIOS: render, filtros, búsqueda y detalle
     ------------------------------------------------------------------------ */
  const Services = (function () {
    let category = "todos";
    let query = "";

    function card(s, index) {
      const studentPrice = (s.from ? "desde " : "") + U.formatPrice(U.studentPrice(s));
      return el("article", { class: "service-card", style: "animation-delay:" + Math.min(index * 40, 400) + "ms" }, [
        el("div", { class: "service-top" }, [
          el("span", { class: "service-icon", "aria-hidden": "true" }, icon(s.icon)),
          s.badge ? el("span", { class: "badge" + (s.badge === "Más pedido" ? " badge--hot" : ""), text: s.badge })
                  : el("span", { class: "badge badge--silver", text: DATA.categories[s.category] })
        ]),
        el("h3", { text: s.name }),
        el("p", { class: "service-desc", text: s.short }),
        el("ul", { class: "service-features", "aria-label": "Características" },
          s.features.map((f) => el("li", null, [icon("check"), el("span", { text: f })]))),
        el("p", { class: "service-benefit" }, [icon("sparkle"), el("span", { text: s.benefit })]),
        el("div", { class: "service-bottom" }, [
          el("div", { class: "price" }, [
            el("small", { text: s.from ? "Desde" : "Precio" }),
            el("strong", { text: U.formatPrice(s.price) }),
            el("span", { class: "price-student", text: "Estudiantes: " + studentPrice })
          ]),
          el("div", { class: "service-actions" }, [
            el("button", { type: "button", class: "btn btn-ghost btn-sm", text: "Ver detalle", onclick: (e) => openDetail(s.id, e.currentTarget) }),
            el("button", { type: "button", class: "btn btn-primary btn-sm", text: "Reservar", onclick: () => Booking.preselectService(s.id) })
          ])
        ])
      ]);
    }

    function render() {
      const grid = $("#servicesGrid");
      const empty = $("#servicesEmpty");
      const q = U.normalize(query);
      const list = DATA.services.filter((s) => {
        const inCat = category === "todos" || s.category === category;
        const haystack = U.normalize([s.name, s.short, s.features.join(" "), s.keywords.join(" "), DATA.categories[s.category]].join(" "));
        return inCat && (!q || q.split(" ").every((word) => haystack.includes(word)));
      });
      grid.replaceChildren(...list.map(card));
      empty.hidden = list.length > 0;
      refreshIcons();
    }

    function openDetail(id, trigger) {
      const s = backend.getService(id);
      if (!s) return;
      const dentists = backend.getDentistsForService(id);
      const body = $("#serviceModalBody");
      body.replaceChildren(
        el("div", { class: "service-detail-head" }, [
          el("span", { class: "service-icon", "aria-hidden": "true" }, icon(s.icon)),
          el("div", null, [el("span", { class: "section-tag", text: DATA.categories[s.category] }), el("h2", { id: "serviceModalTitle", text: s.name })])
        ]),
        el("p", { class: "modal-sub", text: s.short }),
        el("div", { class: "detail-meta" }, [
          el("div", null, [el("small", { text: s.from ? "Desde" : "Precio" }), el("strong", { text: U.formatPrice(s.price) })]),
          el("div", null, [el("small", { text: "Estudiantes" }), el("strong", { text: U.formatPrice(U.studentPrice(s)) })]),
          el("div", null, [el("small", { text: "Duración" }), el("strong", { text: s.duration })])
        ]),
        el("div", { class: "detail-section" }, [
          el("h3", { text: "¿Qué incluye?" }),
          el("ul", { class: "service-features" }, s.features.map((f) => el("li", null, [icon("check"), el("span", { text: f })])))
        ]),
        el("div", { class: "detail-section" }, [
          el("h3", { text: "Beneficio para ti" }),
          el("p", { class: "service-benefit" }, [icon("sparkle"), el("span", { text: s.benefit })])
        ]),
        el("div", { class: "detail-section" }, [
          el("h3", { text: "Especialistas que lo realizan" }),
          el("p", { class: "hint", text: dentists.map((d) => d.name).join(" · ") + " — " + s.sessions })
        ]),
        el("div", { class: "detail-actions" }, [
          el("button", { type: "button", class: "btn btn-outline", onclick: () => { Modal.close("serviceModal"); Quote.openWith(s.id); } }, [icon("calculator"), "Agregar a presupuesto"]),
          el("button", { type: "button", class: "btn btn-primary", onclick: () => { Modal.close("serviceModal"); Booking.preselectService(s.id); } }, [icon("calendar-plus"), "Reservar cita"])
        ])
      );
      Modal.open("serviceModal", trigger);
    }

    function init() {
      render();
      const search = $("#serviceSearch");
      let timer;
      search.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => { query = search.value; render(); }, 180);
      });
      $$("#serviceFilters .chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          category = chip.dataset.filter;
          $$("#serviceFilters .chip").forEach((c) => {
            const active = c === chip;
            c.classList.toggle("is-active", active);
            c.setAttribute("aria-pressed", String(active));
          });
          render();
        });
      });
    }

    return { init, openDetail };
  })();

  /* ------------------------------------------------------------------------
     PLANES: render, facturación, comparación y solicitud
     ------------------------------------------------------------------------ */
  const Plans = (function () {
    let billing = "mensual";
    let selectedPlan = null;

    function priceBlock(p) {
      if (billing === "anual") {
        const yearly = p.monthly * 10;
        return el("div", { class: "plan-price" }, [
          el("strong", { text: U.formatPrice(yearly) }), el("small", { text: "/año" }),
          el("small", { class: "plan-equiv", text: "Equivale a " + U.formatMoney(yearly / 12) + " al mes" })
        ]);
      }
      return el("div", { class: "plan-price" }, [
        el("strong", { text: U.formatPrice(p.monthly) }), el("small", { text: "/mes" }),
        el("small", { class: "plan-equiv", text: "Sin permanencia mínima" })
      ]);
    }

    function render() {
      const grid = $("#plansGrid");
      grid.replaceChildren(...DATA.plans.map((p) =>
        el("article", { class: "plan-card" + (p.featured ? " plan-card--featured" : "") }, [
          p.ribbon ? el("span", { class: "plan-ribbon", text: p.ribbon }) : null,
          el("div", { class: "plan-head" }, [el("span", { class: "plan-icon", "aria-hidden": "true" }, icon(p.icon)), el("h3", { text: p.name })]),
          el("p", { class: "plan-desc", text: p.description }),
          priceBlock(p),
          el("ul", { class: "plan-features" }, p.features.map((f) =>
            el("li", { class: f.on ? null : "is-off" }, [icon(f.on ? "circle-check" : "circle-x"),
              el("span", { text: f.text }), f.on ? null : el("span", { class: "sr-only", text: " (no incluido)" })]))),
          el("button", {
            type: "button",
            class: "btn btn-block " + (p.featured ? "btn-light" : "btn-primary"),
            onclick: (e) => openRequest(p, e.currentTarget)
          }, ["Elegir " + p.name.replace("Plan ", "")])
        ])
      ));
      refreshIcons();
    }

    function renderCompare() {
      const head = $("#compareHead");
      const body = $("#compareBody");
      head.replaceChildren(el("tr", null, [el("th", { scope: "col", text: "Beneficio" })].concat(
        DATA.plans.map((p) => el("th", { scope: "col", class: p.featured ? "col-featured" : null, text: p.name })))));
      body.replaceChildren(...DATA.planComparison.map((row) =>
        el("tr", null, [el("th", { scope: "row", text: row[0] })].concat(row.slice(1).map((value, i) => {
          const featured = DATA.plans[i].featured ? "col-featured" : "";
          if (value === true) return el("td", { class: "yes " + featured }, [el("span", { "aria-hidden": "true", text: "✓" }), el("span", { class: "sr-only", text: "Incluido" })]);
          if (value === false) return el("td", { class: "no " + featured }, [el("span", { "aria-hidden": "true", text: "—" }), el("span", { class: "sr-only", text: "No incluido" })]);
          return el("td", { class: featured || null, text: value });
        })))
      ));
    }

    function setCompare(open) {
      const btn = $("#compareToggle");
      const table = $("#compareTable");
      table.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.querySelector("span").textContent = open ? "Ocultar comparación" : "Comparar planes en detalle";
    }

    function openRequest(plan, trigger) {
      selectedPlan = plan;
      $("#planModalName").textContent = plan.name;
      $("#planModalPrice").textContent = billing === "anual"
        ? "Pago anual: " + U.formatPrice(plan.monthly * 10) + " (2 meses gratis)"
        : "Pago mensual: " + U.formatPrice(plan.monthly) + " — sin permanencia mínima";
      Modal.open("planModal", trigger);
    }

    function initForm() {
      const form = $("#planForm");
      const name = $("#plName");
      const email = $("#plEmail");
      name.addEventListener("blur", () => setFieldError(name, validators.name(name.value)));
      email.addEventListener("blur", () => setFieldError(email, validators.email(email.value)));
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const ok = [setFieldError(name, validators.name(name.value)), setFieldError(email, validators.email(email.value))].every(Boolean);
        if (!ok) { form.querySelector("[aria-invalid='true']").focus(); return; }
        await withLoading(form.querySelector("button[type=submit]"), 1100);
        Modal.close("planModal");
        Toast.success("¡Solicitud enviada!", "Te contactaremos para activar tu " + (selectedPlan ? selectedPlan.name : "plan") + ". (Demostración: no se realizó ningún cobro.)");
        form.reset();
        $$(".form-field", form).forEach((f) => f.classList.remove("has-error", "is-valid"));
      });
    }

    function init() {
      render();
      renderCompare();
      $$(".toggle-option").forEach((btn) => {
        btn.addEventListener("click", () => {
          billing = btn.dataset.billing;
          $$(".toggle-option").forEach((b) => {
            const active = b === btn;
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-pressed", String(active));
          });
          render();
        });
      });
      $("#compareToggle").addEventListener("click", () => setCompare($("#compareTable").hidden));
      document.addEventListener("click", (e) => {
        if (e.target.closest("[data-action='open-compare']")) {
          setCompare(true);
          $("#planes").scrollIntoView({ behavior: "smooth" });
          setTimeout(() => $("#compareTable").scrollIntoView({ behavior: "smooth", block: "center" }), 600);
        }
      });
      initForm();
    }

    return { init };
  })();

  /* ------------------------------------------------------------------------
     SIMULADOR DE PRESUPUESTO
     ------------------------------------------------------------------------ */
  const Quote = (function () {
    function render() {
      const list = $("#quoteList");
      const legend = list.querySelector("legend");
      list.replaceChildren(legend, ...DATA.services.map((s) =>
        el("label", { class: "quote-item" }, [
          el("input", { type: "checkbox", value: s.id, name: "quote" }),
          el("span", { text: s.name + (s.from ? " (desde)" : "") }),
          el("strong", { text: U.formatPrice(s.price) })
        ])
      ));
    }

    function compute() {
      const selected = $$("#quoteList input:checked").map((i) => backend.getService(i.value));
      const subtotal = selected.reduce((sum, s) => sum + s.price, 0);
      const discount = $("#quoteStudent").checked ? subtotal * DATA.studentDiscount : 0;
      const total = subtotal - discount;
      const installments = parseInt($("#quoteInstallments").value, 10);
      $("#quoteSubtotal").textContent = U.formatMoney(subtotal);
      $("#quoteDiscount").textContent = "- " + U.formatMoney(discount);
      $("#quoteTotal").textContent = U.formatMoney(total);
      $("#quoteInstallment").textContent = total > 0
        ? (installments > 1 ? installments + " × " + U.formatMoney(total / installments) : "Pago único")
        : "—";
      $("#quoteBook").disabled = selected.length === 0;
    }

    function openWith(serviceId) {
      const input = $("#quoteList input[value='" + serviceId + "']");
      if (input) input.checked = true;
      compute();
      Modal.open("quoteModal");
    }

    function init() {
      render();
      compute();
      $("#quoteModal").addEventListener("change", compute);
      $("#quoteReset").addEventListener("click", () => {
        $$("#quoteList input").forEach((i) => { i.checked = false; });
        compute();
      });
      $("#quoteBook").addEventListener("click", () => {
        Modal.close("quoteModal");
        Booking.preselectService("evaluacion");
        Toast.info("Primero, una evaluación", "Agenda tu evaluación y el especialista confirmará tu presupuesto final.");
      });
    }

    return { init, openWith };
  })();

  /* ------------------------------------------------------------------------
     AGENDA DE CITAS
     ------------------------------------------------------------------------ */
  const Booking = (function () {
    const state = { dentistId: null, date: null, time: null, specialty: "todas" };

    function setStep() {
      const current = !state.dentistId ? 1 : !state.date ? 2 : !state.time ? 3 : 4;
      $$("[data-step-indicator]").forEach((li) => {
        const n = parseInt(li.dataset.stepIndicator, 10);
        li.classList.toggle("is-current", n === current);
        li.classList.toggle("is-done", n < current);
        if (n === current) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      });
      $("#bookingForm").classList.toggle("is-locked", current < 4);
      $("#bookingSubmit").disabled = current < 4;
      updateSummary();
    }

    function renderSpecialties() {
      const select = $("#specialtyFilter");
      const specialties = Array.from(new Set(DATA.dentists.map((d) => d.specialty)));
      specialties.forEach((s) => select.appendChild(el("option", { value: s, text: s })));
      select.addEventListener("change", () => { state.specialty = select.value; renderDentists(); });
    }

    function renderDentists() {
      const grid = $("#dentistsGrid");
      const list = DATA.dentists.filter((d) => state.specialty === "todas" || d.specialty === state.specialty);
      grid.replaceChildren(...list.map((d) => {
        const next = backend.getAvailableDates(d.id, 14).find((x) => x.free > 0);
        return el("button", {
          type: "button", class: "dentist-card", role: "radio",
          "aria-checked": String(state.dentistId === d.id),
          onclick: () => selectDentist(d.id)
        }, [
          el("img", { src: d.image, alt: "", width: "64", height: "64", loading: "lazy" }),
          el("span", { class: "dentist-info" }, [
            el("strong", { text: d.name }),
            el("span", { class: "specialty", text: d.specialty }),
            el("span", { class: "dentist-meta" }, [
              el("span", null, [icon("star"), d.rating.toFixed(1) + " (" + d.reviews + ")"]),
              el("span", null, [icon("award"), d.experience + " años"]),
              el("span", null, [icon("calendar"), next ? "Próx.: " + U.formatDateShort(next.iso) : "Sin cupos"])
            ])
          ]),
          el("span", { class: "dentist-check", "aria-hidden": "true" }, icon("check"))
        ]);
      }));
      refreshIcons();
    }

    function selectDentist(id) {
      state.dentistId = id;
      state.date = null;
      state.time = null;
      renderDentists();
      renderDates();
      renderTimes();
      syncServiceOptions();
      setStep();
    }

    function renderDates() {
      const strip = $("#dateStrip");
      if (!state.dentistId) { strip.replaceChildren(el("p", { class: "hint", text: "Primero elige un especialista." })); return; }
      const dates = backend.getAvailableDates(state.dentistId, 14);
      strip.replaceChildren(...dates.map((d) => {
        const disabled = !d.works || d.free === 0;
        const label = U.formatDateLong(d.iso) + (disabled ? (d.works ? ", sin turnos" : ", no atiende") : ", " + d.free + " horarios libres");
        return el("button", {
          type: "button", class: "date-chip", role: "radio",
          "aria-checked": String(state.date === d.iso), "aria-label": label,
          disabled: disabled, onclick: () => selectDate(d.iso)
        }, [
          el("small", { text: U.formatDateShort(d.iso).split(" ")[0] }),
          el("strong", { text: String(d.day) }),
          el("span", { class: "slots-left", text: !d.works ? "No atiende" : d.free === 0 ? "Lleno" : d.free + " libres" })
        ]);
      }));
    }

    function selectDate(iso) {
      state.date = iso;
      state.time = null;
      renderDates();
      renderTimes();
      setStep();
    }

    function renderTimes() {
      const grid = $("#timeGrid");
      if (!state.date) { grid.replaceChildren(el("p", { class: "hint", text: "Selecciona una fecha para ver los horarios." })); return; }
      const slots = backend.getSlots(state.dentistId, state.date);
      grid.replaceChildren(...slots.map((s) => el("button", {
        type: "button", class: "time-slot", role: "radio",
        "aria-checked": String(state.time === s.time),
        "aria-label": s.time + (s.available ? "" : ", ocupado"),
        disabled: !s.available, text: s.time,
        onclick: () => { state.time = s.time; renderTimes(); setStep(); }
      })));
    }

    function renderServiceOptions() {
      const select = $("#bkService");
      DATA.services.forEach((s) => select.appendChild(el("option", { value: s.id, text: s.name + " — " + U.priceLabel(s) })));
      select.addEventListener("change", () => { updateSummary(); if (select.value) setFieldError(select, ""); });
    }

    function syncServiceOptions() {
      const dentist = backend.getDentist(state.dentistId);
      const select = $("#bkService");
      $$("option", select).forEach((opt) => {
        if (!opt.value) return;
        const s = backend.getService(opt.value);
        const offered = !dentist || dentist.services.includes(opt.value);
        opt.disabled = !offered;
        opt.textContent = s.name + " — " + U.priceLabel(s) + (offered ? "" : " (otro especialista)");
      });
      if (select.value && select.selectedOptions[0].disabled) select.value = "";
    }

    function updateSummary() {
      const dentist = backend.getDentist(state.dentistId);
      const service = backend.getService($("#bkService").value);
      const student = $("#bkStudent").checked;
      $("#sumDentist").textContent = dentist ? dentist.name : "—";
      $("#sumDate").textContent = state.date ? U.formatDateLong(state.date) : "—";
      $("#sumTime").textContent = state.time || "—";
      $("#sumService").textContent = service ? service.name : "—";
      $("#sumPrice").textContent = service
        ? (service.from ? "desde " : "") + U.formatPrice(student ? U.studentPrice(service) : service.price) + (student ? " (-15%)" : "")
        : "—";
    }

    /** Usado desde tarjetas de servicio, modal de detalle y simulador */
    function preselectService(serviceId) {
      const select = $("#bkService");
      const current = backend.getDentist(state.dentistId);
      if (!current || !current.services.includes(serviceId)) {
        const candidate = backend.getDentistsForService(serviceId)[0];
        if (candidate) {
          state.specialty = "todas";
          $("#specialtyFilter").value = "todas";
          selectDentist(candidate.id);
        }
      }
      select.value = serviceId;
      setFieldError(select, "");
      updateSummary();
      $("#agenda").scrollIntoView({ behavior: "smooth" });
      const service = backend.getService(serviceId);
      Toast.info("Servicio seleccionado", (service ? service.name : "") + ". Ahora elige fecha y hora.");
    }

    function validateForm() {
      const fields = [
        [$("#bkName"), validators.name],
        [$("#bkEmail"), validators.email],
        [$("#bkPhone"), validators.phone],
        [$("#bkService"), validators.required]
      ];
      const results = fields.map(([input, fn]) => setFieldError(input, fn(input.value)));
      const consent = $("#bkConsent");
      const consentError = $("[data-error-for='consent']");
      consentError.textContent = consent.checked ? "" : "Debes aceptar la política de privacidad para continuar.";
      results.push(consent.checked);
      return results.every(Boolean);
    }

    function showSuccess(booking) {
      const dentist = backend.getDentist(booking.dentistId);
      const service = backend.getService(booking.serviceId);
      $("#successCode").textContent = booking.code;
      const rows = [
        ["Paciente", booking.name],
        ["Especialista", dentist.name],
        ["Servicio", service.name],
        ["Fecha", U.formatDateLong(booking.date)],
        ["Hora", booking.time]
      ];
      $("#successSummary").replaceChildren(...rows.map(([k, v]) => el("div", null, [el("dt", { text: k }), el("dd", { text: v })])));
      Modal.open("successModal");
    }

    function initForm() {
      const form = $("#bookingForm");
      const map = { bkName: validators.name, bkEmail: validators.email, bkPhone: validators.phone };
      Object.entries(map).forEach(([id, fn]) => {
        const input = $("#" + id);
        input.addEventListener("blur", () => { if (input.value) setFieldError(input, fn(input.value)); });
        input.addEventListener("input", () => { if (input.getAttribute("aria-invalid") === "true") setFieldError(input, fn(input.value)); });
      });
      $("#bkPhone").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/[^\d\s]/g, ""); });
      $("#bkStudent").addEventListener("change", updateSummary);
      $("#bkConsent").addEventListener("change", (e) => { if (e.target.checked) $("[data-error-for='consent']").textContent = ""; });

      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state.dentistId || !state.date || !state.time) {
          Toast.error("Faltan datos", "Elige especialista, fecha y hora antes de confirmar.");
          return;
        }
        if (!validateForm()) {
          const firstInvalid = form.querySelector("[aria-invalid='true']") || $("#bkConsent");
          firstInvalid.focus();
          Toast.error("Revisa el formulario", "Hay campos con errores.");
          return;
        }
        const submit = $("#bookingSubmit");
        await withLoading(submit, 1200);
        try {
          const booking = backend.createBooking({
            dentistId: state.dentistId, date: state.date, time: state.time,
            serviceId: $("#bkService").value, name: $("#bkName").value, email: $("#bkEmail").value,
            phone: $("#bkPhone").value, student: $("#bkStudent").checked, notes: $("#bkNotes").value, channel: "web"
          });
          showSuccess(booking);
          form.reset();
          $$(".form-field", form).forEach((f) => f.classList.remove("has-error", "is-valid"));
          state.date = null;
          state.time = null;
          refresh();
        } catch (err) {
          Toast.error("No se pudo reservar", err.message);
          state.time = null;
          refresh();
        }
      });
    }

    function refresh() {
      renderDentists();
      renderDates();
      renderTimes();
      setStep();
    }

    function init() {
      renderSpecialties();
      renderServiceOptions();
      renderDentists();
      initForm();
      setStep();
      // Si el chatbot crea o cancela una cita, actualizamos la disponibilidad
      global.addEventListener("dqd:bookings-changed", refresh);

      $("#copyCode").addEventListener("click", async () => {
        const code = $("#successCode").textContent;
        try {
          await navigator.clipboard.writeText(code);
          Toast.success("Código copiado", code);
        } catch (err) {
          Toast.info("Copia tu código manualmente", code);
        }
      });
    }

    return { init, preselectService };
  })();

  /* ------------------------------------------------------------------------
     CONSULTA Y CANCELACIÓN DE CITAS
     ------------------------------------------------------------------------ */
  function initLookup() {
    const form = $("#lookupForm");
    const input = $("#lookupCode");
    const result = $("#lookupResult");

    input.addEventListener("input", () => { input.value = input.value.toUpperCase(); });

    function renderBooking(b) {
      const status = backend.bookingStatus(b);
      const dentist = backend.getDentist(b.dentistId);
      const service = backend.getService(b.serviceId);
      const pill = { confirmada: ["status-pill--ok", "Confirmada"], cancelada: ["status-pill--cancel", "Cancelada"], atendida: ["status-pill--done", "Atendida"] }[status];
      const rows = [["Código", b.code], ["Paciente", b.name], ["Especialista", dentist ? dentist.name : "—"], ["Servicio", service ? service.name : "—"],
        ["Fecha", U.formatDateLong(b.date)], ["Hora", b.time], ["Canal", b.channel === "chat" ? "Asistente Denty" : "Web"]];
      result.replaceChildren(el("div", { class: "status-card" }, [
        el("span", { class: "status-pill " + pill[0], text: pill[1] }),
        el("dl", { class: "summary-list" }, rows.map(([k, v]) => el("div", null, [el("dt", { text: k }), el("dd", { text: v })]))),
        status === "confirmada" ? el("button", {
          type: "button", class: "btn btn-danger btn-block", text: "Cancelar esta cita",
          onclick: async () => {
            const ok = await Modal.confirm({
              title: "¿Cancelar tu cita?",
              text: "Se liberará el horario del " + U.formatDateLong(b.date) + " a las " + b.time + ". Esta acción no se puede deshacer.",
              okLabel: "Sí, cancelar", cancelLabel: "Mantener cita"
            });
            if (!ok) return;
            try {
              const updated = backend.cancelBooking(b.code);
              renderBooking(updated);
              Toast.success("Cita cancelada", "Demostración: no se realizó ninguna operación real.");
            } catch (err) {
              Toast.error("No se pudo cancelar", err.message);
            }
          }
        }) : null
      ]));
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const raw = input.value.trim().toUpperCase();
      const match = raw.match(/^DQD-?(\d{4})$/);
      if (!setFieldError(input, !raw ? "Ingresa tu código." : !match ? "El formato debe ser DQD-1234." : "")) return;
      result.replaceChildren();
      await withLoading(form.querySelector("button[type=submit]"), 700);
      const booking = backend.findBooking("DQD-" + match[1]);
      if (!booking) {
        result.replaceChildren(el("p", { class: "status-error" }, [icon("search-x"),
          el("span", { text: "No encontramos una reserva con ese código. Recuerda que en esta demo las reservas se guardan solo en este navegador." })]));
        refreshIcons();
        return;
      }
      renderBooking(booking);
    });

    $("#lookupModal").addEventListener("modal:closed", () => {
      form.reset();
      result.replaceChildren();
      setFieldError(input, "");
    });
  }

  /* ------------------------------------------------------------------------
     FAQ: acordeón y búsqueda
     ------------------------------------------------------------------------ */
  function initFaq() {
    const triggers = $$(".accordion-trigger");
    const setOpen = (btn, open) => {
      btn.setAttribute("aria-expanded", String(open));
      document.getElementById(btn.getAttribute("aria-controls")).hidden = !open;
      btn.closest(".accordion-item").classList.toggle("is-open", open);
    };
    triggers.forEach((btn) => {
      btn.addEventListener("click", () => {
        const willOpen = btn.getAttribute("aria-expanded") !== "true";
        triggers.forEach((other) => { if (other !== btn) setOpen(other, false); });
        setOpen(btn, willOpen);
      });
    });

    const search = $("#faqSearch");
    const empty = $("#faqEmpty");
    search.addEventListener("input", () => {
      const q = U.normalize(search.value);
      let visible = 0;
      $$(".accordion-item").forEach((item) => {
        const match = !q || U.normalize(item.textContent).includes(q);
        item.hidden = !match;
        if (match) visible++;
      });
      empty.hidden = visible > 0;
    });
  }

  /* ------------------------------------------------------------------------
     FOOTER: newsletter, redes, legales
     ------------------------------------------------------------------------ */
  const LEGAL = {
    privacy: {
      title: "Política de privacidad",
      sections: [
        ["Prototipo de demostración", "Este sitio es un prototipo educativo. No recopila, envía ni almacena datos en servidores. Las reservas de prueba se guardan únicamente en el almacenamiento local de tu navegador."],
        ["Datos que solicitaríamos", ["Nombre y datos de contacto para gestionar tu cita.", "Información clínica básica, solo durante la consulta presencial.", "Nunca solicitamos datos bancarios por este sitio ni por el asistente virtual."]],
        ["Tus derechos", "En una versión real, podrías ejercer tus derechos de acceso, rectificación, cancelación y oposición conforme a la Ley N.° 29733 de Protección de Datos Personales del Perú."],
        ["Asistente virtual", "Denty responde con mensajes predefinidos. El historial de la conversación se guarda temporalmente en tu navegador y se borra al cerrar la pestaña o iniciar una nueva conversación."]
      ]
    },
    terms: {
      title: "Términos y condiciones",
      sections: [
        ["Uso del sitio", "La información de servicios, precios y planes es referencial y ficticia. Los precios finales se confirman tras la evaluación clínica."],
        ["Reservas", ["Las reservas realizadas en este prototipo son simuladas y no generan una cita real.", "En una versión real, se pediría cancelar con al menos 12 horas de anticipación.", "El descuento universitario requiere carné vigente y no es acumulable con otras promociones."]],
        ["Pagos", "Este sitio no procesa pagos ni operaciones comerciales de ningún tipo."],
        ["Orientación del asistente", "Las recomendaciones del asistente virtual son orientativas y no reemplazan el diagnóstico de un profesional de la salud."]
      ]
    }
  };

  function openLegal(key, trigger) {
    const doc = LEGAL[key];
    if (!doc) return;
    $("#legalModalTitle").textContent = doc.title;
    const content = $("#legalContent");
    content.replaceChildren(...doc.sections.flatMap(([title, body]) => [
      el("h3", { text: title }),
      Array.isArray(body) ? el("ul", null, body.map((li) => el("li", { text: li }))) : el("p", { text: body })
    ]), el("p", { class: "hint", text: "Última actualización: diciembre de 2026." }));
    Modal.open("legalModal", trigger);
  }

  function initFooter() {
    $("#year").textContent = String(new Date().getFullYear());

    document.addEventListener("click", (e) => {
      const legal = e.target.closest("[data-legal]");
      if (legal) { e.preventDefault(); openLegal(legal.dataset.legal, legal); }
      const social = e.target.closest("[data-social]");
      if (social) {
        e.preventDefault();
        Toast.info(social.dataset.social + " de DoctorQDent", "Perfil ficticio: en la versión real este enlace abriría nuestra cuenta oficial.");
      }
    });

    const form = $("#newsletterForm");
    const input = $("#nlEmail");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!setFieldError(input, validators.email(input.value))) { input.focus(); return; }
      const btn = form.querySelector("button");
      btn.disabled = true;
      await U.delay(600);
      btn.disabled = false;
      form.reset();
      Toast.success("¡Suscripción registrada!", "Te enviaríamos promos para estudiantes. (Demostración: no se guardó tu correo.)");
    });
  }

  /* ------------------------------------------------------------------------
     INTEGRACIÓN CON EL CHATBOT
     ------------------------------------------------------------------------ */
  function initChatTriggers() {
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest("[data-chat-prompt]");
      if (!trigger) return;
      e.preventDefault();
      if (global.DQDChat) global.DQDChat.open(trigger.dataset.chatPrompt);
      else Toast.error("Asistente no disponible", "Recarga la página e inténtalo de nuevo.");
    });

    // Acciones que el asistente puede pedir a la interfaz
    global.addEventListener("dqd:assistant-action", (e) => {
      const action = e.detail && e.detail.action;
      if (action === "open-quote") {
        if (global.matchMedia("(max-width: 640px)").matches && global.DQDChat) global.DQDChat.minimize();
        Modal.open("quoteModal");
      }
    });
  }

  /* ------------------------------------------------------------------------
     ARRANQUE
     ------------------------------------------------------------------------ */
  function init() {
    document.documentElement.classList.remove("no-js");
    if (!DATA || !backend || !U) {
      console.error("[DoctorQDent] assistant-service.js no se cargó correctamente.");
      document.documentElement.classList.add("reveal-disabled");
      return;
    }
    safeInit("modales", Modal.init);
    safeInit("header", initHeader);
    safeInit("servicios", Services.init);
    safeInit("planes", Plans.init);
    safeInit("simulador", Quote.init);
    safeInit("agenda", Booking.init);
    safeInit("consulta de citas", initLookup);
    safeInit("FAQ", initFaq);
    safeInit("footer", initFooter);
    safeInit("chat", initChatTriggers);
    safeInit("animaciones", initReveal);
    safeInit("contadores", initCounters);
    refreshIcons();
  }

  global.addEventListener("error", (e) => {
    console.error("[DoctorQDent] Error no controlado:", e.message);
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window);
