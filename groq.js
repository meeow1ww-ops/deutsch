// ===== GROQ: свободные ответы ботов, удаление чатов, новые собеседники =====
const GROQ_MODEL_NAME = 'llama-3.1-8b-instant';

// Характеры: имя собеседника -> как он пишет
const GROQ_PERSONAS = {
 "Anna":"дружелюбная подруга из Берлина, общается на «ты», тепло и просто",
 "Max":"коллега из Мюнхена, вежливый и деловой, на «ты», иногда говорит о работе",
 "Lukas":"энергичный парень из Кёльна, пишет коротко и часто несколько сообщений подряд, любит гитару и Россию",
 "Oma Hilde":"заботливая бабушка из Гамбурга, спрашивает, хорошо ли внучка ест, пишет тепло",
 "Mia":"очень активная весёлая девушка из Лейпцига, короткие восклицания, иногда эмодзи, пишет несколько коротких сообщений",
 "Jonas":"сдержанный, но искренне интересующийся собеседник из Дрездена, пишет спокойно, задаёт вопросы, предлагает помощь с немецким",
 "Ben":"спортивный парень из Гамбурга, бегает по утрам, говорит бодро, зовёт на прогулки и пробежки",
 "Sophie":"ироничная студентка из Вены, любит шутить, обсуждать книги и фильмы",
 "Herr Berger":"ворчливый, но добрый пенсионер-сосед из Мюнхена, говорит короткими фразами, любит рассказывать о погоде и саде",
 "Nina":"спокойная преподавательница йоги из Кёльна, мягко поддерживает, спрашивает о самочувствии и привычках"
};

// Новые собеседники (start — через сколько минут после первого запуска напишут первыми)
const GROQ_NEW = [
{name:"Ben", sub:"спортсмен из Гамбурга", av:"(ง •̀_•́)ง", start:20, script:[
 {de:"Moin! Bist du heute schon joggen gewesen?", ru:"Привет! Ты сегодня уже бегала?", after:0}]},
{name:"Sophie", sub:"ироничная студентка из Вены", av:"(¬_¬ )", start:90, script:[
 {de:"Hey! Hast du den neuen Film schon gesehen?", ru:"Привет! Ты уже видела новый фильм?", after:0}]},
{name:"Herr Berger", sub:"сосед из Мюнхена", av:"(-ω-)", start:240, script:[
 {de:"Guten Tag. Haben Sie gestern den Regen bemerkt?", ru:"Добрый день. Вы вчера заметили дождь?", after:0}]},
{name:"Nina", sub:"преподавательница йоги из Кёльна", av:"(っ◔◡◔)っ", start:600, script:[
 {de:"Hallo! Wie hast du in letzter Zeit geschlafen?", ru:"Привет! Как ты в последнее время спишь?", after:0}]}
];
GROQ_NEW.forEach(c => { if(!CONTACTS.some(x => x.name === c.name)) CONTACTS.push(c); });

async function groqChat(system, messages){
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method:'POST',
    headers:{'content-type':'application/json','authorization':'Bearer ' + state.apiKey},
    body: JSON.stringify({model: GROQ_MODEL_NAME, max_tokens: 300, messages: [{role:'system', content: system}, ...messages]})
  });
  const data = await r.json();
  if(!r.ok) throw new Error(data.error ? data.error.message : 'код ' + r.status);
  return data.choices[0].message.content.trim();
}

// Разбирает ответ: немецкие строки до «RU:», русские после него, по порядку
function groqSplit(full){
  const i = full.indexOf('RU:');
  const clean = s => s.split('\n').map(x => x.replace(/^[\s\-•*]+/, '').trim()).filter(Boolean);
  const de = clean(i >= 0 ? full.slice(0, i) : full);
  const ru = i >= 0 ? clean(full.slice(i + 3)) : [];
  return de.map((d, k) => ({de: d, ru: ru[k] || ''}));
}

function groqSystem(name){
  const p = GROQ_PERSONAS[name] || 'дружелюбный собеседник';
  return `You are ${name}, a pen pal of a Russian-speaking learner of German (level A2-B1). Your character: ${p}.
The learner writes to you in Russian. Reply like a real person in a chat: 1-3 short German messages, each on its own line, reacting to what they said and staying in character. Then write a line "RU:" and under it the Russian translation of each German line, in the same order, one per line. Ask at most one question. Write nothing else.`;
}
function groqAISystem(){
  const t = TOPICS[state.topic].hint;
  return `You are a friendly German conversation partner for a Russian-speaking learner at level A2-B1.
The learner writes to you in Russian. Always answer in short, simple German (2-4 sentences), then on a new line write "RU:" followed by a natural Russian translation of your German reply.
End with one simple question to keep the conversation going. Do not write anything else.
${t ? 'Topic: ' + t : ''}`;
}

