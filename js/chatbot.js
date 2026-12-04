/* ==========================================================================
   DoctorQDent — chatbot.js
   --------------------------------------------------------------------------
   Interfaz del asistente virtual "Denty" y gestión del historial.
   Este archivo NO genera respuestas: las pide a getAssistantResponse()
   (definida en assistant-service.js). Así, al conectar un LLM en el futuro,
   la interfaz no necesita cambios.

   Módulos:
     1. ConversationStore ... historial en formato { role, content }
     2. ChatView ............ renderizado seguro (textContent) de la interfaz
     3. ChatController ...... captura de mensajes, estados de carga y errores
   ========================================================================== */
(function (global) {
  "use strict";

  const DQD = global.DQD || {};
  const assistant = DQD.assistant;
  const config = DQD.config || { name: "Denty", maxMessageLength: 500 };

  /* ------------------------------------------------------------------------
     1. HISTORIAL DE CONVERSACIÓN
     Formato compatible con APIs de LLM: [{ role: "user"|"assistant", content }]
     Los metadatos de interfaz (hora, sugerencias) se guardan aparte.
     ------------------------------------------------------------------------ */
  const ConversationStore = (function () {
    const STORAGE_KEY = "dqd_chat_history_v1";
    let entries = []; // { role, content, ts, suggestions?, local? }

    function persist() {
      try { global.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); } catch (err) { /* sin persistencia */ }
    }

    return {
      load() {
        try {
          const raw = global.sessionStorage.getItem(STORAGE_KEY);
          const parsed = raw ? JSON.parse(raw) : [];
          entries = Array.isArray(parsed)
            ? parsed.filter((e) => e && (e.role === "user" || e.role === "assistant") && typeof e.content === "string")
            : [];
        } catch (err) {
          entries = [];
        }
        return entries.slice();
      },
      add(entry) {
        const item = {
          role: entry.role,
          content: String(entry.content),
          ts: Date.now(),
          suggestions: Array.isArray(entry.suggestions) ? entry.suggestions.slice(0, 5) : [],
          local: !!entry.local
        };
        entries.push(item);
        persist();
        return item;
      },
      clear() {
        entries = [];
        persist();
      },
      isEmpty() { return entries.length === 0; },
      /** Historial "limpio" para el asistente/LLM: solo role y content.
       *  Excluye mensajes locales (como la bienvenida) para que el
       *  historial siempre empiece con un mensaje del usuario. */
      getHistory() {
        return entries.filter((e) => !e.local).map((e) => ({ role: e.role, content: e.content }));
      },
      all() { return entries.slice(); }
    };
  })();

  /* ------------------------------------------------------------------------
     2. VISTA
     ------------------------------------------------------------------------ */
  const ChatView = (function () {
    const $ = (id) => document.getElementById(id);
    const els = {};

    function init() {
      els.root = $("chatbot");
      els.window = $("chatWindow");
      els.fab = $("chatFab");
      els.badge = $("fabBadge");
      els.teaser = $("chatTeaser");
      els.teaserClose = $("chatTeaserClose");
      els.messages = $("chatMessages");
      els.typing = $("chatTyping");
      els.form = $("chatForm");
      els.input = $("chatText");
      els.send = $("chatSend");
      els.status = $("chatStatus");
      els.btnNew = $("chatNew");
      els.btnMin = $("chatMinimize");
      els.btnClose = $("chatClose");
      return Object.values(els).every(Boolean);
    }

    function formatTime(ts) {
      const d = new Date(ts);
      return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    }

    /** Inserta texto con **negrita** y _cursiva_ sin usar innerHTML */
    function appendInline(parent, text) {
      const parts = String(text).split(/(\*\*[^*]+\*\*|_[^_]+_)/g);
      parts.forEach((part) => {
        if (!part) return;
        if (/^\*\*[^*]+\*\*$/.test(part)) {
          const strong = document.createElement("strong");
          strong.textContent = part.slice(2, -2);
          parent.appendChild(strong);
        } else if (/^_[^_]+_$/.test(part)) {
          const em = document.createElement("em");
          em.textContent = part.slice(1, -1);
          parent.appendChild(em);
        } else {
          parent.appendChild(document.createTextNode(part));
        }
      });
    }

    function renderRichText(container, text) {
      String(text).split("\n").forEach((line) => {
        const isBullet = /^•\s?/.test(line);
        const row = document.createElement("span");
        row.className = isBullet ? "bubble-bullet" : "bubble-line";
        const inner = document.createElement("span");
        appendInline(inner, isBullet ? line.replace(/^•\s?/, "") : line);
        row.appendChild(inner);
        container.appendChild(row);
      });
    }

    function scrollToBottom(smooth) {
      const box = els.messages;
      if (!box) return;
      global.requestAnimationFrame(() => {
        box.scrollTo({ top: box.scrollHeight, behavior: smooth === false ? "auto" : "smooth" });
      });
    }

    function renderMessage(entry, options) {
      const opts = options || {};
      const wrap = document.createElement("div");
      wrap.className = "msg msg--" + entry.role + (opts.error ? " msg--error" : "");

      if (entry.role === "assistant") {
        const avatar = document.createElement("img");
        avatar.className = "msg-avatar";
        avatar.src = "./assets/images/denty-avatar.svg";
        avatar.alt = "";
        avatar.width = 28;
        avatar.height = 28;
        wrap.appendChild(avatar);
      }

      const content = document.createElement("div");
      content.className = "msg-content";

      const bubble = document.createElement("div");
      bubble.className = "bubble";
      if (entry.role === "assistant") {
        renderRichText(bubble, entry.content);
      } else {
        bubble.textContent = entry.content; // texto del usuario: nunca como HTML
      }
      content.appendChild(bubble);

      const time = document.createElement("span");
      time.className = "msg-time";
      const author = entry.role === "user" ? "Tú" : config.name;
      time.textContent = author + " · " + formatTime(entry.ts || Date.now());
      content.appendChild(time);

      if (opts.onRetry) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "msg-retry";
        retry.textContent = "↻ Reintentar";
        retry.addEventListener("click", () => {
          wrap.remove();
          opts.onRetry();
        });
        content.appendChild(retry);
      }

      wrap.appendChild(content);
      els.messages.appendChild(wrap);
      scrollToBottom(opts.smooth);
      return wrap;
    }

    function renderSuggestions(list, onPick) {
      removeSuggestions();
      if (!Array.isArray(list) || list.length === 0) return;
      const box = document.createElement("div");
      box.className = "quick-replies";
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "Sugerencias de respuesta");
      list.slice(0, 5).forEach((text) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quick-reply";
        btn.textContent = text;
        btn.addEventListener("click", () => onPick(text));
        box.appendChild(btn);
      });
      els.messages.appendChild(box);
      scrollToBottom();
    }

    function removeSuggestions() {
      els.messages.querySelectorAll(".quick-replies").forEach((n) => n.remove());
    }

    function renderDayDivider() {
      const day = document.createElement("div");
      day.className = "chat-day";
      day.textContent = "Hoy";
      els.messages.appendChild(day);
    }

    function clearMessages() { els.messages.replaceChildren(); }

    function setTyping(on) {
      els.typing.hidden = !on;
      els.status.classList.toggle("is-busy", on);
      const statusText = on ? " Escribiendo…" : " En línea · Asistente virtual";
      const pulse = els.status.querySelector(".status-pulse");
      els.status.textContent = statusText;
      if (pulse) els.status.prepend(pulse);
      if (on) scrollToBottom();
    }

    function setBusy(on) {
      els.send.disabled = on || !els.input.value.trim();
      els.btnNew.disabled = false;
      els.messages.querySelectorAll(".quick-reply").forEach((b) => { b.disabled = on; });
      els.form.setAttribute("aria-busy", on ? "true" : "false");
    }

    function autoResize() {
      els.input.style.height = "auto";
      els.input.style.height = Math.min(els.input.scrollHeight, 110) + "px";
    }

    function flashInvalid() {
      els.input.classList.remove("is-invalid");
      void els.input.offsetWidth; // reinicia la animación
      els.input.classList.add("is-invalid");
      setTimeout(() => els.input.classList.remove("is-invalid"), 600);
    }

    function showConfirm(onEnd, onMinimize) {
      hideConfirm();
      const box = document.createElement("div");
      box.className = "chat-confirm";
      box.setAttribute("role", "alertdialog");
      box.setAttribute("aria-label", "Confirmar cierre del chat");
      const p = document.createElement("p");
      p.textContent = "¿Terminar la conversación? Se borrará el historial de este chat.";
      const actions = document.createElement("div");
      actions.className = "chat-confirm-actions";

      const make = (label, cls, handler) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = cls;
        b.textContent = label;
        b.addEventListener("click", () => { hideConfirm(); handler(); });
        actions.appendChild(b);
        return b;
      };
      const yes = make("Sí, terminar", "confirm-yes", onEnd);
      make("Solo minimizar", "confirm-min", onMinimize);
      make("Seguir aquí", "confirm-min", () => els.input.focus());

      box.append(p, actions);
      els.window.insertBefore(box, els.form);
      yes.focus();
    }

    function hideConfirm() {
      els.window.querySelectorAll(".chat-confirm").forEach((n) => n.remove());
    }

    return {
      init, els, renderMessage, renderSuggestions, removeSuggestions, renderDayDivider,
      clearMessages, setTyping, setBusy, autoResize, flashInvalid, scrollToBottom, showConfirm, hideConfirm
    };
  })();

  /* ------------------------------------------------------------------------
     3. CONTROLADOR
     ------------------------------------------------------------------------ */
  const ChatController = (function () {
    const V = ChatView;
    let isOpen = false;
    let isProcessing = false;
    let conversationToken = 0; // invalida respuestas pendientes al reiniciar
    let teaserTimer = null;
    const SEEN_KEY = "dqd_chat_seen";

    function hasSeen() { try { return global.sessionStorage.getItem(SEEN_KEY) === "1"; } catch (e) { return false; } }
    function markSeen() { try { global.sessionStorage.setItem(SEEN_KEY, "1"); } catch (e) { /* noop */ } }

    function isMobile() { return global.matchMedia("(max-width: 640px)").matches; }

    /* ---------- Apertura / cierre ---------- */
    function open(prefill) {
      hideTeaser();
      V.els.badge.hidden = true;
      markSeen();
      if (!isOpen) {
        isOpen = true;
        V.els.window.hidden = false;
        V.els.window.classList.remove("is-closing");
        V.els.root.classList.add("is-open");
        V.els.fab.setAttribute("aria-expanded", "true");
        V.els.fab.setAttribute("aria-label", "Cerrar chat con Denty");
        if (isMobile()) document.body.classList.add("no-scroll");
        if (ConversationStore.isEmpty()) startConversation();
        V.scrollToBottom(false);
      }
      if (typeof prefill === "string" && prefill.trim()) {
        handleSend(prefill);
      } else if (!isMobile()) {
        setTimeout(() => V.els.input.focus(), 80);
      }
    }

    /** Minimiza: oculta la ventana conservando el historial */
    function minimize() {
      if (!isOpen) return;
      isOpen = false;
      V.hideConfirm();
      V.els.window.classList.add("is-closing");
      V.els.fab.setAttribute("aria-expanded", "false");
      V.els.fab.setAttribute("aria-label", "Abrir chat con Denty, asistente virtual");
      document.body.classList.remove("no-scroll");
      setTimeout(() => {
        if (!isOpen) {
          V.els.window.hidden = true;
          V.els.root.classList.remove("is-open");
        }
        V.els.window.classList.remove("is-closing");
      }, 200);
      V.els.fab.focus({ preventScroll: true });
    }

    function toggle() { isOpen ? minimize() : open(); }

    /** Cerrar: pide confirmación porque termina la conversación */
    function requestClose() {
      if (ConversationStore.getHistory().length === 0) { minimize(); return; }
      V.showConfirm(() => { resetConversation(); minimize(); }, minimize);
    }

    /* ---------- Conversación ---------- */
    function startConversation() {
      V.clearMessages();
      V.renderDayDivider();
      const welcome = assistant ? assistant.getWelcomeMessage() : { content: "¡Hola! Soy Denty.", suggestions: [] };
      const entry = ConversationStore.add({ role: "assistant", content: welcome.content, suggestions: welcome.suggestions, local: true });
      V.renderMessage(entry, { smooth: false });
      V.renderSuggestions(welcome.suggestions, (t) => handleSend(t));
    }

    function resetConversation() {
      conversationToken++;
      isProcessing = false;
      V.setTyping(false);
      V.hideConfirm();
      ConversationStore.clear();
      if (assistant) assistant.resetAssistant();
      V.els.input.value = "";
      V.autoResize();
      startConversation();
      V.setBusy(false);
    }

    function restoreConversation() {
      const entries = ConversationStore.load();
      if (entries.length === 0) return;
      V.clearMessages();
      V.renderDayDivider();
      entries.forEach((e) => V.renderMessage(e, { smooth: false }));
      // Solo restauramos las sugerencias de la bienvenida (los flujos no se reanudan)
      const last = entries[entries.length - 1];
      if (entries.length === 1 && last.local) V.renderSuggestions(last.suggestions, (t) => handleSend(t));
      else V.renderSuggestions(["Quiero agendar una cita", "Ver precios", "Ver planes"], (t) => handleSend(t));
    }

    /* ---------- Envío de mensajes ---------- */
    function handleSend(text) {
      if (isProcessing) return; // evita envíos duplicados
      const message = String(text || "").trim();
      if (!message) { V.flashInvalid(); return; }
      const max = config.maxMessageLength || 500;
      if (message.length > max) {
        V.flashInvalid();
        return;
      }

      const historyBefore = ConversationStore.getHistory();
      const entry = ConversationStore.add({ role: "user", content: message });
      V.removeSuggestions();
      V.renderMessage(entry);
      V.els.input.value = "";
      V.autoResize();
      requestResponse(message, historyBefore);
    }

    async function requestResponse(message, historyBefore) {
      const token = conversationToken;
      isProcessing = true;
      V.setBusy(true);
      V.setTyping(true);
      try {
        if (!assistant || typeof assistant.getAssistantResponse !== "function") {
          throw new Error("El servicio del asistente no está disponible.");
        }
        const response = await assistant.getAssistantResponse(message, historyBefore);
        if (token !== conversationToken) return; // la conversación se reinició
        if (!response || typeof response.content !== "string") throw new Error("Respuesta inválida del asistente.");

        const entry = ConversationStore.add({ role: "assistant", content: response.content, suggestions: response.suggestions });
        V.setTyping(false);
        V.renderMessage(entry);
        V.renderSuggestions(response.suggestions, (t) => handleSend(t));
        if (response.action) {
          global.dispatchEvent(new CustomEvent("dqd:assistant-action", { detail: { action: response.action } }));
        }
      } catch (err) {
        if (token !== conversationToken) return;
        console.warn("[Denty] Error al obtener respuesta:", err);
        V.setTyping(false);
        V.renderMessage(
          { role: "assistant", content: "Ups 😵 tuve un problema para responder. ¿Lo intentamos otra vez?", ts: Date.now() },
          { error: true, onRetry: () => { if (!isProcessing) requestResponse(message, historyBefore); } }
        );
      } finally {
        if (token === conversationToken) {
          isProcessing = false;
          V.setTyping(false);
          V.setBusy(false);
          if (isOpen && !isMobile()) V.els.input.focus({ preventScroll: true });
        }
      }
    }

    /* ---------- Mensaje contextual ---------- */
    function showTeaser() {
      if (isOpen || hasSeen()) return;
      V.els.teaser.hidden = false;
    }
    function hideTeaser() {
      clearTimeout(teaserTimer);
      V.els.teaser.hidden = true;
    }

    /* ---------- Eventos ---------- */
    function bindEvents() {
      const E = V.els;
      E.fab.addEventListener("click", toggle);
      E.btnMin.addEventListener("click", minimize);
      E.btnClose.addEventListener("click", requestClose);
      E.btnNew.addEventListener("click", () => {
        resetConversation();
        E.input.focus({ preventScroll: true });
      });

      E.teaser.addEventListener("click", (e) => {
        if (e.target.closest("#chatTeaserClose")) return;
        open();
      });
      E.teaserClose.addEventListener("click", (e) => {
        e.stopPropagation();
        hideTeaser();
        markSeen();
      });

      E.form.addEventListener("submit", (e) => {
        e.preventDefault();
        handleSend(E.input.value);
      });

      E.input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          handleSend(E.input.value);
        }
      });

      E.input.addEventListener("input", () => {
        V.autoResize();
        E.send.disabled = isProcessing || !E.input.value.trim();
      });

      E.window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.stopPropagation(); minimize(); }
      });

      global.addEventListener("resize", () => {
        if (isOpen && isMobile()) document.body.classList.add("no-scroll");
        else document.body.classList.remove("no-scroll");
      });
    }

    function init() {
      if (!V.init()) {
        console.warn("[Denty] No se encontraron los elementos del chat en el DOM.");
        return;
      }
      if (!assistant) console.warn("[Denty] assistant-service.js no se cargó; el chat mostrará un error al responder.");
      bindEvents();
      restoreConversation();
      if (!hasSeen()) {
        V.els.badge.hidden = false;
        teaserTimer = setTimeout(showTeaser, 2500);
      }
    }

    return { init, open, minimize, close: requestClose, reset: resetConversation, send: (t) => { open(); handleSend(t); } };
  })();

  /* API pública mínima para que main.js pueda abrir el chat */
  global.DQDChat = {
    open: (prompt) => ChatController.open(prompt),
    minimize: () => ChatController.minimize(),
    reset: () => ChatController.reset(),
    getHistory: () => ConversationStore.getHistory()
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ChatController.init);
  } else {
    ChatController.init();
  }
})(window);
