'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const state={token:sessionStorage.getItem('sj_token')||'',user:null,page:'dashboard',products:[]};
const names={dashboard:'Dashboard',produtos:'Produtos',insumos:'Insumos',demandas:'Demandas',validade:'Validade',estoque:'Alerta de Estoque',vendas:'Caixa e PDV',funcionarios:'Funcionários',promocoes:'Promoções',relatorios:'Relatórios',leitor:'Leitor de Código de Barras',perfil:'Perfil do ADM'};

const API = "https://projeto-integrador-2026-3-487-futuro.onrender.com";

async function api(path, options = {}) {
    const response = await fetch(API + '/api' + path, {
        ...options,
        headers: {
            ...(options.body ? {
                'Content-Type': 'application/json'
            } : {}),
            ...(state.token ? {
                'Authorization': 'Bearer ' + state.token
            } : {}),
            ...(options.headers || {})
        }
    });

    const contentType = response.headers.get('content-type') || '';

    if (!response.ok) {
        let d = {};
        try {
            d = await response.json();
        } catch {}

        if (response.status === 401 && state.token) {
            state.token = '';
            sessionStorage.removeItem('sj_token');
            loginView();
        }

        throw new Error(d.error || `Erro HTTP ${response.status}`);
    }

    return contentType.includes('application/json')
        ? response.json()
        : response;
}

