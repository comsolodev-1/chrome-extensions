// Runs inside the visited page
async function collect() {
  const meta = s => document.querySelector(s)?.content?.trim() || "";
  const exists = async p => {
    try {
      const r = await fetch(p, { signal: AbortSignal.timeout(4000) });
      return r.ok && !(r.headers.get("content-type") || "").includes("text/html");
    } catch { return false; }
  };
  const imgs = [...document.images];
  const links = [...document.querySelectorAll("a[href]")].filter(a => a.protocol.startsWith("http"));
  const [robotsTxt, sitemap] = await Promise.all([exists("/robots.txt"), exists("/sitemap.xml")]);
  return {
    url: location.href,
    https: location.protocol === "https:",
    title: document.title.trim(),
    desc: meta('meta[name="description" i]'),
    robots: meta('meta[name="robots" i]'),
    viewport: meta('meta[name="viewport" i]'),
    canonical: document.querySelector('link[rel="canonical"]')?.href || "",
    lang: document.documentElement.lang,
    h1: [...document.querySelectorAll("h1")].map(h => h.innerText.trim()),
    h2: document.querySelectorAll("h2").length,
    words: (document.body.innerText.match(/\S+/g) || []).length,
    imgs: imgs.length,
    noAlt: imgs.filter(i => !i.hasAttribute("alt")).length,
    internal: links.filter(a => a.host === location.host).length,
    external: links.filter(a => a.host !== location.host).length,
    og: ["og:title", "og:description", "og:image"].filter(p => !meta(`meta[property="${p}"]`)),
    schema: document.querySelectorAll('script[type="application/ld+json"]').length,
    robotsTxt, sitemap
  };
}

function grade(d) {
  const out = [];
  const add = (name, status, note) => out.push({ name, status, note });
  const length = (name, text, min, max) =>
    !text ? add(name, "fail", `Missing. Add one of ${min}–${max} characters.`)
      : add(name, text.length >= min && text.length <= max ? "pass" : "warn",
          `${text.length} characters (aim for ${min}–${max}): ${text}`);

  length("Title", d.title, 30, 60);
  length("Meta description", d.desc, 70, 160);
  add("Indexing", /noindex|none/i.test(d.robots) ? "fail" : "pass",
    /noindex|none/i.test(d.robots) ? "Robots meta tag blocks search engines." : "No noindex tag found.");
  add("H1 heading", d.h1.length === 1 ? "pass" : d.h1.length ? "warn" : "fail",
    d.h1.length ? `${d.h1.length} found: ${d.h1.join(" | ")}` : "Missing. Add one main heading.");
  add("Subheadings", d.h2 ? "pass" : "warn", `${d.h2} H2 headings.`);
  add("Content length", d.words >= 300 ? "pass" : "warn", `About ${d.words} words.`);
  add("Image alt text", d.noAlt ? "warn" : "pass", `${d.noAlt} of ${d.imgs} images have no alt attribute.`);
  add("HTTPS", d.https ? "pass" : "fail", d.https ? "Connection is secure." : "Move the site to HTTPS.");
  add("Mobile viewport", d.viewport ? "pass" : "fail", d.viewport || "Missing viewport tag.");
  add("Canonical URL", d.canonical ? "pass" : "warn", d.canonical || "Not set.");
  add("Page language", d.lang ? "pass" : "warn", d.lang || "Add a lang attribute on <html>.");
  add("Social preview", d.og.length ? "warn" : "pass", d.og.length ? `Missing ${d.og.join(", ")}` : "Open Graph tags are set.");
  add("Structured data", d.schema ? "pass" : "warn", `${d.schema} JSON-LD blocks.`);
  add("Links", d.internal ? "pass" : "warn", `${d.internal} internal, ${d.external} external.`);
  add("robots.txt", d.robotsTxt ? "pass" : "warn", d.robotsTxt ? "Found." : "Not found.");
  add("sitemap.xml", d.sitemap ? "pass" : "warn", d.sitemap ? "Found." : "Not found at /sitemap.xml.");
  return out;
}

const $ = id => document.getElementById(id);

(async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result: d }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collect });
    const checks = grade(d);
    const points = { pass: 1, warn: 0.5, fail: 0 };
    const score = Math.round(100 * checks.reduce((n, c) => n + points[c.status], 0) / checks.length);
    const count = s => checks.filter(c => c.status === s).length;
    $("score").textContent = score;
    $("score").style.color = `var(--${score >= 80 ? "pass" : score >= 50 ? "warn" : "fail"})`;
    $("sum").textContent = `${count("fail")} to fix, ${count("warn")} to improve, ${count("pass")} passed`;
    $("url").textContent = d.url;

    const order = { fail: 0, warn: 1, pass: 2 };
    for (const c of [...checks].sort((a, b) => order[a.status] - order[b.status])) {
      const li = document.createElement("li");
      li.className = c.status;
      const b = document.createElement("b");
      const span = document.createElement("span");
      b.textContent = `${c.name} (${c.status})`;
      span.textContent = c.note; // textContent keeps page text from running as HTML
      li.append(b, span);
      $("list").append(li);
    }

    $("copy").hidden = false;
    $("copy").onclick = async () => {
      await navigator.clipboard.writeText(`SEO report: ${d.url}\nScore: ${score}/100\n\n` +
        checks.map(c => `[${c.status}] ${c.name}: ${c.note}`).join("\n"));
      $("copy").textContent = "Copied";
    };
  } catch {
    $("score").textContent = "–";
    $("sum").textContent = "Can’t check this page. Open a normal website and try again.";
  }
})();
