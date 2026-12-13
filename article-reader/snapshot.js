function readArticleSnapshot(document) {
  const savedFrom = [...document.childNodes].find(node =>
    node.nodeType === Node.COMMENT_NODE && /^\s*saved from url=/i.test(node.data)
  );
  let address = savedFrom?.data.match(/^\s*saved from url=\(\d+\)(\S+)\s*$/i)?.[1];

  const lines = document.querySelectorAll(".source-container tr > td.line-content");
  const source = lines.length > 0;
  let root = document;
  if (source) {
    // Keep the decoded source detached and inert. Only the reader's text is inserted.
    const template = document.createElement("template");
    template.innerHTML = Array.from(lines, line => line.textContent).join("\n");
    root = template.content;
  }
  // Chrome sometimes replaces the saved URL with an Internet Zone marker.
  if (address === "about:internet" || !address) {
    address = root.querySelector("link[rel='canonical']")?.getAttribute("href")
      || root.querySelector("meta[property='og:url']")?.content;
  }
  if (!address || readerPagePolicy(address)) return { status: "unsupported" };
  const original = new URL(address);
  if (!["http:", "https:"].includes(original.protocol)) return { status: "unsupported" };
  const tuttoUdinese = isTuttoUdineseHost(original.hostname);
  const athletic = isAthleticArticle(original);
  if (isTelegraphHost(original.hostname)) {
    if (!root.querySelector("article [data-test='article-body-text']")) return { status: "missing" };
    return { root, source, original };
  }
  if (!athletic && !tuttoUdinese && !isDailyMailHost(original.hostname)) return { status: "unsupported" };
  let selector = "#js-article-text [itemprop='articleBody']";
  if (tuttoUdinese) selector = "#content [role='main'] .text";
  if (athletic) selector = "article, .article-content-container, [itemprop='articleBody'], "
    + "[data-testid='article-body'], .article-body, [class*='Article_ArticleBody'], [class*='Article_ArticleContent']";
  const article = root.querySelector(selector);
  if (!article) return { status: "missing" };

  const restricted = (article.closest("#js-article-text") || article).querySelector(
    ".is-paywalled[data-paywalled-countries]:not([data-paywalled-countries='']),"
    + " [data-is-paywalled='true'], [class*='paywall-overlay' i]"
  ) || [...root.querySelectorAll("script")].some(script =>
    /\bPageCriteria(?:\.isPaywalled\s*=|\s*=\s*\{[^}]*\bisPaywalled\s*:)\s*true\b/
      .test(script.textContent)
    || /"(?:isAccessibleForFree)"\s*:\s*(?:false|"false")/.test(script.textContent)
  );
  return restricted ? { status: "blocked" } : { root, source, original };
}
