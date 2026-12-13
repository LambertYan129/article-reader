(() => {
  const readerId = "codex-article-reader";
  const existing = document.getElementById(readerId);
  if (existing instanceof HTMLDialogElement && existing.dataset.readerView === "true") {
    existing.dispatchEvent(new Event("reader-close"));
    return "closed";
  }
  const pageStatus = readerPagePolicy(location.href);
  if (pageStatus) return pageStatus;
  if (existing || !document.body) return "unsupported";
  const snapshot = location.protocol === "file:" ? readArticleSnapshot(document) : null;
  if (snapshot?.status) return snapshot.status;
  const articleDocument = snapshot?.root || document;
  const sourceSnapshot = snapshot?.source;
  const original = snapshot?.original || location;
  const isDailyMail = isDailyMailHost(original.hostname);
  const isTuttoUdinese = isTuttoUdineseHost(original.hostname);
  const isAthletic = isAthleticArticle(original);
  const telegraphArticle = isTelegraphHost(original.hostname)
    && articleDocument.querySelector("article:has([data-test='article-body-text'])");
  const paywallSelector = "[id*='paywall' i], [class*='paywall' i]";
  const dialogSelector = "dialog[open], [aria-modal='true'], [role='dialog']";

  function isPaywallElement(element) {
    if (!element.matches(paywallSelector)) return false;
    if (!isDailyMail || !element.matches("body.is-paywall-processed")) return true;
    // Daily Mail applies this class to the body after its access check, even on free articles.
    return /paywall/i.test(element.id) || [...element.classList].some(
      token => token !== "is-paywall-processed" && /paywall/i.test(token)
    );
  }

  const noise = [
    "aside", "nav", "header", "footer", "figure", "form", "blockquote footer",
    "[aria-hidden='true']", "[hidden]", "[inert]",
    "[class*='ad-slug']", "[class*='recommendation' i]",
    "[class*='recirc' i]", "[class*='newsletter' i]",
    "[class*='related' i]", "[role='complementary']"
  ].join(",");

  function rendered(element) {
    if (sourceSnapshot) {
      if (element.closest("[aria-hidden='true'], [hidden], [inert], template, script, style")) {
        return false;
      }
      for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
        const style = ancestor.style;
        if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
        if (["hidden", "clip"].includes(style.overflowY || style.overflow)
            && (style.height === "0px" || style.maxHeight === "0px")) return false;
      }
      return true;
    }
    return element.checkVisibility({
      visibilityProperty: true,
      opacityProperty: true,
      contentVisibilityAuto: false
    }) && element.getClientRects().length > 0;
  }

  function readable(element) {
    if (element.closest(noise) || !rendered(element)) return false;
    const box = sourceSnapshot ? null : element.getBoundingClientRect();
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      if (isPaywallElement(ancestor)) return false;
      if (!box || ancestor === element || ancestor === document.body
          || ancestor === document.documentElement) continue;
      const style = getComputedStyle(ancestor);
      if (style.maskImage !== "none" || style.clipPath !== "none") return false;
      if (!["hidden", "clip"].includes(style.overflowY)) continue;
      const frame = ancestor.getBoundingClientRect();
      if (box.top < frame.top - 1 || box.bottom > frame.bottom + 1) return false;
    }
    return true;
  }

  function articleText(element) {
    return sourceSnapshot ? element.textContent.replace(/\s+/g, " ").trim() : element.innerText.trim();
  }

  function firstRendered(root, selectors) {
    for (const selector of selectors) {
      const match = [...root.querySelectorAll(selector)].find(
        element => rendered(element) && articleText(element)
      );
      if (match) return articleText(match);
    }
    return "";
  }

  function formatNames(values) {
    const names = new Map();
    for (const value of values) {
      if (typeof value !== "string") continue;
      const name = value.split(/\r?\n/).map(line => line.trim()).find(line =>
        line && !/^(by|written by|di|作者|记者)[:：]?$/i.test(line)
      )?.replace(/^(?:(?:written by|by)\s+|(?:作者|记者)\s*[:：]\s*)/i, "")
        .replace(/\s+/g, " ").trim();
      if (!name || name.length > 150 || /^https?:|^@|^\d|^(?:published|updated)\b/i.test(name)) continue;
      if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
    }
    return [...names.values()].join("、");
  }

  function metadataAuthor(title) {
    const articles = [];
    for (const script of articleDocument.querySelectorAll('script[type="application/ld+json"]')) {
      let data;
      try {
        data = JSON.parse(script.textContent);
      } catch {
        continue;
      }
      for (const entry of [data].flat()) {
        for (const item of [entry, entry?.["@graph"], entry?.mainEntity].flat()) {
          if (item?.author && [item["@type"]].flat().some(type =>
            /(?:Article|BlogPosting|LiveBlogPosting)$/i.test(type)
          )) articles.push(item);
        }
      }
    }
    const current = articles.find(item => item.headline?.trim?.() === title)
      || articles.find(item => [item.url, item["@id"], item.mainEntityOfPage?.["@id"]]
        .some(url => typeof url === "string" && url.split(/[?#]/)[0] === original.origin + original.pathname))
      || (articles.length === 1 ? articles[0] : null);
    const names = formatNames([current?.author].flat().map(person => person?.name || person));
    if (names) return names;
    const meta = articleDocument.querySelectorAll(
      "meta[name='author' i], meta[property='article:author' i], meta[name='byl' i]"
    );
    return formatNames([...meta].map(element => element.content));
  }

  function findAuthor(scope, title) {
    const selectors = [
      ".byline-plain .author, .author-section .author, [class*='BylineAuthorName']",
      "[itemprop='author'] [itemprop='name'], [rel~='author'], [data-testid='author-name']",
      "[data-testid='byline'] a[href*='/author/'], .byline a[href*='/author/'], a[href*='/athletic/author/']",
      "[itemprop='author'], .byline-plain, [data-testid='byline'], .byline"
    ];
    if (isTuttoUdinese) selectors.unshift(".contatta a[href*='/redazione/']");
    if (telegraphArticle) selectors.unshift("[data-test='author-name']");
    if (isAthletic) selectors.unshift("a[href*='/athletic/author/'], a[href^='/author/']");
    const localArticle = scope.closest?.("article");
    for (const selector of selectors) {
      const matches = [...scope.querySelectorAll(selector)].filter(node =>
        !node.closest("aside, nav, footer, figure, [class*='related' i], [class*='recommend' i], [class*='comment' i]")
        && (!node.closest("article") || node.closest("article") === localArticle
          || node.closest("article") === scope.querySelector("h1")?.closest("article"))
        && rendered(node)
      );
      const names = formatNames(matches.map(articleText));
      if (dailyMailArticle && names.includes(",")) {
        const credit = metadataAuthor(title);
        if (credit && names.toLowerCase().startsWith(credit.toLowerCase() + ",")) return credit;
      }
      if (names) return names;
    }
    return metadataAuthor(title);
  }

  const authControl = [
    "input[type='password']", "input[autocomplete='current-password']",
    "input[autocomplete='new-password']", "input[autocomplete='one-time-code']",
    "form[action*='/login' i]", "form[action*='/signin' i]",
    "form[action*='/register' i]", "form[action*='/oauth' i]",
    "[data-testid*='qr-login' i]", "[id*='qr-login' i]"
  ].join(",");
  if ([...document.querySelectorAll(authControl)].some(rendered)) return "excluded";
  const pageHeading = firstRendered(articleDocument, isTuttoUdinese
    ? ["#cover h1", "h1"] : ["main h1", "h1"]);
  if (/^(?:log\s?in|sign\s?in|sign\s?up|register|verify (?:your )?(?:account|identity)|scan (?:the )?qr code|登录|登陆|登入|注册|扫码登录|身份验证|註冊|掃碼登入)$/i.test(pageHeading)) {
    return "excluded";
  }

  const visibleGate = [...document.querySelectorAll(`${dialogSelector}, ${paywallSelector}`)].some(element => {
    if (!rendered(element)) return false;
    return element.matches(dialogSelector)
      || (isPaywallElement(element) && !element.matches("button, a") && element.innerText.trim());
  });
  if (visibleGate) return "blocked";

  const dailyMailArticle = isDailyMail && articleDocument.querySelector("#js-article-text");
  const dailyMailBody = dailyMailArticle
    ? dailyMailArticle.querySelector("[itemprop='articleBody']") : null;
  if (dailyMailBody && (dailyMailBody.closest("[aria-hidden='true'], [hidden], [inert]")
      || !rendered(dailyMailBody))) return "blocked";

  const articleBodySelectors = dailyMailArticle ? [
    "#js-article-text [itemprop='articleBody']", "#js-article-text:not(:has([itemprop='articleBody']))"
  ] : [
    "[itemprop='articleBody']", "[data-testid='article-body']", ".article-body",
    ".article-content-container",
    "[class*='Article_ArticleBody']", "[class*='Article_ArticleContent']",
    "article"
  ];
  if (isTuttoUdinese) articleBodySelectors.unshift("#content [role='main'] .text");
  const editorialMetadata = articleDocument.querySelector(
    "meta[property='og:type'][content='article' i], meta[property='article:published_time']"
  );
  const blockSelector = dailyMailArticle
    ? "p.mol-para-with-font, h2, h3, h4, h5, h6, li, blockquote, pre"
    : "p, h2, h3, h4, h5, h6, li, blockquote, pre";
  let title;
  let author;
  let blocks = [];
  for (const selector of articleBodySelectors) {
    if (telegraphArticle && selector !== "article") continue;
    for (const candidate of articleDocument.querySelectorAll(selector)) {
      if (telegraphArticle && candidate !== telegraphArticle) continue;
      const generic = selector === "article";
      const scope = dailyMailArticle || (generic ? candidate
        : candidate.closest("article, main, [role='main']") || articleDocument);
      const titleSelectors = dailyMailArticle ? ["h1.article-page-headline", "h1"] : ["h1"];
      const candidateTitle = firstRendered(scope, titleSelectors)
        || ((!generic || editorialMetadata) ? pageHeading : "");
      if (!candidateTitle) continue;
      const candidateAuthor = findAuthor(scope, candidateTitle);
      if (generic && !candidateAuthor && !editorialMetadata
          && !firstRendered(scope, ["time[datetime]"])) continue;
      const candidateBlocks = [...candidate.querySelectorAll(blockSelector)]
        .filter(element => {
          if (telegraphArticle && !element.closest("[data-test='article-body-text']")) return false;
          if (!readable(element) || !articleText(element)) return false;
          if (isTuttoUdinese && element.closest(".adv-margin, .adv-width-box")) return false;
          if (dailyMailArticle && element.closest(
            ".imageCaption, .author-section, .byline-plain, .articleTopicsRow, ad-slot, .factbox, .mol-factbox"
          )) return false;
          return !element.querySelector(blockSelector);
        });
      const prose = candidateBlocks.filter(element =>
        element.matches("p, blockquote") && articleText(element).length >= (generic ? 40 : 25)
      );
      const shortAthleticArticle = isAthletic && !generic && candidateAuthor
        && candidateBlocks.filter(block => block.matches("p")).length >= 2;
      if (!shortAthleticArticle && prose.length < (generic ? 2 : 1)) continue;
      title = candidateTitle;
      author = candidateAuthor;
      blocks = candidateBlocks;
      if (telegraphArticle) {
        const intro = candidate.querySelector("p[data-test='standfirst']");
        if (intro && rendered(intro) && articleText(intro)
            && articleText(intro) !== articleText(blocks[0])) blocks.unshift(intro);
      }
      break;
    }
    if (title) break;
  }
  if (!title) return "missing";

  const dialog = document.createElement("dialog");
  dialog.id = readerId;
  dialog.dataset.readerView = "true";
  dialog.setAttribute("aria-label", "正文阅读视图");
  dialog.style.cssText = "all:initial!important;position:fixed!important;inset:0!important;"
    + "display:block!important;box-sizing:border-box!important;width:100%!important;"
    + "height:100%!important;max-width:none!important;max-height:none!important;"
    + "overflow:auto!important;background:#f9f8f4!important;color:#252522!important;"
    + "visibility:visible!important;opacity:1!important;color-scheme:light!important;"
    + "user-select:text!important;";

  const host = document.createElement("div");
  dialog.append(host);
  const shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = [
    "main{display:block;box-sizing:border-box;max-width:760px;margin:auto;padding:clamp(28px,6vw,80px) clamp(20px,5vw,52px);",
    "color:#252522;font:normal 400 clamp(17px,2.2vw,20px)/1.65 Georgia,'Noto Serif',serif;overflow-wrap:anywhere;user-select:text}",
    ".tools{position:sticky;top:0;display:flex;justify-content:flex-end;gap:10px;align-items:center;",
    "padding:8px clamp(20px,5vw,52px);background:#f9f8f4;color:#41413b;font:14px system-ui,sans-serif;user-select:none}",
    "button{font:inherit;cursor:pointer;border:1px solid #aeada3;border-radius:6px;background:#fff;color:#252522;padding:6px 12px}",
    "textarea{display:block;box-sizing:border-box;width:100%;min-height:12em;font:15px/1.5 system-ui,sans-serif;margin:0 0 24px}",
    "h1{font-size:clamp(30px,5vw,46px);line-height:1.12;margin:0 0 18px} ",
    ".author{font:500 15px/1.4 system-ui,sans-serif;color:#54544e;margin:0 0 32px}",
    "p{margin:0 0 1.05em} h2,h3,h4,h5,h6{line-height:1.25;margin:1.4em 0 .5em}",
    "blockquote{margin:0 0 1.05em;padding-left:1em;border-left:2px solid #aeada3}",
    "ul,ol{margin:0 0 1.05em;padding-left:1.35em} pre{white-space:pre-wrap}"
  ].join("");
  const content = document.createElement("main");
  content.tabIndex = -1;
  content.setAttribute("autofocus", "");

  function append(tag, value, parent = content) {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  }

  append("h1", title);
  if (author) append("p", author).className = "author";
  const plainText = [title, author].filter(Boolean);
  let previousList;
  let outputList;
  for (const block of blocks) {
    const value = articleText(block);
    plainText.push(value);
    const heading = dailyMailArticle && block.matches("p.mol-para-with-font")
      && block.childElementCount === 1
      && block.firstElementChild.matches(".mol-style-medium.mol-style-bold")
      && articleText(block.firstElementChild) === value;
    const list = block.matches("li") ? block.closest("ul, ol") : null;
    if (list) {
      if (list !== previousList) {
        outputList = document.createElement(list.localName);
        content.append(outputList);
      }
      append("li", value, outputList);
    } else {
      const tag = heading ? "h2" : block.localName === "li" ? "p" : block.localName;
      append(tag, value);
    }
    previousList = list;
  }
  const toolbar = document.createElement("div");
  toolbar.className = "tools";
  const status = append("span", "", toolbar);
  status.setAttribute("role", "status");
  const copyButton = append("button", "复制全文", toolbar);
  copyButton.type = "button";
  let copyField;
  copyButton.addEventListener("click", async () => {
    const text = plainText.join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      if (!dialog.open) return;
      copyField?.remove();
      copyField = undefined;
      status.textContent = "已复制";
    } catch {
      if (!dialog.open) return;
      if (!copyField) {
        copyField = document.createElement("textarea");
        copyField.readOnly = true;
        copyField.setAttribute("aria-label", "文章全文");
        copyField.value = text;
        content.prepend(copyField);
      }
      status.textContent = "全文已选中，按 Ctrl+C 复制";
      copyField.focus();
      copyField.select();
    }
  });
  shadow.append(style, toolbar, content);
  const lifecycle = new AbortController();
  function closeReader() {
    lifecycle.abort();
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  dialog.addEventListener("cancel", closeReader, { signal: lifecycle.signal });
  dialog.addEventListener("close", closeReader, { signal: lifecycle.signal });
  dialog.addEventListener("reader-close", closeReader, { signal: lifecycle.signal });
  window.addEventListener("pagehide", closeReader, { signal: lifecycle.signal });
  window.navigation?.addEventListener("currententrychange", () => {
    if (readerPagePolicy(location.href)) closeReader();
  }, { signal: lifecycle.signal });
  document.body.append(dialog);
  try {
    dialog.showModal();
  } catch {
    closeReader();
    return "unsupported";
  }
  return "opened";
})();
