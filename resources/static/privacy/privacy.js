const accent = document.querySelector(".page-accent");
const palettes = ["blue", "green", "base"];
let paletteIndex = 0;

if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  window.setInterval(() => {
    accent.dataset.palette = palettes[paletteIndex];
    paletteIndex = (paletteIndex + 1) % palettes.length;
  }, 20000);
}

// Keep the address out of the DOM until a visitor requests it.
for (const button of document.querySelectorAll("[data-mail]")) {
  button.addEventListener("click", event => {
    if (!event.isTrusted) return;
    const address = atob(button.dataset.mail);
    const link = document.createElement("a");
    link.href = "mailto:" + address;
    link.textContent = address;
    button.replaceWith(link);
    link.focus();
    link.click();
  });
}
