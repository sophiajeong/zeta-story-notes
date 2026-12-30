// 개발용: 크롬 확장 API(chrome.*)를 흉내 내서, 일반 웹페이지에서 사이드 패널 UI를 미리 볼 수 있게 한다.
// 실제 background.js를 그대로 불러와 메시지 처리까지 같은 코드로 돈다.
(function () {
  const data = {};
  const changeListeners = [];
  const msgListeners = [];
  const clone = (v) => JSON.parse(JSON.stringify(v));
  window.chrome = {
    storage: {
      local: {
        async get(key) {
          if (key === null) return clone(data);
          const keys = Array.isArray(key) ? key : [key];
          const out = {};
          keys.forEach((k) => k in data && (out[k] = clone(data[k])));
          return out;
        },
        async set(obj) {
          const changes = {};
          for (const [k, v] of Object.entries(obj)) {
            changes[k] = { oldValue: data[k], newValue: clone(v) };
            data[k] = clone(v);
          }
          changeListeners.forEach((f) => f(changes, 'local'));
        },
        async remove(k) { delete data[k]; },
      },
      onChanged: { addListener: (f) => changeListeners.push(f) },
    },
    runtime: {
      onMessage: { addListener: (f) => msgListeners.push(f) },
      sendMessage(msg, sender) {
        return new Promise((resolve) => {
          for (const f of msgListeners) if (f(msg, sender || {}, resolve)) return;
          resolve(undefined);
        });
      },
    },
    tabs: {
      async query() { return [window.__mockTab]; },
      async sendMessage(_, msg) { console.log('[mock] tabs.sendMessage', msg); return { ok: true }; },
      onActivated: { addListener() {} },
      onUpdated: { addListener() {} },
    },
    sidePanel: { setPanelBehavior: async () => {} },
  };
})();
