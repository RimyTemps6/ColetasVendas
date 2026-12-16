/* ===================== Clínica Hub ===================== */
const APP_NOME = 'Clínica Hub';
const VISITOR_DOMAIN = 'visitantes.app';
const SECOES = { pacientes: 'Pacientes', sessoes: 'Sessões', agenda: 'Agenda', relatorios: 'Relatórios' };
const DURACOES = [['1 hora', 3600e3], ['1 dia', 864e5], ['7 dias', 7 * 864e5], ['30 dias', 30 * 864e5]];
const PAPEIS = { lider: 'Líder', membro: 'Membro', visitante: 'Visitante' };
const TEAM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ERR = {
  'auth/popup-closed-by-user': 'A janela do Google foi fechada antes de concluir.',
  'auth/cancelled-popup-request': 'Outra tentativa de login estava em andamento. Tente de novo.',
  'auth/popup-blocked': 'O navegador bloqueou a janela de login. Permita pop-ups deste site.',
  'auth/wrong-password': 'Usuário ou senha incorretos.',
  'auth/user-not-found': 'Usuário ou senha incorretos.',
  'auth/invalid-credential': 'Usuário ou senha incorretos.',
  'auth/invalid-email': 'Usuário inválido.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/email-already-in-use': 'Este usuário já existe. Tente gerar outro.',
  'permission-denied': 'Você não tem permissão para esta ação.',
  'codigo-invalido': 'Código da equipe não encontrado. Confira com o líder.'
};

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = (n, chars = 'abcdefghijkmnpqrstuvwxyz23456789') => {
  const a = new Uint32Array(n); crypto.getRandomValues(a);
  return [...a].map(x => chars[x % chars.length]).join('');
};
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
const normCodigo = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const fmtCod = c => c ? c.slice(0, 3) + '-' + c.slice(3) : '';
const toDate = t => (t && t.toDate) ? t.toDate() : (t ? new Date(t) : null);
const fmtData = d => d ? d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
const agora = () => firebase.firestore.FieldValue.serverTimestamp();
const vazio = t => `<p class="vazio">${t}</p>`;
const inicial = n => esc(String(n || '?').trim()[0] || '?').toUpperCase();

const ICONS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-3.9 3.1-6 7-6s7 2.1 7 6"/><path d="M16 4.1a4 4 0 010 7.8"/><path d="M22 21c0-2.7-1.4-4.6-3.6-5.5"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M14 9l2 2"/>',
  folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
  logout: '<path d="M9 21H5V3h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  google: '<circle cx="12" cy="12" r="9"/><path d="M16 9.5A4.5 4.5 0 1 0 16.5 13H12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const LOGO = `<svg class="logo" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="gl" x1="0" y1="0" x2="48" y2="48"><stop stop-color="#7c3aed"/><stop offset="1" stop-color="#4c1d95"/></linearGradient></defs><rect width="48" height="48" rx="14" fill="url(#gl)"/><path d="M24 12v24M12 24h24" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>`;

/* ---------- estado ---------- */
const novoCad = () => ({ papel: null, passo: 1, nome: '', clinica: '', codigo: '' });
const S = {
  booting: true, user: null, profile: null, clinic: null,
  visitor: undefined, membros: [], visitantes: [], regs: {}, lis: {},
  watchKey: '', tab: 'inicio', secao: 'pacientes', auth: 'entrar',
  cad: novoCad(), pendingReg: false, lastCred: null, busy: false, dirty: false
};
let PU = [], CU = [];

/* ---------- Firebase ---------- */
const CFG_OK = typeof FIREBASE_CONFIG !== 'undefined' && !!FIREBASE_CONFIG.apiKey && !/COLE/.test(FIREBASE_CONFIG.apiKey);
if (CFG_OK) firebase.initializeApp(FIREBASE_CONFIG);
const auth = CFG_OK ? firebase.auth() : null;
const db = CFG_OK ? firebase.firestore() : null;
const googleProvider = CFG_OK ? (() => { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; })() : null;

