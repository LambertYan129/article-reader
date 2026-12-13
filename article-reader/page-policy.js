function isTelegraphHost(hostname) {
  return /(?:^|\.)telegraph\.co\.uk\.?$/i.test(hostname);
}

function readerPagePolicy(address) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return "unsupported";
  }
  if (url.protocol === "file:" && !url.host && /\.html?$/i.test(url.pathname)) return null;
  if (!["https:", "http:"].includes(url.protocol)) return "unsupported";

  const hostname = url.hostname.replace(/\.$/, "");
  if (hostname === "dongqiudi.com" || hostname.endsWith(".dongqiudi.com")) {
    return "excluded";
  }
  if (/^(?:auth|login|signin|sso|accounts|identity)\./i.test(hostname)) {
    return "excluded";
  }

  const authRoute = /(?:^|[/_.-])(?:log[-_]?in|log[-_]?on|sign[-_]?in|sign[-_]?up|sign[-_]?on|register|registration|auth|authenticate|authentication|authorize|oauth2?|sso|saml2?|qr|qr[-_]?code|scan[-_]?code|verify|verification|mfa|2fa|password[-_]?(?:reset|recovery)|reset[-_]?password|登录|登陆|登入|注册|扫码|认证|驗證|驗证|验证|註冊|掃碼)(?=$|[/_.-])/i;
  const routeText = [url.pathname, url.hash.replace(/^#!?/, "").split("?")[0]];
  for (const [key, value] of url.searchParams) {
    if (/^(?:action|mode|view|page|screen|route)$/i.test(key)) routeText.push(value);
  }
  if (url.searchParams.has("code") && url.searchParams.has("state")) return "excluded";

  for (const raw of routeText) {
    let route = raw;
    try {
      route = decodeURIComponent(raw);
    } catch {
      // A malformed escape can coexist with a recognizable route segment.
    }
    if (authRoute.test(route)) return "excluded";
  }
  return null;
}

function isDailyMailHost(hostname) {
  return /(?:^|\.)dailymail\.(?:com|co\.uk)\.?$/i.test(hostname);
}

function isTuttoUdineseHost(hostname) {
  return /(?:^|\.)tuttoudinese\.it\.?$/i.test(hostname);
}

function isAthleticArticle(url) {
  return /(?:^|\.)theathletic\.com\.?$/i.test(url.hostname)
    || (/(?:^|\.)nytimes\.com\.?$/i.test(url.hostname) && /^\/athletic\//i.test(url.pathname));
}
