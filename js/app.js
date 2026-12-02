/* ─────────────────────────────────────────────────────────────────────────
   APP — rendering + interaction
   Requires js/data.js (content). js/media.js (generated image manifest) is
   optional: without it every image simply loads its original file.

   No libraries. Two rules keep the site light:
     1. nothing heavy exists until it is needed — players, previews, sketches
        and work details are created on demand and removed when out of view;
     2. nothing runs every frame — motion is CSS, visibility is observed.
   ───────────────────────────────────────────────────────────────────────── */

(function () {
  "use strict";

  const doc = document;
  const DATA = window.SITE_DATA || {};
  const MEDIA = window.SITE_MEDIA || {};
  const VIDEOS = window.SITE_VIDEOS || {};

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const conn = navigator.connection || {};
  // phones, data-saver, slow links and small machines get the 720p films
  const lean =
    !!conn.saveData ||
    /2g|3g/.test(conn.effectiveType || "") ||
    window.innerWidth <= 900 ||
    (navigator.deviceMemory || 8) <= 4 ||
    (navigator.hardwareConcurrency || 8) <= 4;

  /* ── helpers ──────────────────────────────────────────────────────────── */

  const $ = (sel, root = doc) => root.querySelector(sel);
  const $$ = (sel, root = doc) => Array.from(root.querySelectorAll(sel));
  const pad2 = (n) => String(n).padStart(2, "0");
  const url = (path) => encodeURI(path);

  function esc(text = "") {
    return String(text)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function slug(text = "") {
    return (
      text
        .replace(/Λ/g, "lambda-")
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "work"
    );
  }

  /* ── images: responsive variants, reserved boxes, fade-in ─────────────── */

  // srcset from the manifest; falls back to the plain file
  function srcAttrs(src, sizes) {
    const m = MEDIA[src];
    if (!m) return `src="${url(src)}"`;
    const set = m.v.map((w) => `${url(m.b)}-${w}.webp ${w}w`).join(", ");
    const mid = m.v[Math.min(1, m.v.length - 1)];
    return `src="${url(m.b)}-${mid}.webp" srcset="${set}" sizes="${sizes || "100vw"}" width="${m.w}" height="${m.h}"`;
  }

  function pic(src, o = {}) {
    if (!src) return "";
    return `<img ${srcAttrs(src, o.sizes)} alt="${esc(o.alt || "")}" decoding="async" ${
      o.eager ? 'fetchpriority="high"' : 'loading="lazy"'
    } draggable="false" data-fade${o.style ? ` style="${o.style}"` : ""}>`;
  }

  const tint = (src) => (MEDIA[src] ? `background-color:${MEDIA[src].c};` : "");
  const ratio = (src) => (MEDIA[src] ? `aspect-ratio:${MEDIA[src].w}/${MEDIA[src].h};` : "");

  // one best-fit file, for attributes that take a single URL (video posters)
  function oneUrl(src, want = 1280) {
    const m = MEDIA[src];
    if (!m) return url(src);
    const w = m.v.find((x) => x >= want) || m.v[m.v.length - 1];
    return `${url(m.b)}-${w}.webp`;
  }

  const posterOf = (video) => video.replace(/\.mp4$/i, ".poster.jpg");
  const filmSrc = (video) => url(lean && VIDEOS[video] ? video.replace(/\.mp4$/i, "-720.mp4") : video);

  // images fade up once decoded; a failed one is shown too (alt text, not a hole)
  function settle(root = doc) {
    $$("img[data-fade]", root).forEach((img) => {
      if (img.complete) img.classList.add("is-in");
    });
  }
  ["load", "error"].forEach((type) =>
    doc.addEventListener(
      type,
      (e) => {
        const t = e.target;
        if (t && t.tagName === "IMG" && t.hasAttribute("data-fade")) t.classList.add("is-in");
      },
      true
    )
  );

  /* ── works ────────────────────────────────────────────────────────────── */

  const works = new Map(); // article id → project

  function coverOf(p) {
    if (p.cover) return p.cover;
    const m = p.media;
    if (!m) return "";
    if (m.type === "vimeo") return `assets/covers/${m.id}.jpg`;
    if (m.type === "iframe-src") {
      const yt = /youtube\.com\/embed\/([^?]+)/.exec(m.src);
      if (yt) return `assets/covers/yt-${yt[1]}.jpg`;
      const vm = /player\.vimeo\.com\/video\/(\d+)/.exec(m.src);
      if (vm) return `assets/covers/${vm[1]}.jpg`;
      return "";
    }
    if (m.type === "video") return m.poster || posterOf(m.src);
    if (m.type === "gallery" && m.slides && m.slides.length) return m.slides[0].src;
    return m.src || "";
  }

  // what moves inside the strip while the row is hovered
  function previewOf(p) {
    const m = p.media;
    if (!m) return null;
    if (m.type === "vimeo") return { frame: `https://player.vimeo.com/video/${m.id}?background=1&autoplay=1&muted=1&loop=1` };
    if (m.type === "video") return { video: p.coverVideo || m.src };
    if (m.type === "iframe-src" && !m.interactive) {
      const sep = m.src.includes("?") ? "&" : "?";
      const yt = /youtube\.com\/embed\/([^?]+)/.exec(m.src);
      if (yt) return { frame: `${m.src}${sep}autoplay=1&mute=1&controls=0&loop=1&playlist=${yt[1]}&playsinline=1` };
      if (/player\.vimeo\.com/.test(m.src)) return { frame: `${m.src}${sep}background=1&autoplay=1&muted=1&loop=1` };
    }
    return null;
  }

  function rowHtml(p, i, id) {
    const cover = coverOf(p);
    const live = !cover && p.media && p.media.type === "iframe-src" && p.media.interactive;
    const focus = `object-position:50% ${p.coverY || "50%"}`;
    return `
      <article class="work" id="${id}">
        <button class="work-row" type="button" aria-expanded="false" aria-controls="${id}-detail">
          <span class="work-no mono">${pad2(i + 1)}</span>
          <span class="work-title">
            <b>${esc(p.title)}</b>
            ${p.context ? `<span class="mono">${esc(p.context)}</span>` : ""}
          </span>
          <span class="work-strip" data-media${cover ? ` style="${tint(cover)}"` : ""}${live ? ` data-live="${esc(p.media.src)}"` : ""}>${
            cover ? pic(cover, { sizes: "(max-width: 800px) 100vw, 50vw", eager: i < 4, style: focus }) : ""
          }</span>
          <span class="work-vert" aria-hidden="true">${esc(p.title)}</span>
          <span class="work-end">
            <span class="mono">${esc(p.year || "")}</span>
            <span class="work-sign" aria-hidden="true">+</span>
          </span>
        </button>
        <div class="work-detail" id="${id}-detail" hidden></div>
      </article>`;
  }

  // Full-width banner: the work fills the page edge to edge, with its title
  // set over it. Used where a page has a few works that should land at once.
  function bannerHtml(p, i, id) {
    const cover = coverOf(p);
    const live = !cover && p.media && p.media.type === "iframe-src" && p.media.interactive;
    const focus = `object-position:50% ${p.coverY || "50%"}`;
    const meta = [pad2(i + 1), p.context, p.year].filter(Boolean);
    return `
      <article class="work work--banner" id="${id}">
        <button class="work-row banner" type="button" aria-expanded="false" aria-controls="${id}-detail">
          <span class="banner-media" data-media${cover ? ` style="${tint(cover)}"` : ""}${live ? ` data-live="${esc(p.media.src)}"` : ""}>${
            cover ? pic(cover, { sizes: "100vw", eager: i === 0, style: focus }) : ""
          }</span>
          <span class="banner-text">
            <span class="banner-meta mono">${meta.map((m) => `<span>${esc(m)}</span>`).join("")}</span>
            <b class="banner-title">${esc(p.title)}</b>
          </span>
          <span class="banner-sign mono"><span data-sign-label>Open</span> <span class="work-sign" aria-hidden="true">+</span></span>
        </button>
        <div class="work-detail" id="${id}-detail" hidden></div>
      </article>`;
  }

  const ALLOW = "autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share";

  function playerHtml(m, title) {
    if (!m) return "";
    if (m.type === "vimeo" || m.type === "iframe-src") {
      const src = m.type === "vimeo" ? `https://player.vimeo.com/video/${m.id}?title=0&byline=0&portrait=0` : m.src;
      const cls = ["frame"];
      // a square piece is shown whole, as large as the screen height allows
      if (m.frameClass === "media-square") cls.push("frame--square");
      else if (m.contained || m.mediaClass === "media-small") cls.push("frame--narrow");
      return `
        <div class="${cls.join(" ")}" data-player>
          <iframe src="${esc(src)}" title="${esc(m.title || title)}" allow="${ALLOW}"
            referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
        </div>
        ${m.interactive ? `<p class="frame-note mono">Interactive — click and scroll inside the frame</p>` : ""}`;
    }
    if (m.type === "video") {
      const poster = m.poster || posterOf(m.src);
      return `
        <div class="frame">
          <video src="${url(m.src)}" poster="${oneUrl(poster)}" controls playsinline preload="metadata"></video>
        </div>`;
    }
    if (m.type === "gallery" || m.type === "grid") return wallHtml(m, title);
    if (m.src) return `<div class="frame" style="${ratio(m.src)}${tint(m.src)}">${pic(m.src, { alt: m.alt || title })}</div>`;
    return "";
  }

  // a set of stills / clips. Long sets of contained images become a contact
  // sheet (square cells); everything else flows in columns at natural ratios.
  function wallHtml(m, title) {
    const slides = m.slides || [];
    const sheet = m.type === "gallery" && m.imageFit === "contain" && slides.length > 6;
    const cls = sheet ? "wall wall--sheet" : `wall wall--flow${slides.length <= 2 ? " wall--two" : ""}`;
    const sizes = sheet ? "(max-width: 700px) 46vw, (max-width: 1100px) 30vw, 23vw" : slides.length <= 2 ? "50vw" : "(max-width: 700px) 50vw, 33vw";
    return `
      <div class="${cls}">
        ${slides
          .map((s) => {
            if (s.video) {
              const poster = posterOf(s.video);
              return `<div class="tile tile--clip" style="${ratio(poster)}${tint(poster)}">
                <video data-inview data-src="${url(s.video)}" poster="${oneUrl(poster, 800)}" muted loop playsinline preload="none" aria-label="${esc(s.alt || title)}"></video>
              </div>`;
            }
            return `<button class="tile" type="button" data-zoom="${esc(s.src)}" aria-label="${esc(s.alt || title)} — enlarge" style="${sheet ? "" : ratio(s.src) + tint(s.src)}">${pic(s.src, { alt: s.alt || title, sizes })}</button>`;
          })
          .join("")}
      </div>`;
  }

  // The text of a work is written as one block (Description / Info / Credits…).
  // Description runs in the reading column; the facts sit beside it.
  function textHtml(p) {
    const t = doc.createElement("template");
    t.innerHTML = p.bodyHtml || "";
    const main = [];
    const aside = [];
    let into = main;
    Array.from(t.content.children).forEach((node) => {
      if (node.tagName === "H4") {
        const key = node.textContent.trim().toLowerCase();
        into = /^(info|credits)/.test(key) ? aside : main;
        if (key === "description") return; // the reading column needs no label
      }
      (node.classList.contains("inline-source") ? aside : into).push(node.outerHTML);
    });
    if (p.kicker) aside.unshift(`<p class="mono"><i class="mark"></i>${esc(p.kicker)}</p>`);
    if (!main.length && !aside.length) return "";
    return `
      <div class="work-text${main.length ? "" : " work-text--meta-only"}">
        ${main.length ? `<div class="work-main prose">${main.join("")}</div>` : ""}
        ${aside.length ? `<aside class="work-aside prose">${aside.join("")}</aside>` : ""}
      </div>`;
  }

  function detailHtml(p) {
    return `
      ${playerHtml(p.media, p.title)}
      ${textHtml(p)}
      ${p.postMedia ? wallHtml(p.postMedia, p.title) : ""}
      <div class="work-close"><button class="text-btn mono" type="button" data-work-close>Close −</button></div>`;
  }

  function setWork(art, open, scroll) {
    const row = $(".work-row", art);
    const detail = $(".work-detail", art);
    const p = works.get(art.id);
    if (!row || !detail || !p) return;

    // layouts where the works sit side by side (columns, grid) show one work
    // at a time: its detail runs full width underneath
    const sideBySide = getComputedStyle(art).display === "contents";
    if (open && sideBySide) {
      $$(".work.is-open", art.parentElement).forEach((other) => other !== art && setWork(other, false, false));
    }

    if (open && !detail.dataset.ready) {
      // the full work (player, text, stills) is only built the first time
      detail.innerHTML = detailHtml(p);
      detail.dataset.ready = "1";
      settle(detail);
      watchClips(detail);
    }
    art.classList.toggle("is-open", open);
    row.setAttribute("aria-expanded", String(open));
    $(".work-sign", row).textContent = open ? "−" : "+";
    const signLabel = $("[data-sign-label]", row);
    if (signLabel) signLabel.textContent = open ? "Close" : "Open";
    detail.hidden = !open;

    // a hidden player keeps sounding: park embeds while closed
    $$("[data-player] iframe", detail).forEach((f) => {
      if (open && f.dataset.src) {
        f.src = f.dataset.src;
        delete f.dataset.src;
      } else if (!open && f.getAttribute("src")) {
        f.dataset.src = f.getAttribute("src");
        f.removeAttribute("src");
      }
    });
    if (!open) $$("video", detail).forEach((v) => v.pause());

    // a live strip rests while its work is open (the full sketch runs below it)
    const liveStrip = $("[data-live] iframe", row);
    if (liveStrip) {
      try { open ? liveStrip.contentWindow.noLoop() : liveStrip.contentWindow.loop(); } catch (err) {}
    }

    if (open) stopPreview();
    else if (row.classList.contains("banner") && bannerSeen.get(row)) startPreview(row, 500);
    if (scroll) {
      const to = !open ? row : sideBySide ? detail : art;
      to.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: open ? "start" : "nearest" });
    }
    try {
      history.replaceState(null, "", open ? `#${art.id}` : location.pathname + location.search);
    } catch (err) {}
  }

  function mountWorks(targetId, items) {
    const target = doc.getElementById(targetId);
    if (!target || !items) return;
    // entries may carry an explicit `order`; otherwise they keep array order
    const list = items.some((p) => typeof p.order === "number")
      ? [...items].sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      : items;
    const titled = list.filter((p) => (p.title || "").trim());
    // <div class="works" data-layout="banner"> → full-width banners; default → strip index
    const render = target.dataset.layout === "banner" ? bannerHtml : rowHtml;
    const taken = new Set();
    target.innerHTML = titled
      .map((p, i) => {
        let id = slug(p.title);
        while (taken.has(id) || (doc.getElementById(id) && !works.has(id))) id += "-2";
        taken.add(id);
        works.set(id, p);
        return render(p, i, id);
      })
      .join("");
    settle(target);

    // untitled interactive pieces run as live frames under the index
    const extra = doc.getElementById(`${targetId}-live`);
    if (extra) {
      extra.innerHTML = list
        .filter((p) => !(p.title || "").trim() && p.media && p.media.type === "iframe-src")
        .map((p) => {
          const t = doc.createElement("div");
          t.innerHTML = p.bodyHtml || "";
          return `
            <div class="live-frame" data-sketch="${esc(p.media.src)}" data-title="${esc(p.media.title || "Generative work")}"></div>
            <p class="live-note mono"><span>${esc(t.textContent.trim())}</span><span>Live — runs in your browser</span></p>`;
        })
        .join("");
    }
  }

  function initWorks() {
    doc.addEventListener("click", (e) => {
      const row = e.target.closest(".work-row");
      if (row) {
        const art = row.closest(".work");
        setWork(art, !art.classList.contains("is-open"), true);
        return;
      }
      const close = e.target.closest("[data-work-close]");
      if (close) setWork(close.closest(".work"), false, true);
    });

    // deep link: sound.html#everything opens that work
    const fromHash = () => {
      const hash = decodeURIComponent(location.hash.slice(1));
      const art = hash && works.has(hash) ? doc.getElementById(hash) : null;
      if (art && !art.classList.contains("is-open")) setWork(art, true, true);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
  }

  /* ── previews: one moving preview at a time ───────────────────────────────
     strip index → while a row is hovered; banners → the banner in view */

  let preview = null; // { row, el, timer, off }
  const bannerSeen = new WeakMap(); // banner row → is it (mostly) on screen

  function stopPreview() {
    if (!preview) return;
    const { el, timer, off } = preview;
    preview = null;
    clearTimeout(timer);
    if (off) off();
    if (el) {
      el.classList.remove("is-on");
      setTimeout(() => el.remove(), 520);
    }
  }

  function startPreview(row, dwell = 260) {
    const art = row.closest(".work");
    const p = works.get(art.id);
    const src = p && previewOf(p);
    const strip = $("[data-media]", row);
    if (!src || !strip || art.classList.contains("is-open")) return;
    const state = { row, el: null, timer: 0, off: null };
    preview = state;
    // a short dwell, so sweeping the pointer down the list loads nothing
    state.timer = setTimeout(() => {
      if (preview !== state) return;
      const show = () => preview === state && state.el && state.el.classList.add("is-on");
      if (src.video) {
        const v = doc.createElement("video");
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.preload = "auto";
        v.src = filmSrc(src.video);
        v.addEventListener("playing", show, { once: true });
        state.el = v;
        strip.appendChild(v);
        const play = v.play();
        if (play) play.catch(() => {});
      } else {
        const f = doc.createElement("iframe");
        f.src = src.frame;
        f.allow = "autoplay; fullscreen";
        f.tabIndex = -1;
        f.title = "";
        f.setAttribute("aria-hidden", "true");
        // show once the player reports that the picture is actually moving
        const hello = () => {
          try {
            f.contentWindow.postMessage(JSON.stringify({ method: "addEventListener", value: "timeupdate" }), "*");
            f.contentWindow.postMessage(JSON.stringify({ event: "listening" }), "*");
          } catch (err) {}
        };
        const onMsg = (e) => {
          if (e.source !== f.contentWindow) return;
          let d = e.data;
          if (typeof d === "string") { try { d = JSON.parse(d); } catch (err) { return; } }
          if (d && d.event === "ready") hello();
          if (d && (d.event === "timeupdate" || d.event === "playProgress" || (d.event === "infoDelivery" && d.info && d.info.playerState === 1))) show();
        };
        window.addEventListener("message", onMsg);
        state.off = () => window.removeEventListener("message", onMsg);
        f.addEventListener("load", () => {
          hello();
          setTimeout(show, 2600); // players that stay silent still get shown
        });
        state.el = f;
        strip.appendChild(f);
      }
    }, dwell);
  }

  function initPreviews() {
    if (reduced || conn.saveData) return;

    // banners: the one most in view plays, everything else is a still
    const banners = $$(".work-row.banner");
    if (banners.length) {
      const ratios = new Map();
      const pickBanner = () => {
        let best = null, top = 0.55;
        ratios.forEach((r, row) => { if (r > top) { top = r; best = row; } });
        banners.forEach((row) => bannerSeen.set(row, row === best));
        if ((preview && preview.row) === best) return;
        stopPreview();
        if (best) startPreview(best, 450);
      };
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => ratios.set(e.target, e.intersectionRatio));
          pickBanner();
        },
        { threshold: [0, 0.3, 0.55, 0.8, 1] }
      );
      banners.forEach((row) => io.observe(row));
      return;
    }

    if (!canHover) return;
    doc.addEventListener("pointerover", (e) => {
      const row = e.target.closest ? e.target.closest(".work-row") : null;
      if (row === (preview && preview.row)) return;
      stopPreview();
      if (row) startPreview(row);
    });
    doc.documentElement.addEventListener("pointerleave", stopPreview);
  }

  /* ── sketches: load when approached, pause when out of view ───────────── */

  function initSketches() {
    const hosts = $$("[data-sketch], [data-live]");
    if (!hosts.length || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          const host = e.target;
          let frame = $("iframe", host);
          if (e.isIntersecting && !frame && !reduced) {
            frame = doc.createElement("iframe");
            frame.src = host.dataset.sketch || host.dataset.live;
            frame.title = host.dataset.title || "";
            frame.allow = ALLOW;
            if (host.dataset.live) {
              frame.className = "is-live is-on";
              frame.tabIndex = -1;
              frame.setAttribute("aria-hidden", "true");
            }
            host.appendChild(frame);
          } else if (frame) {
            // p5 sketches expose loop()/noLoop(); anything else is unloaded
            try {
              const w = frame.contentWindow;
              if (typeof w.noLoop === "function" && typeof w.loop === "function") {
                e.isIntersecting ? w.loop() : w.noLoop();
                return;
              }
            } catch (err) {}
            if (!e.isIntersecting) frame.remove();
          }
        });
      },
      { rootMargin: "150px 0px" }
    );
    hosts.forEach((h) => io.observe(h));
  }

  /* ── clips inside walls: play only while on screen ────────────────────── */

  let clipIO = null;
  function watchClips(root = doc) {
    const clips = $$("video[data-inview]", root);
    if (!clips.length) return;
    if (!clipIO) {
      clipIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            const v = e.target;
            if (e.isIntersecting && !reduced) {
              if (v.dataset.src) {
                v.src = v.dataset.src;
                delete v.dataset.src;
              }
              const play = v.play();
              if (play) play.catch(() => {});
            } else v.pause();
          });
        },
        { threshold: 0.2 }
      );
    }
    clips.forEach((v) => clipIO.observe(v));
  }

  /* ── lightbox ─────────────────────────────────────────────────────────── */

  let lb = null;

  function initLightbox() {
    doc.addEventListener("click", (e) => {
      const tile = e.target.closest("[data-zoom]");
      if (!tile) return;
      const set = $$("[data-zoom]", tile.closest(".wall") || doc);
      openLightbox(set, set.indexOf(tile));
    });
  }

  function openLightbox(set, index) {
    if (!lb) {
      const d = doc.createElement("dialog");
      d.className = "lb";
      d.setAttribute("aria-label", "Image viewer");
      d.innerHTML = `
        <div class="lb-bar lb-bar--top mono"><span data-lb-count></span><button type="button" data-lb-close>Close</button></div>
        <div class="lb-stage"><img alt="" decoding="async"></div>
        <div class="lb-bar lb-bar--bottom mono"><span data-lb-alt></span><span class="lb-nav"><button type="button" data-lb-prev>← Prev</button><button type="button" data-lb-next>Next →</button></span></div>`;
      doc.body.appendChild(d);
      lb = { d, img: $("img", d), count: $("[data-lb-count]", d), alt: $("[data-lb-alt]", d), set: [], i: 0, from: null };
      $("[data-lb-close]", d).addEventListener("click", () => d.close());
      $("[data-lb-prev]", d).addEventListener("click", () => lbShow(lb.i - 1));
      $("[data-lb-next]", d).addEventListener("click", () => lbShow(lb.i + 1));
      $(".lb-stage", d).addEventListener("click", (e) => { if (e.target !== lb.img) d.close(); });
      d.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft") lbShow(lb.i - 1);
        if (e.key === "ArrowRight") lbShow(lb.i + 1);
      });
      d.addEventListener("close", () => { lb.img.removeAttribute("src"); lb.img.removeAttribute("srcset"); if (lb.from) lb.from.focus(); });
      let x0 = null;
      d.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
      d.addEventListener("pointerup", (e) => {
        if (x0 === null) return;
        const dx = e.clientX - x0;
        x0 = null;
        if (Math.abs(dx) > 50) lbShow(lb.i + (dx < 0 ? 1 : -1));
      });
    }
    lb.set = set;
    lb.from = set[index];
    lbShow(index);
    if (!lb.d.open) lb.d.showModal();
  }

  function lbShow(i) {
    const n = lb.set.length;
    lb.i = (i + n) % n;
    const tile = lb.set[lb.i];
    const src = tile.dataset.zoom;
    const m = MEDIA[src];
    const inner = $("img", tile);
    lb.img.removeAttribute("srcset");
    if (m) {
      // fitted to the stage: width-limited for wide images, height-limited for tall
      lb.img.sizes = `min(100vw, ${Math.round((86 * m.w) / m.h)}vh)`;
      lb.img.srcset = m.v.map((w) => `${url(m.b)}-${w}.webp ${w}w`).join(", ");
      lb.img.src = `${url(m.b)}-${m.v[m.v.length - 1]}.webp`;
      lb.img.width = m.w;
      lb.img.height = m.h;
    } else lb.img.src = url(src);
    lb.img.alt = inner ? inner.alt : "";
    lb.alt.textContent = inner ? inner.alt : "";
    lb.count.textContent = `${pad2(lb.i + 1)} / ${pad2(n)}`;
  }

  /* ── visual: background film (one Vimeo player at a time) ─────────────── */

  // Films alternate: a random one starts, and when it ends the next takes
  // over. The player is told to pause while the hero is scrolled away.
  function initFilm() {
    const host = $("[data-films]");
    if (!host || reduced || conn.saveData) return;
    const ids = host.dataset.films.split(",").map((s) => s.trim()).filter(Boolean);
    if (!ids.length) return;
    let cur = (Math.random() * ids.length) | 0;
    let frame = null;
    const say = (f, method, value) => {
      try { f.contentWindow.postMessage(JSON.stringify(value === undefined ? { method } : { method, value }), "https://player.vimeo.com"); } catch (err) {}
    };

    function load(id) {
      const f = doc.createElement("iframe");
      f.src = `https://player.vimeo.com/video/${id}?background=1&autoplay=1&muted=1&dnt=1`;
      f.allow = "autoplay; fullscreen";
      f.tabIndex = -1;
      f.title = "";
      // the player only accepts commands once it has announced "ready"; ask on
      // load as well, and show the film regardless if it never answers
      f.__hello = () => {
        if (ids.length > 1) {
          say(f, "setLoop", false);
          say(f, "addEventListener", "ended");
        }
        say(f, "addEventListener", "timeupdate");
      };
      f.addEventListener("load", () => {
        f.__hello();
        setTimeout(() => f.classList.add("is-on"), 3500);
      });
      host.appendChild(f);
      return f;
    }

    window.addEventListener("message", (e) => {
      if (!frame || e.source !== frame.contentWindow) return;
      let d = e.data;
      if (typeof d === "string") { try { d = JSON.parse(d); } catch (err) { return; } }
      if (!d) return;
      if (d.event === "ready") frame.__hello();
      if (d.event === "timeupdate") frame.classList.add("is-on");
      if (d.event === "ended" && ids.length > 1) {
        const old = frame;
        old.classList.remove("is-on");
        setTimeout(() => old.remove(), 1500);
        cur = (cur + 1) % ids.length;
        frame = load(ids[cur]);
      }
    });

    // after first paint, so the page's own content is never queued behind it
    const start = () => { frame = load(ids[cur]); };
    "requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 400);

    new IntersectionObserver((entries) => {
      entries.forEach((en) => frame && say(frame, en.isIntersecting ? "play" : "pause"));
    }).observe(host);
  }

  /* ── visual: reel (stage + film strip) ────────────────────────────────── */

  // One film on the stage at a time, cross-faded from a second <video> so a
  // switch never shows black. The strip is the index and the timeline: the
  // red line on the current frame is the time left before the next film.
  function initReel() {
    const reel = doc.getElementById("vis-reel");
    if (!reel) return;
    const films = (DATA.visualVideos || []).slice();
    if (!films.length) { reel.remove(); return; }
    for (let i = films.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [films[i], films[j]] = [films[j], films[i]];
    }
    const N = films.length;
    const HOLD = parseInt(reel.dataset.interval, 10) || 15000; // ms per film
    reel.style.setProperty("--reel-ms", `${HOLD}ms`);

    reel.innerHTML = `
      <div class="reel-stage">
        <video muted playsinline loop preload="none" tabindex="-1"></video>
        <video muted playsinline loop preload="none" tabindex="-1"></video>
        <span class="reel-count mono" aria-live="off"></span>
      </div>
      <div class="reel-strip" role="group" aria-label="Films">
        ${films
          .map((f, i) => `<button class="reel-thumb" type="button" aria-label="Film ${i + 1} of ${N}" style="${tint(posterOf(f))}">${pic(posterOf(f), { sizes: "10vw" })}</button>`)
          .join("")}
      </div>`;
    settle(reel);

    const vids = $$("video", reel);
    const thumbs = $$(".reel-thumb", reel);
    const count = $(".reel-count", reel);
    let front = 0, index = -1, visible = false, timer = 0, token = 0;

    function schedule() {
      clearTimeout(timer);
      if (N > 1 && visible && !reduced) timer = setTimeout(() => show(index + 1), HOLD);
    }

    function show(to) {
      index = (to + N) % N;
      const mine = ++token;
      const next = vids[1 - front];
      const prev = vids[front];
      const film = films[index];

      thumbs.forEach((t, i) => t.classList.toggle("is-on", false));
      void reel.offsetWidth; // restart the playhead animation
      thumbs[index].classList.add("is-on");
      count.textContent = `${pad2(index + 1)} / ${pad2(N)}`;

      next.poster = oneUrl(posterOf(film), 1600);
      next.src = filmSrc(film);
      let swapped = false;
      const swap = () => {
        if (swapped || mine !== token) return;
        swapped = true;
        next.classList.add("is-on");
        prev.classList.remove("is-on");
        front = 1 - front;
        // free the outgoing film once it has faded
        setTimeout(() => { if (mine === token) { prev.pause(); prev.removeAttribute("src"); prev.load(); } }, 700);
      };
      next.addEventListener("loadeddata", swap, { once: true });
      setTimeout(swap, 2500); // slow link: show the poster rather than wait
      if (visible && !reduced) { const p = next.play(); if (p) p.catch(() => {}); }
      else next.load();
      schedule();
    }

    thumbs.forEach((t, i) => t.addEventListener("click", () => show(i)));

    new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          visible = en.isIntersecting;
          reel.classList.toggle("is-paused", !visible);
          const v = vids[front];
          if (visible) {
            if (index < 0) show(0);
            else if (!reduced && v.getAttribute("src")) { const p = v.play(); if (p) p.catch(() => {}); schedule(); }
          } else {
            clearTimeout(timer);
            vids.forEach((x) => x.pause());
          }
        });
      },
      { threshold: 0.15 }
    ).observe(reel);

    if (reduced) vids.forEach((v) => { v.controls = true; });
  }

  /* ── visual: still-image montage ──────────────────────────────────────── */

  // A single frame cuts through the stills in random order. The next image is
  // fetched and decoded one beat ahead, so a cut never lands on an empty frame.
  function initStills() {
    const wrap = doc.getElementById("vis-stills");
    if (!wrap) return;
    const stills = (DATA.visualStills || []).slice();
    if (!stills.length) { wrap.remove(); return; }
    const BEAT = parseInt(wrap.dataset.interval, 10) || 1000; // ms per still

    const make = (src, eager) => {
      const img = new Image();
      img.alt = "";
      img.decoding = "async";
      img.draggable = false;
      if (eager) img.fetchPriority = "high";
      const m = MEDIA[src];
      if (m) {
        img.sizes = "100vw";
        img.srcset = m.v.map((w) => `${url(m.b)}-${w}.webp ${w}w`).join(", ");
        img.src = `${url(m.b)}-${m.v[m.v.length - 1]}.webp`;
      } else img.src = url(src);
      return img;
    };

    const layers = new Array(stills.length).fill(null);
    const count = doc.createElement("span");
    count.className = "stills-count mono";
    wrap.appendChild(count);

    const get = (i) => {
      if (!layers[i]) {
        layers[i] = make(stills[i], i === 0);
        wrap.insertBefore(layers[i], count);
      }
      return layers[i];
    };
    const pick = (not) => {
      let n = not;
      while (n === not && stills.length > 1) n = (Math.random() * stills.length) | 0;
      return n;
    };

    let cur = 0;
    get(0).classList.add("is-on");
    count.textContent = `${pad2(1)} / ${pad2(stills.length)}`;
    wrap.style.cssText += tint(stills[0]);
    if (reduced || stills.length < 2) return;

    let next = -1, timer = 0, visible = false, held = false;
    function beat() {
      if (next < 0) { next = pick(cur); get(next); return; }
      const img = get(next);
      if (!(img.complete && img.naturalWidth)) return; // not here yet: hold this frame
      layers[cur].classList.remove("is-on");
      img.classList.add("is-on");
      cur = next;
      count.textContent = `${pad2(cur + 1)} / ${pad2(stills.length)}`;
      next = pick(cur);
      get(next);
    }
    const run = () => { clearInterval(timer); timer = visible && !held ? setInterval(beat, BEAT) : 0; };

    wrap.addEventListener("click", () => { held = !held; wrap.title = held ? "Paused — click to resume" : ""; run(); });
    new IntersectionObserver((entries) => {
      entries.forEach((e) => { visible = e.isIntersecting; run(); });
    }, { threshold: 0.1 }).observe(wrap);
  }

  /* ── music: YouTube facades + releases ────────────────────────────────── */

  // A still and a play button stand in for every player; the real embed is
  // only created on click (one YouTube iframe costs more than this whole site).
  function initYouTube() {
    $$("[data-yt]").forEach((box) => {
      const id = box.dataset.yt;
      const title = box.dataset.title || "YouTube video";
      const first = box.hasAttribute("data-yt-hd") ? "maxresdefault" : "sddefault";
      box.innerHTML = `
        <img src="https://i.ytimg.com/vi/${esc(id)}/${first}.jpg" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fade>
        <button class="yt-play mono" type="button" aria-label="Play: ${esc(title)}">Play</button>`;
      const img = $("img", box);
      // YouTube answers a missing size with a 120px grey card: step down
      const order = ["maxresdefault", "sddefault", "hqdefault"];
      img.addEventListener("load", () => {
        if (img.naturalWidth > 120) return;
        const at = order.findIndex((n) => img.src.includes(`/${n}.`));
        if (at >= 0 && at < order.length - 1) img.src = `https://i.ytimg.com/vi/${id}/${order[at + 1]}.jpg`;
      });
      box.addEventListener("click", () => {
        if (box.classList.contains("is-playing")) return;
        const f = doc.createElement("iframe");
        f.src = `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&playsinline=1`;
        f.title = title;
        f.allow = ALLOW;
        f.allowFullscreen = true;
        f.referrerPolicy = "strict-origin-when-cross-origin";
        box.classList.add("is-playing");
        box.appendChild(f);
      });
    });
    settle();
  }

  function mountReleases(targetId, items) {
    const target = doc.getElementById(targetId);
    if (!target || !items) return;
    target.innerHTML = items
      .map((r, i) => {
        // Bandcamp serves each cover at several sizes: _2 ≈ 350px, _16 ≈ 700px
        const small = r.cover.replace(/_\d+\.jpg$/, "_2.jpg");
        const large = r.cover.replace(/_\d+\.jpg$/, "_16.jpg");
        const sized = small !== r.cover;
        return `
        <a class="release" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">
          <span class="release-no mono">${pad2(i + 1)}</span>
          <span class="release-cover">
            <img src="${esc(sized ? small : r.cover)}"${sized ? ` srcset="${esc(small)} 350w, ${esc(large)} 700w" sizes="152px"` : ""}
              data-full="${esc(r.cover)}" alt="${esc(r.title)} — cover" width="350" height="350" loading="lazy" decoding="async" draggable="false" data-fade>
          </span>
          <span class="release-main">
            <b>${esc(r.title)}</b>
            ${r.note ? `<p>${esc(r.note)}</p>` : ""}
          </span>
          <span class="release-meta mono">
            <span>${esc(r.format)}</span>
            <span>${esc(r.release)}</span>
            <span>${esc(r.tracks)}</span>
            ${r.tags && r.tags.length ? `<span>${r.tags.map(esc).join(" · ")}</span>` : ""}
          </span>
          <span class="release-go" aria-hidden="true">↗</span>
        </a>`;
      })
      .join("");
    // if a sized variant is ever refused, fall back to the file named in data.js
    $$("img[data-full]", target).forEach((img) =>
      img.addEventListener("error", () => {
        if (img.dataset.full && img.src !== img.dataset.full) {
          img.removeAttribute("srcset");
          img.src = img.dataset.full;
          delete img.dataset.full;
        }
      })
    );
    settle(target);
  }

  /* ── MOPs: documentation, lessons, embeds ─────────────────────────────── */

  function initAccordion() {
    $$("[data-acc]").forEach((btn) => {
      const body = doc.getElementById(btn.getAttribute("aria-controls"));
      if (!body) return;
      btn.addEventListener("click", () => {
        const open = btn.getAttribute("aria-expanded") !== "true";
        btn.setAttribute("aria-expanded", String(open));
        body.hidden = !open;
        const sign = $(".acc-sign", btn);
        if (sign) sign.textContent = open ? "−" : "+";
      });
    });
  }

  function initLessons() {
    const toggles = $$("[data-lesson-toggle]");
    if (!toggles.length) return;
    const OPEN = "Learn more +";
    const CLOSE = "Close −";

    function set(btn, open) {
      const panel = doc.getElementById(btn.getAttribute("aria-controls"));
      if (!panel) return;
      if (open) toggles.forEach((other) => other !== btn && set(other, false)); // one long text at a time
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.firstChild.textContent = open ? CLOSE : OPEN;
    }

    toggles.forEach((btn) => btn.addEventListener("click", () => set(btn, btn.getAttribute("aria-expanded") !== "true")));
    $$("[data-lesson-close]").forEach((close) =>
      close.addEventListener("click", () => {
        const btn = toggles.find((b) => b.getAttribute("aria-controls") === close.closest(".lesson-long").id);
        if (!btn) return;
        set(btn, false);
        btn.focus();
        btn.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      })
    );
    doc.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      const btn = toggles.find((b) => b.getAttribute("aria-expanded") === "true");
      if (btn) { set(btn, false); btn.focus(); }
    });
  }

  // Each lesson is a full audio patch editor. It is loaded as it is approached
  // and told to stop drawing whenever it is off screen.
  function initLessonEmbeds() {
    const frames = $$(".lesson-embed iframe");
    if (!frames.length || !("IntersectionObserver" in window)) return;
    const tell = (f, visible) => {
      try { f.contentWindow.postMessage({ type: "mopslab:visibility", visible }, "*"); } catch (err) {}
    };
    const near = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          const f = e.target;
          if (!e.isIntersecting || !f.dataset.src) return;
          f.src = f.dataset.src;
          delete f.dataset.src;
          near.unobserve(f);
        });
      },
      { rootMargin: "700px 0px" }
    );
    const seen = new IntersectionObserver(
      (entries) => entries.forEach((e) => { e.target.__seen = e.isIntersecting; tell(e.target, e.isIntersecting); }),
      { rootMargin: "200px 0px" }
    );
    frames.forEach((f) => {
      near.observe(f);
      seen.observe(f);
      f.addEventListener("load", () => tell(f, !!f.__seen));
    });
  }

  /* ── about: the CV reads as year | entry ──────────────────────────────── */

  function initCv() {
    let last = null;
    $$(".cv").forEach((block) => {
      last = null;
      $$("li", block).forEach((li) => {
        // the year is the first thing in the line, possibly inside a link
        const walker = doc.createTreeWalker(li, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node && !node.nodeValue.trim()) node = walker.nextNode();
        const m = node && /^\s*(\d{4})\s*,\s*/.exec(node.nodeValue);
        const year = doc.createElement("span");
        year.className = "cv-year";
        if (m) {
          node.nodeValue = node.nodeValue.slice(m[0].length);
          year.textContent = m[1];
          if (m[1] !== last) year.classList.add("is-first");
          last = m[1];
        }
        const text = doc.createElement("span");
        while (li.firstChild) text.appendChild(li.firstChild);
        li.append(year, text);
      });
    });
  }

  /* ── home: the artwork and its sound ──────────────────────────────────── */

  function initHome() {
    const frame = $("[data-art]");
    if (!frame) return;
    const btn = $("[data-sound]");
    const label = btn && $("[data-sound-label]", btn);
    if (reduced) { if (btn) btn.hidden = true; return; } // a still, dark field instead
    frame.src = frame.dataset.art;

    const post = (msg) => { try { frame.contentWindow.postMessage(msg, "*"); } catch (err) {} };
    // same-origin call when possible: it keeps the click's permission to start audio
    const inside = () => { try { return frame.contentWindow.__audioAPI ? frame.contentWindow : null; } catch (err) { return null; } };

    // the field's crosshair keeps following while the pointer is over the interface
    doc.addEventListener("pointermove", (e) => post({ type: "art:pointer", x: e.clientX, y: e.clientY }), { passive: true });
    doc.documentElement.addEventListener("pointerleave", () => post({ type: "art:leave" }));

    // touch screens: the field must not swallow the page scroll, so it takes
    // taps through the host page instead
    if (!canHover) {
      frame.style.pointerEvents = "none";
      frame.parentElement.addEventListener("click", (e) => {
        post({ type: "art:pointer", x: e.clientX, y: e.clientY });
        const w = inside();
        if (w && typeof w.__fieldClick === "function") w.__fieldClick();
        else post({ type: "art:click" });
      });
    }

    let state = { ready: false, muted: false };
    const render = () => {
      if (!btn) return;
      const on = state.ready && !state.muted;
      btn.setAttribute("aria-pressed", String(on));
      if (label) label.textContent = on ? "Sound on" : "Sound off";
    };
    window.addEventListener("message", (e) => {
      if (e.source !== frame.contentWindow || !e.data || e.data.type !== "art:audio") return;
      state = { ready: !!e.data.ready, muted: !!e.data.muted };
      render();
    });
    if (btn) {
      btn.addEventListener("click", () => {
        const w = inside();
        if (!state.ready) {
          if (w) { w.__audioAPI.start(); w.__audioAPI.setMuted(false); }
          else post({ type: "art:audio-start" });
        } else if (w) w.__audioAPI.setMuted(!state.muted);
        else post({ type: "art:audio-mute", muted: !state.muted });
      });
    }
    frame.addEventListener("load", () => post({ type: "art:audio-query" }));
    render();
  }

  /* ── navigation ───────────────────────────────────────────────────────── */

  function initNav() {
    const toggle = $("[data-menu]");
    const sheet = toggle && doc.getElementById(toggle.getAttribute("aria-controls"));
    if (toggle && sheet) {
      const set = (open) => {
        sheet.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        toggle.textContent = open ? "Close" : "Index";
        doc.documentElement.style.overflow = open ? "hidden" : "";
      };
      toggle.addEventListener("click", () => set(sheet.hidden));
      doc.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) { set(false); toggle.focus(); } });
      matchMedia("(min-width: 861px)").addEventListener("change", (e) => e.matches && set(false));
    }

    // fetch the next page as soon as a link is pointed at / touched, so the
    // click itself is instant (browsers with speculation rules prerender it)
    const warmed = new Set();
    const warm = (e) => {
      const a = e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank" || a.origin !== location.origin) return;
      const href = a.href.split("#")[0];
      if (warmed.has(href) || href === location.href.split("#")[0]) return;
      warmed.add(href);
      const link = doc.createElement("link");
      link.rel = "prefetch";
      link.href = href;
      doc.head.appendChild(link);
    };
    if (!conn.saveData) {
      doc.addEventListener("pointerover", warm, { passive: true });
      doc.addEventListener("touchstart", warm, { passive: true });
    }

    const year = doc.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();
  }

  /* ── go ───────────────────────────────────────────────────────────────── */

  mountWorks("immersive-sound-list", DATA.immersiveSound);
  mountWorks("immersive-experience-list", DATA.immersiveExperience);
  mountWorks("creative-coding-list", DATA.creativeCoding);
  mountReleases("release-music-list", DATA.releases);

  const archive = doc.getElementById("creative-coding-archive");
  if (archive && DATA.creativeCodingExtraGallery) {
    archive.innerHTML = DATA.creativeCodingExtraGallery.map((p) => wallHtml(p.media, p.title || "Selected work")).join("");
  }

  initNav();
  initHome();
  initWorks();
  initPreviews();
  initSketches();
  initLightbox();
  initFilm();
  initReel();
  initStills();
  initYouTube();
  initAccordion();
  initLessons();
  initLessonEmbeds();
  initCv();
  watchClips();
  settle();
})();
