/* TENET — lógica de leitura e preenchimento de formulários (sem dependências).
 * Usado pelo content script e pelos testes (jsdom). NUNCA clica em botões de envio. */
(function (root) {
  "use strict";

  function normalize(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function isVisible(el) {
    if (!el || el.hidden || el.disabled) return false;
    const win = el.ownerDocument.defaultView;
    let node = el;
    while (node && node.nodeType === 1) {
      const st = win.getComputedStyle(node);
      if (st.display === "none" || st.visibility === "hidden") return false;
      if (node.getAttribute("aria-hidden") === "true") return false;
      node = node.parentElement;
    }
    return true;
  }

  function textOf(el) {
    return el ? String(el.textContent || "").replace(/\s+/g, " ").trim() : "";
  }

  const FILE_WORDS = /\b(browse|choose files?|select files?|upload( files?)?|attach( files?)?|no file (chosen|selected)|drag and drop|or drop files? here|procurar|escolher arquivos?|selecionar arquivos?|anexar( arquivos?)?|enviar arquivos?|nenhum arquivo (escolhido|selecionado)|examinar)\b|[*:.…]/gi;

  /** Campo de arquivo: o texto mais perto costuma ser só "Browse". Sobe até achar o que é pedido, sem misturar com o campo vizinho. */
  function fileLabel(el) {
    const clean = (t) => t.replace(FILE_WORDS, " ").replace(/\s+/g, " ").trim();
    const direct = labelFor(el);
    if (direct !== el.getAttribute("name") && clean(direct)) return direct;
    for (let box = el.parentElement, i = 0; i < 7 && box && box.querySelectorAll(FIELD_SEL).length <= 1; i++, box = box.parentElement) {
      const t = textOf(withoutFields(box));
      if (clean(t) && t.length <= 400) return clean(t) + (t.includes("*") ? " *" : "");
    }
    return direct;
  }

  function withoutFields(box) {
    const clone = box.cloneNode(true);
    clone.querySelectorAll("input,select,textarea,option,button,style,script," + RICH_SEL).forEach((n) => n.remove());
    return clone;
  }

  /** Texto em volta do campo: título da seção, explicação, exemplo. */
  function contextFor(el) {
    let best = "";
    for (let box = el.parentElement, i = 0; i < 6 && box && box !== el.ownerDocument.body; i++, box = box.parentElement) {
      const t = textOf(withoutFields(box));
      if (t.length > 600) break;
      best = t;
    }
    return best;
  }

  /** O que um campo de arquivo pede: "resume", "specs" (configuração do computador) ou "other". "" quando o texto não diz. */
  function fileKind(el) {
    const t = normalize(fileLabel(el) + " " + (el.name || "") + " " + (el.id || ""));
    if (/\b(curriculo|curriculum|cv|resume|hoja de vida)\b/.test(t)) return "resume";
    if (/\b(speed ?test|velocidade|internet|speed)\b/.test(t)) return "other";
    if (/\b(computer|computador|computadora|pc|laptop|notebook|desktop|hardware|machine|maquina|system|sistema|device|equipamento|equipo)\b/.test(t) && /\b(spec|specs|specification|specifications|especificac\w*|especificacion\w*|configurac\w*|configuration)\b/.test(t)) return "specs";
    if (/\b(screenshot|print|captura|photo|foto|picture|image|imagem|certifica\w*|diploma|transcript|historico|portfolio|cover|carta|cpf|passport|passaporte|video|audio|recording)\b/.test(t)) return "other";
    return "";
  }

  /** Descobre o rótulo de um campo pelos meios comuns em sites de vagas. */
  function labelFor(el) {
    const doc = el.ownerDocument;
    if (el.id) {
      const l = doc.querySelector('label[for="' + CSS_escape(el.id) + '"]');
      if (l && textOf(l)) return textOf(l);
    }
    const wrap = el.closest("label");
    if (wrap) {
      const t = textOf(wrap).replace(textOf(el), "").trim();
      if (t) return t;
    }
    const aria = el.getAttribute("aria-label");
    if (aria) return aria.trim();
    const lb = el.getAttribute("aria-labelledby");
    if (lb) {
      const t = lb.split(/\s+/).map((id) => textOf(doc.getElementById(id))).join(" ").trim();
      if (t) return t;
    }
    const fs = el.closest("fieldset");
    if (fs && (el.type === "radio" || el.type === "checkbox")) {
      const lg = fs.querySelector("legend");
      if (lg && textOf(lg)) return textOf(lg);
    }
    // Texto do bloco que contém o campo (sem o texto das opções). Bloco só deste campo pode ter pergunta longa.
    let box = el.parentElement;
    for (let i = 0; i < 5 && box; i++, box = box.parentElement) {
      const alone = box.querySelectorAll(FIELD_SEL).length <= 1;
      if (i >= 3 && !alone) break;
      const clone = box.cloneNode(true);
      clone.querySelectorAll("input,select,textarea,option,button,style,script," + RICH_SEL).forEach((n) => n.remove());
      const t = textOf(clone);
      if (t && t.length <= (alone ? 700 : 160)) return t;
    }
    return el.getAttribute("placeholder") || el.getAttribute("name") || "";
  }

  /** Editores de texto rico (ProseMirror, Quill, Lexical, Draft) e caixas editáveis de formulário. */
  const RICH_SEL = "[contenteditable=true][role=textbox], .ProseMirror[contenteditable=true], .ql-editor[contenteditable=true], [data-lexical-editor=true][contenteditable=true], .public-DraftEditor-content[contenteditable=true]";
  const FIELD_SEL = "input:not([type=hidden]), textarea, select, " + RICH_SEL;

  function CSS_escape(s) {
    return String(s).replace(/["\\]/g, "\\$&");
  }

  let counter = 0;
  function keyOf(el) {
    if (!el.dataset.tenetKey) {
      let key = el.id || el.name ? "k:" + (el.id || el.name) : "t:" + ++counter;
      // Caixas de marcar costumam repetir o mesmo name: cada uma precisa da sua chave.
      if (el.ownerDocument.querySelector('[data-tenet-key="' + CSS_escape(key) + '"]')) key += "#" + ++counter;
      el.dataset.tenetKey = key;
    }
    return el.dataset.tenetKey;
  }

  /** Instrução ao lado do campo (aria-describedby ou placeholder), quando existir. */
  function hintFor(el, label) {
    const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    const t = ids.map((id) => textOf(el.ownerDocument.getElementById(id))).join(" ").trim() || el.getAttribute("placeholder") || "";
    return t && t !== label ? t.slice(0, 300) : undefined;
  }

  function elementOf(doc, key) {
    return key.startsWith("radio:") ? doc.querySelector('input[type=radio][name="' + CSS_escape(key.slice(6)) + '"]') : doc.querySelector('[data-tenet-key="' + CSS_escape(key) + '"]');
  }

  const textValue = (el) => String(el.isContentEditable || el.hasAttribute("contenteditable") ? el.textContent : el.value || "").trim();

  /** Lista os campos visíveis do formulário: [{key,label,type,options,required,filled}] */
  function extractFields(doc) {
    const fields = [];
    const seenRadio = new Set();
    const els = doc.querySelectorAll("input, textarea, select, " + RICH_SEL);
    els.forEach((el) => {
      const tag = el.tagName.toLowerCase();
      let type = tag === "input" ? (el.getAttribute("type") || "text").toLowerCase() : tag === "select" ? "select" : tag === "textarea" || tag !== "input" ? "textarea" : "text";
      if (["hidden", "submit", "button", "reset", "image", "search", "password"].includes(type)) return;
      if (type !== "file" && !isVisible(el)) return;
      if (type === "radio") {
        const name = el.name || keyOf(el);
        if (seenRadio.has(name)) return;
        seenRadio.add(name);
        const group = Array.from(doc.querySelectorAll('input[type=radio][name="' + CSS_escape(el.name) + '"]'));
        const options = group.map((r) => labelOfOption(r));
        fields.push({ key: "radio:" + name, label: groupLabel(el), type: "radio", options, required: el.required, filled: group.some((r) => r.checked) });
        return;
      }
      const f = { key: keyOf(el), label: type === "file" ? fileLabel(el) : labelFor(el), type, required: !!el.required || el.getAttribute("aria-required") === "true", filled: false };
      if (type === "select") {
        f.options = Array.from(el.options).map((o) => o.text.trim()).filter(Boolean);
        f.filled = el.selectedIndex > 0 && !/^(selecione|select|seleccione|escolha|choose)/i.test(el.options[el.selectedIndex].text.trim());
      } else if (type === "checkbox") {
        f.filled = el.checked;
        const group = checkboxGroup(el);
        if (group && group !== f.label) f.group = group;
      } else if (type === "file") {
        f.filled = !!(el.files && el.files.length);
        f.kind = fileKind(el);
        if (!f.required) f.required = /\*/.test(f.label);
      } else {
        f.filled = textValue(el).length > 0;
        f.hint = hintFor(el, f.label);
        if (el.maxLength > 0) f.maxLength = el.maxLength;
      }
      fields.push(f);
    });
    return fields;
  }

  function labelOfOption(radio) {
    if (radio.id) {
      const l = radio.ownerDocument.querySelector('label[for="' + CSS_escape(radio.id) + '"]');
      if (l) return textOf(l);
    }
    const wrap = radio.closest("label");
    if (wrap) return textOf(wrap);
    return radio.value;
  }

  /** Pergunta do bloco a que a caixa pertence ("Quais linguagens você usa?"). */
  function checkboxGroup(el) {
    const lg = el.closest("fieldset")?.querySelector("legend");
    if (lg) return textOf(lg).slice(0, 200);
    const role = el.closest("[role=group]");
    if (!role) return "";
    return (role.getAttribute("aria-label") || textOf(role.ownerDocument.getElementById(role.getAttribute("aria-labelledby") || ""))).slice(0, 200);
  }

  function groupLabel(radio) {
    const fs = radio.closest("fieldset");
    if (fs) {
      const lg = fs.querySelector("legend");
      if (lg) return textOf(lg);
    }
    const role = radio.closest("[role=radiogroup]");
    if (role) {
      const aria = role.getAttribute("aria-label");
      if (aria) return aria;
      const lb = role.getAttribute("aria-labelledby");
      if (lb) return textOf(radio.ownerDocument.getElementById(lb));
    }
    let box = radio.parentElement;
    for (let i = 0; i < 4 && box; i++, box = box.parentElement) {
      const clone = box.cloneNode(true);
      clone.querySelectorAll("input,label").forEach((n) => n.remove());
      const t = textOf(clone);
      if (t) return t.slice(0, 160);
    }
    return radio.name;
  }

  /** Atribui valor de um jeito que React/Vue/Angular percebem. */
  function setNativeValue(el, value) {
    const proto = el.tagName === "TEXTAREA" ? el.ownerDocument.defaultView.HTMLTextAreaElement.prototype : el.ownerDocument.defaultView.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new el.ownerDocument.defaultView.Event("input", { bubbles: true }));
    el.dispatchEvent(new el.ownerDocument.defaultView.Event("change", { bubbles: true }));
    el.dispatchEvent(new el.ownerDocument.defaultView.Event("blur", { bubbles: true }));
  }

  function bestOption(value, texts) {
    const v = normalize(value);
    const opts = texts.map((t, i) => ({ i, n: normalize(t) })).filter((o) => o.n && !/^(selecione|select|seleccione|escolha|choose)/.test(o.n));
    let hit = opts.find((o) => o.n === v) || opts.find((o) => o.n.includes(v) || (o.n.length > 1 && v.includes(o.n)));
    if (!hit && /^(sim|yes|si)\b/.test(v)) hit = opts.find((o) => /^(sim|yes|si)\b/.test(o.n));
    if (!hit && /^(nao|no)\b/.test(v)) hit = opts.find((o) => /^(nao|no)\b/.test(o.n));
    return hit ? hit.i : -1;
  }

  /** Verde: dado do perfil. Roxo: texto escrito pela IA, para ler. Amarelo tracejado: falta responder. */
  function mark(el, state) {
    el.style.outline = state === "ai" ? "2px solid #8b5cf6" : state ? "2px solid #22a06b" : "2px dashed #e2b203";
    el.style.outlineOffset = "1px";
  }

  /** Escreve como se fosse digitado: é o que editores de texto e campos mais teimosos aceitam. */
  function typeInto(el, value) {
    const doc = el.ownerDocument;
    const before = doc.activeElement;
    el.focus();
    if (el.isContentEditable) {
      const range = doc.createRange();
      range.selectNodeContents(el);
      const sel = doc.defaultView.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } else if (el.select) el.select();
    const ok = typeof doc.execCommand === "function" && doc.execCommand("insertText", false, value);
    el.blur();
    if (before && before !== el && before.focus) before.focus({ preventScroll: true });
    return ok;
  }

  function writeText(el, value) {
    if (el.hasAttribute("contenteditable")) {
      if (typeInto(el, value)) return;
      el.textContent = value;
      el.dispatchEvent(new el.ownerDocument.defaultView.Event("input", { bubbles: true }));
    } else setNativeValue(el, value);
  }

  /** Troca o texto de um campo (o usuário pediu outra versão). */
  function replaceText(doc, key, value) {
    const el = elementOf(doc, key);
    if (!el) return false;
    writeText(el, value);
    mark(el, "ai");
    return true;
  }

  /** Cola o texto: editores que controlam o próprio conteúdo costumam aceitar só digitação ou colagem. */
  function pasteInto(el, value) {
    const win = el.ownerDocument.defaultView;
    if (!win.DataTransfer || !win.ClipboardEvent) return;
    el.focus();
    const data = new win.DataTransfer();
    data.setData("text/plain", value);
    el.dispatchEvent(new win.ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    el.blur();
  }

  /** O site pode apagar o que foi escrito. Tenta digitando, depois colando, sempre dando tempo de o site reagir.
   *  Devolve as chaves que continuam vazias (marcadas de amarelo). */
  async function recheck(doc, written, wait) {
    const empty = () => written.filter((w) => elementOf(doc, w.key) && !textValue(elementOf(doc, w.key)));
    await wait(400);
    for (const attempt of [typeInto, pasteInto]) {
      const left = empty();
      if (!left.length) return [];
      left.forEach((w) => attempt(elementOf(doc, w.key), w.value));
      await wait(400);
    }
    const left = empty();
    left.forEach((w) => mark(elementOf(doc, w.key), false));
    return left.map((w) => w.key);
  }

  /** O usuário respondeu um campo que estava amarelo. */
  function markDone(doc, key) {
    const el = elementOf(doc, key);
    if (el) mark(el, true);
  }

  function readText(doc, key) {
    const el = elementOf(doc, key);
    return el ? textValue(el) : "";
  }

  /** Preenche os campos com as respostas [{key,value}]. Não mexe no que já está preenchido. */
  function fillFields(doc, answers) {
    const byKey = new Map(answers.map((a) => [a.key, a.value]));
    const byAi = new Set(answers.filter((a) => a.open).map((a) => a.key));
    let filled = 0;
    const missing = []; // [{key,label}]
    const written = []; // campos de texto escritos agora, para conferir se o site aceitou
    const miss = (f) => missing.push({ key: f.key, label: f.label || f.key });
    extractFields(doc).forEach((f) => {
      if (f.type === "file") return;
      const value = byKey.get(f.key);
      if (f.filled) return;
      if (value == null || value === "") {
        if (f.type === "checkbox" && !f.required) return; // caixa opcional sem resposta fica desmarcada
        miss(f);
        const el = elementOf(doc, f.key);
        if (el) mark(el, false);
        return;
      }
      if (f.type === "radio") {
        const group = Array.from(doc.querySelectorAll('input[type=radio][name="' + CSS_escape(f.key.slice(6)) + '"]'));
        const i = bestOption(value, group.map(labelOfOption));
        if (i >= 0) {
          group[i].click();
          if (!group[i].checked) group[i].checked = true;
          group[i].dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
          mark(group[i], byAi.has(f.key) ? "ai" : true);
          filled++;
        } else {
          mark(group[0], false);
          miss(f);
        }
        return;
      }
      const el = doc.querySelector('[data-tenet-key="' + CSS_escape(f.key) + '"]');
      if (!el) return;
      if (f.type === "select") {
        const i = bestOption(value, Array.from(el.options).map((o) => o.text));
        if (i >= 0) {
          el.selectedIndex = i;
          el.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
          mark(el, byAi.has(f.key) ? "ai" : true);
          filled++;
        } else {
          mark(el, false);
          miss(f);
        }
      } else if (f.type === "checkbox") {
        if (/^(sim|yes|si|true|1)/i.test(normalize(value)) && !el.checked) el.click();
        mark(el, byAi.has(f.key) ? "ai" : true);
        filled++;
      } else {
        writeText(el, value);
        mark(el, byAi.has(f.key) ? "ai" : true);
        written.push({ key: f.key, label: f.label, value });
        filled++;
      }
    });
    return { filled, missing, written };
  }

  /** Anexa o arquivo nos campos que pedem esse tipo. O currículo também vai no único campo, se nada disser que é outra coisa.
   *  Não repete num site que já mostra o nome do arquivo (alguns esvaziam o campo depois de receber). */
  function attachFile(doc, file, kind = "resume") {
    const inputs = Array.from(doc.querySelectorAll("input[type=file]")).filter((i) => !(i.files && i.files.length));
    if (!inputs.length) return 0;
    const all = doc.querySelectorAll("input[type=file]").length;
    const targets = inputs.filter((i) => (fileKind(i) === kind || (kind === "resume" && all === 1 && !fileKind(i))) && !(i.dataset.tenetSent && textOf(doc.body).includes(file.name.slice(0, 8))));
    let n = 0;
    targets.forEach((input) => {
      try {
        const dt = new doc.defaultView.DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dataset.tenetSent = "1";
        input.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true }));
        input.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
        n++;
      } catch {
        /* DataTransfer indisponível (ex.: jsdom) */
      }
    });
    return n;
  }

  const SUBMIT_RE = /^(enviar|enviar candidatura|submit|submit application|send|candidatar|candidatar-se|finalizar|concluir|postular|postularme|enviar postulaci[oó]n|apply|apply now|review|revisar)$/i;

  /** Encontra o botão de envio para destacar (nunca clica). */
  function findSubmitButtons(doc) {
    return Array.from(doc.querySelectorAll("button, input[type=submit], [role=button]")).filter((b) => {
      const t = (b.value || textOf(b) || b.getAttribute("aria-label") || "").trim();
      return isVisible(b) && SUBMIT_RE.test(t);
    });
  }

  const SUCCESS_RE = /(candidatura (foi )?(enviada|realizada|recebida|conclu[ií]da)|inscri[cç][aã]o (realizada|conclu[ií]da)|application (was )?(sent|submitted|received)|your application has been|postulaci[oó]n (enviada|recibida)|obrigad[oa] por se candidatar|thanks for applying|thank you for applying)/i;

  function looksSubmitted(doc) {
    return SUCCESS_RE.test(textOf(doc.body).slice(0, 20000));
  }

  const api = { normalize, extractFields, fillFields, attachFile, findSubmitButtons, looksSubmitted, elementOf, replaceText, recheck, markDone, readText, labelFor, contextFor, fileKind, bestOption };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TenetCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