function stopClinic() { CU.forEach(f => f()); CU = []; }
function stopAll() { PU.splice(0).forEach(f => f()); stopClinic(); }

if (CFG_OK) auth.onAuthStateChanged(u => {
  S.user = u;
  if (S.pendingReg) return; /* cadastro em andamento: ele mesmo finaliza */
  stopAll();
  Object.assign(S, { profile: null, clinic: null, visitor: undefined, membros: [], visitantes: [], regs: {}, lis: {}, watchKey: '' });
  if (!u) { S.booting = false; S.lastCred = null; return render(); }
  watchProfile(u.uid);
});

function watchProfile(uid) {
  PU.push(db.collection('usuarios').doc(uid).onSnapshot(snap => {
    S.booting = false;
    S.profile = snap.exists ? { id: snap.id, ...snap.data() } : null;
    const key = S.profile ? [S.profile.clinicaId, S.profile.papel, S.profile.status].join('|') : '';
    if (key !== S.watchKey) { S.watchKey = key; watchClinic(); }
    draw();
  }, e => { S.booting = false; toast('Erro ao carregar seu cadastro: ' + (e.code || e.message), 'erro'); render(); }));
}

function watchClinic() {
  stopClinic();
  Object.assign(S, { clinic: null, visitor: undefined, membros: [], visitantes: [], regs: {}, lis: {} });
  const p = S.profile;
  if (!p || !p.clinicaId) return;
  const cref = db.collection('clinicas').doc(p.clinicaId);
  CU.push(cref.onSnapshot(s => { S.clinic = s.exists ? { id: s.id, ...s.data() } : null; draw(); }, e => console.warn('clinica', e.code)));
  if (p.papel === 'visitante') {
    CU.push(cref.collection('visitantes').doc(S.user.uid).onSnapshot(s => {
      S.visitor = s.exists ? { id: s.id, ...s.data() } : null; draw();
    }, e => { console.warn('visitante', e.code); S.visitor = null; draw(); }));
  }
  if (p.papel === 'lider') {
    CU.push(cref.collection('membros').onSnapshot(s => { S.membros = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }, e => console.warn(e.code)));
    CU.push(cref.collection('visitantes').onSnapshot(s => { S.visitantes = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }, e => console.warn(e.code)));
  }
}

function ensureSecao(s) {
  if (S.lis[s] || !db || !S.profile) return;
  S.lis[s] = true;
  CU.push(db.collection('clinicas').doc(S.profile.clinicaId).collection(s).orderBy('criadoEm', 'desc').onSnapshot(snap => {
    S.regs[s] = snap.docs.map(d => ({ id: d.id, ...d.data() })); draw();
  }, e => { S.regs[s] = []; console.warn(s, e.code); draw(); }));
}

/* ---------- regras de acesso ---------- */
const ativoV = v => !v.revogado && toDate(v.expiraEm) > new Date();
function acesso() {
  if (!S.profile) return 'semcadastro';
  const p = S.profile;
  if (p.papel === 'visitante') {
    if (S.visitor === undefined) return 'carregando';
    if (!S.visitor || S.visitor.revogado) return 'revogado';
    if (toDate(S.visitor.expiraEm) < new Date()) return 'expirado';
    return 'ok';
  }
  if (p.status === 'pendente') return 'pendente';
  if (p.status === 'recusado') return 'recusado';
  return 'ok';
}
const nomeClinica = () => (S.clinic && S.clinic.nome) || (S.profile && S.profile.clinicaNome) || 'Clínica';

/* ---------- renderização ---------- */
const typing = () => { const a = document.activeElement; return !!a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && !!a.closest('#app'); };
function draw() { if (typing()) { S.dirty = true; return; } S.dirty = false; render(); }
document.addEventListener('focusout', () => {
  if (!S.dirty) return;
  setTimeout(() => { if (!typing() && S.dirty) draw(); }, 150);
});