function notice(msg){const el=document.createElement('div');el.className='notice';el.textContent=msg;document.body.append(el);setTimeout(()=>el.remove(),4500)}
function formFields(data){return Object.entries(data).map(([key,v])=>`<label class="field">${esc(v[0])}<input name="${esc(key)}" type="${esc(v[1]||'text')}" ${v[2]?'required':''} placeholder="${esc(v[3]||'')}"></label>`).join('')}
function loginView(){
  $('.main').style.display='none';$('.sidebar').style.display='none';
  let box=$('#loginScreen');
  if(!box){box=document.createElement('div');box.id='loginScreen';document.body.append(box)}
  box.innerHTML=`<div class="login-box"><h2>Supermercado São João</h2><p>Acesso ao sistema</p><form id="loginForm">${formFields({email:['E-mail','email',true],password:['Senha','password',true]})}<button class="action" type="submit">Entrar</button></form><p id="loginError" role="alert"></p></div>`;
  $('#loginForm').onsubmit=async e=>{
    e.preventDefault();const f=new FormData(e.target);
    try{const r=await api('/auth/login',{method:'POST',body:JSON.stringify(Object.fromEntries(f))});signedIn(r)}
    catch(err){$('#loginError').textContent=err.message}
  };
}
function signedIn(r){state.token=r.token;state.user=r.user;sessionStorage.setItem('sj_token',r.token);$('#loginScreen')?.remove();$('.main').style.display='';$('.sidebar').style.display='';$('.user b').textContent=r.user.name.toUpperCase();$('.user small').textContent=r.user.role.toUpperCase();renderNav();navigate('dashboard')}
function renderNav(){const nav=$('#nav');nav.innerHTML=`<p class="nav-label">Visão geral</p><button class="nav-link" data-page="dashboard">⌂ Dashboard</button><p class="nav-label">Operação</p>${[['produtos','▣ Produtos'],['insumos','▤ Insumos'],['demandas','▥ Demandas'],['validade','▦ Validade'],['estoque','⚠ Alerta de Estoque'],['leitor','▥ Leitor de Código de Barras']].map(([k,v])=>`<button class="nav-link" data-page="${k}">${v}</button>`).join('')}<p class="nav-label">Vendas</p><button class="nav-link" data-page="vendas">$ Caixa e PDV</button>${state.user?.role==='admin'?`<p class="nav-label">Gestão</p>${[['funcionarios','Funcionários'],['promocoes','Promoções'],['relatorios','Relatórios']].map(([k,v])=>`<button class="nav-link" data-page="${k}">${v}</button>`).join('')}`:''}<p class="nav-label">Conta</p><button class="nav-link" data-page="perfil">♙ Meu perfil</button><button class="nav-link" id="logout">↪ Sair</button>`;$('#logout').onclick=()=>{state.token='';state.user=null;sessionStorage.removeItem('sj_token');loginView()}}
async function navigate(page){state.page=page;$('#pageTitle').textContent=names[page]||page;document.querySelectorAll('[data-page]').forEach(x=>x.classList.toggle('active',x.dataset.page===page));$('#sidebar').classList.remove('open');$('#content').innerHTML='<p class="loading">Carregando dados...</p>';try{await pages[page]()}catch(err){$('#content').innerHTML=`<div class="simple-page"><h2>Erro ao carregar</h2><p>${esc(err.message)}</p></div>`}}
const section=(title,inner)=>`<section class="simple-page"><h2>${esc(title)}</h2>${inner}</section>`;
const table=(headers,rows)=>`<div class="table-wrap"><table class="stock-table"><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')||`<tr><td colspan="${headers.length}">Nenhum registro encontrado</td></tr>`}</tbody></table></div>`;
const row=values=>`<tr>${values.map(v=>`<td>${v}</td>`).join('')}</tr>`;
async function products(){state.products=await api('/products');return state.products}
async function renderDashboard(){const [ps,d]=await Promise.all([products(),api('/dashboard')]);const search=($('#searchInput').value||'').toLowerCase();const list=ps.filter(p=>(p.name+' '+p.brand+' '+p.code+' '+p.supplier).toLowerCase().includes(search));$('#content').innerHTML=`<div class="kpis"><article class="kpi red"><h2>Produtos em alerta</h2><strong>${d.low_stock.length} produtos</strong><p>Estoque baixo</p></article><article class="kpi blue"><h2>Produtos cadastrados</h2><strong>${d.products}</strong><p>Ativos no sistema</p></article><article class="kpi green"><h2>Unidades em estoque</h2><strong>${d.stock}</strong><p>Total atual</p></article><article class="kpi slate"><h2>Total de vendas registradas</h2><strong class="sales-value">${money(d.sales_total)}</strong><p>Histórico acumulado</p></article></div><div class="overview"><section class="panel"><h2>Estoque de produtos</h2>${table(['Código','Nome','Marca','Preço','Estoque','Fornecedor','Validade'],list.map(p=>row([esc(p.code),esc(p.name),esc(p.brand),money(p.price),p.stock,esc(p.supplier),esc(p.expiry)])))}<p class="table-foot">Total: ${list.length} produtos • ${list.reduce((s,p)=>s+p.stock,0)} unidades • ${money(list.reduce((s,p)=>s+p.stock*p.price,0))}</p></section><section class="panel right-panel"><div class="chart-title">TOP 5 MAIS VENDIDOS</div><div class="bars">${d.top_sold.map(p=>`<div class="barrow"><div class="barlabel">${esc(p.name)}</div><div class="bartrack"><div class="bar" style="width:${d.top_sold[0]?.sold?Math.max(2,p.sold/d.top_sold[0].sold*100):0}%"></div></div> ${p.sold}</div>`).join('')||'<p>Sem vendas registradas.</p>'}</div></section></div>`}
async function renderProducts(){const ps=await products();$('#content').innerHTML=section('Cadastro de produtos',`${state.user.role==='admin'?`<form id="productForm" class="form-grid">${formFields({code:['Código de barras','text',true],name:['Nome','text',true],brand:['Marca'],supplier:['Fornecedor'],price:['Preço (R$)','number',true],stock:['Estoque','number',true],minimum:['Estoque mínimo','number'],expiry:['Validade (AAAA-MM-DD)','date']})}<button class="action">Cadastrar produto</button></form>`:''}${table(['Código','Produto','Preço','Estoque','Ações'],ps.map(p=>row([esc(p.code),esc(p.name),money(p.price),p.stock,state.user.role==='admin'?`<button class="mini" data-remove="${p.id}">Desativar</button>`:'—'])))}`);if($('#productForm'))$('#productForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));try{await api('/products',{method:'POST',body:JSON.stringify(d)});notice('Produto cadastrado');navigate('produtos')}catch(err){notice(err.message)}};document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=async()=>{if(!confirm('Desativar este produto?'))return;try{await api('/products/'+b.dataset.remove,{method:'PATCH',body:JSON.stringify({active:false})});navigate('produtos')}catch(err){notice(err.message)}})}
async function renderSales(){
  const ps=await products();
  const available=ps.filter(p=>Number(p.stock)>0);
  const options=available.map(p=>`<option value="${p.id}">${esc(p.name)} — ${money(p.price)} (estoque: ${p.stock})</option>`).join('');
  const emptyMessage=ps.length===0
    ? 'Nenhum produto cadastrado. Acesse Produtos e cadastre um produto antes de registrar vendas.'
    : 'Todos os produtos estão sem estoque. Atualize o estoque na seção Produtos.';
  $('#content').innerHTML=section('Caixa e PDV',`
    ${available.length ? `<form id="saleForm" class="form-grid">
      <label class="field">Produto<select name="product_id" id="saleProduct" required>${options}</select></label>
      <label class="field">Quantidade<input name="quantity" id="saleQuantity" type="number" min="1" step="1" value="1" required></label>
      <button class="action" type="submit">Registrar venda</button>
    </form><p id="saleSummary" aria-live="polite"></p>` : `<p role="status">${emptyMessage}</p><button class="action" id="goProducts">Ir para Produtos</button>`}
    <p>As vendas são registradas no banco SQL e descontadas do estoque automaticamente.</p>`);
  if(!available.length){$('#goProducts').onclick=()=>navigate('produtos');return}
  const select=$('#saleProduct'),quantity=$('#saleQuantity'),summary=$('#saleSummary');
  function updateSummary(){
    const p=available.find(x=>String(x.id)===select.value);
    const q=Number(quantity.value);
    summary.textContent=p ? `Estoque disponível: ${p.stock} | Total estimado: ${money(p.price*(Number.isInteger(q)&&q>0?q:0))}` : '';
    if(p)quantity.max=String(p.stock);
  }
  select.addEventListener('change',updateSummary);
  quantity.addEventListener('input',updateSummary);
  updateSummary();
  $('#saleForm').onsubmit=async e=>{
    e.preventDefault();
    const p=available.find(x=>String(x.id)===select.value),q=Number(quantity.value);
    if(!p||!Number.isInteger(q)||q<1||q>p.stock){notice('Selecione um produto e informe uma quantidade válida dentro do estoque.');return}
    const button=e.submitter;button.disabled=true;
    try{const d=await api('/sales',{method:'POST',body:JSON.stringify({product_id:p.id,quantity:q})});notice('Venda registrada: '+money(d.total));await navigate('vendas')}
    catch(err){notice(err.message);button.disabled=false}
  };
}
async function renderAlerts(){const ps=await api('/alerts');$('#content').innerHTML=section('Alerta de Estoque',table(['Código','Produto','Estoque','Mínimo'],ps.map(p=>row([esc(p.code),esc(p.name),p.stock,p.minimum]))))}
async function renderExpiry(){
  const ps=await api('/expiry');
  const counts={ok:0,soon:0,expired:0};
  ps.forEach(p=>counts[p.days_left<0?'expired':p.days_left<=30?'soon':'ok']++);
  $('#content').innerHTML=`<div class="kpis expiry-kpis"><article class="kpi blue"><h2>Com validade cadastrada</h2><strong>${ps.length}</strong></article><article class="kpi green"><h2>Dentro da validade</h2><strong>${counts.ok}</strong></article><article class="kpi slate"><h2>Vencimento próximo</h2><strong>${counts.soon}</strong></article><article class="kpi red"><h2>Vencidos</h2><strong>${counts.expired}</strong></article></div>
  <section class="simple-page"><h2>Controle de validade</h2><div class="expiry-toolbar"><input id="expirySearch" placeholder="Buscar produto" aria-label="Buscar produto"><select id="expiryFilter"><option value="all">Todos</option><option value="ok">Dentro da validade</option><option value="soon">Vencem em até 30 dias</option><option value="expired">Vencidos</option></select></div><div id="expiryCards" class="expiry-grid"></div><p class="table-foot">Os dados são compartilhados com o cadastro de produtos no banco de dados configurado. Para cadastrar ou alterar uma validade, acesse Produtos.</p></section>`;
  function paint(){const q=$('#expirySearch').value.trim().toLowerCase(),filter=$('#expiryFilter').value;const filtered=ps.filter(p=>p.name.toLowerCase().includes(q)&&(filter==='all'||(p.days_left<0?'expired':p.days_left<=30?'soon':'ok')===filter));$('#expiryCards').innerHTML=filtered.map(p=>{const status=p.days_left<0?'expired':p.days_left<=30?'soon':'ok';const date=new Date(p.expiry_iso+'T12:00:00').toLocaleDateString('pt-BR');return `<article class="expiry-card"><div class="expiry-card-name">${esc(p.name)}</div><div class="expiry-emoji">📦</div><div class="expiry-status ${status}">${status==='expired'?'Vencido':status==='soon'?'Vencimento próximo':'Dentro da validade'} • ${date}</div><p>Código: ${esc(p.code)} | Estoque: ${p.stock}</p><small>${p.days_left<0?Math.abs(p.days_left)+' dias após o vencimento':p.days_left+' dias restantes'}</small></article>`}).join('')||'<p>Nenhum produto encontrado.</p>'}
  $('#expirySearch').addEventListener('input',paint);$('#expiryFilter').addEventListener('change',paint);paint();
}
async function renderDemands(){const data=await api('/demands');$('#content').innerHTML=section('Demandas — vendas registradas',table(['Produto','Unidades vendidas'],data.map(p=>row([esc(p.name),p.sold]))))}
async function renderReader(){$('#content').innerHTML=section('Leitor de Código de Barras',`<form id="readerForm" class="form-grid">${formFields({code:['Código de barras','text',true]})}<button class="action">Buscar produto</button></form><div id="readerResult"></div>`);$('#readerForm').onsubmit=async e=>{e.preventDefault();try{const p=await api('/products/barcode/'+encodeURIComponent(new FormData(e.target).get('code')));$('#readerResult').textContent=`${p.name} | ${money(p.price)} | Estoque: ${p.stock}`}catch(err){$('#readerResult').textContent=err.message}}}
async function renderSupplies(){const data=await api('/supplies');$('#content').innerHTML=section('Insumos',`${state.user.role==='admin'?`<form id="supplyForm" class="form-grid">${formFields({name:['Nome do insumo','text',true],quantity:['Quantidade','number',true],unit:['Unidade (un, kg, L)']})}<button class="action">Cadastrar insumo</button></form>`:''}${table(['Insumo','Quantidade','Unidade'],data.map(p=>row([esc(p.name),p.quantity,esc(p.unit)])))}`);if($('#supplyForm'))$('#supplyForm').onsubmit=async e=>{e.preventDefault();try{await api('/supplies',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});navigate('insumos')}catch(err){notice(err.message)}}}
async function renderEmployees(){const data=await api('/employees');$('#content').innerHTML=section('Controle de funcionários',`<form id="employeeForm" class="form-grid">${formFields({name:['Nome','text',true],email:['E-mail','email',true],password:['Senha (mínimo 12 caracteres)','password',true]})}<button class="action">Cadastrar funcionário</button></form>${table(['Nome','E-mail','Perfil','Ativo'],data.map(u=>row([esc(u.name),esc(u.email),esc(u.role),u.active?'Sim':'Não'])))}`);$('#employeeForm').onsubmit=async e=>{e.preventDefault();try{await api('/employees',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});navigate('funcionarios')}catch(err){notice(err.message)}}}
async function renderPromotions(){const [data,ps]=await Promise.all([api('/promotions'),products()]);$('#content').innerHTML=section('Promoções',`<form id="promoForm" class="form-grid"><label class="field">Produto<select name="product_id">${ps.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>${formFields({discount:['Desconto (%)','number',true],start:['Início (AAAA-MM-DD)','date',true],end:['Fim (AAAA-MM-DD)','date',true]})}<button class="action">Cadastrar promoção</button></form>${table(['Produto','Desconto','Início','Fim'],data.map(p=>row([esc(ps.find(x=>x.id===p.product_id)?.name||p.product_id),p.discount+'%',esc(p.start),esc(p.end)])))}`);$('#promoForm').onsubmit=async e=>{e.preventDefault();try{await api('/promotions',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});navigate('promocoes')}catch(err){notice(err.message)}}}
async function renderReports(){const d=await api('/reports');$('#content').innerHTML=section('Relatórios',`<p>Produtos: <b>${d.total_produtos}</b> | Unidades: <b>${d.total_unidades}</b> | Valor do estoque: <b>${money(d.valor_estoque)}</b></p><button class="action" id="csvBtn">Exportar CSV</button>${table(['Código','Produto','Estoque','Valor'],d.produtos.map(p=>row([esc(p.codigo),esc(p.produto),p.estoque,money(p.valor_estoque)])))}`);$('#csvBtn').onclick=async()=>{try{const r=await api('/reports/csv');const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download='relatorio_produtos.csv';a.click();URL.revokeObjectURL(url)}catch(err){notice(err.message)}}}
async function renderProfile(){
  const u=await api('/me');state.user=u;
  const admin=u.role==='admin';
  const initials=(u.name||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
  $('#content').innerHTML=`<div class="profile-page">
    <div class="profile-heading"><div><p class="profile-eyebrow">CONFIGURAÇÕES DA CONTA</p><h2>Meu perfil</h2><p>Gerencie suas informações e preferências de segurança.</p></div><span class="profile-status">● ${u.active?'Conta ativa':'Conta inativa'}</span></div>
    <div class="profile-layout"><section class="profile-card profile-identity"><div class="profile-avatar">${esc(initials)}</div><h2 id="displayName">${esc(u.name)}</h2><p>${admin?'Administrador do sistema':'Colaborador do sistema'}</p><span class="profile-role">${admin?'ACESSO ADMINISTRATIVO':'ACESSO DE COLABORADOR'}</span><div class="profile-identity-info"><div><span>Unidade</span><b>Supermercado São João</b></div><div><span>Permissão</span><b>${admin?'Administrador':'Funcionário'}</b></div><div><span>Status</span><b>${u.active?'Ativo':'Inativo'}</b></div></div></section>
    <div class="profile-stack"><section class="profile-card"><div class="profile-section-title"><div><h2>Informações pessoais</h2><p>Atualize seus dados cadastrais.</p></div><span>✎</span></div>
      <form id="profileForm"><div class="profile-fields"><label>Nome completo<input name="name" required maxlength="120" autocomplete="name" value="${esc(u.name)}"></label><label>E-mail<input name="email" type="email" required maxlength="160" autocomplete="email" value="${esc(u.email)}"></label><label>Telefone<input name="phone" type="tel" maxlength="30" placeholder="(00) 00000-0000" autocomplete="tel" value="${esc(u.phone||'')}"></label><label>Cargo<input value="${admin?'Administrador':'Funcionário'}" disabled></label></div><div class="profile-actions"><button type="submit" class="action">Salvar alterações</button></div></form></section>
      <section class="profile-card"><div class="profile-section-title"><div><h2>Segurança da conta</h2><p>Altere sua senha de acesso.</p></div><span>🔒</span></div><div class="profile-security-row"><div><strong>Alterar senha</strong><p>É necessário informar a senha atual.</p></div><button type="button" class="profile-outline" id="passwordBtn">Alterar senha</button></div>
      <form id="passwordForm" hidden><div class="profile-fields"><label>Senha atual<input name="current_password" type="password" autocomplete="current-password" required></label><label>Nova senha<input name="password" type="password" autocomplete="new-password" minlength="12" required></label><label>Confirmar nova senha<input name="confirm_password" type="password" autocomplete="new-password" minlength="12" required></label></div><div class="profile-actions"><button type="submit" class="action">Atualizar senha</button></div></form><p class="profile-note">A autenticação é feita por e-mail e senha. Não há autenticação em dois fatores (2FA).</p></section></div></div></div>`;
  $('#profileForm').onsubmit=async e=>{
    e.preventDefault();const btn=e.submitter;btn.disabled=true;
    try{const data=Object.fromEntries(new FormData(e.target));const r=await api('/me',{method:'PATCH',body:JSON.stringify(data)});state.user=r.user;$('.user b').textContent=r.user.name.toUpperCase();notice('Dados do perfil salvos');await renderProfile()}
    catch(err){notice(err.message)}finally{btn.disabled=false}
  };
  $('#passwordBtn').onclick=()=>{const form=$('#passwordForm');form.hidden=!form.hidden;if(!form.hidden)form.querySelector('input').focus()};
  $('#passwordForm').onsubmit=async e=>{
    e.preventDefault();const f=new FormData(e.target);
    if(f.get('password')!==f.get('confirm_password')){notice('As novas senhas não coincidem');return}
    const btn=e.submitter;btn.disabled=true;
    try{await api('/me',{method:'PATCH',body:JSON.stringify({current_password:f.get('current_password'),password:f.get('password')})});notice('Senha atualizada com sucesso');e.target.reset();e.target.hidden=true}
    catch(err){notice(err.message)}finally{btn.disabled=false}
  };
}
const pages={dashboard:renderDashboard,produtos:renderProducts,insumos:renderSupplies,demandas:renderDemands,validade:renderExpiry,estoque:renderAlerts,vendas:renderSales,leitor:renderReader,funcionarios:renderEmployees,promocoes:renderPromotions,relatorios:renderReports,perfil:renderProfile};
$('#nav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)navigate(b.dataset.page)});
$('#menuBtn').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
$('.user').style.cursor='pointer';$('.user').setAttribute('role','button');$('.user').setAttribute('tabindex','0');$('.user').addEventListener('click',()=>navigate('perfil'));$('.user').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();navigate('perfil')}});
$('#searchInput').addEventListener('input',()=>{if(state.page==='dashboard')renderDashboard()});
$('#periodBtn').textContent='Dados registrados no sistema';
(async()=>{if(!state.token){loginView();return}try{const user=await api('/me');signedIn({token:state.token,user})}catch{loginView()}})();
