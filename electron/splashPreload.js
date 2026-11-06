"use strict";

const { ipcRenderer } = require("electron");

let currentState = { status: "checking-for-updates" };
let domReady = false;

// The Huddle mark (same drawing as the app's logo); its bars are animated in index.css
const MARK_SVG = `<svg class="splash-mark" viewBox="0 0 32 32" aria-hidden="true">
  <defs><linearGradient id="splash-grad" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8b7bff"/><stop offset="1" stop-color="#3fd0c9"/>
  </linearGradient></defs>
  <path fill="url(#splash-grad)" d="M16 2.5C8.3 2.5 2.5 8.1 2.5 15c0 3.5 1.5 6.6 4 8.9l-1.3 5.4 6.1-2.9c1.5.5 3.1.7 4.7.7 7.7 0 13.5-5.3 13.5-12.1S23.7 2.5 16 2.5Z"/>
  <g fill="#ffffff">
    <rect class="bar" x="8.6" y="12.4" width="2.6" height="5.4" rx="1.3"/>
    <rect class="bar" x="13" y="8.6" width="2.6" height="13" rx="1.3"/>
    <rect class="bar" x="17.4" y="10.6" width="2.6" height="9" rx="1.3"/>
    <rect class="bar" x="21.8" y="13.2" width="2.6" height="3.8" rx="1.3"/>
  </g>
</svg>`;

function shouldShowProgress(state) {
  return (
    typeof state.progress === "number" &&
    (state.status === "downloading-updates" || state.status === "installing-updates")
  );
}

function getStatusText(state) {
  switch (state.status) {
    case "installing-updates":
      return "Instalando a atualização\u2026";
    case "downloading-updates":
      return "Baixando a atualização\u2026";
    case "update-failure":
      return `Não deu para atualizar, tentando de novo em ${Number(state.seconds ?? 0)} s\u2026`;
    case "launching":
      return "Abrindo\u2026";
    default:
      return "Procurando atualizações\u2026";
  }
}

function renderSplash(state) {
  const mount = document.getElementById("splash-mount");
  if (!mount) return;

  const existingStatus = mount.querySelector(".splash-status");
  if (existingStatus) {
    existingStatus.textContent = getStatusText(state);
    const splashText = existingStatus.closest(".splash-text");
    if (splashText) {
      const existingProgress = splashText.querySelector(".progress, .progress-placeholder");
      if (shouldShowProgress(state)) {
        const progress = document.createElement("div");
        progress.className = "progress";
        const bar = document.createElement("div");
        bar.className = "progress-bar";
        const complete = document.createElement("div");
        complete.className = "complete";
        complete.style.width = `${Number(state.progress)}%`;
        bar.appendChild(complete);
        progress.appendChild(bar);
        if (existingProgress) existingProgress.replaceWith(progress);
        else splashText.appendChild(progress);
      } else if (existingProgress && !existingProgress.classList.contains("progress-placeholder")) {
        const placeholder = document.createElement("div");
        placeholder.className = "progress-placeholder";
        placeholder.textContent = "\u00a0";
        existingProgress.replaceWith(placeholder);
      }
    }
    return;
  }

  const progressHtml = shouldShowProgress(state)
    ? `<div class="progress"><div class="progress-bar"><div class="complete" style="width: ${Number(state.progress)}%"></div></div></div>`
    : `<div class="progress-placeholder">&nbsp;</div>`;

  mount.innerHTML = `<div id="splash">
    ${MARK_SVG}
    <div class="splash-name">Huddle</div>
    <div class="splash-text">
      <span class="splash-status">${getStatusText(state)}</span>
      ${progressHtml}
    </div>
  </div>`;
}

ipcRenderer.on("DISCORD_SPLASH_UPDATE_STATE", (_, state) => {
  currentState = state;
  if (domReady) {
    renderSplash(state);
  }
});

window.addEventListener("DOMContentLoaded", () => {
  domReady = true;
  renderSplash(currentState);
  ipcRenderer.send("DISCORD_SPLASH_SCREEN_READY");
});