function render() {
  const app = $('#app');
  if (!CFG_OK) return app.innerHTML = bloqueio('Configure o Firebase', 'Preencha o arquivo firebase-config.js com os dados do seu projeto.', 'shield');
  if (S.booting) return app.innerHTML = carregando();
  if (!S.user) return app.innerHTML = telaAuth();
  const st = acesso();
  if (st === 'semcadastro') return app.innerHTML = telaSemCadastro();
  if (st === 'carregando') return app.innerHTML = carregando();
  if (st === 'pendente') return app.innerHTML = bloqueio('Aguardando aprovação', `Seu pedido para a equipe ${esc(S.profile.clinicaNome)} foi enviado. Assim que o líder aprovar, o acesso será liberado automaticamente.`, 'clock');
  if (st === 'recusado') return app.innerHTML = bloqueio('Acesso não aprovado', 'O líder da equipe não liberou seu acesso. Fale com ele diretamente.', 'shield');
  if (st === 'revogado') return app.innerHTML = bloqueio('Acesso revogado', 'O líder removeu o seu acesso de visitante.', 'shield');
  if (st === 'expirado') return app.innerHTML = bloqueio('Acesso expirado', 'O prazo de acesso terminou. Peça um novo acesso ao líder.', 'clock');
  app.innerHTML = shell();
}

function carregando() { return `<div class="centro pad"><p class="muted">Carregando...</p></div>`; }

function bloqueio(titulo, texto, ic) {
  return `<section class="auth-card centro"><div class="circ">${icon(ic)}</div><h2>${titulo}</h2><p class="muted">${texto}</p>
  <button class="btn ghost" data-act="sair">${icon('logout')}<span>Sair</span></button></section>`;
}

function telaAuth() {
  const abas = [['entrar', 'Entrar'], ['visitante', 'Visitante'], ['cadastrar', 'Cadastrar']];
  const tabs = abas.map(([k, v]) => `<button class="tab ${S.auth === k ? 'on' : ''}" data-act="aba" data-v="${k}">${v}</button>`).join('');
  let corpo = '';
  if (S.auth === 'entrar') corpo = `<section class="auth-card"><h2>Entrar</h2><p class="muted">Use a conta Google que você vinculou ao seu cadastro.</p>
    <button class="btn wide" data-act="entrar-google">${icon('google')}<span>Entrar com Google</span></button></section>`;
  if (S.auth === 'visitante') corpo = `<section class="auth-card"><h2>Acesso de visitante</h2><p class="muted">Use o usuário e a senha enviados pelo líder da sua equipe.</p>
    <form data-form="login-visitante" class="form"><label>Usuário<input name="usuario" required autocomplete="username"></label>
    <label>Senha<input name="senha" type="password" required autocomplete="current-password"></label>
    <button class="btn wide">Entrar</button></form></section>`;
  if (S.auth === 'cadastrar') corpo = telaCadastro();
  return `<div class="auth"><div class="auth-marca">${LOGO}<h1>${APP_NOME}</h1></div><nav class="tabs center-tabs">${tabs}</nav>${corpo}</div>`;
}

function telaSemCadastro() {
  return `<div class="auth"><div class="auth-marca">${LOGO}<h1>${APP_NOME}</h1></div>
  <div class="aviso"><p>Sua conta Google ainda não tem cadastro. Escolha abaixo como deseja entrar.</p></div>
  ${telaCadastro()}<div class="centro"><button class="btn ghost" data-act="sair">${icon('logout')}<span>Sair</span></button></div></div>`;
}

