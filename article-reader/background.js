importScripts("page-policy.js");

chrome.action.onClicked.addListener(async ({ id, url, pendingUrl }) => {
  if (id === undefined) return;

  let result = readerPagePolicy(url);
  if (!result && pendingUrl) result = readerPagePolicy(pendingUrl);
  if (!result) {
    try {
      [{ result } = {}] = await chrome.scripting.executeScript({
        target: { tabId: id },
        files: ["page-policy.js", "snapshot.js", "reader.js"]
      });
    } catch {
      result = !await chrome.extension.isAllowedFileSchemeAccess()
        && [url, pendingUrl].some(address => address?.startsWith("file:"))
        ? "fileAccess" : "unsupported";
    }
  }

  const message = {
    excluded: "此网站或登录、注册、验证、扫码页面已排除",
    blocked: "请先关闭页面弹窗，或打开可正常阅读的文章",
    missing: "当前页面没有找到可阅读的文章正文",
    unsupported: "扩展无法在当前页面运行",
    fileAccess: "请在扩展详情中开启「允许访问文件网址」"
  }[result];

  await chrome.action.setTitle({
    tabId: id,
    title: message || "切换正文阅读器"
  });
  await chrome.action.setBadgeText({ tabId: id, text: message ? "!" : "" });
});
