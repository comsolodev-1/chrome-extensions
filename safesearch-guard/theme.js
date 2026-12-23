// Applies the saved theme (light / dark / auto). Loaded in the head of every page.
(function () {
  const root = document.documentElement;
  const apply = (t) => {
    if (t === "light" || t === "dark") root.setAttribute("data-theme", t);
    else root.removeAttribute("data-theme");
  };
  try { apply(localStorage.getItem("theme")); } catch (e) {}
  chrome.storage.local.get("theme").then(({ theme }) => {
    apply(theme);
    try { localStorage.setItem("theme", theme || "auto"); } catch (e) {}
  });
  chrome.storage.onChanged.addListener((c, area) => {
    if (area === "local" && c.theme) {
      apply(c.theme.newValue);
      try { localStorage.setItem("theme", c.theme.newValue || "auto"); } catch (e) {}
    }
  });
})();