function telaCadastro() {
  const c = S.cad;
  if (!c.papel) return `<section class="auth-card"><h2>Cadastrar</h2><p class="muted">Como você vai usar o ${APP_NOME}?</p>
    <div class="opcoes">
      <button class="opcao" data-act="papel" data-p="lider">${icon('shield')}<b>Sou líder</b><small>Crio a clínica e gerencio membros e visitantes</small></button>
      <button class="opcao" data-act="papel" data-p="membro">${icon('users')}<b>Sou membro</b><small>Entro numa equipe com o código do líder</small></button>
    </div></section>`;
  const lider = c.papel === 'lider';
  const titulos = lider ? ['Seu nome', 'Nome da clínica', 'Gmail'] : ['Seu nome', 'Código da equipe', 'Gmail'];
  const passos = `<div class="passos">${titulos.map((t, i) => `<span class="${i + 1 <= c.passo ? 'on' : ''}">${i + 1}. ${t}</span>`).join('')}</div>`;
  let corpo = '';
  if (c.passo === 1) corpo = `<label>Seu nome completo<input data-bind="nome" value="${esc(c.nome)}" maxlength="80" autocomplete="name"></label>`;
  if (c.passo === 2 && lider) corpo = `<label>Nome da clínica<input data-bind="clinica" value="${esc(c.clinica)}" maxlength="80"></label>`;
  if (c.passo === 2 && !lider) corpo = `<label>Código da equipe<input data-bind="codigo" value="${esc(c.codigo)}" maxlength="12" autocapitalize="characters" placeholder="Ex.: ABC-123"></label>`;
  if (c.passo === 3) corpo = `<div class="resumo"><p><span>Nome</span><b>${esc(c.nome)}</b></p>${lider
      ? `<p><span>Clínica</span><b>${esc(c.clinica)}</b></p>`
      : `<p><span>Equipe</span><b>${esc(fmtCod(normCodigo(c.codigo)))}</b></p>`}</div>
      <p class="muted">Escolha a conta Google que vai salvar seu acesso. ${lider ? 'Use essa mesma conta para entrar depois.' : 'Seu pedido será enviado ao líder para aprovação.'}</p>`;
  const botoes = `<div class="acoes">${c.passo > 1 ? '<button class="btn ghost" data-act="cad-voltar">Voltar</button>' : ''}
    ${c.passo < 3 ? '<button class="btn" data-act="cad-avancar">Continuar</button>'
      : `<button class="btn" data-act="cad-final">${icon('google')}<span>Escolher Gmail e ${lider ? 'concluir' : 'solicitar acesso'}</span></button>`}</div>`;
  return `<section class="auth-card"><h2>${lider ? 'Cadastro do líder' : 'Cadastro de membro'}</h2>${passos}<div class="form">${corpo}</div>${botoes}</section>`;
}

