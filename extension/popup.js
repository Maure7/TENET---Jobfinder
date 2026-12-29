chrome.storage.local.get("theme").then(({ theme }) => Object.assign(document.documentElement.dataset, theme || {}));
const $ = (id) => document.getElementById(id);

(function drawCat() {
  const make = (tag, attrs, ...kids) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    n.append(...kids);
    return n;
  };
  const { viewBox, transform, body } = globalThis.TenetCat;
  $("cat").append(make("svg", { viewBox, fill: "currentColor" }, make("g", { class: "cat-jump" }, make("g", { class: "cat-body" }, make("path", { d: body, transform, "fill-rule": "evenodd" })))));
})();

chrome.runtime.sendMessage({ type: "ping" }, (r) => {
  const n = r && r.ok ? r.status.counts.pronta ?? 0 : 0;
  if (r && r.ok) $("st").textContent = n === 1 ? "1 vaga pronta para enviar" : `${n} vagas prontas para enviar`;
  else {
    $("st").textContent = "Painel desligado";
    $("msg").textContent = "O TENET não está rodando neste computador. Ligue o painel e abra esta janela de novo.";
  }
});

$("fill").onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (/^https?:\/\/([^/]+\.)?linkedin\.com\//.test(tab.url || "")) {
    $("msg").textContent = "No LinkedIn o TENET não preenche, para proteger sua conta. Abra a vaga pelo painel e copie as respostas.";
    return;
  }
  $("cat").classList.add("run");
  chrome.tabs.sendMessage(tab.id, { type: "fill-here" }, () => {
    if (!chrome.runtime.lastError) return window.close();
    // Página aberta antes de instalar ou atualizar a extensão, ou página interna do Chrome.
    $("cat").classList.remove("run");
    $("msg").textContent = /^https?:/.test(tab.url || "") ? "Recarregue esta página e clique de novo. Ela foi aberta antes da última atualização da extensão." : "Abra a página da vaga primeiro. Aqui não há formulário.";
  });
};
$("panel").onclick = () => chrome.tabs.create({ url: "http://localhost:3777" });
