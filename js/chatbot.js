"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const launch = $("chat-launch");
  const panel = $("chat-panel");
  const messages = $("chat-messages");
  const suggestions = $("chat-suggestions");
  const typing = $("chat-typing");
  const form = $("chat-form");
  const input = $("chat-input");
  const send = form.querySelector("button");
  const history = [];
  let session = null;
  let busy = false;
  let revision = 0;

  function scrollDown() {
    const content = $("chat-content");
    content.scrollTop = content.scrollHeight;
  }

  function addMessage(role, content) {
    const bubble = document.createElement("p");
    bubble.className = "bubble " + role;
    bubble.textContent = content;
    history.push({ role, content });
    messages.append(bubble);
    scrollDown();
  }

  function setSuggestions(options) {
    suggestions.replaceChildren(...options.map(text => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.addEventListener("click", () => submit(text));
      return button;
    }));
    scrollDown();
  }

  function loading(active) {
    busy = active;
    send.disabled = active;
    typing.hidden = !active;
    scrollDown();
  }

  function reset() {
    revision += 1;
    session = null;
    history.length = 0;
    messages.replaceChildren();
    input.value = "";
    loading(false);
    addMessage("assistant", DentyConfig.welcome);
    setSuggestions(DentyConfig.quickReplies);
  }

  function toggle(open) {
    panel.hidden = !open;
    launch.setAttribute("aria-expanded", String(open));
    launch.setAttribute("aria-label", open ? "Cerrar chat con Denty" : "Abrir chat con Denty");
    $("chat-launch-icon").src = open ? "./assets/icons/close-light.svg" : "./assets/icons/chat-light.svg";
    if (open) {
      panel.querySelector("button").focus({ preventScroll: true });
      scrollDown();
    } else {
      launch.focus({ preventScroll: true });
    }
  }

  async function submit(raw) {
    const message = raw.trim();
    if (busy || !message) return;
    const requestRevision = revision;
    input.value = "";
    addMessage("user", message);
    setSuggestions([]);
    loading(true);
    if (!panel.hidden) input.focus({ preventScroll: true });
    try {
      const result = await getAssistantResponse(message, history.slice(), session);
      if (revision !== requestRevision) return;
      session = result.session;
      if (result.appointment && !DoctorQDent.reserve(result.appointment)) {
        addMessage("assistant", "Ese horario ya no está disponible. Elige otro para continuar con la cita de prueba.");
        setSuggestions(["Agendar cita"]);
      } else {
        addMessage("assistant", result.content);
        setSuggestions(result.suggestions);
      }
    } catch {
      if (revision !== requestRevision) return;
      session = null;
      addMessage("assistant", "Ocurrió un problema al responder. Puedes intentarlo de nuevo.");
      setSuggestions(DentyConfig.quickReplies);
    } finally {
      if (revision === requestRevision) loading(false);
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    submit(input.value);
  });
  launch.addEventListener("click", () => toggle(panel.hidden));
  $("chat-close").addEventListener("click", () => toggle(false));
  $("chat-minimize").addEventListener("click", () => toggle(false));
  $("chat-reset").addEventListener("click", reset);
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape") toggle(false);
  });
  reset();
})();