/* ---------- casca do app ---------- */
function shell() {
  const p = S.profile, lider = p.papel === 'lider';
  const pend = S.membros.filter(m => m.status === 'pendente').length;
  const abas = [['inicio', 'home', 'Início'],
    ...(lider ? [['membros', 'users', 'Membros'], ['visitantes', 'key', 'Visitantes']] : []),
    ['registros', 'folder', 'Registros']];
  if (!abas.some(a => a[0] === S.tab)) S.tab = 'inicio';
  const nav = abas.map(([k, ic, t]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${icon(ic)}<span>${t}${k === 'membros' && pend ? ` <i class="pill">${pend}</i>` : ''}</span></button>`).join('');
  const corpo = { inicio: vInicio, membros: vMembros, visitantes: vVisitantes, registros: vRegistros }[S.tab]();
  return `<header class="top"><div class="marca">${LOGO}<div><b>${esc(nomeClinica())}</b><small>${PAPEIS[p.papel]}</small></div></div>
    <button class="btn ghost sm" data-act="sair">${icon('logout')}<span>Sair</span></button></header>
    <nav class="tabs main-tabs">${nav}</nav><main class="wrap">${corpo}</main>`;
}

const stat = (t, n) => `<div class="card stat"><b>${n}</b><span>${t}</span></div>`;

function vInicio() {
  const p = S.profile;
  if (p.papel === 'visitante') {
    const v = S.visitor;
    return `<section class="card hero-min"><span class="etiqueta">Clínica</span><h2>${esc(nomeClinica())}</h2>
      <p class="muted">Acesso válido até <b>${fmtData(toDate(v.expiraEm))}</b></p></section>
      <section class="card"><h3>Você pode acessar</h3><div class="chips">${(v.permissoes || []).map(k => `<span class="chip on">${SECOES[k]}</span>`).join('')}</div>
      <p class="muted">O acesso de visitante é somente de leitura.</p></section>`;
  }
  if (p.papel === 'membro') {
    return `<section class="card hero-min"><span class="etiqueta">Equipe</span><h2>${esc(nomeClinica())}</h2>
      <p class="muted">Código da equipe: <b>${fmtCod(p.clinicaId)}</b></p></section>
      <section class="card"><h3>Seu acesso</h3><p>Você foi aprovado como membro. Pode ver e editar os registros na aba Registros.</p></section>`;
  }
  const c = S.clinic || {};
  const apr = S.membros.filter(m => m.status === 'aprovado').length;
  const pen = S.membros.filter(m => m.status === 'pendente').length;
  const vis = S.visitantes.filter(ativoV).length;
  return `<section class="hero"><div><span class="etiqueta">Código da equipe</span><div class="codigo">${fmtCod(p.clinicaId)}</div>
      <p>Passe este código aos membros para que eles solicitem acesso.</p></div>
      <button class="btn claro" data-act="copiar" data-texto="${esc(p.clinicaId)}">${icon('copy')}<span>Copiar código</span></button></section>
    <section class="grid stats">${stat('Membros aprovados', apr)}${stat('Pedidos pendentes', pen)}${stat('Visitantes ativos', vis)}${stat('Visitantes cadastrados', S.visitantes.length)}</section>
    <section class="card"><h3>Informações gerais</h3><dl class="info">
      <dt>Clínica</dt><dd>${esc(c.nome || p.clinicaNome)}</dd>
      <dt>Líder</dt><dd>${esc(c.liderNome || p.nome)}</dd>
      <dt>Criada em</dt><dd>${fmtData(toDate(c.criadoEm)) || '-'}</dd>
      <dt>Conta do líder</dt><dd>${esc(p.email)}</dd></dl></section>`;
}

const linha = (nome, sub, acoes, extra = '') => `<article class="card linha"><div class="avatar">${inicial(nome)}</div>
  <div class="flex"><b>${esc(nome)}</b><small class="muted">${sub}</small>${extra}</div><div class="acoes-linha">${acoes}</div></article>`;

function vMembros() {
  const pend = S.membros.filter(m => m.status === 'pendente');
  const apr = S.membros.filter(m => m.status === 'aprovado');
  const rec = S.membros.filter(m => m.status === 'recusado');
  const btn = (uid, s, txt, cls = '') => `<button class="btn sm ${cls}" data-act="decidir" data-uid="${uid}" data-s="${s}">${txt}</button>`;
  return `<h2>Pedidos de acesso</h2>
    ${pend.length ? pend.map(m => linha(m.nome, esc(m.email), btn(m.id, 'aprovado', icon('check') + 'Aprovar', 'pr') + btn(m.id, 'recusado', 'Recusar', 'ghost'))).join('') : vazio('Nenhum pedido pendente.')}
    <h2>Membros aprovados</h2>
    ${apr.length ? apr.map(m => linha(m.nome, esc(m.email), btn(m.id, 'recusado', 'Bloquear', 'danger'))).join('') : vazio('Nenhum membro aprovado ainda.')}
    ${rec.length ? `<h2>Bloqueados</h2>${rec.map(m => linha(m.nome, esc(m.email), btn(m.id, 'aprovado', 'Liberar acesso', 'ghost'))).join('')}` : ''}`;
}

function vVisitantes() {
  const form = `<section class="card"><h3>Novo visitante</h3>
    <form data-form="novo-visitante" class="form">
      <label>Nome da pessoa<input name="nome" required maxlength="60" placeholder="Ex.: Maria Souza"></label>
      <label>Tempo de acesso<select name="duracao">${DURACOES.map((d, i) => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${d[0]}</option>`).join('')}</select></label>
      <fieldset><legend>O que pode acessar</legend>${Object.entries(SECOES).map(([k, v]) =>
        `<label class="check"><input type="checkbox" name="perm" value="${k}" ${k === 'pacientes' ? 'checked' : ''}> ${v}</label>`).join('')}</fieldset>
      <button class="btn">${icon('plus')}<span>Criar acesso</span></button>
    </form></section>`;
  const cred = S.lastCred ? `<section class="card destaque"><h3>Acesso criado para ${esc(S.lastCred.nome)}</h3>
    <p class="muted">Anote ou copie agora. A senha não pode ser consultada depois.</p>
    <dl class="info"><dt>Usuário</dt><dd><code>${esc(S.lastCred.usuario)}</code></dd><dt>Senha</dt><dd><code>${esc(S.lastCred.senha)}</code></dd></dl>
    <div class="acoes"><button class="btn sm" data-act="copiar" data-texto="${esc('Usuário: ' + S.lastCred.usuario + '\nSenha: ' + S.lastCred.senha)}">${icon('copy')}<span>Copiar dados</span></button>
    <button class="btn sm ghost" data-act="fechar-cred">Fechar</button></div></section>` : '';
  const lista = S.visitantes.length ? S.visitantes.map(v => {
    const st = v.revogado ? ['revogado', 'Revogado'] : toDate(v.expiraEm) < new Date() ? ['expirado', 'Expirado'] : ['ativo', 'Ativo'];
    return `<article class="card linha"><div class="avatar">${inicial(v.nome)}</div>
      <div class="flex"><b>${esc(v.nome)}</b><small class="muted">Usuário: <code>${esc(v.usuario)}</code> · até ${fmtData(toDate(v.expiraEm))}</small>
      <div class="chips mini">${(v.permissoes || []).map(k => `<span class="chip">${SECOES[k]}</span>`).join('')}</div></div>
      <div class="acoes-linha"><span class="badge ${st[0]}">${st[1]}</span>${st[0] === 'ativo'
        ? `<button class="btn sm danger" data-act="revogar" data-uid="${v.id}">Revogar</button>` : ''}</div></article>`;
  }).join('') : vazio('Nenhum visitante cadastrado.');
  return `<h2>Visitantes</h2>${form}${cred}<h3>Acessos</h3>${lista}`;
}

function vRegistros() {
  const p = S.profile;
  const perms = p.papel === 'visitante' ? (S.visitor?.permissoes || []) : Object.keys(SECOES);
  if (!perms.length) return vazio('Nenhuma área liberada para você.');
  if (!perms.includes(S.secao)) S.secao = perms[0];
  ensureSecao(S.secao);
  const edita = p.papel !== 'visitante';
  const tabs = perms.map(k => `<button class="chip ${k === S.secao ? 'on' : ''}" data-act="secao" data-s="${k}">${SECOES[k]}</button>`).join('');
  const form = edita ? `<section class="card"><h3>Novo registro em ${SECOES[S.secao]}</h3>
    <form data-form="novo-registro" class="form"><label>Título<input name="titulo" required maxlength="120"></label>
    <label>Detalhes<textarea name="detalhe" rows="3" maxlength="2000"></textarea></label>
    <button class="btn">${icon('plus')}<span>Salvar</span></button></form></section>` : '';
  const itens = S.regs[S.secao];
  const lista = itens === undefined ? '<p class="muted">Carregando...</p>'
    : itens.length ? itens.map(r => `<article class="card item"><div class="flex"><b>${esc(r.titulo)}</b>
      ${r.detalhe ? `<p>${esc(r.detalhe)}</p>` : ''}<small class="muted">${esc(r.criadoPorNome || '')} ${fmtData(toDate(r.criadoEm))}</small></div>
      ${edita ? `<button class="icon-btn" data-act="del-reg" data-id="${r.id}" aria-label="Excluir registro">${icon('x')}</button>` : ''}</article>`).join('')
    : vazio('Nenhum registro ainda.');
  return `<h2>Registros</h2><div class="chips">${tabs}</div>${form}<div class="lista">${lista}</div>`;
}

/* ---------- ações ---------- */
function toast(m, k) {
  const t = $('#toast'); t.textContent = m; t.className = 'toast show ' + (k || '');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'toast', 3500);
}
const msgErro = e => { console.error(e); toast(ERR[e.code] || ('Erro: ' + (e.message || e.code || 'desconhecido')), 'erro'); };
function setBusy(v) { S.busy = v; document.body.classList.toggle('busy', v); }
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) { const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select(); document.execCommand('copy'); x.remove(); }
  toast('Copiado.', 'ok');
}
function cadAvancar() {
  const c = S.cad;
  if (c.passo === 1 && c.nome.trim().length < 3) return toast('Digite seu nome completo.', 'erro');
  if (c.passo === 2 && c.papel === 'lider' && c.clinica.trim().length < 2) return toast('Digite o nome da clínica.', 'erro');
  if (c.passo === 2 && c.papel === 'membro' && normCodigo(c.codigo).length !== 6) return toast('O código da equipe tem 6 caracteres.', 'erro');
  c.passo++; render();
}

async function cadLider() {
  const c = S.cad, cid = rnd(6, TEAM_CHARS), nome = c.nome.trim(), clinica = c.clinica.trim();
  setBusy(true); S.pendingReg = true;
  try {
    const { user: u } = await auth.signInWithPopup(googleProvider);
    S.user = u;
    const b = db.batch();
    b.set(db.collection('clinicas').doc(cid), { nome: clinica, liderUid: u.uid, liderNome: nome, criadoEm: agora() });
    b.set(db.collection('usuarios').doc(u.uid), { nome, email: u.email || '', papel: 'lider', clinicaId: cid, clinicaNome: clinica, status: 'aprovado', criadoEm: agora() });
    await b.commit();
    S.cad = novoCad(); S.auth = 'entrar'; S.pendingReg = false; setBusy(false);
    watchProfile(u.uid); toast('Clínica criada com sucesso.', 'ok');
  } catch (e) { S.pendingReg = false; setBusy(false); msgErro(e); render(); }
}

async function cadMembro() {
  const c = S.cad, nome = c.nome.trim(), cod = normCodigo(c.codigo);
  setBusy(true); S.pendingReg = true;
  try {
    const { user: u } = await auth.signInWithPopup(googleProvider);
    S.user = u;
    const cs = await db.collection('clinicas').doc(cod).get();
    if (!cs.exists) throw { code: 'codigo-invalido' };
    const b = db.batch();
    b.set(db.collection('usuarios').doc(u.uid), { nome, email: u.email || '', papel: 'membro', clinicaId: cod, clinicaNome: cs.data().nome, status: 'pendente', criadoEm: agora() });
    b.set(db.collection('clinicas').doc(cod).collection('membros').doc(u.uid), { nome, email: u.email || '', status: 'pendente', criadoEm: agora() });
    await b.commit();
    S.cad = novoCad(); S.auth = 'entrar'; S.pendingReg = false; setBusy(false);
    watchProfile(u.uid); toast('Pedido enviado ao líder.', 'ok');
  } catch (e) { S.pendingReg = false; setBusy(false); msgErro(e); render(); }
}

async function criarVisitante(nome, dur, perms) {
  const cid = S.profile.clinicaId;
  const usuario = `${slug(nome) || 'visitante'}.${rnd(4)}`;
  const senha = rnd(10, 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789');
  const email = `${usuario}@${VISITOR_DOMAIN}`;
  const sec = firebase.apps.find(a => a.name === 'secundario') || firebase.initializeApp(FIREBASE_CONFIG, 'secundario');
  const a2 = sec.auth();
  const cred = await a2.createUserWithEmailAndPassword(email, senha); /* não desloga o líder */
  await a2.signOut();
  const uid = cred.user.uid;
  const b = db.batch();
  b.set(db.collection('usuarios').doc(uid), { nome, email, papel: 'visitante', clinicaId: cid, clinicaNome: nomeClinica(), status: 'aprovado', usuario, criadoEm: agora() });
  b.set(db.collection('clinicas').doc(cid).collection('visitantes').doc(uid), {
    nome, usuario, permissoes: perms, revogado: false, criadoEm: agora(),
    expiraEm: firebase.firestore.Timestamp.fromDate(new Date(Date.now() + dur[1]))
  });
  await b.commit();
  S.lastCred = { usuario, senha, nome };
}

async function decidir(uid, status) {
  const cid = S.profile.clinicaId, b = db.batch();
  b.update(db.collection('clinicas').doc(cid).collection('membros').doc(uid), { status });
  b.update(db.collection('usuarios').doc(uid), { status });
  await b.commit();
  toast(status === 'aprovado' ? 'Acesso liberado.' : 'Acesso removido.', 'ok');
}

/* ---------- eventos ---------- */
document.addEventListener('input', e => { const k = e.target.dataset.bind; if (k) S.cad[k] = e.target.value; });

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  try {
    switch (a) {
      case 'aba': S.auth = b.dataset.v; render(); break;
      case 'papel': S.cad = { ...novoCad(), papel: b.dataset.p }; render(); break;
      case 'cad-avancar': cadAvancar(); break;
      case 'cad-voltar': S.cad.passo--; render(); break;
      case 'cad-final': S.cad.papel === 'lider' ? await cadLider() : await cadMembro(); break;
      case 'entrar-google': await auth.signInWithPopup(googleProvider); break;
      case 'sair': await auth.signOut(); S.tab = 'inicio'; S.auth = 'entrar'; S.cad = novoCad(); break;
      case 'tab': S.tab = b.dataset.v; render(); break;
      case 'secao': S.secao = b.dataset.s; render(); break;
      case 'copiar': copiar(b.dataset.texto); break;
      case 'decidir': await decidir(b.dataset.uid, b.dataset.s); break;
      case 'revogar':
        if (confirm('Revogar o acesso deste visitante? Ele perde a entrada na hora.')) {
          await db.collection('clinicas').doc(S.profile.clinicaId).collection('visitantes').doc(b.dataset.uid).update({ revogado: true, revogadoEm: agora() });
          toast('Acesso revogado.', 'ok');
        }
        break;
      case 'fechar-cred': S.lastCred = null; render(); break;
      case 'del-reg':
        if (confirm('Excluir este registro?')) await db.collection('clinicas').doc(S.profile.clinicaId).collection(S.secao).doc(b.dataset.id).delete();
        break;
    }
  } catch (err) { msgErro(err); }
});

