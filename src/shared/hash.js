// 대사 한 줄을 식별하는 짧은 해시.
// 제타의 data-key는 새로고침하면 바뀌는 경우가 있어서(reply-turn-1 -> message-...)
// "누가 / 어떤 종류로 / 무슨 말을 했는지"로 같은 대사인지 판단한다.
(function (global) {
  function hashString(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(36);
  }

  function entryId(kind, speaker, text) {
    return hashString(`${kind}|${speaker}|${text}`);
  }

  global.ZSN = global.ZSN || {};
  global.ZSN.hashString = hashString;
  global.ZSN.entryId = entryId;
})(typeof self !== 'undefined' ? self : globalThis);
