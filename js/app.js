/* ─────────────────────────────────────────────────────────────────────────
   APP — rendering + interaction
   Requires js/data.js (content). js/media.js (generated image manifest) is
   optional: without it every image simply loads its original file.

   No libraries. Two rules keep the site light:
     1. nothing heavy exists until it is needed — players, previews, sketches
        and work details are created on demand and removed when out of view;
     2. collection artwork is drawn once and rescaled on resize.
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

  function startPreview(row, dwell = 260, project) {
    const art = row.closest(".work");
    const p = project || works.get(art.id);
    const src = p && previewOf(p);
    const strip = $("[data-media]", row);
    if (!src || !strip || art?.classList.contains("is-open")) return;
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
    if (!works.size || reduced || conn.saveData) return;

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

  function initSketches(panel) {
    const hosts = $$("[data-live]", panel);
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
    lb.count.textContent = pad2(lb.i + 1);
  }

  /* ── collections: shared tabs, keyboard controls and viewer ──────────── */

  function bindCollection(root, select, resolve = () => null) {
    const tabs = $$('[role="tab"]', root);
    const panels = tabs.map((tab) => doc.getElementById(tab.getAttribute("aria-controls")));
    function activate(index, hash) {
      tabs.forEach((tab, i) => {
        tab.setAttribute("aria-selected", String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
        panels[i].hidden = i !== index;
      });
      select(panels[index], DATA[tabs[index].dataset.list], hash);
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => {
        activate(i);
        history.replaceState(null, "", `#${panels[i].id}`);
      });
      tab.addEventListener("keydown", (e) => {
        const target = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (target === undefined) return;
        e.preventDefault();
        const tabToOpen = tabs[(target + tabs.length) % tabs.length];
        tabToOpen.focus();
        tabToOpen.click();
      });
    });
    function fromHash() {
      const hash = location.hash.slice(1);
      if (hash === "cc-store" && panels.some((p) => p.childElementCount)) return;
      const linked = resolve(hash);
      const index = panels.findIndex((p, i) => p.id === hash || DATA[tabs[i].dataset.list] === linked);
      activate(Math.max(0, index), hash);
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
  }

  // One inline detail per collection. A multi-column row opens as a unit,
  // including any two-row still touching it. Stacked works open individually.
  function bindViewer(root, step, onClose) {
    const player = $(".collection-player", root);
    const stage = $(".player-stage", player);
    const link = $(".collection-link", player);
    const behavior = reduced ? "auto" : "smooth";
    let selected;

    function lastInRow(button) {
      if (button.hasAttribute("data-reel")) return button.closest(".collection-bar");
      let last, bottom = -Infinity;
      for (const tile of button.parentElement.children) {
        if (tile === player) continue;
        const rect = tile.getBoundingClientRect();
        if (last && rect.top >= bottom - 0.5) break;
        bottom = Math.max(bottom, rect.bottom);
        if (last || tile === button) last = tile;
      }
      return last;
    }

    function close(restore = true) {
      if (player.hidden) return;
      player.hidden = true;
      stage.replaceChildren();
      root.append(player);
      selected.setAttribute("aria-expanded", "false");
      if (onClose) onClose();
      if (restore) {
        selected.focus({ preventScroll: true });
        selected.scrollIntoView({ behavior, block: "nearest" });
      }
      selected = null;
    }

    function open(button, render) {
      if (selected === button) return close();
      close(false);
      lastInRow(button).after(player);
      render();
      player.hidden = false;
      player.focus({ preventScroll: true });
      player.scrollIntoView({ behavior, block: "start" });
    }

    // Reflow with the cards on rotation. Moving a playing iframe with
    // insertBefore would restart the film, so keep it in place on older browsers.
    matchMedia("(max-width: 740px)").addEventListener("change", () => {
      if (!selected || selected.hasAttribute("data-reel")) return;
      const panel = selected.parentElement;
      if (!panel.moveBefore && $("iframe", stage)) return;
      const focused = player.contains(doc.activeElement) ? doc.activeElement : null;
      player.hidden = true;
      const end = lastInRow(selected);
      if (end.nextElementSibling !== player) {
        if (panel.moveBefore) panel.moveBefore(player, end.nextSibling);
        else end.after(player);
      }
      player.hidden = false;
      if (focused) {
        focused.focus({ preventScroll: true });
        player.scrollIntoView({ block: "start" });
      }
    });

    function select(button, index, group) {
      selected?.setAttribute("aria-expanded", "false");
      selected = button;
      selected.setAttribute("aria-expanded", "true");
      if (button.classList.contains("sleeve")) {
        $(".is-current", button.parentElement)?.classList.remove("is-current");
        button.classList.add("is-current");
      }
      $("[data-position]", player).innerHTML = `${pad2(index + 1)}<span> — ${esc(group)}</span>`;
    }

    $("[data-prev]", player).addEventListener("click", () => step(-1));
    $("[data-next]", player).addEventListener("click", () => step(1));
    player.addEventListener("click", (e) => { if (e.target.closest("[data-dismiss]")) close(); });
    root.addEventListener("keydown", (e) => {
      if (player.hidden || e.defaultPrevented) return;
      if (e.key === "Escape" && !doc.fullscreenElement) return close();
      if (!player.contains(e.target) || e.target.tagName === "VIDEO") return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });
    return { player, stage, link, open, close, select };
  }

  /* ── Visual and Code galleries ──────────────────────────────────────── */

  function stillTile({ src, alt }, i) {
    const no = pad2(i + 1);
    // Keep the large slots aligned with complete rows at both grid widths.
    const large = (i === 0 || i === 11);
    const sizes = large ? "(max-width:740px) 100vw, 50vw" : "(max-width:740px) 50vw, 25vw";
    return `<button type="button" class="still${large ? " still--large" : ""}" aria-controls="work-viewer" aria-expanded="false" aria-label="View still ${no}. ${esc(alt)}" style="${tint(src)}">
      ${pic(src, { sizes })}
      <span class="sleeve-top mono"><span>${no}</span><span aria-hidden="true" class="still-sign"></span></span>
    </button>`;
  }

  function visualTile(item, i, list) {
    const no = pad2(i + 1);
    const film = list === DATA.visualVideos;
    const live = list === DATA.codeLive;
    const title = film ? `Motion ${no}` : item.title;
    const art = film ? posterOf(item) : coverOf(item);
    const meta = film ? "GLSL & TouchDesigner" : item.context;
    return `<button type="button" class="sleeve${!i && film ? " is-current" : ""}"
        aria-controls="work-viewer" aria-expanded="false" aria-label="${live ? "Open" : "Watch"} ${esc(title)}">
      <span class="visual-image${live && item.media.frameClass === "media-square" ? " square" : ""}" data-media ${live ? `data-live="${esc(item.media.src)}"` : `style="${tint(art)}"`}>
        ${pic(art, { sizes: `(max-width:740px) 100vw, ${film ? 45 : 62}vw`, eager: !film || !i })}
      </span>
      <span class="sleeve-top mono"><span>${no}</span>${item.year ? `<span>${esc(item.year)}</span>` : ""}</span>
      <span class="sleeve-caption">
        <span><b>${esc(item.label || title)}</b><span class="mono">${esc(meta)}</span></span>
        <span class="sleeve-play" aria-hidden="true"></span>
      </span>
    </button>`;
  }

  function initGallery() {
    const root = $(".visual");
    if (!root) return;
    const code = root.classList.contains("code");
    const projects = code ? DATA.codeExhibitions : DATA.immersiveExperience;
    const live = code ? DATA.codeLive : [];
    const films = DATA.visualVideos, reel = DATA.visualReel;
    const originals = code ? DATA.codeImages : DATA.visualStills;
    const stills = originals.slice();
    const reelButton = $("[data-reel]", root);
    const slugs = new Map();
    for (const list of [projects, live]) {
      list.forEach((item, index) => slugs.set(slug(item.title), { list, index }));
    }
    const viewer = bindViewer(root, step, () => {
      setSequence(false);
      if (slugs.has(location.hash.slice(1))) {
        history.replaceState(null, "", `#${$('[role="tabpanel"]:not([hidden])', root).id}`);
      }
    });
    const { player, stage, link } = viewer;
    const sequence = $("[data-sequence]", player);
    let buttons, current, position, cycling = false, timer;

    function watchReel(player) {
      for (const value of ["ended", "timeupdate"]) {
        player.postMessage({ method: "addEventListener", value }, "https://player.vimeo.com");
      }
    }

    function setSequence(enabled) {
      clearTimeout(timer);
      cycling = enabled;
      const isStill = current === stills;
      sequence.textContent = isStill ? (enabled ? "Pause" : "Slideshow") : (enabled ? "Loop one" : "Play all");
      if (isStill && enabled) timer = setTimeout(() => step(1), 3000);
      const video = $("video", stage);
      if (video) video.loop = !enabled;
    }

    function show(list, i, autoplay = true) {
      stopPreview();
      current = list;
      position = (i + list.length) % list.length;
      const item = list[position];
      const no = pad2(position + 1);
      const project = list === projects || list === live;
      const label = code ? $('[role="tab"][aria-selected="true"]', root).textContent.trim()
        : list === projects ? "Immersive" : list === films ? "Motion" : list === stills ? "Stills · TouchDesigner" : "Reel";
      viewer.select(list === reel ? reelButton : buttons[position], position, label);
      player.classList.toggle("is-still", list === stills);
      player.classList.toggle("is-sketch", list === live);
      link.hidden = !project && list !== reel;
      sequence.hidden = !link.hidden;
      if (list === stills) {
        stage.innerHTML = pic(item.src, { eager: true, alt: item.alt, sizes: "100vw" });
        settle(stage);
      } else if (list === films) {
        stage.innerHTML = `
          <video controls autoplay playsinline aria-label="Motion ${no}"
             poster="${oneUrl(posterOf(item))}" src="${filmSrc(item)}"></video>
          <h2 class="h2">Motion ${no} <span class="mono dim">GLSL &amp; TouchDesigner</span></h2>`;
        $("video", stage).addEventListener("ended", () => step(1));
      } else {
        const { id, src, frameClass } = project ? item.media : item;
        let url;
        if (list === live) {
          url = src;
          link.href = src;
          link.textContent = "Full view ↗";
        } else if (id) {
          url = `https://player.vimeo.com/video/${id}?autoplay=${autoplay ? 1 : 0}&title=0&byline=0&portrait=0&dnt=1`;
          link.href = `https://vimeo.com/${id}`;
          link.textContent = "Vimeo ↗";
        } else {
          const video = new URL(src).pathname.split("/").pop();
          url = `${src}&autoplay=${autoplay ? 1 : 0}&playsinline=1`;
          link.href = `https://www.youtube.com/watch?v=${video}`;
          link.textContent = "YouTube ↗";
        }
        const gallery = item.postMedia ? wallHtml(item.postMedia, item.title) : "";
        const details = project ? `${textHtml(item)}${gallery}
          <div class="work-close"><button type="button" class="text-btn mono" data-dismiss>Close −</button></div>` : "";
        stage.innerHTML = `
          <iframe title="${esc(item.title)}" allow="${ALLOW}" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"
            class="${frameClass === "media-square" ? "square" : ""}" src="${esc(url)}"></iframe>
          <h2 class="h2">${esc(item.title)}</h2>${details}`;
        if (gallery) settle(stage);
        if (project) history.replaceState(null, "", `#${slug(item.title)}`);
        else if (position < reel.length - 1) {
          const frame = $("iframe", stage);
          frame.addEventListener("load", () => watchReel(frame.contentWindow), { once: true });
        }
      }
      setSequence(cycling);
    }

    function step(by) { show(current, position + by); }
    sequence.addEventListener("click", () => setSequence(!cycling));
    reelButton?.addEventListener("click", () => viewer.open(reelButton, () => show(reel, 0)));
    // Advance the two former background films as one reel, stopping after the second.
    window.addEventListener("message", (e) => {
      if (e.origin !== "https://player.vimeo.com" || current !== reel || player.hidden || position >= reel.length - 1) return;
      if (e.source !== $("iframe", stage)?.contentWindow) return;
      let data = e.data;
      if (typeof data === "string") { try { data = JSON.parse(data); } catch { return; } }
      if (data?.event === "ready") watchReel(e.source);
      if (data?.event === "ended" || (data?.event === "timeupdate" && data.data?.percent >= 0.999)) step(1);
    });

    bindCollection(root, (panel, list, hash) => {
      stopPreview();
      const deepLink = slugs.get(hash);
      viewer.close(false);
      // When switching from far down the contact sheet, start at the new collection's first work.
      if (hash === undefined && panel.parentElement.getBoundingClientRect().top < 0) {
        panel.parentElement.scrollIntoView();
      }
      if (list === originals) {
        // The grid, arrow keys and slideshow all use this one shuffled copy.
        // On repeat visits, pick a different lead image before shuffling the rest.
        list = stills;
        for (let i = 0; i < stills.length - 1; i++) {
          const start = i === 0 && panel.childElementCount ? 1 : i;
          const j = start + Math.floor(Math.random() * (stills.length - start));
          [stills[i], stills[j]] = [stills[j], stills[i]];
        }
      }
      if (!panel.childElementCount || list === stills) {
        panel.innerHTML = list.map(list === stills ? stillTile : visualTile).join("");
        $$("button", panel).forEach((button, i) => {
          button.addEventListener("click", () => viewer.open(button, () => show(list, i)));
          if (list === stills) return;
          const project = list !== films ? list[i] : { media: { type: "video", src: list[i] } };
          const activate = () => {
            $(".is-current", panel)?.classList.remove("is-current");
            button.classList.add("is-current");
            if (list !== live && canHover && !reduced && !conn.saveData && player.hidden && (list === films || window.innerWidth > 740)) {
              stopPreview();
              startPreview(button, 300, project);
            }
          };
          button.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") activate(); });
          button.addEventListener("focus", () => { if (button.matches(":focus-visible")) activate(); });
          button.addEventListener("pointerleave", stopPreview);
          button.addEventListener("blur", stopPreview);
        });
        if (list === live) initSketches(panel);
        settle(panel);
      }
      buttons = $$("button", panel);
      if (deepLink) viewer.open(buttons[deepLink.index], () => show(list, deepLink.index, false));
    }, (hash) => slugs.get(hash)?.list);
  }

  /* ── YouTube tutorials and music collection ──────────────────────────── */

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


  function releaseFormat(item) {
    return item.tracks === 1 ? "Track" : `Album / ${item.tracks} tracks`;
  }

  function sleeveHtml(item, i) {
    const title = esc(item.label || item.title);
    const art = item.cover || `assets/music/${item.id}.jpg`;
    const meta = item.bandcamp ? releaseFormat(item) : item.instruments || "Short";
    return `
      <button class="sleeve${i === 0 ? " is-current" : ""}" type="button" aria-controls="work-viewer" aria-expanded="false"
        aria-label="${item.bandcamp ? "Listen to" : "Watch"} ${esc(item.title)}">
        ${pic(art, { eager: i === 0 })}
        <span class="sleeve-top mono"><span>${pad2(i + 1)}</span><span>${esc(item.duration || item.release.slice(-4))}</span></span>
        <span class="sleeve-spine">${title}</span>
        <span class="sleeve-caption">
          <span><b>${title}</b><span class="mono">${esc(meta)}</span></span>
          <span class="sleeve-play" aria-hidden="true"></span>
        </span>
      </button>`;
  }

  function initMusic() {
    const root = $(".music");
    if (!root) return;
    const [bandcamp, youtube] = $$(".collection-link", root);
    const viewer = bindViewer(root, (by) => show(position + by));
    const { player, stage, link } = viewer;
    let list, position, buttons;

    // One embedded player at a time. Replacing it also stops the previous work.
    function show(i) {
      position = (i + list.length) % list.length;
      const item = list[position];
      const isShort = list === DATA.shorts;
      const type = item.bandcamp ? "Releases" : isShort ? "Shorts" : "Live sessions";
      viewer.select(buttons[position], position, type);
      link.textContent = item.bandcamp ? "Bandcamp ↗" : "YouTube ↗";
      link.href = item.url || `https://www.youtube.com/watch?v=${item.id}`;
      player.classList.toggle("is-record", !!item.bandcamp);
      player.classList.toggle("is-short", isShort);
      const heading = `<h2 class="h2" id="player-title">${esc(item.title)}</h2>`;
      if (item.bandcamp) {
        const album = item.bandcamp.startsWith("album=");
        // The large player needs 120px of controls, track-list padding and 33px per track.
        const height = album ? 142 + item.tracks * 33 : 120;
        stage.innerHTML = `
          <img class="player-cover" src="${esc(item.cover)}" alt="">
          <div class="player-info">
            <p class="mono dim">Digital ${releaseFormat(item)}</p>
            ${heading}
            <p class="mono dim">${esc(item.release)}</p>
            ${item.note ? `<p>${esc(item.note)}</p>` : ""}
            <iframe title="${esc(item.title)} on Bandcamp" style="--player-height:${height}px"
              class="${album ? "album" : "track"}"
              src="https://bandcamp.com/EmbeddedPlayer/${esc(item.bandcamp)}/size=large/bgcol=151515/linkcol=f1efe9/artwork=none/tracklist=${album}/transparent=true/"></iframe>
            <p class="mono dim">${item.tags.map(esc).join(" · ")}</p>
          </div>`;
      } else {
        stage.innerHTML = `
          <iframe title="${esc(item.title)}" allow="${ALLOW}" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"
            src="https://www.youtube.com/embed/${esc(item.id)}?autoplay=1&rel=0&playsinline=1"></iframe>
          ${heading}`;
      }
    }

    bindCollection(root, (panel, items) => {
      viewer.close(false);
      list = items;
      bandcamp.hidden = list !== DATA.releases;
      youtube.hidden = !bandcamp.hidden;
      const built = panel.childElementCount > 0;
      if (!built) panel.innerHTML = list.map(sleeveHtml).join("");
      buttons = $$(".sleeve", panel);
      if (built) return;
      buttons.forEach((button, i) => {
        const expand = () => {
          $(".is-current", panel).classList.remove("is-current");
          button.classList.add("is-current");
        };
        button.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") expand(); });
        button.addEventListener("focus", expand);
        button.addEventListener("click", () => viewer.open(button, () => show(i)));
      });
      settle(panel);
    });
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
    const frame = $("iframe[data-art]");
    if (!frame) return;
    const btn = $("[data-sound]");
    const label = btn && $("[data-sound-label]", btn);
    if (reduced) { if (btn) btn.hidden = true; return; } // a still, dark field instead
    frame.src = frame.dataset.art + (new URLSearchParams(location.search).has("fps") ? "?fps" : "");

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

  initNav();
  if ($("iframe[data-art]")) {
    initHome();
    return;
  }
  mountWorks("immersive-sound-list", DATA.immersiveSound);
  initMusic();
  initGallery();

  initWorks();
  initPreviews();
  initLightbox();
  initYouTube();
  initAccordion();
  initLessons();
  initLessonEmbeds();
  initCv();
  watchClips();
  settle();
})();