document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  const fd = new FormData(f), tipo = f.dataset.form;
  try {
    if (tipo === 'login-visitante') {
      setBusy(true);
      await auth.signInWithEmailAndPassword(fd.get('usuario').trim().toLowerCase() + '@' + VISITOR_DOMAIN, fd.get('senha'));
    }
    if (tipo === 'novo-visitante') {
      const perms = fd.getAll('perm');
      if (!perms.length) return toast('Escolha pelo menos uma área de acesso.', 'erro');
      setBusy(true);
      await criarVisitante(fd.get('nome').trim(), DURACOES[+fd.get('duracao')], perms);
      f.reset(); S.dirty = false; render();
      toast('Acesso criado.', 'ok');
    }
    if (tipo === 'novo-registro') {
      await db.collection('clinicas').doc(S.profile.clinicaId).collection(S.secao).add({
        titulo: fd.get('titulo').trim(), detalhe: (fd.get('detalhe') || '').trim(),
        criadoPor: S.user.uid, criadoPorNome: S.profile.nome, criadoEm: agora()
      });
      f.reset(); toast('Registro salvo.', 'ok');
    }
  } catch (err) { msgErro(err); }
  finally { setBusy(false); }
});

/* atualiza a tela de tempo em tempo para expirar acessos de visitantes */
setInterval(() => { if (S.profile && S.profile.papel === 'visitante') draw(); }, 60000);

render();
