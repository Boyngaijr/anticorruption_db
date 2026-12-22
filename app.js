/* ============================================================
   app.js — ดึงข้อมูลจาก API (api/index.php) แล้วแสดงผลบนหน้าเว็บ
   ============================================================ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let OFFLINE = !APP_CONFIG.USE_API;

/** เรียก API: api('contents', {params:{page:'solution'}}) หรือ api('pledges', {body:{...}}) */
async function api(action, { params = {}, body = null } = {}) {
  if (OFFLINE) throw new Error('offline');
  const qs = new URLSearchParams({ action, ...params });
  const res = await fetch(`${APP_CONFIG.API_URL}?${qs}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : null,
  });
  let json;
  try { json = await res.json(); } catch { throw new Error('API ไม่ตอบกลับเป็น JSON (ตรวจสอบว่าเปิดผ่าน http://localhost/)'); }
  // ข้อผิดพลาด 5xx (เช่น ยังไม่ได้นำเข้าฐานข้อมูล) จะสลับไปใช้ข้อมูลสำรองได้
  if (!json.ok) { const e = new Error(json.error || 'เกิดข้อผิดพลาด'); e.server = res.status < 500; throw e; }
  return json;
}

function goOffline() {
  OFFLINE = true;
  // แสดงป้ายเฉพาะเมื่อตั้งใจใช้ API แต่เชื่อมต่อไม่ได้
  if (APP_CONFIG.USE_API) $('#offline-badge')?.classList.add('show');
}

/** ดึงข้อมูลแบบมีข้อมูลสำรอง */
async function load(action, params, fallback) {
  try { return await api(action, { params }); }
  catch (e) {
    if (e.server || !APP_CONFIG.FALLBACK_TO_LOCAL) throw e;
    goOffline();
    return fallback();
  }
}

/* ---------- Render ---------- */
const renderers = {
  lead: (items) => items.map((i) => `
    <div class="lead-box reveal"><div class="icon">${esc(i.icon)}</div>
      <div><h3>${esc(i.title)}</h3><p>${esc(i.description)}</p></div></div>`).join(''),
  cards: (items) => items.map((i) => `
    <article class="card reveal${i.image ? ' has-img' : ''}">${i.image
      ? `<img class="card-img" src="${esc(i.image)}" alt="${esc(i.title)}" loading="lazy">`
      : `<div class="icon">${esc(i.icon)}</div>`}
      <h3>${esc(i.title)}</h3><p>${esc(i.description)}</p></article>`).join(''),
  steps: (items) => items.map((i, n) => `
    <article class="step reveal"><div class="num">${n + 1}</div>
      <div><h3><span class="em">${esc(i.icon)}</span>${esc(i.title)}</h3><p>${esc(i.description)}</p></div></article>`).join(''),
  list: (items) => items.map((i) => `
    <li class="reveal"><span class="icon">${esc(i.icon)}</span>
      <div><b>${esc(i.title)}</b><span>${esc(i.description)}</span></div></li>`).join(''),
  slogan: (items) => items.map((i) => `
    <span class="tag">คำขวัญต้านทุจริต</span>
    <blockquote>“${esc(i.title)}”</blockquote>
    <p><b style="color:var(--gold-400)">ข้อคิด:</b> ${esc(i.description)}</p>`).join(''),
};

async function renderContents(page) {
  const boxes = $$('[data-section]');
  if (!boxes.length) return;
  try {
    const res = await load('contents', { page }, () => ({ data: FALLBACK.contents.filter((c) => c.page === page) }));
    boxes.forEach((box) => {
      const items = res.data.filter((c) => c.section === box.dataset.section);
      box.innerHTML = items.length ? renderers[box.dataset.style](items) : '<p class="loading">ยังไม่มีข้อมูลในหมวดนี้</p>';
    });
  } catch (e) {
    boxes.forEach((b) => (b.innerHTML = `<p class="loading">โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</p>`));
  }
  observeReveal();
}

/* ---------- Quiz ---------- */
async function renderQuiz() {
  const form = $('#quiz-form');
  if (!form) return;
  let questions = [];
  try { questions = (await load('quiz', {}, () => ({ data: FALLBACK.quiz }))).data; }
  catch (e) { form.innerHTML = `<p class="loading">${esc(e.message)}</p>`; return; }
  if (!questions.length) { form.innerHTML = '<p class="loading">ยังไม่มีคำถาม</p>'; return; }

  const keys = ['choice_a', 'choice_b', 'choice_c', 'choice_d'];
  form.innerHTML = questions.map((q, i) => `
    <fieldset class="q reveal" data-answer="${Number(q.answer)}" style="border:0">
      <h3>${i + 1}. ${esc(q.question)}</h3>
      ${keys.map((k, j) => `<label><input type="radio" name="q${i}" value="${j}" required> ${esc(q[k])}</label>`).join('')}
    </fieldset>`).join('') + `
    <div class="quiz-actions"><button class="btn btn-gold" type="submit">ตรวจคำตอบ</button>
      <button class="btn btn-outline" type="reset">เริ่มใหม่</button></div>
    <div class="quiz-result" id="quiz-result" aria-live="polite"></div>`;

  form.onsubmit = (ev) => {
    ev.preventDefault();
    let score = 0;
    $$('.q', form).forEach((fs) => {
      const ans = Number(fs.dataset.answer);
      const picked = $('input:checked', fs);
      const labels = $$('label', fs);
      labels.forEach((l) => l.classList.remove('is-answer', 'is-wrong'));
      labels[ans].classList.add('is-answer');
      const ok = picked && Number(picked.value) === ans;
      if (ok) score++; else if (picked) picked.parentElement.classList.add('is-wrong');
      fs.classList.toggle('correct', ok);
      fs.classList.toggle('wrong', !ok);
    });
    const total = questions.length;
    const msg = score === total ? '🏆 ยอดเยี่ยม! คุณคือพลังต้านทุจริต' : score >= total / 2 ? '👍 ดีมาก! ทบทวนอีกนิดนะ' : '📚 ลองอ่านเนื้อหาแล้วทำใหม่อีกครั้ง';
    $('#quiz-result').textContent = `คุณได้ ${score} / ${total} คะแนน — ${msg}`;
  };
  form.onreset = () => {
    $$('.q', form).forEach((fs) => { fs.classList.remove('correct', 'wrong'); $$('label', fs).forEach((l) => l.classList.remove('is-answer', 'is-wrong')); });
    $('#quiz-result').textContent = '';
  };
  observeReveal();
}

/* ---------- Pledges ---------- */
function localPledges() {
  const saved = JSON.parse(localStorage.getItem('pledges') || '[]');
  const list = [...saved, ...FALLBACK.pledges];
  return { data: list.slice(0, 30), total: list.length };
}
function showPledges(res) {
  const total = $('#pledge-total'); if (total) total.textContent = res.total.toLocaleString('th-TH');
  const ul = $('#pledge-list');
  if (ul) ul.innerHTML = res.data.map((p) => `<li><b>${esc(p.name)}</b>${p.message ? ' — ' + esc(p.message) : ''}</li>`).join('');
}
function setMsg(el, text, ok) { el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'err'); }

async function initPledges() {
  const form = $('#pledge-form');
  if (!form) return;
  try { showPledges(await load('pledges', {}, localPledges)); } catch (e) { setMsg($('#pledge-msg'), e.message, false); }

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = $('button', form), msg = $('#pledge-msg');
    const fd = new FormData(form);
    const data = { name: String(fd.get('name')).trim(), message: String(fd.get('message')).trim() };
    if (!data.name) return setMsg(msg, 'กรุณากรอกชื่อ', false);
    btn.disabled = true;
    try {
      if (OFFLINE) {
        const saved = JSON.parse(localStorage.getItem('pledges') || '[]');
        saved.unshift(data); localStorage.setItem('pledges', JSON.stringify(saved));
        showPledges(localPledges());
      } else {
        showPledges(await api('pledges', { body: data }));
      }
      form.reset();
      setMsg(msg, `ขอบคุณ ${data.name} ที่ร่วมต่อต้านการทุจริต 💚`, true);
    } catch (e) { setMsg(msg, e.message, false); }
    btn.disabled = false;
  };
}

/* ---------- Report ---------- */
function initReport() {
  const form = $('#report-form');
  if (!form) return;
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = $('button', form), msg = $('#report-msg');
    if (OFFLINE) return setMsg(msg, 'ต้องเชื่อมต่อฐานข้อมูลก่อนจึงจะส่งเบาะแสได้ หรือโทรแจ้งสายด่วนด้านล่าง', false);
    btn.disabled = true;
    try {
      const r = await api('report', { body: Object.fromEntries(new FormData(form)) });
      form.reset();
      setMsg(msg, `ส่งเบาะแสเรียบร้อย (เลขที่ ${r.id}) ขอบคุณที่ไม่เพิกเฉย 🙏`, true);
    } catch (e) {
      setMsg(msg, e.server ? e.message : 'ส่งไม่สำเร็จ — ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', false);
    }
    btn.disabled = false;
  };
}

/* ---------- Home stats ---------- */
async function initStats() {
  if (!$('#stat-pledges')) return;
  try {
    const res = await load('stats', {}, () => ({ data: { pledges: localPledges().total, contents: FALLBACK.contents.length, quiz: FALLBACK.quiz.length } }));
    $('#stat-pledges').textContent = res.data.pledges.toLocaleString('th-TH');
    $('#stat-contents').textContent = res.data.contents;
    $('#stat-quiz').textContent = res.data.quiz;
  } catch { /* แสดง – ไว้ตามเดิม */ }
}

/* ---------- Reveal on scroll ---------- */
const io = 'IntersectionObserver' in window
  ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 })
  : null;
function observeReveal() {
  $$('.reveal:not(.in)').forEach((el) => (io ? io.observe(el) : el.classList.add('in')));
}

/* ---------- Start ---------- */
document.addEventListener('DOMContentLoaded', () => {
  if (OFFLINE) goOffline();
  const page = document.body.dataset.page;
  observeReveal();
  if (page === 'home') initStats();
  if (page === 'corruption' || page === 'solution') renderContents(page);
  if (page === 'solution') { renderQuiz(); initPledges(); initReport(); }
});