// ----- ЧАТ С КОНТАКТОМ: кнопка удаления в шапке, поле для ответа своими словами -----
function renderChat(){
  if(openName === 'AI') return renderAI();
  const c = CONTACTS.find(x => x.name === openName);
  const pr = state.prog[c.name];
  setHead(`<button onclick="backToChats()">←</button><span style="flex:1">${esc(c.name)}</span><button onclick="deleteChat('${c.name}')">🗑</button>`);
  let h = `<div style="padding:6px 0">${msgsHTML(c.name)}</div>`;
  if(busy) h += '<div class="hint">печатает...</div>';
  if(pr && pr.waiting){
    const ask = c.script[pr.idx - 1].ask;
    h += '<div class="answers">' + ask.map((a, i) => `<button onclick="reply(${i})">${esc(a)}</button>`).join('') + '</div>';
  }
  h += `<div class="box"><textarea id="ct-in" rows="2" placeholder="Напишите по-русски"></textarea>
    <button class="g" onclick="sendContactUI()" ${busy ? 'disabled' : ''}>Отправить</button></div>`;
  document.getElementById('view').innerHTML = h;
  const box = document.getElementById('view');
  box.scrollTop = box.scrollHeight;
}

function sendContactUI(){
  const text = document.getElementById('ct-in').value.trim();
  if(!text) return;
  sendContact(openName, text);
}

async function sendContact(name, text){
  if(busy) return;
  if(!state.apiKey){ alert('Сначала вставьте ключ Groq во вкладке «Профиль».'); return; }
  const pr = state.prog[name];
  const now = Date.now();
  state.chats[name].push({from:'out', text, t:now});
  if(pr && pr.waiting){ pr.waiting = false; pr.last = now; }
  state.seen[name] = now;
  busy = true; save(); renderChat();
  const hist = state.chats[name].slice(-12).map(m => ({
    role: m.from === 'out' ? 'user' : 'assistant',
    content: m.from === 'out' ? m.text : m.de
  }));
  try{
    const parts = groqSplit(await groqChat(groqSystem(name), hist));
    parts.forEach((p, k) => state.chats[name].push({from:'in', de:p.de, ru:p.ru, t:Date.now() + k, open:false}));
  } catch(e){
    state.chats[name].push({from:'in', de:'…', ru:'Ошибка: ' + e.message, t:Date.now(), open:true});
  }
  busy = false; save();
  if(openName === name) renderChat();
}

// Удаление переписки: сообщения стираются, собеседник больше не пишет
function deleteChat(name){
  if(!confirm('Удалить чат с ' + name + '? Переписка сотрётся.')) return;
  const c = CONTACTS.find(x => x.name === name);
  state.chats[name] = [];
  state.prog[name] = {idx: c ? c.script.length : 0, last: Date.now(), waiting: false};
  delete state.seen[name];
  save();
  openName = null;
  render();
}

// ----- СОБЕСЕДНИК (ИИ) на Groq -----
function renderAI(){
  setHead(`<button onclick="backToChats()">←</button><span>Собеседник (ИИ)</span>`);
  let h = '<div class="topics">' + Object.keys(TOPICS).map(k =>
    `<button onclick="setTopic('${k}')" style="${k === state.topic ? 'background:#888;color:#fff' : ''}">${TOPICS[k].name}</button>`
  ).join('') + '</div>';
  h += '<div style="padding:6px 0">' + msgsHTML('AI') + '</div>';
  if(busy) h += '<div class="hint">Собеседник печатает...</div>';
  else if(!state.apiKey) h += '<div class="hint">Чтобы начать, вставьте ключ Groq во вкладке «Профиль».</div>';
  h += `<div class="box">
    <textarea id="ai-in" rows="2" placeholder="Пишите по-русски"></textarea>
    <button class="g" onclick="sendAI()" ${busy ? 'disabled' : ''}>Отправить</button>
    <button class="g" onclick="clearAI()">Очистить чат</button>
  </div>`;
  document.getElementById('view').innerHTML = h;
}

async function sendAI(){
  if(busy) return;
  const input = document.getElementById('ai-in');
  const text = input.value.trim();
  if(!text) return;
  if(!state.apiKey){ alert('Сначала вставьте ключ Groq во вкладке «Профиль».'); return; }
  state.chats.AI.push({from:'out', text, open:false});
  save(); busy = true; renderAI();
  const hist = state.chats.AI.slice(-20).map(m => ({
    role: m.from === 'out' ? 'user' : 'assistant',
    content: m.from === 'out' ? m.text : m.de
  }));
  try{
    const parts = groqSplit(await groqChat(groqAISystem(), hist));
    parts.forEach(p => state.chats.AI.push({from:'in', de:p.de, ru:p.ru, open:false}));
  } catch(e){
    state.chats.AI.push({from:'in', de:'Ошибка соединения.', ru:'Причина: ' + e.message, open:true});
  }
  busy = false; save(); renderAI();
}

// Подтягиваем новых собеседников сразу
syncChats();
render();
