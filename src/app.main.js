

// ===================== CONFIG DE MÁQUINAS (reaproveitado do Visualizador) =====================
var GRUPOS=[
  {nome:'FLEXO 250',icon:'F1',subs:['FLEXO 1','FLEXO 2','FLEXO 3']},
  {nome:'FLEXO 350',icon:'F2',subs:['ETIRAMA','KROMIA','NACBRAS']},
  {nome:'TROQUELADORAS',icon:'TR',subs:['TROQUELADORA 1','TROQUELADORA 2','PULMÃO']},
  {nome:'TERMICA',icon:'TH',subs:[]},
  {nome:'BATIDA',icon:'BA',subs:['CHINESA','TURO']},
  {nome:'CORTE BROTECH / VOREY',icon:'CB',subs:['BROTECH','VOREY']},
  {nome:'REVISORAS',icon:'RE',subs:['REVISORA 1','REVISORA 2']},
  {nome:'PRE-IMPRESSAO',icon:'PI',subs:[],display:'PRÉ-IMPRESSÃO'},
  {nome:'DIGITAL',icon:'DG',subs:[]},
];
function dispNome(g){var f=GRUPOS.find(function(x){return x.nome===g;});return(f&&f.display)?f.display:(g||'(sem grupo)');}
// Apenas apresentação: fotografias dos equipamentos. Sem impacto nos cálculos ou banco.
function imagemGrupoHtml(g){
  return ''; // imagens das máquinas removidas do painel (a pedido do usuário)
  var imagens={
    'FLEXO 250':'flexo-250.webp',
    'FLEXO 350':'flexo-350.webp',
    'DIGITAL':'digital.webp',
    'TROQUELADORAS':'troqueladoras.webp',
    'REVISORAS':'revisoras.webp',
    'BATIDA':'batida.webp',
    'CORTE BROTECH / VOREY':'brotech.webp'
  };
  var arquivo=imagens[g];
  return arquivo?'<span class="pcp-machine-photo"><img src="assets/images/'+arquivo+'" alt="" loading="lazy"></span>':'';
}
function dispIcon(g){var f=GRUPOS.find(function(x){return x.nome===g;});return f?f.icon:'??';}
function gInfoDe(g){return GRUPOS.find(function(x){return x.nome===g;});}

// Config de maquinas vinda do banco (quando existir). Guardamos os dados
// crus para a tela de gestao e para reconstruir as estruturas de calculo.
var MAQUINAS_GRUPOS_DB=[]; // [{nome,display,icon,ordem_fluxo,setup_min,desperdicio_m,ordem_exibicao}]
var MAQUINAS_SUB_DB=[];    // [{id,grupo,nome,velocidade,ordem_exibicao}]
// Reconstroi GRUPOS, VELOCIDADES, DESPERDICIO, SETUP_FIXO e ORDEM_FLUXO
// a partir do banco. Se o banco estiver vazio, mantem os valores padrao.
// Rollout hibrido: grupo com apontamento_ativo=true usa o fluxo de apontamento;
// os demais ficam em PROGRAMACAO MANUAL (gestor atribui/move a maquina e finaliza
// manual), sem exigir apontamento. A "chave" fica na aba Maquinas.
function grupoApontamentoOn(nome){ var g=MAQUINAS_GRUPOS_DB.find(function(x){return x.nome===nome;}); return !!(g&&g.apontamento_ativo); }
function reconstruirMaquinas(){
  if(!MAQUINAS_GRUPOS_DB.length)return; // sem dados no banco: usa o padrao fixo
  var grupos=MAQUINAS_GRUPOS_DB.slice().sort(function(a,b){return a.ordem_exibicao-b.ordem_exibicao;});
  GRUPOS=grupos.map(function(g){
    var subs=MAQUINAS_SUB_DB.filter(function(s){return s.grupo===g.nome;})
      .sort(function(a,b){return a.ordem_exibicao-b.ordem_exibicao;})
      .map(function(s){return s.nome;});
    var obj={nome:g.nome,icon:g.icon||'??',subs:subs};
    if(g.display&&g.display!==g.nome)obj.display=g.display;
    return obj;
  });
  ORDEM_FLUXO={};
  DESPERDICIO={};
  SETUP_FIXO={};
  grupos.forEach(function(g){
    ORDEM_FLUXO[g.nome]=g.ordem_fluxo;
    DESPERDICIO[g.nome]=g.desperdicio_m;
    SETUP_FIXO[g.nome]=g.setup_min;
  });
  VELOCIDADES={};
  MAQUINAS_SUB_DB.forEach(function(s){
    if(s.velocidade!=null)VELOCIDADES[normChave(s.nome)]=s.velocidade;
  });
  // grupos sem sub-maquina usam a velocidade no proprio nome do grupo,
  // se cadastrada como sub de mesmo nome; senao o getVelocidade cai no fallback por grupo.
}

// De/para de nomes de representante: a descrição que vem do iQuattro às vezes
// vem truncada ou com o nome de guerra errado. O código (6 dígitos) é o que
// interessa como chave de vínculo do usuário; o texto aqui é só exibição.
function nomeVendedorExibicao(vendedorRaw){
  if(!vendedorRaw)return vendedorRaw;
  var m=String(vendedorRaw).match(/^(\d+)/);
  var cod=m?m[1]:null;
  if(cod&&VENDEDORES_DEPARA[cod])return VENDEDORES_DEPARA[cod];
  return String(vendedorRaw).replace(/^\d+\s*-\s*/,'').trim();
}

// ===================== MOTOR DE TEMPO / VELOCIDADE (portado do Visualizador) =====================
var VELOCIDADES={
  'FLEXO 1':1800,'FLEXO 2':1800,'FLEXO 3':1800,
  'ETIRAMA':2400,'NACBRAS':2400,'KROMIA':2400,
  'DIGITAL':1800,
  'CHINESA':3000,'TURO':3000,
  'TROQUELADORA 1':2000,'TROQUELADORA 2':2000,'PULMAO':2000,
  'BROTECH':2000,'VOREY':600,
  'REVISORAS':2400,'REVISORA 1':2400,'REVISORA 2':2400,
  'TERMICA':360
};
var DESPERDICIO={
  'FLEXO 350':90,'FLEXO 250':90,
  'CORTE BROTECH / VOREY':10,'DIGITAL':10,'TROQUELADORAS':10,'REVISORAS':10,
  'BATIDA':15,'TERMICA':5
};
var SETUP_FIXO={
  'FLEXO 350':90,'FLEXO 250':90,
  'CORTE BROTECH / VOREY':20,'DIGITAL':20,'TROQUELADORAS':20,'BATIDA':20,
  'REVISORAS':10,'TERMICA':10
};
function normChave(s){return(s||'').toString().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();}
function getSetupMin(r){return SETUP_FIXO[r.grupo]||0;}
function getDesperdicio(r){return DESPERDICIO[r.grupo]||0;}
function getVelocidade(r){
  var chave=r.sub?normChave(r.sub):normChave(r.grupo);
  if(VELOCIDADES[chave]!==undefined)return VELOCIDADES[chave];
  var g=normChave(r.grupo);
  if(g==='FLEXO 350')return 2400;
  if(g==='FLEXO 250')return 1800;
  if(g==='TROQUELADORAS')return 2000;
  if(g==='CORTE BROTECH / VOREY')return 2000;
  if(g==='REVISORAS')return 2400;
  if(g==='DIGITAL')return 1800;
  if(g==='TERMICA')return 360;
  if(g==='BATIDA')return 3000;
  return null;
}
function parseNum(v){
  if(v==null||v==='')return NaN;
  if(typeof v==='number')return v;
  var s=v.toString().trim();
  if(s.indexOf(',')>=0)return parseFloat(s.replace(/\./g,'').replace(',','.'));
  return parseFloat(s);
}
function metrosReais(r){var m=parseNum(r.ml);return isNaN(m)?0:m;}
// Estimativa (ficha) a usar p/ o M/L no modo manual: prefere a etapa do GRUPO onde o item
// esta exibido (alvo do override — ex.: impressao ja feita, item solto na BATIDA), em vez da
// 1a nao-finalizada do roteiro (opAtual), que ficaria presa na pre-impressao (estimativa 0).
// Cai na opAtual se o grupo exibido nao tem etapa no roteiro; nulo se nao ha estimativa.
function mlOpManual(r){
  var e=(r.estPorGrupo&&r.grupo&&r.estPorGrupo[r.grupo])?r.estPorGrupo[r.grupo]:null;
  if(e&&(e.qtdRodar!=null||e.qtdEst!=null))return e;
  var oa=r.opAtual;
  if(oa&&(oa.qtdRodar!=null||oa.qtdEst!=null))return oa;
  return null;
}
// M/L numerico EXIBIDO na linha do painel. MANTER EM SINCRONIA com o mlCell de linhaHtml:
// apontamento ativo -> acerto (setup) + producao a rodar; grupo manual (OFF) com ficha ->
// estimativa da ficha (etapa do grupo exibido); item sem ficha -> M/L da planilha (r.ml).
// Usado para somar o total do cabecalho do grupo/sub (que senao divergiria das linhas).
function mlExibido(r){
  var ent=r.apEntry||null;
  if(ent){
    var sd=Number(ent.setupDesp)||0;
    var pr=(ent.qtdRodar!=null)?Number(ent.qtdRodar):((ent.qtdEst!=null)?Number(ent.qtdEst):0);
    return sd+pr;
  }
  var oa=mlOpManual(r);
  if(oa){
    return (Number(oa.setupDesp)||0)+((oa.qtdRodar!=null)?Number(oa.qtdRodar):(Number(oa.qtdEst)||0));
  }
  return metrosReais(r);
}
function mlUnidadeExibida(r){
  var e=r.apEntry||mlOpManual(r);
  return (e&&e.unidadeEst==='un')?'un':'m';
}
function formatarTempo(h){
  if(h===null||isNaN(h)||h<=0)return null;
  var hh=Math.floor(h),mm=Math.round((h-hh)*60);
  if(mm===60)return(hh+1)+'h 00min';
  return hh+'h '+(mm<10?'0':'')+mm+'min';
}
function tempoHoras(r){
  var GRUPOS_TEMPO={
    'FLEXO 250':'ml','FLEXO 350':'ml','TROQUELADORAS':'ml','TERMICA':'ml',
    'BATIDA':'bat','CORTE BROTECH / VOREY':'ml','DIGITAL':'ml','REVISORAS':'ml'
  };
  var tipo=GRUPOS_TEMPO[r.grupo];
  if(!tipo)return null;
  var vel=getVelocidade(r);
  var setup=getSetupMin(r);
  if(!vel||vel<=0)return null;
  var setupH=(setup>0)?(setup/60):0;
  if(tipo==='bat'){
    var qtdB,unB;
    var un1=(r.um||'').toUpperCase().trim();
    var s2=parseNum(r.saldo2);
    if(un1==='ROLO'&&!isNaN(s2)&&s2>0){qtdB=s2;unB=(r.um2||'').toUpperCase().trim();}
    else{qtdB=parseNum(r.saldo);unB=un1;}
    if(!qtdB||isNaN(qtdB))return null;
    if(unB.indexOf('M/')>=0||unB==='MILHEIRO'||unB==='MIL'||unB==='MI')qtdB=qtdB*1000;
    var imagens=parseNum(r.imagens);
    if(!imagens||imagens<=0)imagens=1;
    return((qtdB/imagens)/vel)+setupH;
  }
  var ml=metrosReais(r);
  if(!ml||isNaN(ml))return null;
  ml=ml+getDesperdicio(r);
  return(ml/vel)+setupH;
}
// Horas restantes pela configuracao da OS (linha e total da fila). Sem ficha -> planilha (tempoHoras).
function tempoExibido(r){
  var ent=r.apEntry||null;
  if(ent){
    if(ent.setupEst==null&&ent.prodEst==null)return tempoHoras(r);
    var rodar=Number(ent.qtdRodar!=null?ent.qtdRodar:ent.qtdEst)||0;
    var frac=rodar>0?Math.max(0,rodar-(ent.produzido||0))/rodar:1;
    var setupFeito=['setup_ok','em_producao','parado','finalizada'].indexOf(ent.status)>=0;
    return ((setupFeito?0:(Number(ent.setupEst)||0))+(Number(ent.prodEst)||0)*frac)/60;
  }
  var e=mlOpManual(r);
  if(!e)return tempoHoras(r);
  var qtd=Number(e.qtdRodar!=null?e.qtdRodar:e.qtdEst)||0;
  if(!(r.estPorGrupo&&r.estPorGrupo[r.grupo])){
    // maquina fora do roteiro: metragem da OS na velocidade da maquina de destino
    var v0=getVelocidade(r);
    return (v0>0&&qtd>0&&e.unidadeEst!=='un')?(qtd/v0+getSetupMin(r)/60):tempoHoras(r);
  }
  var s=MAQUINAS_SUB_DB.filter(function(x){return x.grupo===r.grupo&&x.nome===r.sub;})[0];
  var vel=s?Number((e.unidadeEst==='un'&&s.por_pagina)?s.velocidade_pagina:s.velocidade):0;
  var prodMin=vel>0?(qtd/vel*60):(Number(e.prodEst)||0);
  return ((Number(e.setupEst)||0)+prodMin)/60;
}
function backlogDias(horas){return horas<=0?0:horas/8.8;}
function barraCargaHtml(horas,mlTotal,extraLabel){
  if(!horas||horas<=0)return'';
  var bl=backlogDias(horas);
  var cls=bl<=1?'carga-ok':bl<=2.5?'carga-meio':'carga-alta';
  var pct=Math.min(100,(bl/3)*100);
  var mlTxt=(mlTotal&&mlTotal>0)?(' &middot; '+Math.round(mlTotal).toLocaleString('pt-BR')+' m/l'):'';
  return '<div class="carga-wrap"><div class="carga-bar '+cls+'"><div class="carga-fill" style="width:'+pct+'%"></div></div>'+
    '<span class="carga-label">'+formatarTempo(horas)+' na fila &middot; ~'+bl.toFixed(1).replace('.',',')+' dia(s) útil(eis)'+mlTxt+(extraLabel||'')+'</span></div>';
}

// ===================== ESTADO =====================
var RAW={clientes:null,pedidos:null,pcp:null,faturamento:null};
var ITENS=[];
var APONT_ESTADO={}; // pedido|item -> {temOps, todasFinalizadas, grupoAtual, statusAtual}
var PEND={};         // pedido|item -> [ {id,tipo,obs,ordem_id} ]  (pendencias ABERTAS)
var OVERRIDES={};        // carregado do banco (tabela overrides)
var CATEGORIAS=[];       // carregado do banco (tabela categorias_obs)
var VENDEDORES_DEPARA={};// carregado do banco (tabela vendedores)
var PERFIL=null;         // {nome, papel, codigo_vendedor, maquinas_permitidas}
// ===================== HISTÓRICO / AUDITORIA (só gestor) =====================
function escHtml(v){
  return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function fmtQuando(iso){
  if(!iso)return '';
  var d=new Date(iso);
  if(isNaN(d.getTime()))return escHtml(iso);
  return d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'});
}
function fmtISOData(v){
  var m=String(v==null?'':v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m?(m[3]+'/'+m[2]+'/'+m[1]):escHtml(v);
}
function fmtValorHist(campo,v){
  if(v===null||v===undefined||v==='')return '<span class="campo-leitura sem-valor">(vazio)</span>';
  if(campo==='finalizado_em'||campo==='entrega_key')return fmtISOData(v);
  return escHtml(v);
}
var NOMES_CAMPO={grupo:'Máquina',sub:'Sub-máquina',ordem:'Posição na fila',obs:'Observação',imagens:'Imgs faca',finalizado_em:'Finalizado em',entrega_key:'Data da parcela','registro anterior':'(registro de formato antigo)'};
var NOMES_BASE={pedidos_abertos:'Pedidos em aberto',clientes:'Clientes',pcp:'PCP',faturamento:'Faturamento'};

// Aviso no painel: edicoes recentes que ficaram sem parcela. Devolve false se o
// banco ainda nao tem a atualizacao (arquivo 17).
async function atualizarAvisoOrfas(){
  var el=document.getElementById('aviso-orfas');
  if(!el)return true;
  if(!PERFIL||PERFIL.papel!=='gestor'){el.style.display='none';return true;}
  try{
    var r=await supabaseClient.rpc('listar_orfas_atencao');
    if(r.error){el.style.display='none';return false;}
    var n=(r.data||[]).length;
    if(!n){el.style.display='none';return true;}
    el.innerHTML='<b>Atenção:</b> '+n+' edição(ões) recente(s) ficaram sem parcela e precisam de conferência. <a href="#" onclick="mudarAba(\'historico\');return false;">Ver detalhes</a>';
    el.style.display='block';
    return true;
  }catch(e){el.style.display='none';return false;}
}

async function renderHistorico(){
  var el=document.getElementById('historico-conteudo');
  if(!el)return;
  el.innerHTML=loadingHtml('Carregando...');
  var ped=parseInt(document.getElementById('hist-pedido').value,10);
  var args={p_limite:300};
  if(!isNaN(ped))args.p_pedido=ped;
  var res;
  try{
    res=await Promise.all([
      supabaseClient.rpc('listar_orfas_atencao'),
      supabaseClient.rpc('listar_historico',args),
      supabaseClient.rpc('listar_uploads',{p_limite:15})
    ]);
  }catch(e){
    el.innerHTML='<div class="vazio">Não foi possível carregar o histórico: '+escHtml(e.message||e)+'</div>';
    return;
  }
  var erro=res[1].error||res[2].error;
  if(erro){
    el.innerHTML='<div class="vazio">O histórico ainda não está disponível no banco. Rode os arquivos 16 e 17 no SQL Editor do Supabase. Detalhe: '+escHtml(erro.message||erro)+'</div>';
    return;
  }
  var html='';

  // 1) edicoes sem parcela
  var orfas=res[0].error?[]:(res[0].data||[]);
  html+='<div class="hist-titulo">Edições que precisam de conferência</div>';
  if(!orfas.length){
    html+='<div class="hist-sub">Nenhuma. Todas as edições recentes estão ligadas a uma parcela.</div>';
  }else{
    html+='<div class="hist-sub">Estas edições perderam a ligação com a parcela e o sistema não teve certeza de qual é a certa (por exemplo, item com várias parcelas reagendadas). Confira no painel e refaça se preciso.</div>';
    html+='<div class="table-wrap"><table class="tab-hist"><thead><tr><th>Pedido-item</th><th>Data da edição</th><th>Máquina</th><th>Sub-máquina</th><th>Observação</th><th>Finalizado</th><th>Parcelas hoje</th><th>Situação</th></tr></thead><tbody>'+
      orfas.map(function(o){
        return '<tr><td>'+escHtml(o.pedido)+'-'+escHtml(o.item)+'</td><td>'+fmtISOData(o.entrega_key)+'</td>'+
          '<td>'+fmtValorHist('grupo',o.grupo)+'</td><td>'+fmtValorHist('sub',o.sub)+'</td><td>'+fmtValorHist('obs',o.obs)+'</td>'+
          '<td>'+fmtValorHist('finalizado_em',o.finalizado_em)+'</td><td>'+escHtml(o.parcelas_atuais||'')+'</td><td>'+escHtml(o.motivo||'')+'</td></tr>';
      }).join('')+'</tbody></table></div>';
  }

  // 2) historico de alteracoes
  var hist=res[1].data||[];
  html+='<div class="hist-titulo">Histórico de alterações'+(isNaN(ped)?' (as mais recentes)':' do pedido '+ped)+'</div>';
  if(!hist.length){
    html+='<div class="hist-sub">Nenhuma alteração registrada'+(isNaN(ped)?' ainda.':' para este pedido.')+'</div>';
  }else{
    html+='<div class="table-wrap"><table class="tab-hist"><thead><tr><th>Quando</th><th>Quem</th><th>Origem</th><th>Pedido-item</th><th>Campo</th><th>De</th><th>Para</th></tr></thead><tbody>'+
      hist.map(function(h){
        return '<tr><td>'+fmtQuando(h.quando)+'</td><td>'+escHtml(h.quem)+'</td><td>'+escHtml(h.origem)+'</td>'+
          '<td>'+escHtml(h.pedido)+'-'+escHtml(h.item)+'</td><td>'+escHtml(NOMES_CAMPO[h.campo]||h.campo)+'</td>'+
          '<td>'+fmtValorHist(h.campo,h.de)+'</td><td>'+fmtValorHist(h.campo,h.para)+'</td></tr>';
      }).join('')+'</tbody></table></div>';
  }

  // 3) uploads
  var ups=res[2].data||[];
  html+='<div class="hist-titulo">Uploads de planilhas</div>';
  if(!ups.length){
    html+='<div class="hist-sub">Nenhum upload registrado ainda.</div>';
  }else{
    html+='<div class="table-wrap"><table class="tab-hist"><thead><tr><th>Quando</th><th>Quem</th><th>Base</th><th>Linhas</th><th>Edições que acompanharam mudança de data</th></tr></thead><tbody>'+
      ups.map(function(u){
        return '<tr><td>'+fmtQuando(u.quando)+'</td><td>'+escHtml(u.quem)+'</td><td>'+escHtml(NOMES_BASE[u.base]||u.base)+'</td>'+
          '<td>'+escHtml(u.linhas==null?'':u.linhas)+'</td><td>'+escHtml(u.reatadas==null?'':u.reatadas)+'</td></tr>';
      }).join('')+'</tbody></table></div>';
  }
  el.innerHTML=html;
}

async function registrarUploadLog(base,linhas){
  try{await supabaseClient.rpc('registrar_upload',{p_base:base,p_linhas:linhas});}catch(e){}
}

// ===================== TEMA (claro/escuro) =====================
function atualizarBotaoTema(){
  var btn=document.getElementById('btn-tema');
  if(!btn)return;
  var escuro=document.documentElement.getAttribute('data-theme')==='dark';
  btn.textContent=escuro?'Tema claro':'Tema escuro';
}
function alternarTema(){
  var escuro=document.documentElement.getAttribute('data-theme')==='dark';
  if(escuro){
    document.documentElement.removeAttribute('data-theme');
    try{localStorage.setItem('tema','light');}catch(e){}
  }else{
    document.documentElement.setAttribute('data-theme','dark');
    try{localStorage.setItem('tema','dark');}catch(e){}
  }
  atualizarBotaoTema();
}
atualizarBotaoTema();

var abaAtual='painel';
var gruposRecolhidos={};
var dragState=null;
var porGrupoAtual={};

// ===================== GUARDA DE LOGIN + BOOTSTRAP =====================
// Roda ao abrir a pagina: exige sessao, carrega perfil e dados do banco.
document.addEventListener('DOMContentLoaded',function(){
  var pd=document.getElementById('print-data');
  if(pd)pd.textContent=new Date().toLocaleString('pt-BR');
  iniciar();
});

async function iniciar(){
  // 1) exigir sessao
  var s=await supabaseClient.auth.getSession();
  if(!s.data||!s.data.session){ window.location.href='index.html'; return; }

  // 2) carregar perfil (papel/escopo)
  var uid=s.data.session.user.id;
  var perfilResp=await supabaseClient.from('profiles').select('*').eq('id',uid).single();
  if(perfilResp.error||!perfilResp.data){
    alert('Seu usuario ainda nao tem perfil definido. Procure o gestor.');
    await supabaseClient.auth.signOut();
    window.location.href='index.html'; return;
  }
  PERFIL=perfilResp.data;
  // Ajuste 1: a coluna submaquinas_permitidas (47_) existe? Gate p/ degradar sem o SQL.
  window._subMaqReady=!!(PERFIL&&Object.prototype.hasOwnProperty.call(PERFIL,'submaquinas_permitidas'));
  document.getElementById('usuario-info').textContent=PERFIL.nome+' ('+rotuloPapel(PERFIL.papel)+')';

  // 3) adaptar interface ao papel
  await carregarPermissoes();
  aplicarPermissoesUI();

  // 4) carregar dados do banco e montar painel
  await recarregarDoBanco();

  // 5) ligar atualizacao automatica (Realtime): quando qualquer usuario
  // mudar algo no banco, todo mundo com a tela aberta atualiza sozinho.
  ativarRealtime();

  // 6) aviso de edicoes recentes sem parcela (so gestor)
  atualizarAvisoOrfas();
}

function rotuloPapel(p){
  return {gestor:'Gestor',editor:'Editor',visualizador:'Visualizador',
    visualizador_maquina:'Visualizador por maquina',representante:'Representante'}[p]||p;
}

async function sair(){
  desligarRealtime();
  await supabaseClient.auth.signOut();
  window.location.href='index.html';
}

// ===================== ATUALIZAÇÃO AUTOMÁTICA (REALTIME) =====================
// Escuta mudancas nas tabelas de dados e recarrega o painel sozinho, sem
// precisar de F5. Varias mudancas seguidas (ex: um upload inteiro) sao
// agrupadas numa unica atualizacao, para nao piscar a tela toda hora.
var REALTIME_CANAL=null;
var REALTIME_TIMER=null;
// Coalescedor single-flight p/ os reloads disparados pelo Realtime: sob muitos
// eventos simultaneos (varios operadores apontando), evita EMPILHAR reloads.
// Se um reload ja esta em andamento, marca "pendente" e, ao terminar, roda
// exatamente MAIS UM que captura tudo que chegou no meio. A consistencia final
// e preservada (o estado apos a rajada e sempre relido do banco); so elimina os
// reloads redundantes. NAO governa os reloads do usuario (startup/manual/upload),
// que continuam chamando recarregarDoBanco direto.
function makeCoalesced(run){
  var busy=false, pend=false;
  return async function(){
    if(busy){ pend=true; return; }
    busy=true;
    try{ do{ pend=false; await run(); }while(pend); }
    finally{ busy=false; }
  };
}
var reloadLeveCoalesced = makeCoalesced(async function(){
  await recarregarDoBanco(true,true);
  mostrarIndicadorSincronizado();
});
function agendarAtualizacaoAutomatica(){
  if(REALTIME_TIMER)clearTimeout(REALTIME_TIMER);
  REALTIME_TIMER=setTimeout(function(){ reloadLeveCoalesced(); },700);
}
function mostrarIndicadorSincronizado(){
  var el=document.getElementById('sync-indicador');
  if(!el)return;
  el.style.opacity='1';
  clearTimeout(el._t);
  el._t=setTimeout(function(){el.style.opacity='0';},2000);
}
function ativarRealtime(){
  if(REALTIME_CANAL)return; // ja ativo
  var TABELAS=['pedidos_abertos','pcp','faturamento','overrides','categorias_obs','vendedores','maquinas_grupos','maquinas_sub','clientes'];
  var canal=supabaseClient.channel('painel-mudancas');
  TABELAS.forEach(function(t){
    canal=canal.on('postgres_changes',{event:'*',schema:'public',table:t},function(){
      agendarAtualizacaoAutomatica();
    });
  });
  canal.subscribe();
  REALTIME_CANAL=canal;
}
function desligarRealtime(){
  if(REALTIME_TIMER)clearTimeout(REALTIME_TIMER);
  if(REALTIME_CANAL){
    supabaseClient.removeChannel(REALTIME_CANAL);
    REALTIME_CANAL=null;
  }
}

// Mostra/esconde recursos conforme o papel do usuario.
// ===================== PERMISSÕES POR PAPEL (flags; gestor edita na aba Permissões) =====================
var _PERMS={}; // papel -> {chave:bool}
var PERM_GESTOR_TABS=['categorias','vendedores','maquinas','materias','custo','impostos','clientes','margem','usuarios','historico','listas','permissoes'];
function permDefault(papel,chave){
  if(chave==='ver_demandas') return (papel==='editor'||papel==='visualizador'); // demandas de MP: gestor(sempre)/editor/visualizador; NÃO operador/representante
  if(chave.indexOf('ver_')===0){ var aba=chave.slice(4); return PERM_GESTOR_TABS.indexOf(aba)<0; } // só gestor nas abas de cadastro; demais visíveis
  if(chave==='acao_editar')return papel==='editor';
  if(chave==='acao_upload')return false;
  if(chave==='acao_apontar')return true;
  return true;
}
function permDe(papel,chave){ var p=_PERMS[papel]; if(p&&Object.prototype.hasOwnProperty.call(p,chave))return !!p[chave]; return permDefault(papel,chave); }
function perm(chave){ var papel=(PERFIL&&PERFIL.papel)||''; if(papel==='gestor')return true; return permDe(papel,chave); }
async function carregarPermissoes(){
  _PERMS={};
  try{ var r=await supabaseClient.from('papel_permissoes').select('papel,chave,permitido');
    if(!r.error){ (r.data||[]).forEach(function(x){ (_PERMS[x.papel]=_PERMS[x.papel]||{})[x.chave]=!!x.permitido; }); } }
  catch(e){}
}
var PERM_PAPEIS=[['editor','Editor'],['visualizador','Visualizador'],['visualizador_maquina','Operador'],['representante','Representante']];
var PERM_ABAS=[['ver_painel','Painel de produção'],['ver_entregas','Entregas por data'],['ver_pendencias','Pendências'],['ver_kpis','KPIs'],['ver_fichas','Fichas técnicas'],['ver_materias','Matérias-primas'],['ver_custo','Custo'],['ver_impostos','Impostos'],['ver_clientes','Clientes'],['ver_margem','Margem'],['ver_demandas','Demandas de MP'],['ver_maquinas','Máquinas'],['ver_vendedores','Vendedores'],['ver_usuarios','Usuários'],['ver_historico','Histórico'],['ver_listas','Listas']];
var PERM_ACOES=[['acao_editar','Editar programação / finalizar'],['acao_upload','Subir planilhas (upload)'],['acao_apontar','Apontar produção']];
async function permSet(papel,chave,val){
  try{ var r=await supabaseClient.from('papel_permissoes').upsert({papel:papel,chave:chave,permitido:!!val},{onConflict:'papel,chave'}); if(r.error)throw r.error;
    (_PERMS[papel]=_PERMS[papel]||{})[chave]=!!val; }
  catch(e){ alert('Não foi possível salvar a permissão.\n'+(e.message||e)); renderPermissoes(); }
}
function renderPermissoes(){
  var el=document.getElementById('permissoes-conteudo'); if(!el)return;
  function linha(def){
    var chave=def[0];
    var tds=PERM_PAPEIS.map(function(pp){ return '<td class="perm-c"><input type="checkbox"'+(permDe(pp[0],chave)?' checked':'')+' onchange="permSet(\''+pp[0]+'\',\''+chave+'\',this.checked)"></td>'; }).join('');
    return '<tr><td class="perm-l">'+apEsc(def[1])+'</td>'+tds+'</tr>';
  }
  var cols=PERM_PAPEIS.length+1;
  var head='<thead><tr><th class="perm-l"></th>'+PERM_PAPEIS.map(function(pp){return '<th class="perm-c">'+apEsc(pp[1])+'</th>';}).join('')+'</tr></thead>';
  var body='<tr class="perm-sec"><td colspan="'+cols+'">Abas que o papel vê</td></tr>'+PERM_ABAS.map(linha).join('')+
    '<tr class="perm-sec"><td colspan="'+cols+'">Ações</td></tr>'+PERM_ACOES.map(linha).join('');
  el.innerHTML='<div class="perm-nota"><b>O gestor sempre tem acesso total</b> (por isso não aparece na tabela). As mudanças valem para cada papel no próximo carregamento do usuário. Os flags controlam o que a <b>interface</b> mostra/habilita — a proteção dos dados continua nas regras do banco (RLS); ampliar o que um papel <b>grava</b> além do permitido hoje exige também ajuste de RLS.</div>'+
    '<div class="table-wrap"><table class="perm-tbl">'+head+'<tbody>'+body+'</tbody></table></div>';
}
function aplicarPermissoesUI(){
  var ehGestor = PERFIL.papel==='gestor';
  var painelUpload=document.querySelector('.upload-panel');
  if(painelUpload) painelUpload.style.display = perm('acao_upload') ? '' : 'none';
  // Abas legadas do topo (ocultas no layout atual) — mantém gating por gestor
  ['tab-categorias','tab-usuarios','tab-historico','tab-vendedores','tab-maquinas'].forEach(function(id){ var t=document.getElementById(id); if(t)t.style.display=ehGestor?'':'none'; });
  window._podeEditar = perm('acao_editar');
  window._ehOperador = (PERFIL.papel==='visualizador_maquina');
  // Aba Fichas: ferramentas de edição (Modelo/Importar/Novo) só para quem edita.
  try{ var _fet=document.getElementById('fichas-edit-tools'); if(_fet)_fet.style.display=window._podeEditar?'flex':'none'; }catch(e){}
  // Sidebar: cada item aparece conforme o flag ver_<aba> do papel (gestor vê tudo).
  try{
    document.querySelectorAll('#side-nav .sb-i[data-aba]').forEach(function(el){
      var ab=el.getAttribute('data-aba');
      el.style.display = perm('ver_'+ab) ? '' : 'none';
    });
  }catch(e){}
}

// ===================== CARGA DE DADOS DO BANCO =====================
// Le uma tabela inteira em paginas de 1.000 linhas (ordenadas pela chave, para
// que as paginas nao se repitam nem pulem linhas).
async function lerTabelaCompleta(tabela,colunas,ordenarPor){
  var TAM=1000,inicio=0,todos=[];
  while(true){
    var q=supabaseClient.from(tabela).select(colunas||'*');
    (ordenarPor||[]).forEach(function(c){q=q.order(c);});
    var r=await q.range(inicio,inicio+TAM-1);
    if(r.error)return r;
    var lote=r.data||[];
    todos=todos.concat(lote);
    if(lote.length<TAM)break;
    inicio+=TAM;
  }
  return {data:todos,error:null};
}
var MATERIAS_PRIMAS=[];
var MP_NOME_POR_PA={}; // codigo_pa -> nome da materia-prima (p/ ordenacao do painel)
async function recarregarDoBanco(silencioso, light){
  var msg=document.getElementById('upload-msg');
  if(msg&&!silencioso) msg.textContent='Carregando dados do banco...';
  try{
    // RECARGA LEVE (light=true): quando os dados base ja estao em memoria, pula as 4
    // tabelas GRANDES (clientes/pedidos_abertos/pcp/faturamento) — que so mudam no
    // UPLOAD — e relê rapidamente o resto (overrides/categorias/vendedores/maquinas)
    // + a camada de apontamento. Isso acelera a resposta de cada acao.
    var leve = !!(light && RAW.pedidos);
    // dispara as 4 grandes em paralelo (so quando NAO e leve)
    var pBig = leve ? null : Promise.all([
      lerTabelaCompleta('clientes','codigo,razao_social,nome_reduzido,cnpj,cnpj_digitos,vendedor,codigo_vendedor',['codigo']),
      lerTabelaCompleta('pedidos_abertos','*',['pedido','item','entrega_key']),
      lerTabelaCompleta('pcp','*',['numero_ordem']),
      lerTabelaCompleta('faturamento','*',['pedido','item','nf_key'])
    ]);
    // PREFETCH (perf): dispara em PARALELO as leituras independentes pesadas
    // (produtos + ordens + ordem_operacoes). Mesmas queries e resultados de antes
    // — consumidas abaixo nos MESMOS pontos; só deixa os round-trips em voo ao
    // mesmo tempo (reduz a cadeia sequencial de ~250ms x N para ~1 ida). O
    // .then(r=>r) força o builder lazy do supabase-js a disparar imediatamente.
    var _pProdutos = supabaseClient.from('produtos').select('codigo_pa,materia_prima_id,substrato').then(function(r){return r;});
    var _pOrdens = lerTabelaCompleta('ordens','id,pedido,item',['pedido','item']);
    var _pOps = lerTabelaCompleta('ordem_operacoes','*',['ordem_id','etapa_idx']);
    // Lote: carreiras do lote (lote_itens) + passo (producao_lotes) p/ a TEIA do painel
    // (M/L do lote = a teia, não a soma nem a estimativa individual). Degrada se ausente.
    var _pLoteItens = supabaseClient.from('lote_itens').select('lote_id,operacao_id,carreiras_item,qtd_est').then(function(r){return r;});
    var _pLotes = supabaseClient.from('producao_lotes').select('*').then(function(r){return r;});
    // tabelas pequenas/que mudam nas acoes: sempre relidas
    var base=await Promise.all([
      lerTabelaCompleta('overrides','*',['pedido','item','entrega_key']),
      supabaseClient.from('categorias_obs').select('*').order('ordem'),
      supabaseClient.from('vendedores').select('*'),
      supabaseClient.from('maquinas_grupos').select('*'),
      supabaseClient.from('maquinas_sub').select('*')
    ]);
    for(var i=0;i<base.length;i++){ if(base[i].error) throw base[i].error; }

    // overrides -> mapa por pedido|item
    OVERRIDES={};
    base[0].data.forEach(function(o){
      OVERRIDES[o.pedido+'|'+o.item+'|'+(o.entrega_key||'SEM-DATA')]={grupo:o.grupo,sub:o.sub,ordem:o.ordem,obs:o.obs,imagens:o.imagens,finalizado_em:o.finalizado_em,prioridade:o.prioridade};
    });
    CATEGORIAS=base[1].data.map(function(c){return c.nome;});
    VENDEDORES_DEPARA={};
    base[2].data.forEach(function(v){VENDEDORES_DEPARA[v.codigo]=v.nome_exibicao;});
    MAQUINAS_GRUPOS_DB=base[3].data||[];
    MAQUINAS_SUB_DB=base[4].data||[];
    // _dispReady = o 42_ (horas disponíveis/dia por sub) foi aplicado -> libera cadastro + OEE
    window._dispReady = (MAQUINAS_SUB_DB.length>0) && ('horas_disp_dia' in MAQUINAS_SUB_DB[0]);
    // _roloReady = o 45_ (apontamento em rolo) foi aplicado -> libera campo na ficha + toggle no grupo
    window._roloReady = (MAQUINAS_GRUPOS_DB.length>0) && ('aponta_rolo' in MAQUINAS_GRUPOS_DB[0]);
    // _loteReady = o 48_ (consolidacao de producao) foi aplicado -> habilita "Rodar junto"
    window._loteReady = (MAQUINAS_GRUPOS_DB.length>0) && ('operador_monta_lote' in MAQUINAS_GRUPOS_DB[0]);
    // _loteMesmoReady = o 50_ (modo "mesmo produto") foi aplicado -> libera a montagem por produto.
    // Probe 1x/sessao: select da coluna 'modo' (erra se ausente, sem depender de haver lotes).
    if(window._loteMesmoReady===undefined){ try{ var _lm=await supabaseClient.from('producao_lotes').select('modo').limit(1); window._loteMesmoReady=!(_lm&&_lm.error); }catch(e){ window._loteMesmoReady=false; } }
    reconstruirMaquinas();

    // Materias-primas (degrada se o 20_ ainda nao foi aplicado).
    // _mpReady=true so quando a tabela existe (= coluna produtos.materia_prima_id tambem,
    // pois vem na mesma migration); gate p/ nao quebrar o salvar-ficha antes do 20_.
    try{ var rmp=await supabaseClient.from('materias_primas').select('*').order('nome');
      if(rmp&&!rmp.error){ MATERIAS_PRIMAS=rmp.data||[]; window._mpReady=true;
        // _mpTipoReady = o 31_ (custo) foi aplicado -> libera os campos de custo na ficha/MP
        if(MATERIAS_PRIMAS.length){ window._mpTipoReady=('tipo' in MATERIAS_PRIMAS[0]); }
        else { try{ var _pt=await supabaseClient.from('materias_primas').select('tipo').limit(1); window._mpTipoReady=!_pt.error; }catch(_e){ window._mpTipoReady=false; } }
      }
      else { MATERIAS_PRIMAS=[]; window._mpReady=false; window._mpTipoReady=false; } }catch(e){ MATERIAS_PRIMAS=[]; window._mpReady=false; window._mpTipoReady=false; }
    if(window._mpTipoReady){ try{ await carregarCustoHoraSub(); }catch(_e2){} }  // R$/h por sub (p/ a aba Maquinas e o custo)
    // Mapa leve produto -> nome da materia-prima (p/ ordenar a fila do painel por MP).
    // Degrada em silencio: se nao der, a ordenacao por MP so fica vazia.
    try{ var mpById={}; (MATERIAS_PRIMAS||[]).forEach(function(m){mpById[String(m.id)]=m.nome;});
      var rpp=await _pProdutos;
      MP_NOME_POR_PA={};
      if(rpp&&!rpp.error){ (rpp.data||[]).forEach(function(p){
        MP_NOME_POR_PA[p.codigo_pa]=(p.materia_prima_id!=null&&mpById[String(p.materia_prima_id)])||p.substrato||''; }); }
    }catch(e){ MP_NOME_POR_PA={}; }

    if(pBig){
      var big=await pBig;
      for(var b=0;b<big.length;b++){ if(big[b].error) throw big[b].error; }
      RAW.clientes=big[0].data;
      RAW.pedidos=big[1].data;
      RAW.pcp=big[2].data;
      RAW.faturamento=big[3].data;
    }

    // Estado do APONTAMENTO por pedido|item: a etapa atual dirige a fila do item.
    // (try/catch: se a camada de apontamento ainda nao existir, nao quebra o load.)
    APONT_ESTADO={};
    window.LOTE_TEIA={}; window.LOTE_OF_OP={}; window.LOTE_LIDER_OP={}; window.LOTE_CARR={}; window.OP_CARR={}; window.LOTE_FRAC={}; window.LOTE_INFO={}; window.LOTE_ESCALA={};
    try{
      var aOrd=await _pOrdens;
      var aOps=await _pOps;
      // Mapas do lote (§36): TEIA (L = metros da passada = maior necessidade entre as carreiras do lote,
      // p/ o M/L do painel/modal), op→lote, lote→op líder, CARREIRAS do lote por op e CARREIRAS de ficha
      // por op (do ordem_operacoes, p/ reapropriar o estimado do KPI às carreiras do lote). De lote_itens
      // + producao_lotes + ordem_operacoes.
      (aOps.data||[]).forEach(function(o){ if(o.id!=null)OP_CARR[o.id]=Number(o.carreiras)||0; });
      try{
        var _li=await _pLoteItens, _pl=await _pLotes;
        if(_li&&!_li.error&&_pl&&!_pl.error){
          var _passoLote={}, _modoLote={}, _carrLote={};
          (_pl.data||[]).forEach(function(p){_passoLote[p.id]=(Number(p.passo_mm)||0)/1000;
            _modoLote[p.id]=(p.modo==='mesmo_produto')?'mesmo_produto':'apropriacao'; _carrLote[p.id]=Number(p.carreiras)||0;
            LOTE_INFO[p.id]={passo:Number(p.passo_mm)||0,largMm:Number(p.largura_mm)||0,loteCarr:Number(p.carreiras)||0,subMpId:p.substrato_mp_id,modo:_modoLote[p.id]};});
          var _carrSoma={}, _qtdSoma={};  // Σ carreiras (fração por carreiras) e Σ qtd (fração por quantidade — mesmo produto)
          (_li.data||[]).forEach(function(it){ _carrSoma[it.lote_id]=(_carrSoma[it.lote_id]||0)+(Number(it.carreiras_item)||0);
            _qtdSoma[it.lote_id]=(_qtdSoma[it.lote_id]||0)+(Number(it.qtd_est)||0); });
          // MESMO PRODUTO: todos compartilham as carreiras da ficha; teia = Σqtd×passo/carreiras; rateio por quantidade.
          Object.keys(_modoLote).forEach(function(lid){ if(_modoLote[lid]==='mesmo_produto'){
            var pm=_passoLote[lid]||0, c=_carrLote[lid]||0, S=_qtdSoma[lid]||0;
            if(pm>0&&c>0&&S>0)LOTE_TEIA[lid]=S*pm/c;
          }});
          (_li.data||[]).forEach(function(it){
            var pm=_passoLote[it.lote_id]||0, c=Number(it.carreiras_item)||1, out=Number(it.qtd_est)||0, mesmoP=(_modoLote[it.lote_id]==='mesmo_produto');
            if(!mesmoP && pm>0&&c>0){ var need=out*pm/c; if(LOTE_TEIA[it.lote_id]==null)LOTE_TEIA[it.lote_id]=0; if(need>LOTE_TEIA[it.lote_id])LOTE_TEIA[it.lote_id]=need; }
            if(it.operacao_id!=null){ LOTE_OF_OP[it.operacao_id]=it.lote_id; LOTE_CARR[it.operacao_id]=Number(it.carreiras_item)||0;
              if(mesmoP){ var Sq=_qtdSoma[it.lote_id]||0;
                LOTE_FRAC[it.operacao_id]=Sq>0?(out/Sq):0;                 // fração por QUANTIDADE
                LOTE_ESCALA[it.operacao_id]=out>0?(Sq/out):1;              // escala do estimado -> teia combinada (KPI)
              } else { var soma=_carrSoma[it.lote_id]||0; LOTE_FRAC[it.operacao_id]=soma>0?((Number(it.carreiras_item)||0)/soma):0; }
            }
          });
          (aOps.data||[]).forEach(function(o){ if(o.lote_id&&o.lote_lider)LOTE_LIDER_OP[o.lote_id]=o.id; });
        }
      }catch(e){ window.LOTE_TEIA={}; window.LOTE_OF_OP={}; window.LOTE_LIDER_OP={}; window.LOTE_CARR={}; window.LOTE_FRAC={}; window.LOTE_INFO={}; window.LOTE_ESCALA={}; }
      if(!aOrd.error&&!aOps.error){
        var opsPorOrdem={};
        (aOps.data||[]).forEach(function(o){(opsPorOrdem[o.ordem_id]=opsPorOrdem[o.ordem_id]||[]).push(o);});
        // eventos de TODAS as operacoes em andamento (p/ timers e contagem de lancamentos)
        var runIds=(aOps.data||[]).filter(function(o){return ['em_setup','em_producao','parado'].indexOf(o.status)>=0;}).map(function(o){return o.id;});
        var evByOp={};
        if(runIds.length){
          var evr=await supabaseClient.from('apontamentos').select('operacao_id,tipo,ts,motivo,qtd').in('operacao_id',runIds).order('ts');
          (evr.data||[]).forEach(function(e){(evByOp[e.operacao_id]=evByOp[e.operacao_id]||[]).push(e);});
        }
        // monta uma "entrada de fila" a partir de uma operacao (com timer do proprio evento)
        function mkEntry(op,parcial){
          var ev=evByOp[op.id]||[], since=0,sub=0,motivo=null;
          if(op.status==='em_setup') since=apUltTs(ev,'setup_inicio')||0;
          else if(op.status==='em_producao'){ since=apUltTs(ev,'prod_inicio')||0; sub=apParadasRodada(ev); }
          else if(op.status==='parado'){ var up=ev.filter(function(e){return e.tipo==='parada_inicio';}).slice(-1)[0]; since=up?apTs(up):0; motivo=up?up.motivo:null; }
          var produzido=ev.filter(function(e){return e.tipo==='lancamento';}).reduce(function(s,e){return s+(Number(e.qtd)||0);},0);
          return {opId:op.id,grupo:op.grupo,maquina:op.maquina||null,status:op.status,carreiras:op.carreiras,
            qtdEst:op.qtd_est,qtdRodar:op.qtd_rodar_est,unidadeEst:op.unidade_est,setupEst:op.setup_est_min,setupDesp:op.desp_setup_est,prodEst:op.prod_est_min,produzido:produzido,
            loteId:op.lote_id||null,loteLider:!!op.lote_lider,
            timerSince:since,timerSub:sub,paradaMotivo:motivo,parcial:!!parcial};
        }
        function nLancOp(id){ return (evByOp[id]||[]).filter(function(e){return e.tipo==='lancamento';}).length; }
        (aOrd.data||[]).forEach(function(od){
          var ops=(opsPorOrdem[od.id]||[]).slice().sort(function(a,b){return a.etapa_idx-b.etapa_idx;});
          if(!ops.length)return;
          // Etapa ATUAL = 1a nao-finalizada APOS a etapa finalizada mais avancada.
          // Assim, finalizar uma etapa (ex. CORTE) encaminha p/ a SEGUINTE (REVISORA)
          // mesmo que uma etapa anterior nao tenha sido formalmente finalizada (fluxo
          // por cadeia no hibrido). Evita "voltar" p/ uma etapa de tras ja ultrapassada.
          var lastFin=-1; for(var kf=0;kf<ops.length;kf++){ if(ops[kf].status==='finalizada')lastFin=kf; }
          var startIdx=-1; for(var k=(lastFin+1);k<ops.length;k++){ if(ops[k].status!=='finalizada'){startIdx=k;break;} }
          // Hibrido: a etapa atual so dirige a fila (apontamento) se o grupo dela
          // estiver ON. Se estiver OFF -> modo manual (gestor programa a maquina).
          var curOn=(startIdx>=0)&&grupoApontamentoOn(ops[startIdx].grupo);
          // CADEIA: a 1a nao-finalizada entra; cada seguinte entra (parcial) enquanto a anterior
          // ja lancou metragem — mas so enquanto o grupo for ON (para na 1a etapa OFF).
          var filas=[];
          if(startIdx>=0&&curOn){
            for(var j=startIdx;j<ops.length&&ops[j].status!=='finalizada'&&grupoApontamentoOn(ops[j].grupo);j++){
              filas.push(mkEntry(ops[j], j>startIdx));
              if(nLancOp(ops[j].id)===0)break;
            }
          }
          // Estimativa por GRUPO (p/ o M/L no modo manual ler a etapa do grupo onde o item
          // foi solto por override, nao a 1a nao-finalizada do roteiro). Prefere a op nao-
          // finalizada do grupo (ops ja ordenado por etapa_idx).
          var estPorGrupo={};
          ops.forEach(function(o){
            var ex=estPorGrupo[o.grupo], isFin=(o.status==='finalizada');
            if(!ex || (ex.fin && !isFin)) estPorGrupo[o.grupo]={qtdRodar:o.qtd_rodar_est,qtdEst:o.qtd_est,setupDesp:o.desp_setup_est,unidadeEst:o.unidade_est,setupEst:o.setup_est_min,prodEst:o.prod_est_min,fin:isFin,loteId:o.lote_id||null};
          });
          APONT_ESTADO[od.pedido+'|'+od.item]={temOps:true,todasFinalizadas:startIdx<0,filas:filas,estPorGrupo:estPorGrupo,
            manual:(startIdx>=0&&!curOn),grupoManual:(startIdx>=0?ops[startIdx].grupo:null),
            gruposFinalizados:ops.filter(function(o){return o.status==='finalizada';}).map(function(o){return o.grupo;}),
            opAtual:(startIdx>=0?{opId:ops[startIdx].id,carreiras:ops[startIdx].carreiras,unidadeEst:ops[startIdx].unidade_est,status:ops[startIdx].status,grupo:ops[startIdx].grupo,qtdRodar:ops[startIdx].qtd_rodar_est,qtdEst:ops[startIdx].qtd_est,setupDesp:ops[startIdx].desp_setup_est,setupEst:ops[startIdx].setup_est_min,prodEst:ops[startIdx].prod_est_min,loteId:ops[startIdx].lote_id||null,loteLider:!!ops[startIdx].lote_lider}:null)};
        });
      }
    }catch(e){ APONT_ESTADO={}; }

    // Pendencias/impedimentos abertos por OS (tabela 15_; degrada se nao aplicada)
    PEND={};
    try{
      var idToPik={}; if(typeof aOrd!=='undefined'&&aOrd&&aOrd.data){ aOrd.data.forEach(function(o){ idToPik[o.id]=o.pedido+'|'+o.item; }); }
      var pr=await supabaseClient.from('ordem_pendencias').select('*').eq('status','aberta');
      if(!pr.error){ (pr.data||[]).forEach(function(p){ var pik=idToPik[p.ordem_id]; if(pik){ (PEND[pik]=PEND[pik]||[]).push(p); } }); }
    }catch(e){ PEND={}; }
    // Tipos de pendencia editaveis (tabela 17_; mantem o default se ausente)
    try{ var pt=await supabaseClient.from('pendencia_tipos').select('nome').eq('ativo',true).order('ordem'); if(!pt.error&&pt.data&&pt.data.length)PEND_TIPOS=pt.data.map(function(x){return x.nome;}); }catch(e){}
    try{ await notificarPendencias(); }catch(e){}

    if(msg&&!silencioso) msg.textContent='Dados carregados do banco.';
    processarTudo();
    iniciarRealtime();
  }catch(e){
    if(msg&&!silencioso) msg.textContent='Erro ao carregar do banco: '+(e.message||e);
    console.error(e);
  }
}
// ----- Painel ao vivo (Supabase Realtime) -----
// Gestor/editor/visualizador acompanham os apontamentos em tempo real: qualquer
// INSERT/UPDATE/DELETE em apontamentos ou ordem_operacoes recarrega o painel
// (com debounce). O operador recarrega sozinho ao apontar, entao fica de fora.
// Requer Realtime habilitado nas tabelas (parte G do 13_).
var _rtTimer=null;
function rtAgendarReload(){
  if(_rtTimer)clearTimeout(_rtTimer);
  _rtTimer=setTimeout(function(){ _rtTimer=null;
    var abertos=['modal-apontamento','modal-ficha','modal-kpi-os'].some(function(id){var e=document.getElementById(id);return e&&e.style.display&&e.style.display!=='none';});
    if(abertos)return; // nao puxa o tapete enquanto edita um modal; o proximo evento recarrega
    if(typeof reloadLeveCoalesced==='function')reloadLeveCoalesced();
    else if(typeof recarregarDoBanco==='function')recarregarDoBanco(true,true);
  }, 1500);
}
function iniciarRealtime(){
  if(window._rtStarted)return;
  if(window._ehOperador)return;
  if(!supabaseClient||typeof supabaseClient.channel!=='function')return;
  try{
    window._rtChannel=supabaseClient.channel('painel-ao-vivo')
      .on('postgres_changes',{event:'*',schema:'public',table:'apontamentos'},rtAgendarReload)
      .on('postgres_changes',{event:'*',schema:'public',table:'ordem_operacoes'},rtAgendarReload)
      .subscribe();
    window._rtStarted=true;
  }catch(e){ /* realtime indisponivel: segue sem ao vivo */ }
}

// ===================== UPLOAD DE PLANILHAS (para o banco) =====================
// So habilita os inputs para gestor. Cada arquivo lido fica em memoria;
// "Processar e salvar no banco" envia via funcoes atomicas.
function lerArquivo(inputId, okId, chave){
  var input=document.getElementById(inputId);
  if(!input)return;
  input.addEventListener('change', function(e){
    var file=e.target.files[0];
    if(!file)return;
    var reader=new FileReader();
    reader.onload=function(ev){
      try{
        var wb=XLSX.read(ev.target.result,{type:'array',cellDates:true});
        var ws=wb.Sheets[wb.SheetNames[0]];
        var json=XLSX.utils.sheet_to_json(ws,{defval:null});
        window['_upload_'+chave]=json;   // guarda o cru para enviar
        document.getElementById(okId).textContent='\u2713 '+json.length+' linhas lidas ('+file.name+')';
        checarHabilitarBotao();
      }catch(err){
        document.getElementById(okId).textContent='Erro ao ler o arquivo: '+err.message;
      }
    };
    reader.readAsArrayBuffer(file);
  });
}
lerArquivo('f-clientes','ok-clientes','clientes');
lerArquivo('f-pedidos','ok-pedidos','pedidos');
lerArquivo('f-pcp','ok-pcp','pcp');
lerArquivo('f-faturamento','ok-faturamento','faturamento');

function checarHabilitarBotao(){
  // habilita se ao menos uma planilha foi lida (permite atualizar so uma base)
  var algum = window._upload_clientes||window._upload_pedidos||window._upload_pcp||window._upload_faturamento;
  var btn=document.getElementById('btn-processar');
  if(btn) btn.disabled=!algum;
  var msg=document.getElementById('upload-msg');
  if(msg) msg.textContent=algum?'Pronto para enviar ao banco.':'Selecione ao menos uma planilha para atualizar.';
}

// Envia ao banco as planilhas que foram lidas, via funcoes atomicas do Supabase.
async function enviarParaBanco(){
  if(!PERFIL||PERFIL.papel!=='gestor'){ alert('Apenas o gestor pode subir planilhas.'); return; }
  var btn=document.getElementById('btn-processar');
  var msg=document.getElementById('upload-msg');
  btn.disabled=true;
  var subiuPedidos=!!window._upload_pedidos;
  try{
    if(window._upload_clientes){
      msg.textContent='Enviando clientes...';
      var linhasCli=mapearClientes(window._upload_clientes);
      var r=await supabaseClient.rpc('upload_clientes',{linhas:linhasCli});
      if(r.error) throw r.error;
      await registrarUploadLog('clientes',linhasCli.length);
    }
    if(window._upload_pedidos){
      // O banco guarda como as parcelas estavam ANTES, troca pelas novas e faz as
      // edicoes acompanharem as parcelas reagendadas, tudo na mesma operacao.
      msg.textContent='Enviando pedidos...';
      var _linhasPed=mapearPedidos(window._upload_pedidos);
      var r2=await supabaseClient.rpc('upload_pedidos_abertos',{linhas:_linhasPed});
      if(r2.error) throw r2.error;
      // Preço/comissão/emissão por pedido+item (RPC aditiva do 37_; degrada se ausente).
      try{
        var _extraMap={};
        _linhasPed.forEach(function(l){ if(l.preco_un!=null||l.comissao_pct!=null||l.emissao!=null||l.uf!=null){ _extraMap[l.pedido+'|'+l.item]={pedido:l.pedido,item:l.item,preco_un:l.preco_un,comissao_pct:l.comissao_pct,emissao:l.emissao,uf:l.uf}; } });
        var _extra=Object.keys(_extraMap).map(function(k){return _extraMap[k];});
        if(_extra.length){ var rex=await supabaseClient.rpc('atualizar_pedidos_extra',{linhas:_extra}); if(rex&&rex.error)console.warn('atualizar_pedidos_extra:',rex.error.message); }
      }catch(e){ console.warn('atualizar_pedidos_extra falhou (aplicar 37_?):',e); }
      // Alimenta a camada de apontamento (tabela 'ordens') a partir dos pedidos.
      // IMPORTANTE: rpc() NAO lanca em erro do Postgres — devolve {error}. Precisamos
      // checar e AVISAR, senao a sincronizacao falha em silencio e as OS nao aparecem.
      try{
        var rsinc=await supabaseClient.rpc('sincronizar_ordens');
        if(rsinc&&rsinc.error) throw rsinc.error;
        // Materializa as operacoes das OS novas cujo produto JA tem ficha cadastrada
        // (senao o item fica preso em "Em carteira" ate alguem reabrir e salvar a ficha).
        msg.textContent='Materializando fichas das novas OS...';
        try{ var _mp=await materializarPendentes(); if(_mp&&_mp.mpErros&&_mp.mpErros.length){ console.warn('set_ordem_mp (upload) falhou em', _mp.mpErros); if(typeof toastInfo==='function')toastInfo(_mp.mpErros.length+' OS: custo de matéria-prima não gravado no upload — reabra a OS e salve novamente.'); } }catch(e){ console.warn('materializarPendentes falhou:', e); }
      }catch(e){
        console.warn('sincronizar_ordens falhou:', e);
        alert('Pedidos enviados, mas a SINCRONIZAÇÃO da camada de apontamento (tabela ordens) falhou:\n\n'+(e.message||e)+'\n\nSem isso, as OS não aparecem no apontamento. Verifique: (1) você está logado como GESTOR; (2) o 13_producao_apontamentos.sql atualizado foi aplicado. Depois refaça o upload.');
      }
    }
    if(window._upload_pcp){
      msg.textContent='Enviando PCP...';
      var linhasPcp=colapsarPCPporEtapaAtual(mapearPCP(window._upload_pcp));
      var r3=await supabaseClient.rpc('upload_pcp',{linhas:linhasPcp});
      if(r3.error) throw r3.error;
      await registrarUploadLog('pcp',linhasPcp.length);
    }
    if(window._upload_faturamento){
      msg.textContent='Enviando faturamento...';
      var linhasFat=mapearFaturamento(window._upload_faturamento);
      var r4=await supabaseClient.rpc('upload_faturamento',{linhas:linhasFat});
      if(r4.error) throw r4.error;
      await registrarUploadLog('faturamento',linhasFat.length);
    }

    // limpeza de overrides (carencia 45 dias) apos atualizar as bases
    msg.textContent='Aplicando limpeza de overrides...';
    var rl=await supabaseClient.rpc('limpar_overrides');
    if(rl.error) throw rl.error;

    // poda do historico de edicoes (mantem 90 dias). Nao e fatal.
    try{await supabaseClient.rpc('podar_historico_overrides');}catch(e){}

    // quantas edicoes acompanharam mudanca de data neste upload (so se pedidos foi enviado)
    var reatadas=0;
    if(subiuPedidos){
      try{
        var rt=await supabaseClient.rpc('reatadas_ultimo_upload');
        if(!rt.error&&typeof rt.data==='number')reatadas=rt.data;
      }catch(e){}
    }

    // limpa buffers e recarrega
    window._upload_clientes=window._upload_pedidos=window._upload_pcp=window._upload_faturamento=null;
    document.getElementById('ok-clientes').textContent='';
    document.getElementById('ok-pedidos').textContent='';
    document.getElementById('ok-pcp').textContent='';
    document.getElementById('ok-faturamento').textContent='';
    msg.textContent='Upload concluido. Recarregando...';
    await recarregarDoBanco();

    // resultado: o que o gestor precisa saber (nada some em silencio)
    var partes=['Upload concluido.'];
    if(reatadas>0)partes.push(reatadas+' edicao(oes) acompanharam a mudanca de data de entrega.');
    var bancoAtualizado=await atualizarAvisoOrfas();
    if(!bancoAtualizado&&subiuPedidos)partes.push('ATENCAO: o banco ainda nao tem a atualizacao de continuidade das edicoes (arquivos SQL 16 e 17). Rode-os no Supabase.');
    msg.textContent=partes.join(' ');
  }catch(e){
    msg.textContent='Erro no envio: '+(e.message||e);
    console.error(e);
    btn.disabled=false;
  }
}


// ===================== MAPEADORES DE UPLOAD (testados com dados reais) =====================
function _toInt(v){var n=parseInt(v);return isNaN(n)?null:n;}
function _toNum(v){
  if(v===null||v===undefined||v==='')return null;
  if(typeof v==='number')return v;
  var s=v.toString().trim();
  if(s.indexOf(',')>=0)return parseFloat(s.replace(/\./g,'').replace(',','.'));
  var n=parseFloat(s);return isNaN(n)?null:n;
}
function _toDateISO(v){
  if(!v)return null;
  if(v instanceof Date){
    var y=v.getFullYear(),m=('0'+(v.getMonth()+1)).slice(-2),d=('0'+v.getDate()).slice(-2);
    return y+'-'+m+'-'+d;
  }
  var mm=String(v).match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if(mm)return mm[3]+'-'+mm[2]+'-'+mm[1];
  var dt=new Date(v);
  if(isNaN(dt.getTime()))return null;
  var y2=dt.getFullYear(),m2=('0'+(dt.getMonth()+1)).slice(-2),d2=('0'+dt.getDate()).slice(-2);
  return y2+'-'+m2+'-'+d2;
}
function mapearClientes(rows){
  return rows.map(function(c){
    var vendedor=c['Vendedor 1'];
    return {codigo:String(c['Código']),razao_social:c['Razão Social']||null,
      nome_reduzido:c['Nome Reduzido']||null,cnpj:c['CNPJ']||null,
      cnpj_digitos:soDigitos(c['CNPJ'])||null,vendedor:vendedor||null,
      codigo_vendedor:normCliCode(vendedor)};
  }).filter(function(x){return x.codigo&&x.codigo!=='null';});
}
function mapearPedidos(rows){
  var pedidosMapeados=rows.map(function(r){
    var pedido=_toInt(r['Pedido']),item=_toInt(r['Item']);
    if(pedido===null||item===null)return null;
    var entregaISO=_toDateISO(r['Entrega no Cliente']);
    return {pedido:pedido,item:item,
      entrega_key:entregaISO||'SEM-DATA',
      cliente_codigo:normCliCode(r['Cliente']),
      cliente_nome_origem:r['Cliente']||null,produto:r['Produto']||null,
      produto_desc:r['Produto - Descrição']||null,saldo:_toNum(r['Saldo Pedido']),
      um:r['Un.']||null,saldo2:_toNum(r['Saldo Pedido 2a.Un.']),um2:r['2a. Un.']||null,
      entrega:entregaISO,status_producao_origem:r['Status PRODUÇÃO']||null,
      ml:_toNum(r['M/L a produzir']),pedido_cliente:limparPedidoCliente(r['Pedido do Cliente (xPed)']),
      preco_un:_toNum(r['R$ Un.']),comissao_pct:_toNum(r['Comissão 1 (%)']),emissao:_toDateISO(r['Emissão']),
      uf:(typeof ufDeEstado==='function'?ufDeEstado(r['Estado']||r['UF']||r['Estado do Cliente']||r['Estado Cliente']):null)||null};
  }).filter(Boolean);
  // dedup pela chave do banco + produto + saldo (linhas totalmente iguais somem,
  // mas parcelas legitimas com datas ou saldos diferentes sao preservadas)
  return dedupPorChave(pedidosMapeados,['pedido','item','entrega_key','produto','saldo']);
}
function mapearPCP(rows){
  return rows.map(function(r){
    var ordem=String(r['Número da Ordem']||'');
    if(!ordem)return null;
    var pedido=null,item=null;
    if(ordem.charAt(0)==='P'){var m=ordem.match(/P0*(\d+)-0*(\d+)/);if(m){pedido=_toInt(m[1]);item=_toInt(m[2]);}}
    return {numero_ordem:ordem,pedido:pedido,item:item,
      produto_code:produtoCodeBase(r['Produto']),cliente_code:normCliCode(r['Cliente']),
      grupo_maquinas:r['Grupo de Máquinas']||null,status_ordem:r['Status da Ordem']||null};
  }).filter(Boolean);
}
// Remove linhas 100% idênticas na chave informada (dedup por chave composta).
// Linhas idênticas vindas do ERP não têm valor: são a mesma informação repetida.
function dedupPorChave(linhas, camposChave){
  var vistos={},saida=[];
  linhas.forEach(function(l){
    var k=camposChave.map(function(c){return String(l[c]===undefined||l[c]===null?'':l[c]);}).join('||');
    if(!vistos[k]){vistos[k]=true;saida.push(l);}
  });
  return saida;
}
function mapearFaturamento(rows){
  var mapeadas=rows.map(function(r){
    var pedido=_toInt(r['Pedido']),item=_toInt(r['Item do Pedido']);
    if(pedido===null||item===null)return null;
    var nf=r['Número da NF']||null;
    var transp=r['Transportadora']||null;
    if(transp&&String(transp).toUpperCase().indexOf('SEM TRANSPORTADORA')>=0)transp=null;
    return {pedido:pedido,item:item,
      nf_key:(nf!=null&&String(nf).trim()!=='')?String(nf).trim():'SEM-NF',
      numero_nf:nf,
      pedido_cliente:limparPedidoCliente(r['Pedido do Cliente (xPed)']),
      cliente_codigo:normCliCode(r['Cliente/Fornecedor']),
      produto_desc:r['Código do Produto - Descrição']||null,
      qtde:_toNum(r['Qtde']),
      emissao:_toDateISO(r['Emissão']),
      transportadora:transp?String(transp).replace(/^\d+\s*-\s*/,'').trim():null};
  }).filter(Boolean);
  // dedup pela chave do banco + produto (linhas totalmente iguais somem)
  return dedupPorChave(mapeadas,['pedido','item','nf_key','produto_desc']);
}
var ORDEM_FLUXO={'PRE-IMPRESSAO':1,'FLEXO 250':2,'FLEXO 350':2,'DIGITAL':2,
  'BATIDA':3,'TROQUELADORAS':3,'CORTE BROTECH / VOREY':3,'REVISORAS':4,'TERMICA':2};
function posFluxo(g){var p=ORDEM_FLUXO[g];return (p===undefined)?0:p;}
function colapsarPCPporEtapaAtual(linhasPCP){
  var porOrdem={};
  linhasPCP.forEach(function(l){
    var atual=porOrdem[l.numero_ordem];
    if(!atual){porOrdem[l.numero_ordem]=l;return;}
    if(posFluxo(l.grupo_maquinas)>posFluxo(atual.grupo_maquinas))porOrdem[l.numero_ordem]=l;
  });
  return Object.keys(porOrdem).map(function(k){return porOrdem[k];});
}

// ===================== HELPERS DE CHAVE =====================
function normCliCode(clienteStr){
  if(!clienteStr)return null;
  var m=String(clienteStr).match(/^(\d+)/);
  return m?m[1]:null;
}
function produtoCodeBase(produtoStr){
  if(!produtoStr)return null;
  var code=String(produtoStr).split(' - ')[0].trim();
  code=code.split('/')[0];
  return code;
}
function chavePI(pedido,item){
  if(pedido===null||pedido===undefined||item===null||item===undefined)return null;
  var p=parseInt(pedido),i=parseInt(item);
  if(isNaN(p)||isNaN(i))return null;
  return p+'|'+i;
}
function soDigitos(s){return(s||'').toString().replace(/\D/g,'');}
function limparPedidoCliente(v){
  if(v===null||v===undefined)return null;
  var s=String(v).trim();
  if(!s||s.toUpperCase().indexOf('SEM PEDIDO')>=0)return null;
  return s;
}
function fmtData(d){
  if(!d)return'';
  if(d instanceof Date)return d.toLocaleDateString('pt-BR');
  return String(d);
}
function fmtQtd(v){if(v===null||v===undefined||v==='')return'';var n=parseFloat((v+'').replace(',','.'));return isNaN(n)?String(v):n.toLocaleString('pt-BR',{maximumFractionDigits:2});}

// ===================== OVERRIDES (persistência no BANCO) =====================
// Atualiza local (para responsividade) e grava no banco via upsert.
// Requer papel gestor/editor (RLS bloqueia os demais de qualquer forma).
// Salva a nova ordem de VARIOS itens de uma vez, em UMA unica chamada ao
// banco (em vez de uma chamada por item). E o que torna o arrastar rapido.
async function salvarOrdensEmLote(itensComOrdem){
  if(!itensComOrdem.length)return;
  try{
    var uid=(await supabaseClient.auth.getUser()).data.user.id;
    var agora=new Date().toISOString();
    // IMPORTANTE: grava SO a posicao (ordem). Nunca reenvia maquina/obs/etc. da
    // memoria local, porque ela pode estar desatualizada e apagaria o que outra
    // pessoa acabou de salvar.
    var registros=itensComOrdem.map(function(it){
      var partes=it.key.split('|');
      OVERRIDES[it.key]=Object.assign({},OVERRIDES[it.key]||{},{ordem:it.ordem});
      return {
        pedido:parseInt(partes[0]),item:parseInt(partes[1]),entrega_key:partes[2]||'SEM-DATA',
        ordem:it.ordem,
        atualizado_por:uid,atualizado_em:agora,ausente_desde:null
      };
    });
    var r=await supabaseClient.from('overrides').upsert(registros,{onConflict:'pedido,item,entrega_key'});
    if(r.error)throw r.error;
  }catch(e){
    alert('Não foi possível salvar a nova ordem: '+(e.message||e));
    console.error(e);
  }
}
async function setOverride(key,campos){
  OVERRIDES[key]=Object.assign({},OVERRIDES[key]||{},campos);
  // chave por parcela: pedido|item|entrega_key
  var partes=key.split('|');
  var pedido=parseInt(partes[0]), item=parseInt(partes[1]);
  var entregaKey=partes[2]||'SEM-DATA';
  var registro={pedido:pedido,item:item,entrega_key:entregaKey};
  // IMPORTANTE: grava SO os campos que foram alterados agora. Antes o app reenviava
  // a linha inteira a partir da memoria local; se essa memoria estivesse desatualizada
  // (outra aba/celular/pessoa), uma unica edicao apagava o que os outros tinham salvo.
  ['grupo','sub','ordem','obs','imagens','finalizado_em'].forEach(function(c){
    if(campos[c]!==undefined)registro[c]=campos[c];
  });
  try{
    var uid=(await supabaseClient.auth.getUser()).data.user.id;
    registro.atualizado_por=uid;
    registro.atualizado_em=new Date().toISOString();
    registro.ausente_desde=null; // editar reativa a parcela
    var r=await supabaseClient.from('overrides').upsert(registro,{onConflict:'pedido,item,entrega_key'});
    if(r.error) throw r.error;
  }catch(e){
    alert('Não foi possível salvar a alteração no banco: '+(e.message||e));
    console.error(e);
  }
}

// ===================== PROCESSAMENTO PRINCIPAL =====================
// Agora consome dados vindos do BANCO (nomes de coluna do Supabase).
function processarTudo(){
  var clientesPorCodigo=new Map();
  (RAW.clientes||[]).forEach(function(c){
    clientesPorCodigo.set(String(c.codigo),{
      razaoSocial:c.razao_social,nomeReduzido:c.nome_reduzido,
      cnpj:c.cnpj,vendedor:c.vendedor,codigoVendedor:c.codigo_vendedor
    });
  });

  // PCP ja vem colapsado por etapa atual (feito no upload). Aqui so indexa.
  var pcpPorPedidoItem=new Map();
  var pcpPorProdutoCliente=new Map();
  (RAW.pcp||[]).forEach(function(r){
    var info={ordem:r.numero_ordem,grupo:r.grupo_maquinas,status:r.status_ordem};
    if(r.pedido!=null&&r.item!=null){
      pcpPorPedidoItem.set(r.pedido+'|'+r.item,info);
    }else if(r.produto_code&&r.cliente_code){
      pcpPorProdutoCliente.set(r.produto_code+'|'+r.cliente_code,info);
    }
  });

  // Cada NF do faturamento vira uma LINHA (faturamento parcial).
  // Uma parcela em aberto NAO fica faturada; so as linhas de NF ficam.
  var linhasFaturamento=[];
  (RAW.faturamento||[]).forEach(function(r){
    if((r.produto_desc||'').substring(0,2)==='SE')return; // itens de serviço (SE) ficam de fora do relatório
    linhasFaturamento.push({
      pedido:r.pedido,item:r.item,nfKey:r.nf_key,
      clienteCode:r.cliente_codigo||null,produtoDesc:r.produto_desc||null,
      nf:r.numero_nf,pedidoCliente:r.pedido_cliente
    });
  });

  // Cada PARCELA de pedido em aberto vira uma linha (chave pedido|item|entrega_key)
  var parcelas=[];
  (RAW.pedidos||[]).forEach(function(r){
    if((r.produto||'').substring(0,2)==='SE')return; // itens de serviço (SE) ficam de fora do relatório
    parcelas.push({
      pedido:r.pedido,item:r.item,entregaKey:r.entrega_key||'SEM-DATA',
      clienteCode:r.cliente_codigo,clienteNomeOrigem:r.cliente_nome_origem,
      produto:r.produto,produtoDesc:r.produto_desc,
      entrega:r.entrega?parseISOData(r.entrega):null,saldo:r.saldo,um:r.um,
      saldo2:r.saldo2,um2:r.um2,ml:r.ml,statusProducaoOrigem:r.status_producao_origem,
      pedidoClienteAberto:r.pedido_cliente,origem:'aberto'
    });
  });

  function calcularStatusParcela(it){
    var pikey=it.pedido+'|'+it.item;
    var prefix=(it.produto||'').substring(0,2);
    var isProducao=prefix==='PA';
    if(isProducao){
      if(pcpPorPedidoItem.has(pikey)){
        var p1=pcpPorPedidoItem.get(pikey);
        return{status:'EM_PRODUCAO',grupo:p1.grupo,ordemPCP:p1.ordem,nf:null};
      }
      var pcKey=(it.produto||'')+'|'+(it.clienteCode||'');
      if(pcpPorProdutoCliente.has(pcKey)){
        var p2=pcpPorProdutoCliente.get(pcKey);
        return{status:'EM_PRODUCAO',grupo:p2.grupo,ordemPCP:p2.ordem,nf:null};
      }
      if(it.statusProducaoOrigem==='FINALIZADA')return{status:'AGUARDANDO_FATURAMENTO',grupo:null,ordemPCP:null,nf:null};
    }
    return{status:'EM_CARTEIRA',grupo:null,ordemPCP:null,nf:null};
  }

  var resultado=[];
  // 1) parcelas em aberto (uma linha cada)
  parcelas.forEach(function(it){
    var key=it.pedido+'|'+it.item+'|'+it.entregaKey; // chave por PARCELA
    var calc=calcularStatusParcela(it);
    var cli=clientesPorCodigo.get(it.clienteCode)||{};
    var ov=OVERRIDES[key]||null;
    // FINALIZAR MANUAL (Opcao A): se marcado como finalizado e ainda NAO
    // faturado, o item sai da maquina e vai para AGUARDANDO_FATURAMENTO.
    // A marcacao manual vence a planilha (mesmo que ela ainda diga em producao).
    if(ov&&ov.finalizado_em&&calc.status!=='FATURADO'){
      calc={status:'AGUARDANDO_FATURAMENTO',grupo:null,ordemPCP:null,nf:null,pedidoCliente:calc.pedidoCliente};
    }
    var grupoCalc=(calc.grupo==='DIGITAL')?'PRE-IMPRESSAO':calc.grupo;
    var grupoFinal=(ov&&ov.grupo!==undefined&&ov.grupo!==null&&ov.grupo!=='')?ov.grupo:grupoCalc;
    var subFinal=(ov&&ov.sub)?ov.sub:'';
    // Se a OS tem apontamento, a ETAPA ATUAL dirige a fila (nao o flag manual).
    var ae=APONT_ESTADO[it.pedido+'|'+it.item];
    var apEntryMain=null;
    var apManual=false;
    // Se o gestor marcou "finalizar manual", isso VENCE a fila do apontamento:
    // o item sai da máquina e vai p/ aguardando faturamento (corrige o item com ficha
    // em grupo manual que continuava na fila com "finalizado manual" no status).
    if(ae&&ae.temOps&&!(ov&&ov.finalizado_em)){
      if(ae.todasFinalizadas){
        calc={status:'AGUARDANDO_FATURAMENTO',grupo:null,ordemPCP:null,nf:null,pedidoCliente:calc.pedidoCliente};
        grupoFinal=null; subFinal='';
      }else if(ae.filas&&ae.filas.length){
        calc.status='EM_PRODUCAO';
        grupoFinal=ae.filas[0].grupo;          // fila do grupo da etapa atual
        subFinal=ae.filas[0].maquina||'';      // e da sub-maquina escolhida no apontamento
        apEntryMain=ae.filas[0];
      }else if(ae.manual){
        // etapa atual num grupo com apontamento DESLIGADO -> programacao manual:
        // mostra em producao; grupo = override do gestor OU o grupo da etapa atual.
        apManual=true;
        calc.status='EM_PRODUCAO';
        var ovTemGrupo=(ov&&ov.grupo!==undefined&&ov.grupo!==null&&ov.grupo!=='');
        // So IGNORA (e limpa a sub) o override "preso" numa etapa JA FINALIZADA — item que
        // avancou por apontamento e deixou um override antigo apontando p/ tras.
        if(ovTemGrupo && (ae.gruposFinalizados||[]).indexOf(ov.grupo)>=0){
          grupoFinal=ae.grupoManual; subFinal='';
        } else if(!ovTemGrupo){
          // sem override de grupo: usa a etapa atual, mas PRESERVA a sub-maquina atribuida
          // (override so de sub). Antes isto limpava a sub e a atribuicao "nao fixava".
          grupoFinal=ae.grupoManual;
        }
        // senao (override de grupo valido): mantem grupoFinal=ov.grupo e subFinal=ov.sub
      }
    }
    resultado.push(Object.assign({},it,calc,{
      key:key,
      clienteNome:cli.nomeReduzido||it.clienteNomeOrigem,
      clienteCnpj:cli.cnpj||null,
      vendedor:cli.vendedor||null,
      grupo:grupoFinal,
      grupoOriginal:calc.grupo,
      sub:subFinal,
      ordem:(ov&&ov.ordem!==undefined&&ov.ordem!==null)?ov.ordem:null,
      prioridade:!!(ov&&ov.prioridade),
      imagens:(ov&&ov.imagens)?ov.imagens:null,
      hasOverride:!!ov,
      obs:(ov&&ov.obs)?ov.obs:'',
      finalizadoManual:!!(ov&&ov.finalizado_em),
      apEntry:apEntryMain,
      apManual:apManual,
      temApontFin:!!(ae&&ae.gruposFinalizados&&ae.gruposFinalizados.length),
      apFinalizado:!!(ae&&ae.temOps&&ae.todasFinalizadas),
      opAtual:(apEntryMain?{opId:apEntryMain.opId,carreiras:apEntryMain.carreiras,unidadeEst:apEntryMain.unidadeEst,status:apEntryMain.status,loteId:apEntryMain.loteId||null,loteLider:!!apEntryMain.loteLider}:((ae&&ae.opAtual)||null)),
      estPorGrupo:(ae&&ae.estPorGrupo)||null,
      pedidoCliente:calc.pedidoCliente||it.pedidoClienteAberto||null
    }));
    // Linhas EXTRAS: as proximas etapas ja disponiveis em PARCIAL (cadeia)
    if(ae&&ae.temOps&&!ae.todasFinalizadas&&ae.filas&&ae.filas.length>1){
      for(var fi=1;fi<ae.filas.length;fi++){
        var pe=ae.filas[fi];
        resultado.push(Object.assign({},it,{
          key:key+'|PARC:'+pe.opId,
          clienteNome:cli.nomeReduzido||it.clienteNomeOrigem,
          clienteCnpj:cli.cnpj||null, vendedor:cli.vendedor||null,
          status:'EM_PRODUCAO', grupo:pe.grupo, grupoOriginal:pe.grupo, sub:pe.maquina||'',
          ordem:null, prioridade:!!(ov&&ov.prioridade), imagens:null, hasOverride:false, obs:'', finalizadoManual:false,
          apEntry:pe, opAtual:{opId:pe.opId,carreiras:pe.carreiras,unidadeEst:pe.unidadeEst,status:pe.status,loteId:pe.loteId||null,loteLider:!!pe.loteLider},
          pedidoCliente:calc.pedidoCliente||it.pedidoClienteAberto||null
        }));
      }
    }
  });
  // 2) linhas de faturamento (uma por NF) - status FATURADO
  linhasFaturamento.forEach(function(f){
    var cli=clientesPorCodigo.get(f.clienteCode)||{};
    resultado.push({
      key:f.pedido+'|'+f.item+'|NF:'+f.nfKey,
      pedido:f.pedido,item:f.item,
      clienteCode:f.clienteCode,
      clienteNome:cli.nomeReduzido||null,
      clienteCnpj:cli.cnpj||null,
      vendedor:cli.vendedor||null,
      produto:null,produtoDesc:f.produtoDesc,
      entrega:null,saldo:null,um:null,ml:null,
      status:'FATURADO',grupo:null,grupoOriginal:null,sub:'',
      ordem:null,imagens:null,hasOverride:false,obs:'',finalizadoManual:false,
      nf:f.nf,pedidoCliente:f.pedidoCliente||null,origem:'faturamento'
    });
  });
  ITENS=resultado;
  var sb=document.getElementById('stats-bar'); if(sb)sb.style.display='grid';
  var fb=document.getElementById('filter-bar'); if(fb)fb.style.display='flex';
  renderPainel();
}

// datas vem do banco como 'YYYY-MM-DD'; converte para Date local sem fuso surpresa
function parseISOData(s){
  if(!s)return null;
  var m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m)return null;
  return new Date(+m[1],+m[2]-1,+m[3]);
}

// ===================== RENDER: ABAS =====================
// ===================== RENDER: ENTREGAS POR DATA =====================
// Reusa ITENS (mesma fonte do painel). Agrupa por data prevista de entrega.
function entDataKey(d){ return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
var ENT_DIAS=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
function entDataLonga(d){ return ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear()+' · '+ENT_DIAS[d.getDay()]; }
var entFechada={};
function entToggleData(k){ entFechada[k]=!entFechada[k]; renderEntregas(); }
function entToggleAll(){ var ks=window._entChaves||[]; var algum=ks.some(function(k){return !entFechada[k];}); ks.forEach(function(k){ entFechada[k]=algum; }); renderEntregas(); }
function entPeriodoChange(){ var c=document.getElementById('ent-custom'); var v=((document.getElementById('ent-periodo')||{}).value)||'todas'; if(c)c.style.display=(v==='custom')?'':'none'; renderEntregas(); }
function entNoPeriodo(d,periodo,de,ate,hoje){
  if(periodo==='atrasadas')return d<hoje;
  if(periodo==='hoje')return +d===+hoje;
  if(periodo==='7'){ var lim=new Date(hoje); lim.setDate(lim.getDate()+7); return d>=hoje && d<=lim; }
  if(periodo==='mes')return d.getFullYear()===hoje.getFullYear() && d.getMonth()===hoje.getMonth();
  if(periodo==='custom'){ return (!de||d>=de) && (!ate||d<=ate); }
  return true; // 'todas'
}
function renderEntregas(){
  var el=document.getElementById('entregas-grupos'); if(!el)return;
  var q=(((document.getElementById('ent-busca')||{}).value)||'').toLowerCase().trim();
  var tipo=((document.getElementById('ent-tipo')||{}).value)||'';
  var periodo=((document.getElementById('ent-periodo')||{}).value)||'todas';
  var deV=((document.getElementById('ent-de')||{}).value)||'', ateV=((document.getElementById('ent-ate')||{}).value)||'';
  var de=deV?new Date(deV+'T00:00:00'):null, ate=ateV?new Date(ateV+'T00:00:00'):null;
  var hoje=new Date(); hoje.setHours(0,0,0,0);
  var itens=(window.ITENS||[]).filter(function(r){
    if(!(r.entrega instanceof Date) || r.status==='FATURADO') return false;
    if(tipo && (r.produto||'').substring(0,2).toUpperCase()!==tipo) return false;
    var d=new Date(r.entrega); d.setHours(0,0,0,0);
    if(!entNoPeriodo(d,periodo,de,ate,hoje)) return false;
    if(q && ((r.clienteNome||'')+' '+(r.produto||'')+' '+(r.produtoDesc||'')+' '+r.pedido+' '+(r.pedidoCliente||'')).toLowerCase().indexOf(q)<0) return false;
    return true;
  });
  var grupos={}; itens.forEach(function(r){ var k=entDataKey(r.entrega); (grupos[k]=grupos[k]||[]).push(r); });
  var chaves=Object.keys(grupos).sort();
  window._entChaves=chaves;
  var _tb=document.getElementById('ent-toggleall');
  if(_tb){ var _algum=chaves.some(function(k){return !entFechada[k];}); _tb.innerHTML='<i class="ti ti-chevrons-'+(_algum?'up':'down')+'"></i> '+(_algum?'Recolher tudo':'Expandir tudo'); }
  if(!chaves.length){ el.innerHTML='<div class="ent-vazio">Nenhum item a exibir com os filtros atuais.</div>'; return; }
  function entItemRow(r,alt){
    var stTxt=statusLabel(r.status), cls=(r.status||'').toLowerCase();
    if(r.status==='EM_PRODUCAO' && r.apEntry && r.apEntry.status){ var subm={em_setup:'Em setup',setup_ok:'Setup concluído',em_producao:'Em produção',parado:'Em espera'}; if(subm[r.apEntry.status]){ stTxt=subm[r.apEntry.status]; if(r.apEntry.status==='parado')cls='ent-espera'; } }
    var maq=(r.status==='AGUARDANDO_FATURAMENTO'||!r.grupo)?'—':(apEsc(dispNome(r.grupo))+(r.sub?(' / '+apEsc(r.sub)):''));
    var desc=(r.produtoDesc||'').split(' - ').slice(1).join(' - ');
    var prodCell=apEsc(r.produto||'')+(desc?(' <span class="ent-desc">'+apEsc(desc)+'</span>'):'');
    return '<tr class="ent-item'+(alt?' ent-odd':'')+'">'+
      '<td class="qtd"><b>'+apEsc(''+r.pedido+'-'+r.item)+'</b></td>'+
      '<td>'+apEsc(r.pedidoCliente||'—')+'</td>'+
      '<td title="'+apEsc(r.clienteNome||'')+'">'+apEsc(r.clienteNome||'')+'</td>'+
      '<td title="'+apEsc((r.produto||'')+(desc?(' — '+desc):''))+'">'+prodCell+'</td>'+
      '<td class="qtd">'+((r.saldo!=null&&r.saldo!=='')?apEsc(fmtQtd(r.saldo)+' '+(r.um||'')):'—')+'</td>'+
      '<td><span class="badge '+cls+'">'+apEsc(stTxt)+'</span></td>'+
      '<td>'+maq+'</td>'+
      (function(){ var pd=(PEND[r.pedido+'|'+r.item]||[]); var t=pd.length?pd.map(function(p){return p.tipo;}).join(', '):'sem observação'; return '<td class="'+(pd.length?'ent-obs-pend':'ent-obs-vazio')+'" title="'+apEsc(t)+'">'+apEsc(t)+'</td>'; })()+'</tr>';
  }
  var corpo=chaves.map(function(k){
    var lista=grupos[k], d=new Date(k+'T00:00:00'), fechada=!!entFechada[k];
    var banda='<tr class="ent-band'+(fechada?' fechada':'')+'" onclick="entToggleData(\''+k+'\')"><td colspan="8">'+
      '<span class="ent-chev"><i class="ti ti-chevron-'+(fechada?'right':'down')+'"></i></span>'+
      '<span class="ent-data">'+entDataLonga(d)+'</span>'+
      '<span class="ent-cnt">'+lista.length+' item'+(lista.length>1?'s':'')+'</span></td></tr>';
    if(fechada)return banda;
    var itens=lista.map(function(r,i){return entItemRow(r,i%2===1);}).join('');
    return banda+itens;
  }).join('');
  el.innerHTML='<div class="table-wrap"><table class="ent-tbl ent-tbl-unica">'+
    '<colgroup><col style="width:7%"><col style="width:10%"><col style="width:16%"><col style="width:27%"><col style="width:10%"><col style="width:10%"><col style="width:13%"><col style="width:7%"></colgroup>'+
    '<thead><tr><th>Pedido-Item</th><th>Pedido cliente</th><th>Cliente</th><th>Produto</th><th>Saldo a entregar</th><th>Status</th><th>Máquina</th><th>Observações</th></tr></thead>'+
    '<tbody>'+corpo+'</tbody></table></div>';
}

function mudarAba(aba){
  abaAtual=aba;
  document.getElementById('tab-painel').classList.toggle('active',aba==='painel');
  document.getElementById('tab-categorias').classList.toggle('active',aba==='categorias');
  var tu=document.getElementById('tab-usuarios');
  if(tu)tu.classList.toggle('active',aba==='usuarios');
  document.getElementById('painel-view').style.display=aba==='painel'?'block':'none';
  document.getElementById('categorias-view').style.display=aba==='categorias'?'block':'none';
  var vv=document.getElementById('vendedores-view');
  if(vv)vv.style.display=aba==='vendedores'?'block':'none';
  var tv=document.getElementById('tab-vendedores');
  if(tv)tv.classList.toggle('active',aba==='vendedores');
  var mv=document.getElementById('maquinas-view');
  if(mv)mv.style.display=aba==='maquinas'?'block':'none';
  var tmq=document.getElementById('tab-maquinas');
  if(tmq)tmq.classList.toggle('active',aba==='maquinas');
  var uv=document.getElementById('usuarios-view');
  if(uv)uv.style.display=aba==='usuarios'?'block':'none';
  var hv=document.getElementById('historico-view');
  if(hv)hv.style.display=aba==='historico'?'block':'none';
  var th=document.getElementById('tab-historico');
  if(th)th.classList.toggle('active',aba==='historico');
  if(aba==='historico')renderHistorico();
  if(aba==='categorias')renderCategorias();
  if(aba==='vendedores')renderVendedores();
  if(aba==='maquinas')renderMaquinas();
  var fv=document.getElementById('fichas-view');
  if(fv)fv.style.display=aba==='fichas'?'block':'none';
  var tf=document.getElementById('tab-fichas');
  if(tf)tf.classList.toggle('active',aba==='fichas');
  if(aba==='fichas')renderFichas();
  var kv=document.getElementById('kpis-view');
  if(kv)kv.style.display=aba==='kpis'?'block':'none';
  var tk=document.getElementById('tab-kpis');
  if(tk)tk.classList.toggle('active',aba==='kpis');
  if(aba==='kpis')renderKPIs();
  var matv=document.getElementById('materias-view');
  if(matv)matv.style.display=aba==='materias'?'block':'none';
  if(aba==='materias'&&typeof renderMaterias==='function')renderMaterias();
  var cuv=document.getElementById('custo-view');
  if(cuv)cuv.style.display=aba==='custo'?'block':'none';
  if(aba==='custo'&&typeof renderCusto==='function')renderCusto();
  var imv=document.getElementById('impostos-view');
  if(imv)imv.style.display=aba==='impostos'?'block':'none';
  if(aba==='impostos'&&typeof renderImpostos==='function')renderImpostos();
  var clv=document.getElementById('clientes-view');
  if(clv)clv.style.display=aba==='clientes'?'block':'none';
  if(aba==='clientes'&&typeof renderClientes==='function')renderClientes();
  var mgv=document.getElementById('margem-view');
  if(mgv)mgv.style.display=aba==='margem'?'block':'none';
  if(aba==='margem'&&typeof renderMargemReal==='function')renderMargemReal();
  var dmv=document.getElementById('demandas-view');
  if(dmv)dmv.style.display=aba==='demandas'?'block':'none';
  if(aba==='demandas'&&typeof renderDemandasMP==='function')renderDemandasMP();
  if(aba==='usuarios'){uAtualizarCampos();carregarListaUsuarios();}
  var ha=document.getElementById('header-acoes');
  if(ha)ha.style.display=(aba==='painel')?'flex':'none';
  var ev=document.getElementById('entregas-view');
  if(ev)ev.style.display=aba==='entregas'?'block':'none';
  if(aba==='entregas'&&typeof renderEntregas==='function')renderEntregas();
  var pv=document.getElementById('pendencias-view');
  if(pv)pv.style.display=aba==='pendencias'?'block':'none';
  if(aba==='pendencias'&&typeof renderPendencias==='function')renderPendencias();
  var lv=document.getElementById('listas-view');
  if(lv)lv.style.display=aba==='listas'?'block':'none';
  if(aba==='listas'&&typeof renderListas==='function')renderListas();
  var prv=document.getElementById('permissoes-view');
  if(prv)prv.style.display=aba==='permissoes'?'block':'none';
  if(aba==='permissoes'&&typeof renderPermissoes==='function')renderPermissoes();
  try{ document.querySelectorAll('#side-nav [data-aba]').forEach(function(el){ el.classList.toggle('ativo', el.getAttribute('data-aba')===aba); }); }catch(e){}
}

// ===================== RENDER: KPIs =====================
var KPI_OPS=[], KPI_PARADAS=[], KPI_NOMES={}, KPI_BASE={}, KPI_MAT={};
function kNum(x){return Number(x)||0;}
function kFmt(n){return (Math.round(n*100)/100).toString().replace('.',',');}
function kBRL(n){ n=Math.round((Number(n)||0)*100)/100; return 'R$ '+n.toFixed(2).replace('.',','); }
// Minutos → "45 min" (<60) ou "1h10" (>=60). Usado em todo lugar que mostra minutos.
function fmtMin(min){ min=Number(min)||0; var neg=min<0; var a=Math.abs(min);
  if(a<60)return (typeof apFmt==='function'?apFmt(min):(''+min))+' min';
  var h=Math.floor(a/60), m=Math.round(a-h*60); if(m===60){h++;m=0;}
  return (neg?'-':'')+h+'h'+(m<10?'0':'')+m; }
function kHM(min){return fmtMin(kNum(min));}
function kGnome(g){return (typeof dispNome==='function'&&dispNome(g))||g||'—';}
function kCard(t,big,sub){return '<div style="flex:1;min-width:150px;background:var(--card);border:1px solid var(--border);border-radius:10px;padding:12px 14px">'+
  '<div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:.04em">'+apEsc(t)+'</div>'+
  '<div style="font-size:22px;font-weight:700;margin-top:2px">'+big+'</div>'+
  '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+apEsc(sub||'')+'</div></div>';}
function kTbl(headers,rows){
  if(!rows.length)return '<div class="ap-hint">Sem dados no período/seleção.</div>';
  return '<table><thead><tr>'+headers.map(function(c){return '<th'+(c.l?' class="l"':'')+'>'+apEsc(c.t)+'</th>';}).join('')+'</tr></thead><tbody>'+
    rows.map(function(r){return '<tr>'+r.map(function(cell,i){return '<td'+(headers[i].l?' class="l"':'')+'>'+cell+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table>';
}
// ===== Redesign premium: builders de cards, gráficos e rankings (só visual; usam os
// MESMOS dados/fórmulas já carregados em KPI_OPS/KPI_PARADAS; nenhuma consulta nova) =====
var KPI_PALETA=['#C0392B','#2563AF','#B8760B','#7C5CBF','#1F9D66','#868789','#D9792B','#3A7D44'];
var KPI_ICONS={
  play:'<path d="M5 3l14 9-14 9V3z"/>',
  pause:'<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  layers:'<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  trash:'<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  wrench:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.7 2.7-2.1-.6-.6-2.1 2.7-2.7z"/>',
  chart:'<line x1="4" y1="20" x2="4" y2="13"/><line x1="10" y1="20" x2="10" y2="5"/><line x1="16" y1="20" x2="16" y2="9"/><line x1="20" y1="20" x2="20" y2="15"/>',
  donut:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 9 9"/>',
  pulse:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  cog:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  box:'<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>',
  alert:'<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'
};
function kSvg(name,w){ w=w||18; return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="'+w+'" height="'+w+'">'+(KPI_ICONS[name]||'')+'</svg>'; }
// card premium: {lbl,icon,tone(ok|danger|warn|info|accent),val,unit,foot,badge:{cls,txt,ctx}}
function kpiCard(o){
  var tone=o.tone||'accent';
  var col={ok:'var(--ok)',danger:'var(--danger)',warn:'var(--warn)',info:'var(--info)',accent:'var(--accent)'}[tone];
  var icbg='color-mix(in srgb,'+col+' 14%,transparent)';
  var badge='';
  if(o.badge){ badge='<div class="kbadge '+o.badge.cls+'">'+(o.badge.arrow||'')+'<span>'+o.badge.txt+'</span>'+(o.badge.ctx?' <span class="kb-ctx">'+o.badge.ctx+'</span>':'')+'</div>'; }
  return '<div class="kcard">'+
    '<div class="kc-top"><span class="kc-lbl">'+apEsc(o.lbl)+'</span>'+(o.helpKey?kHelpModal(o.helpKey):(o.help?kHelp(o.help):''))+
      '<span class="kc-ic" style="background:'+icbg+';color:'+col+'">'+kSvg(o.icon,17)+'</span></div>'+
    '<div class="kc-val"'+(o.liveKey?' data-livekey="'+apEsc(o.liveKey)+'"':'')+'>'+o.val+(o.unit?' <small>'+apEsc(o.unit)+'</small>':'')+'</div>'+
    (o.foot?'<div class="kc-foot"'+(o.liveKey?' data-livefoot="'+apEsc(o.liveKey)+'"':'')+'>'+apEsc(o.foot)+'</div>':'')+
    badge+'</div>';
}
// ícone "i" de ajuda: tooltip no hover/foco (CSS) e no clique/toque (toggle)
function kHelp(txt){ if(!txt)return ''; return '<span class="khelp" tabindex="0" role="button" aria-label="O que é este indicador" onclick="kpiTip(this,event)"><span class="khelp-i">i</span><span class="khelp-pop">'+apEsc(txt)+'</span></span>'; }
function kpiTip(el,ev){ if(ev&&ev.stopPropagation)ev.stopPropagation(); var open=el.classList.contains('show'); document.querySelectorAll('#kpis-view .khelp.show').forEach(function(x){x.classList.remove('show');}); if(!open)el.classList.add('show'); }
document.addEventListener('click',function(){ var s=document.querySelectorAll('#kpis-view .khelp.show'); if(s.length)s.forEach(function(x){x.classList.remove('show');}); });
// pop-ups de explicação detalhada (Teoria / Como é calculado / Exemplo) — clique no "i".
var KPI_EXPLICA={
  oee:{t:'OEE (Overall Equipment Effectiveness)',
    teoria:'O placar único do rendimento da máquina: junta, num só número, três perdas diferentes — tempo mal usado, velocidade abaixo do nominal e material desperdiçado. É o indicador mais usado para comparar a eficiência de equipamentos.',
    formula:'OEE = Disponibilidade × Performance × Aproveitamento de material\n(cada fator é limitado a 100% no produto)',
    ex:'Disponibilidade 75% × Performance 83% × Aproveitamento 95% = 59% de OEE.'},
  disp:{t:'Disponibilidade',
    teoria:'Mostra quanto do tempo que a máquina TINHA para trabalhar foi realmente usado operando (acerto/setup + produção). O que falta para 100% foi tempo disponível não aproveitado — paradas, máquina ociosa, espera.',
    formula:'Disponibilidade = (setup + produção) ÷ horas disponíveis\nhoras disponíveis = horas/dia da sub-máquina × dias úteis (seg–sex) do período × 60',
    ex:'8 h/dia × 5 dias úteis = 40 h disponíveis. A máquina ficou 30 h operando (setup+produção) → 30 ÷ 40 = 75%.'},
  perf:{t:'Performance',
    teoria:'Mostra se a máquina correu perto da velocidade nominal cadastrada. Captura as PERDAS DE VELOCIDADE: rodou mais devagar que o padrão, micro-paradas que ninguém apontou, máquina "patinando".',
    formula:'Performance = produção real ÷ produção teórica\nprodução teórica = tempo em produção × velocidade nominal',
    ex:'Ficou 1 h em produção; a 1800 m/h daria 1800 m teóricos. Saíram 1500 m reais → 1500 ÷ 1800 = 83%.'},
  qual:{t:'Aproveitamento de material',
    teoria:'Mostra quanto do que a máquina rodou saiu BOM, descontando o que foi rodado a mais do que o pedido precisa (acerto + sobras). Atenção: não é defeito/rejeito medido — você não aponta refugo separado; ele é o mesmo número do card "Desperdício real" (rodado − líquido do pedido).',
    formula:'Aproveitamento = (rodado − refugo) ÷ rodado\nrefugo = metragem rodada − líquido necessário do pedido',
    ex:'Rodou 1000 m; o pedido precisa de 950 m bons → refugo 50 m → 950 ÷ 1000 = 95%.'},
  c_tempo:{t:'Tempo rodando',
    teoria:'Tempo total em que a máquina ficou em atividade no período — acerto (setup) + produção — somando as etapas. Vem dos apontamentos; NÃO inclui paradas. No período "Hoje", soma também o bloco EM ANDAMENTO (produção/setup aberto, contado até agora); se o bloco estiver aberto há mais de 12h, é tratado como esquecido e não entra.',
    formula:'Tempo rodando = Σ setup + Σ produção (todas as etapas) [+ bloco em andamento, só em "Hoje"]',
    ex:'5h de setup + 37h de produção = 42h rodando no período (+ o que estiver rodando agora, em "Hoje").'},
  c_paradas:{t:'Paradas',
    teoria:'Tempo total parado (com motivo) apontado no período. Mostra o quanto da operação se perde parado; o detalhe por causa fica no gráfico "Paradas por Motivo". No período "Hoje", soma também a parada EM ANDAMENTO (ainda sem "Retomar", contada até agora); aberta há mais de 12h é tratada como esquecida e não entra.',
    formula:'% do tempo = paradas ÷ (tempo rodando + paradas)',
    ex:'Rodando 42h e 4h36 de paradas → 4h36 ÷ 46h36 = 9,9% do tempo.'},
  c_produzido:{t:'Produzido',
    teoria:'Metros bons produzidos, medidos na 1ª etapa que rodou de cada OS. Os metros NÃO somam entre etapas (cada etapa roda em carreiras diferentes), por isso usa-se uma etapa de referência por OS. "líq." = quantidade líquida do produto.',
    formula:'Produzido = Σ metragem real da 1ª etapa de cada OS',
    ex:'3 OS com 1ª etapa de 10.000, 12.000 e 8.000 m → 30.000 m produzidos.'},
  c_desp_real:{t:'Desperdício real',
    teoria:'Material físico rodado a mais do que o líquido que o pedido precisa — o refugo real de substrato da OS. É o mesmo refugo usado no "Aproveitamento de material" do OEE.',
    formula:'Desperdício real = rodado da 1ª etapa − líquido do produto',
    ex:'Rodou 10.020 m; o pedido precisa de 9.500 m → +520 m de desperdício (5,5% a mais que o líquido).'},
  c_desvio_prod:{t:'Desvio produção',
    teoria:'Diferença entre o tempo REAL de produção e o ESTIMADO (soma das etapas). Positivo = demorou mais que o previsto; negativo = foi mais rápido.',
    formula:'Desvio produção = tempo real de produção − tempo estimado',
    ex:'Estimado 36h, real 37h06 → +1h06 (+3,1%).'},
  c_desvio_setup:{t:'Desvio setup',
    teoria:'Metros de substrato gastos no acerto (setup), real vs estimado, somando as etapas. Mede o desperdício de material na preparação das máquinas.',
    formula:'Desvio setup = Σ metros de setup reais (comparado ao estimado)',
    ex:'Estimado 382 m, real 340 m → 42 m a menos (−11%).'},
  p_producao:{t:'Produção: Real vs. Previsto',
    teoria:'Compara, por dia, os metros bons produzidos (barra vermelha) com o previsto a rodar (barra cinza). Agrega todas as etapas que rodaram no dia.',
    formula:'Por dia: Real = Σ metragem real · Previsto = Σ previsto a rodar',
    ex:'Em 28/11: real 14.000 m vs previsto 13.500 m → rodou um pouco mais que o planejado.'},
  p_paradas:{t:'Paradas por Motivo',
    teoria:'Distribui o tempo total parado por motivo, a partir dos apontamentos de parada. Ajuda a atacar primeiro a maior causa de parada.',
    formula:'Por motivo: Σ minutos das paradas daquele motivo · % = sobre o total parado',
    ex:'Setup 42% (1h56), Manutenção 19,6% (54 min), Ajuste 14,5% (40 min)…'},
  p_aprov:{t:'Aproveitamento de Tempo',
    teoria:'Atalho rápido: quanto do tempo APONTADO a máquina ficou de fato rodando (vs parada). NÃO é OEE nem Disponibilidade — estes usam as horas disponíveis do turno (painel OEE abaixo).',
    formula:'Aproveitamento = tempo rodando ÷ (tempo rodando + paradas)',
    ex:'Rodando 90 min e 10 min parado → 90 ÷ 100 = 90% do tempo apontado.'},
  p_maquina:{t:'Desempenho por Máquina',
    teoria:'Ranking das máquinas por tempo de produção. A BARRA é relativa: a máquina que mais rodou fica cheia, as outras proporcionais a ela. A EFICIÊNCIA é a aderência ao tempo estimado (pontinho verde ≥90%, âmbar 75–90%, vermelho <75%). Clique na seta para o detalhe por métrica.',
    formula:'Barra = tempo de produção da máquina ÷ tempo da máquina que mais rodou\nEficiência = tempo estimado ÷ tempo real de produção',
    ex:'A máquina levou 90 min no que o padrão faria em 83 min → eficiência 92% (barra cheia se for a que mais rodou).'},
  p_materia:{t:'Matéria-prima (consumo e custo)',
    teoria:'m² de substrato consumido por OS (produção + acerto), convertido pela largura. Custo, ICMS e IPI usam o preço congelado (snapshot) de cada OS e aparecem só para gestor/editor.',
    formula:'m² = metragem × largura (mm) ÷ 1000 · custo bruto = m² × valor/m²',
    ex:'73 m² × R$ 3,20/m² = R$ 233,60 de custo bruto (ICMS/IPI por fora).'},
  p_os:{t:'OS com Maior Desvio de Produção',
    teoria:'Lista as OS ordenadas pelo maior desvio percentual de produção (rodou bem mais ou bem menos que o previsto). Clique na linha para o detalhe por etapa.',
    formula:'Desvio % = (rodado − previsto a rodar) ÷ previsto a rodar (na 1ª etapa)',
    ex:'Previsto 12.000 m, rodou 12.840 m → +840 m (+7%).'},
  p_operador:{t:'Desempenho por Operador',
    teoria:'Tempo de setup e produção, paradas e metros por operador no período. O setup entra para o operador não parecer ocioso durante o acerto.',
    formula:'Por operador: Σ setup, Σ produção, Σ paradas, Σ metros',
    ex:'João: 2h12 de setup + 18h28 de produção, 9h59 de paradas, 54.487 m.'}
};
function kHelpModal(key){ return '<span class="khelp khelp-click" tabindex="0" role="button" aria-label="Explicar este indicador" onclick="kpiExplica(\''+key+'\',event)"><span class="khelp-i">i</span></span>'; }
function kpiExplica(key,ev){ if(ev&&ev.stopPropagation)ev.stopPropagation(); var e=KPI_EXPLICA[key]; if(!e)return;
  var tt=document.getElementById('kpi-explica-titulo'); if(tt)tt.textContent=e.t;
  var corpo='<div class="kexp-sec"><div class="kexp-lbl">O que é</div><div class="kexp-txt">'+apEsc(e.teoria)+'</div></div>'+
    '<div class="kexp-sec"><div class="kexp-lbl">Como é calculado</div><code class="kexp-formula">'+apEsc(e.formula)+'</code></div>'+
    '<div class="kexp-sec"><div class="kexp-lbl">Exemplo</div><div class="kexp-ex">'+apEsc(e.ex)+'</div></div>';
  var c=document.getElementById('kpi-explica-corpo'); if(c)c.innerHTML=corpo;
  var m=document.getElementById('modal-kpi-explica'); if(m)m.style.display='flex';
}
function fecharKpiExplica(){ var m=document.getElementById('modal-kpi-explica'); if(m)m.style.display='none'; }
function kArrow(up){ return up?'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>':'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>'; }
function kpiEmpty(titulo,sub,icon){
  return '<div class="kempty">'+kSvg(icon||'box',34)+'<div class="ke-t">'+apEsc(titulo)+'</div>'+(sub?'<div class="ke-s">'+apEsc(sub)+'</div>':'')+'</div>';
}
// agregado (mesmas fórmulas dos cards antigos) p/ um conjunto de ops -> reusado no período e no anterior
function kpiAgrega(rows){
  var a={setup:0,prod:0,par:0,despS:0,despSEst:0,prodEst:0,rodadoAll:0,rodarAll:0,kbase:0,qtd1a:0,rodar1a:0,liq1a:0,nOs:0};
  rows.forEach(function(o){ a.setup+=kNum(o.setup_real_min); a.prod+=kNum(o.prod_real_min); a.par+=kNum(o.parada_min); a.despS+=kNum(o.desp_setup_real); a.despSEst+=kNum(o.desp_setup_est); a.prodEst+=kNum(o.prod_est_min); a.rodadoAll+=kNum(o.qtd_real); a.rodarAll+=kRodar(o); a.kbase+=kBase(o); });
  var byOs={}; rows.forEach(function(o){ var k=o.pedido+'-'+o.item; (byOs[k]=byOs[k]||[]).push(o); });
  Object.keys(byOs).forEach(function(k){ var o=kOsMetros(byOs[k]); if(!o)return; a.qtd1a+=kNum(o.qtd_real); a.rodar1a+=kRodar(o); a.liq1a+=kNum(o.qtd_est); a.nOs++; });
  a.rodando=a.setup+a.prod;
  return a;
}
// ===== OEE / Disponibilidade (fase 2) — métrica REAL por sub-máquina =====
// Conta dias úteis (seg–sex) no intervalo [de,ate] inclusive, pelo dia local.
function kContaDiasUteis(de,ate){
  if(de==null||ate==null)return 0;
  var d=new Date(de); d.setHours(0,0,0,0);
  var end=new Date(ate); end.setHours(0,0,0,0);
  var n=0,guard=0;
  while(d.getTime()<=end.getTime()&&guard<4000){ var wd=d.getDay(); if(wd>=1&&wd<=5)n++; d.setDate(d.getDate()+1); guard++; }
  return n;
}
// Janela efetiva do período p/ o tempo disponível. Período limitado usa seus limites;
// "tudo" usa o span dos apontamentos filtrados (min..max data_ref).
function kpiJanela(per,rows){
  var minR=null,maxR=null;
  rows.forEach(function(o){ var t=kpiDataRef(o); if(t==null||isNaN(t))return; if(minR==null||t<minR)minR=t; if(maxR==null||t>maxR)maxR=t; });
  var de=(per&&per.de!=null)?per.de:minR;
  var ate=(per&&per.ate!=null)?per.ate:(per?Date.now():maxR);
  if(de==null||ate==null)return null;
  return {de:de,ate:ate};
}
// OEE por sub-máquina. dispMap: 'grupo||nome' -> horas_disp_dia. janela={de,ate}.
// Disponibilidade = tempo operando (setup+produção, setup CONTA) ÷ tempo disponível
//   (horas/dia × dias úteis seg–sex × 60). Performance = produção real ÷ produção teórica
//   à velocidade nominal (Σ prod_real_min/60 × vel_est). Qualidade = (rodado − refugo) ÷
//   rodado (refugo operacional = rodado − kBase). OEE = Disp×Perf×Qual (cada fator ≤100%).
function kpiOEE(rows,dispMap,janela){
  if(!janela)return null;
  var diasUteis=kContaDiasUteis(janela.de,janela.ate);
  if(diasUteis<=0)return {subs:[],geral:null,diasUteis:0};
  var bySub={};
  rows.forEach(function(o){
    var nome=o.maquina; if(!nome)return;
    var key=(o.grupo||'')+'||'+nome;
    var a=(bySub[key]=bySub[key]||{grupo:o.grupo,nome:nome,oper:0,qtd:0,teor:0,refugo:0});
    a.oper+=kNum(o.setup_real_min)+kNum(o.prod_real_min);
    var q=kNum(o.qtd_real); a.qtd+=q;
    a.teor+=kNum(o.prod_real_min)/60*kNum(o.vel_est);
    a.refugo+=Math.max(0,q-kBase(o));
  });
  var subs=[],gOper=0,gDisp=0,gQtd=0,gTeor=0,gRef=0;
  Object.keys(bySub).forEach(function(k){
    var a=bySub[k], h=dispMap[k];
    if(h==null||!(h>0))return; // sem horas cadastradas -> fora do OEE
    var dispMin=h*60*diasUteis;
    var disp=dispMin>0?a.oper/dispMin:0;
    var perf=a.teor>0?a.qtd/a.teor:0;
    var qual=a.qtd>0?(a.qtd-a.refugo)/a.qtd:0;
    var oee=Math.min(disp,1)*Math.min(perf,1)*Math.min(qual,1);
    subs.push({grupo:a.grupo,nome:a.nome,disp:disp,perf:perf,qual:qual,oee:oee});
    gOper+=a.oper; gDisp+=dispMin; gQtd+=a.qtd; gTeor+=a.teor; gRef+=a.refugo;
  });
  subs.sort(function(a,b){return b.oee-a.oee;});
  if(!subs.length)return {subs:[],geral:null,diasUteis:diasUteis};
  var gd=gDisp>0?gOper/gDisp:0, gp=gTeor>0?gQtd/gTeor:0, gq=gQtd>0?(gQtd-gRef)/gQtd:0;
  var geral={disp:gd,perf:gp,qual:gq,oee:Math.min(gd,1)*Math.min(gp,1)*Math.min(gq,1)};
  return {subs:subs,geral:geral,diasUteis:diasUteis};
}
function kPctN(x){ return kFmt((Number(x)||0)*100)+'%'; }
function kOeeCor(v){ v=Number(v)||0; return v>=0.85?'var(--ok)':(v>=0.65?'var(--warn)':'var(--danger)'); }
// painel OEE (barra geral + fatores + tabela por sub). Degrada com estado vazio.
function kpiPainelOEE(oee){
  if(!window._dispReady)return kpiEmpty('OEE requer cadastro de horas','Cadastre as horas disponíveis/dia por sub-máquina na aba Máquinas (requer a migration 42_). Aí o OEE aparece aqui.','pulse');
  if(!oee||!oee.geral){
    if(oee&&oee.diasUteis<=0)return kpiEmpty('Sem dias úteis no período','O período selecionado não tem dias úteis (seg–sex) para calcular o tempo disponível.','pulse');
    return kpiEmpty('Sem horas cadastradas no período','Nenhuma sub-máquina com apontamento no período tem horas/dia cadastradas. Preencha na aba Máquinas.','pulse');
  }
  var g=oee.geral;
  var fator=function(lbl,v,key){ return '<div style="flex:1;min-width:92px;background:var(--bg3);border-radius:9px;padding:9px 11px"><div style="font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;color:var(--text3);font-weight:600;display:flex;align-items:center;gap:5px">'+lbl+(key?kHelpModal(key):'')+'</div><div style="font-size:18px;font-weight:800;margin-top:2px;color:'+kOeeCor(v)+'">'+kPctN(v)+'</div></div>'; };
  var top='<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:14px">'+
    '<div style="flex:0 0 auto"><div style="font-size:40px;font-weight:800;letter-spacing:-.02em;color:'+kOeeCor(g.oee)+'">'+kPctN(g.oee)+'</div>'+
      '<div style="font-size:11px;color:var(--text3);display:flex;align-items:center;gap:5px">OEE geral · '+oee.diasUteis+' dias úteis'+kHelpModal('oee')+'</div></div>'+
    '<div style="flex:1;display:flex;gap:10px;flex-wrap:wrap;min-width:260px">'+fator('Disponibilidade',g.disp,'disp')+fator('Performance',g.perf,'perf')+fator('Aproveit. material',g.qual,'qual')+'</div></div>';
  var linhas=oee.subs.map(function(s){
    return '<tr><td class="l">'+apEsc(kGnome(s.grupo))+' · '+apEsc(s.nome)+'</td>'+
      '<td>'+kPctN(s.disp)+'</td><td>'+kPctN(s.perf)+'</td><td>'+kPctN(s.qual)+'</td>'+
      '<td style="font-weight:800;color:'+kOeeCor(s.oee)+'">'+kPctN(s.oee)+'</td></tr>';
  }).join('');
  var tbl='<div class="ktbl-card kpi-scroll"><table><thead><tr><th class="l">Sub-máquina</th><th>Disponib.</th><th>Perform.</th><th>Aprov. material</th><th>OEE</th></tr></thead><tbody>'+linhas+'</tbody></table></div>';
  return top+tbl;
}
// janela do período anterior (mesmo comprimento, imediatamente antes). null se indefinido (tudo).
function kpiPeriodoAnterior(per){
  if(!per||per.de==null)return null;
  var ate=per.ate!=null?per.ate:Date.now(), len=ate-per.de;
  if(len<=0)return null;
  return {de:per.de-len, ate:per.de};
}
// badge comparativo entre atual e anterior (menor=melhor opcional). Sem anterior -> badge neutro de contexto.
function kpiCompBadge(atual,anterior,temAnterior,menorMelhor,unidadeTempo){
  if(!temAnterior)return {cls:'neutral',txt:'—',ctx:'sem base anterior'};
  if(anterior===0){ if(atual===0)return {cls:'neutral',txt:'estável',ctx:'vs período anterior'}; return {cls:(menorMelhor?'down':'up'),arrow:kArrow(!menorMelhor),txt:'novo',ctx:'vs período anterior'}; }
  var d=(atual-anterior)/Math.abs(anterior)*100;
  var sobe=d>=0, bom=menorMelhor?!sobe:sobe;
  return {cls:bom?'up':'down',arrow:kArrow(sobe),txt:(sobe?'+':'')+kFmt(d)+'%',ctx:'vs período anterior'};
}
// série diária (metros reais x previstos + aproveitamento) a partir das ops filtradas
function kpiSerieDias(rows){
  var byDia={};
  rows.forEach(function(o){ var ts=kpiDataRef(o); if(ts==null||isNaN(ts))return; var d=new Date(ts); var key=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
    var a=(byDia[key]=byDia[key]||{key:key,real:0,prev:0,rodando:0,par:0}); a.real+=kNum(o.qtd_real); a.prev+=kRodar(o); a.rodando+=kNum(o.setup_real_min)+kNum(o.prod_real_min); a.par+=kNum(o.parada_min); });
  var arr=Object.keys(byDia).sort().map(function(k){ var a=byDia[k]; var dd=a.key.slice(8)+'/'+a.key.slice(5,7); a.lbl=dd; a.apro=(a.rodando+a.par)>0?(a.rodando/(a.rodando+a.par)*100):null; return a; });
  return arr.slice(-14);
}
// gráfico de barras agrupadas (real x previsto) — divs responsivos, sem libs
function kpiChartProducao(serie){
  if(!serie.length)return kpiEmpty('Sem produção no período','Os apontamentos de produção aparecerão aqui assim que houver metros lançados.','chart');
  var max=0; serie.forEach(function(d){ max=Math.max(max,d.real,d.prev); }); if(max<=0)max=1;
  var cols=serie.map(function(d){
    var hr=Math.max(2,Math.round(d.real/max*100)), hp=Math.max(2,Math.round(d.prev/max*100));
    return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;min-width:0" title="'+apEsc(d.lbl)+' · real '+kFmt(d.real)+' m · previsto '+kFmt(d.prev)+' m">'+
      '<div style="flex:1;display:flex;align-items:flex-end;gap:3px;width:100%;justify-content:center">'+
        '<div style="width:42%;max-width:16px;height:'+hr+'%;background:var(--accent);border-radius:4px 4px 0 0"></div>'+
        '<div style="width:42%;max-width:16px;height:'+hp+'%;background:color-mix(in srgb,var(--text3) 32%,transparent);border-radius:4px 4px 0 0"></div>'+
      '</div>'+
      '<div style="font-size:10px;color:var(--text3);white-space:nowrap">'+apEsc(d.lbl)+'</div></div>';
  }).join('');
  var leg='<div style="display:flex;gap:16px;justify-content:flex-end;font-size:11.5px;color:var(--text3);margin-bottom:8px">'+
    '<span style="display:inline-flex;align-items:center;gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:var(--accent);display:inline-block"></i>Real</span>'+
    '<span style="display:inline-flex;align-items:center;gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:color-mix(in srgb,var(--text3) 32%,transparent);display:inline-block"></i>Previsto</span></div>';
  return leg+'<div style="display:flex;align-items:stretch;gap:6px;height:210px">'+cols+'</div>';
}
// donut de paradas por motivo (SVG) + legenda
function kpiChartParadas(parArr,totalMin){
  if(!parArr.length)return kpiEmpty('Nenhuma parada registrada','Quando houver paradas apontadas, o detalhamento por motivo aparece aqui.','donut');
  var r=52, cx=70, cy=70, C=2*Math.PI*r, off=0, segs='';
  parArr.forEach(function(p,i){ var frac=totalMin>0?(p.min/totalMin):0; var len=frac*C; var col=KPI_PALETA[i%KPI_PALETA.length];
    segs+='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="'+col+'" stroke-width="16" stroke-dasharray="'+len+' '+(C-len)+'" stroke-dashoffset="'+(-off)+'" transform="rotate(-90 '+cx+' '+cy+')"></circle>';
    off+=len; });
  var leg=parArr.map(function(p,i){ var col=KPI_PALETA[i%KPI_PALETA.length]; var pct=totalMin>0?(p.min/totalMin*100):0;
    return '<div class="kleg"><span class="kl-dot" style="background:'+col+'"></span><span class="kl-nome">'+apEsc(p.motivo)+'</span><span class="kl-pct">'+kFmt(pct)+'%</span><span class="kl-val">'+kHM(p.min)+'</span></div>'; }).join('');
  var donut='<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">'+
    '<div style="position:relative;width:140px;height:140px;flex:none">'+
      '<svg viewBox="0 0 140 140" width="140" height="140">'+segs+'</svg>'+
      '<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">'+
        '<div style="font-size:18px;font-weight:800">'+kHM(totalMin)+'</div><div style="font-size:10px;color:var(--text3)">Total de paradas</div></div>'+
    '</div><div style="flex:1;min-width:150px">'+leg+'</div></div>';
  return donut;
}
// aproveitamento de tempo (rodando vs paradas) + tendência diária — métrica REAL do apontamento (não é OEE)
function kpiChartAproveitamento(serie,aproAtual){
  if(aproAtual==null)return kpiEmpty('Aproveitamento indisponível','Depende de tempo rodando e paradas apontadas no período. OEE/Disponibilidade completos exigem turnos (fase 2).','pulse');
  var pts=serie.filter(function(d){return d.apro!=null;});
  var big='<div style="font-size:34px;font-weight:800;letter-spacing:-.02em">'+kFmt(aproAtual)+'<span style="font-size:18px">%</span></div>'+
    '<div style="font-size:11px;color:var(--text3);margin-top:2px">tempo rodando ÷ (rodando + paradas)</div>';
  var spark='';
  if(pts.length>=2){
    var W=100,H=40,min=100,max=0; pts.forEach(function(d){min=Math.min(min,d.apro);max=Math.max(max,d.apro);}); if(max-min<1){max=Math.min(100,max+1);min=Math.max(0,min-1);}
    var step=W/(pts.length-1);
    var line=pts.map(function(d,i){ var x=i*step, y=H-((d.apro-min)/(max-min))*H; return (i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1); }).join(' ');
    var last=pts[pts.length-1], lx=(pts.length-1)*step, ly=H-((last.apro-min)/(max-min))*H;
    spark='<div style="margin-top:14px"><svg viewBox="0 0 100 44" width="100%" height="56" preserveAspectRatio="none">'+
      '<path d="'+line+' L'+W+' '+H+' L0 '+H+' Z" fill="color-mix(in srgb,var(--ok) 14%,transparent)" stroke="none"></path>'+
      '<path d="'+line+'" fill="none" stroke="var(--ok)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"></path>'+
      '<circle cx="'+lx.toFixed(1)+'" cy="'+ly.toFixed(1)+'" r="2.4" fill="var(--ok)"></circle></svg>'+
      '<div style="font-size:10.5px;color:var(--text4);margin-top:2px">Tendência por dia ('+pts.length+' dias)</div></div>';
  }
  return big+spark;
}
// ranking de máquinas com barras horizontais + detalhe expansível
function kpiRankingMaquinas(maqArr){
  if(!maqArr.length)return kpiEmpty('Sem produção por máquina','O ranking aparece quando houver apontamentos no período/seleção.','cog');
  var maxProd=0; maqArr.forEach(function(a){ maxProd=Math.max(maxProd,a.prod); }); if(maxProd<=0)maxProd=1;
  return '<div class="krk">'+maqArr.map(function(a,i){
    var dReal=a.qtd-a.base, velReal=a.prod>0?(a.qtd/a.prod*60):0, velPrev=a.velN>0?(a.velSum/a.velN):0;
    var efic=a.prod>0?(a.prodEst/a.prod*100):null; // aderência: estimado ÷ real (>=100% = no prazo/estimativa ou melhor)
    var ec=efic==null?'var(--text3)':(efic>=90?'var(--ok)':(efic>=75?'var(--warn)':'var(--danger)'));
    var pctR=a.base>0?(dReal/a.base*100):0;
    var bw=Math.max(3,Math.round(a.prod/maxProd*100));
    var id='rk'+i;
    var det='<div class="krk-det" id="'+id+'-d" style="display:none"><div class="ktbl-card kpi-scroll" style="overflow:auto"><table style="width:max-content;min-width:100%"><thead><tr>'+
      '<th class="l">Métrica</th><th>Setup</th><th>Produção real/est.</th><th>Desvio prod.</th><th>Produzido real/est.</th><th>Desp. real</th><th>Desp. setup real/est</th><th>Vel. méd/prev</th></tr></thead><tbody>'+
      '<tr><td class="l">'+apEsc(kGnome(a.grupo))+' · '+apEsc(a.maquina)+'</td>'+
      '<td>'+kHM(a.setup)+'</td><td>'+kHM(a.prod)+' / '+kHM(a.prodEst)+'</td>'+
      '<td>'+((a.prod-a.prodEst)>=0?'+':'')+fmtMin(a.prod-a.prodEst)+'</td>'+
      '<td>'+kFmt(a.qtd)+' / '+kFmt(a.rodar)+'</td>'+
      '<td>'+(dReal>=0?'+':'')+kFmt(dReal)+' m</td>'+
      '<td>'+kFmt(a.despS)+' / '+kFmt(a.despSEst)+'</td>'+
      '<td>'+kFmt(velReal)+' / '+kFmt(velPrev)+'</td></tr></tbody></table></div></div>';
    return '<div class="krk-row" id="'+id+'" onclick="kpiToggleRk(\''+id+'\')">'+
      '<div class="krk-nome"><span class="kdot" style="background:'+ec+'"></span><span>'+apEsc(kGnome(a.grupo))+' · '+apEsc(a.maquina)+'</span></div>'+
      '<div class="krk-bar"><i style="width:'+bw+'%"></i></div>'+
      '<div style="display:flex;align-items:center;gap:14px">'+
        '<div class="krk-meta"><span>Tempo rod. <b>'+kHM(a.prod)+'</b></span><span>Prod. <b>'+kFmt(a.qtd)+' m</b></span><span>Desp. <b>'+(pctR>=0?'+':'')+kFmt(pctR)+'%</b></span></div>'+
        '<div class="krk-ef" style="color:'+ec+'">'+(efic==null?'—':kFmt(efic)+'%')+'</div>'+
        '<span class="krk-chev"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></span>'+
      '</div></div>'+det;
  }).join('')+'</div>';
}
function kpiToggleRk(id){ var row=document.getElementById(id), det=document.getElementById(id+'-d'); if(!det)return; var open=det.style.display==='none'; det.style.display=open?'block':'none'; if(row)row.classList.toggle('open',open); }
function kpiLimparFiltros(){
  var p=document.getElementById('kpi-periodo'); if(p)p.value='7';
  ['kpi-grupo','kpi-maquina','kpi-operador','kpi-cliente'].forEach(function(id){ var e=document.getElementById(id); if(e)e.value=''; });
  var o=document.getElementById('kpi-os'); if(o)o.value='';
  var de=document.getElementById('kpi-de'), ate=document.getElementById('kpi-ate'); if(de){de.style.display='none';de.value='';} if(ate){ate.style.display='none';ate.value='';}
  renderKpiTabelas();
}
function kpiExportar(){
  if(typeof XLSX==='undefined'){ alert('Exportação indisponível (biblioteca XLSX não carregada).'); return; }
  var ex=window._kpiExport; if(!ex){ alert('Nada para exportar ainda.'); return; }
  try{
    var wb=XLSX.utils.book_new();
    Object.keys(ex).forEach(function(nome){ var aoa=ex[nome]; if(!aoa||!aoa.length)return; var ws=XLSX.utils.aoa_to_sheet(aoa); XLSX.utils.book_append_sheet(wb,ws,nome.slice(0,31)); });
    if(!wb.SheetNames.length){ alert('Sem dados no período/seleção para exportar.'); return; }
    var hoje=new Date().toISOString().slice(0,10);
    XLSX.writeFile(wb,'kpis_producao_'+hoje+'.xlsx');
  }catch(e){ alert('Falha ao exportar: '+(e.message||e)); }
}
// ===== Relatórios em PDF (impressão do navegador — sem biblioteca) =====
function pdfLogo(){ var i=document.querySelector('.app-topbar img')||document.querySelector('.header img'); return (i&&i.src)||''; }
function pdfDoc(titulo,sub,corpo){
  var logo=pdfLogo();
  var css='*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#222;font-size:12px;background:#fff}'+
    '.rpt{max-width:1000px;margin:0 auto;padding:26px 32px}'+
    '.rpt-head{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #C52E35;padding-bottom:13px;margin-bottom:16px}'+
    '.rpt-head img{height:42px}.rpt-head .rh-tit{text-align:right}.rpt-head h1{font-size:19px;color:#C52E35;font-weight:800;letter-spacing:-.01em}.rpt-head .rh-sub{font-size:11px;color:#666;margin-top:3px}'+
    '.rpt-filtros{background:#f6f6f7;border:1px solid #e3e3e5;border-radius:8px;padding:9px 13px;font-size:11px;color:#444;margin-bottom:16px;display:flex;flex-wrap:wrap;gap:3px 20px}.rpt-filtros b{color:#111}'+
    '.rpt h2{font-size:13px;color:#C52E35;font-weight:700;margin:18px 0 8px;padding-bottom:4px;border-bottom:1px solid #eee}'+
    '.rpt-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-bottom:6px}'+
    '.rpt-card{border:1px solid #e3e3e5;border-radius:8px;padding:9px 11px}.rpt-card .c-l{font-size:9px;text-transform:uppercase;letter-spacing:.03em;color:#888;font-weight:700}.rpt-card .c-v{font-size:18px;font-weight:800;margin-top:2px}.rpt-card .c-s{font-size:9px;color:#999;margin-top:2px}'+
    'table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:6px}th,td{padding:6px 8px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap}'+
    'th{background:#f6f6f7;color:#555;font-size:9px;text-transform:uppercase;letter-spacing:.03em;font-weight:700}th.l,td.l{text-align:left}tbody tr:nth-child(even) td{background:#fbfbfb}'+
    '.rpt-oee{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:8px}.rpt-oee .oee-big{font-size:30px;font-weight:800;color:#C52E35}.rpt-oee .oee-f{border:1px solid #e3e3e5;border-radius:8px;padding:7px 11px}.rpt-oee .oee-f .f-l{font-size:9px;text-transform:uppercase;color:#888;font-weight:700}.rpt-oee .oee-f .f-v{font-size:15px;font-weight:800}'+
    '.rpt-obs .o-item{border-left:3px solid #C52E35;background:#faf2f2;border-radius:0 6px 6px 0;padding:7px 10px;margin-bottom:6px;font-size:11px}.rpt-obs .o-meta{font-size:9px;color:#888;margin-bottom:2px}'+
    '.rpt-foot{margin-top:22px;border-top:1px solid #eee;padding-top:8px;font-size:9px;color:#aaa;display:flex;justify-content:space-between}'+
    '@media print{@page{margin:12mm}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.rpt{padding:0;max-width:none}h2,tr,.rpt-card,.o-item{break-inside:avoid}}';
  var agora=new Date(), dt=agora.toLocaleDateString('pt-BR')+' '+agora.toLocaleTimeString('pt-BR').slice(0,5);
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>'+apEsc(titulo)+'</title><style>'+css+'</style></head><body><div class="rpt">'+
    '<div class="rpt-head">'+(logo?'<img src="'+logo+'" alt="">':'<div></div>')+'<div class="rh-tit"><h1>'+apEsc(titulo)+'</h1><div class="rh-sub">'+apEsc(sub||'')+'</div></div></div>'+
    corpo+
    '<div class="rpt-foot"><span>PCP · Monitoramento de Produção</span><span>Gerado em '+apEsc(dt)+'</span></div>'+
    '</div></body></html>';
}
function pdfAbrir(titulo,sub,corpo){
  // Imprime via iframe invisível na própria página (NÃO abre aba/janela nova).
  // Antes usava window.open: a janela de impressão separada ficava "presa" à aba
  // principal e travava o painel até ser fechada. Mesmo fix do imprimirFiltro.
  var docHtml=pdfDoc(titulo,sub,corpo);
  var antigo=document.getElementById('iframe-pdf');
  if(antigo)antigo.parentNode.removeChild(antigo);
  var iframe=document.createElement('iframe');
  iframe.id='iframe-pdf';
  iframe.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(iframe);
  var doc=iframe.contentWindow.document;
  doc.open();doc.write(docHtml);doc.close();
  var jaImprimiu=false;
  function imprimirEremover(){
    if(jaImprimiu)return;
    jaImprimiu=true;
    try{iframe.contentWindow.focus();iframe.contentWindow.print();}catch(e){}
    setTimeout(function(){if(iframe.parentNode)iframe.parentNode.removeChild(iframe);},500);
  }
  iframe.onload=imprimirEremover;
  setTimeout(imprimirEremover,500);
}
function pdfCard(l,v,s){ return '<div class="rpt-card"><div class="c-l">'+apEsc(l)+'</div><div class="c-v">'+apEsc(v)+'</div>'+(s?'<div class="c-s">'+apEsc(s)+'</div>':'')+'</div>'; }
// SEGURANÇA: escapa TODO valor da célula (dados vindos do banco — descrição, cliente, motivo,
// nome de MP/máquina). Os callers passam só texto/números, nunca HTML confiável.
function pdfTabela(headers,rows){
  if(!rows.length)return '<div style="font-size:11px;color:#999;padding:6px 0">Sem dados no período/seleção.</div>';
  return '<table><thead><tr>'+headers.map(function(h){return '<th'+(h.l?' class="l"':'')+'>'+apEsc(h.t)+'</th>';}).join('')+'</tr></thead><tbody>'+
    rows.map(function(r){return '<tr>'+r.map(function(c,i){return '<td'+(headers[i]&&headers[i].l?' class="l"':'')+'>'+apEsc(c)+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table>';
}
function pdfFiltrosHtml(f){
  return '<div class="rpt-filtros"><span><b>Período:</b> '+apEsc(f.periodo)+'</span><span><b>Grupo:</b> '+apEsc(f.grupo)+'</span><span><b>Máquina:</b> '+apEsc(f.maquina)+'</span><span><b>Operador:</b> '+apEsc(f.operador)+'</span><span><b>Cliente:</b> '+apEsc(f.cliente)+'</span>'+(f.os?'<span><b>OS:</b> '+apEsc(f.os)+'</span>':'')+'</div>';
}
function pdfRelatorioGeral(){
  var R=window._kpiReport; if(!R){ alert('Abra a aba KPIs e aguarde carregar os dados.'); return; }
  var c=R.cards;
  var cards='<div class="rpt-cards">'+
    pdfCard('Tempo rodando',kHM(c.rodando),'setup '+kHM(c.setup)+' + prod '+kHM(c.prod))+
    pdfCard('Paradas',kHM(c.par),kFmt(c.pctPar)+'% do tempo')+
    pdfCard('Produzido',kFmt(c.qtd)+' m',c.nOs+' OS · líq. '+kFmt(c.base)+' m')+
    pdfCard('Desperdício real',(c.despReal>=0?'+':'')+kFmt(c.despReal)+' m',(c.base>0?kFmt(c.despReal/c.base*100)+'% a mais que o líquido':''))+
    pdfCard('Desvio produção',(c.desvio>=0?'+':'')+fmtMin(c.desvio),'tempo real × estimado')+
    pdfCard('Desp. setup',kFmt(c.despS)+' m','estim. '+kFmt(c.despSEst)+' m')+
  '</div>';
  var maq=pdfTabela([{t:'Máquina',l:true},{t:'Ops'},{t:'Setup'},{t:'Produção r/e'},{t:'Produzido r/e'},{t:'Desp. real'},{t:'Vel. méd/prev'}],
    R.maqArr.map(function(a){ var velReal=a.prod>0?(a.qtd/a.prod*60):0, velPrev=a.velN>0?(a.velSum/a.velN):0;
      return [kGnome(a.grupo)+' · '+a.maquina,String(a.n),kHM(a.setup),kHM(a.prod)+' / '+kHM(a.prodEst),kFmt(a.qtd)+' / '+kFmt(a.rodar),(a.qtd-a.base>=0?'+':'')+kFmt(a.qtd-a.base)+' m',kFmt(velReal)+' / '+kFmt(velPrev)]; }));
  var oeeHtml='';
  if(R.oee&&R.oee.geral){ var g=R.oee.geral;
    oeeHtml='<h2>OEE / Disponibilidade</h2><div class="rpt-oee"><div class="oee-big">'+kPctN(g.oee)+'</div>'+
      '<div class="oee-f"><div class="f-l">Disponibilidade</div><div class="f-v">'+kPctN(g.disp)+'</div></div>'+
      '<div class="oee-f"><div class="f-l">Performance</div><div class="f-v">'+kPctN(g.perf)+'</div></div>'+
      '<div class="oee-f"><div class="f-l">Aproveit. material</div><div class="f-v">'+kPctN(g.qual)+'</div></div></div>'+
      pdfTabela([{t:'Sub-máquina',l:true},{t:'Disponib.'},{t:'Perform.'},{t:'Aprov. mat.'},{t:'OEE'}], R.oee.subs.map(function(s){return [kGnome(s.grupo)+' · '+s.nome,kPctN(s.disp),kPctN(s.perf),kPctN(s.qual),kPctN(s.oee)];}));
  }
  var par=pdfTabela([{t:'Motivo',l:true},{t:'Ocorrências'},{t:'Tempo'}], R.parArr.map(function(p){return [p.motivo,String(p.n),kHM(p.min)];}));
  var matHtml='';
  if(R.matArr.length){ var pf=R.podeFin;
    matHtml='<h2>Matéria-prima'+(pf?' (custo de produção)':'')+'</h2>'+pdfTabela(
      pf?[{t:'Matéria-prima',l:true},{t:'OS'},{t:'m² estim.'},{t:'m² rodado'},{t:'Custo bruto'},{t:'ICMS'},{t:'IPI'}]:[{t:'Matéria-prima',l:true},{t:'OS'},{t:'m² estim.'},{t:'m² rodado'}],
      R.matArr.map(function(a){return pf?[a.nome,String(a.nOs),kFmt(a.m2Est),kFmt(a.m2Real),kBRL(a.custo),kBRL(a.icms),kBRL(a.ipi)]:[a.nome,String(a.nOs),kFmt(a.m2Est),kFmt(a.m2Real)];})); }
  var os=pdfTabela([{t:'OS',l:true},{t:'Cliente',l:true},{t:'Produto',l:true},{t:'Estimado (m)'},{t:'Real (m)'},{t:'Desvio'},{t:'Desvio %'}],
    R.osDesvio.slice(0,25).map(function(a){var dp=kNum(a.dPrev);return [a.pedido+'-'+a.item,a.cliente||'—',kDescCurta(a.desc),kFmt(a.rodar),kFmt(a.qtd),(dp>=0?'+':'')+kFmt(dp),(a._pct>=0?'+':'')+kFmt(a._pct)+'%'];}));
  var corpo=pdfFiltrosHtml(R.filtros)+'<h2>Indicadores do período</h2>'+cards+
    '<h2>Desempenho por máquina</h2>'+maq+oeeHtml+
    '<h2>Paradas por motivo</h2>'+par+matHtml+
    '<h2>OS com maior desvio de produção</h2>'+os;
  pdfAbrir('Relatório de Produção','Resumo dos indicadores pelo período e filtros aplicados',corpo);
}
async function pdfRelatorioOperador(){
  var opEl=document.getElementById('kpi-operador'); var opId=opEl?opEl.value:'';
  if(!opId){ alert('Selecione um operador no filtro (no topo) para gerar o relatório dele.'); return; }
  var nome=KPI_NOMES[opId]||'—', per=kpiPeriodo();
  var ops=KPI_OPS.filter(function(o){ return o.operador_id===opId && kpiNoPeriodo(kpiDataRef(o),per); });
  if(!ops.length){ alert('Sem apontamentos desse operador no período selecionado.'); return; }
  // Lote (§36 fase 3): os TOTAIS (cards, comparativo, velocidade) contam a passada UMA vez (pelo líder);
  // a lista "Ordens produzidas" mostra cada OS (real inteiro do líder). Membros já vêm com o operador/
  // data do líder (kpiLoteApropriar), por isso entram no filtro deste operador.
  var _lm=function(o){ return o&&o._lote&&!o._loteLider&&!o._loteRateado; };
  var sSetup=0,sSetupEst=0,sProd=0,sProdEst=0,sPar=0,sQtd=0,sRodar=0,osSet={},velDen=0,velNomNum=0;
  ops.forEach(function(o){ osSet[o.pedido+'-'+o.item]=1; });
  ops.filter(function(o){return !_lm(o);}).forEach(function(o){ sSetup+=kNum(o.setup_real_min); sSetupEst+=kNum(o.setup_est_min); sProd+=kNum(o.prod_real_min); sProdEst+=kNum(o.prod_est_min); sPar+=kNum(o.parada_min); sQtd+=kNum(o.qtd_real); sRodar+=kRodar(o); velDen+=kNum(o.prod_real_min); velNomNum+=kNum(o.prod_real_min)*kNum(o.vel_est); });
  var velMed=velDen>0?(sQtd/velDen*60):0, velNom=velDen>0?(velNomNum/velDen):0;
  var cards='<div class="rpt-cards">'+
    pdfCard('Horas produtivas',kHM(sProd),'tempo rodando (sem setup)')+
    pdfCard('Setup',kHM(sSetup),'tempo de acerto')+
    pdfCard('Paradas',kHM(sPar),'tempo parado')+
    pdfCard('Metros',kFmt(sQtd)+' m','produzidos')+
    pdfCard('Ordens',String(Object.keys(osSet).length),'OS que produziu')+
    pdfCard('Velocidade média',kFmt(velMed)+' /h','produção ÷ tempo')+
  '</div>';
  // comparativo real × estimado (desempenho do operador)
  var dPct=function(r,e){ return e>0?(' ('+((r-e)>=0?'+':'')+kFmt((r-e)/e*100)+'%)'):''; };
  var dT=function(r,e){ return ((r-e)>=0?'+':'')+fmtMin(r-e)+dPct(r,e); };
  var dM=function(r,e){ return ((r-e)>=0?'+':'')+kFmt(r-e)+' m'+dPct(r,e); };
  var dV=function(r,e){ return e>0?(((r-e)>=0?'+':'')+kFmt((r-e)/e*100)+'%'):'—'; };
  var comp=pdfTabela([{t:'Métrica',l:true},{t:'Real'},{t:'Estimado'},{t:'Desvio'}],[
    ['Setup (tempo)',kHM(sSetup),kHM(sSetupEst),dT(sSetup,sSetupEst)],
    ['Produção (tempo)',kHM(sProd),kHM(sProdEst),dT(sProd,sProdEst)],
    ['Metros produzidos',kFmt(sQtd)+' m',kFmt(sRodar)+' m (previsto)',dM(sQtd,sRodar)],
    ['Velocidade média',kFmt(velMed)+' /h',kFmt(velNom)+' /h (nominal)',dV(velMed,velNom)]
  ]);
  // paradas por motivo do operador
  var pmt={}; KPI_PARADAS.forEach(function(d){ if(d.operador_id!==opId)return; var ts=d.inicio?new Date(d.inicio).getTime():null; if(!kpiNoPeriodo(ts,per))return; var mo=d.motivo||'(sem motivo)'; var a=(pmt[mo]=pmt[mo]||{motivo:mo,n:0,min:0}); a.n++; a.min+=kNum(d.minutos); });
  var parRows=Object.keys(pmt).map(function(k){return pmt[k];}).sort(function(a,b){return b.min-a.min;}).map(function(a){return [a.motivo,String(a.n),kHM(a.min)];});
  var par=pdfTabela([{t:'Motivo',l:true},{t:'Ocorrências'},{t:'Tempo'}],parRows);
  // OS que produziu (com real/estimado + velocidade real × nominal)
  var pos={}; ops.forEach(function(o){ var k=o.pedido+'-'+o.item; var a=(pos[k]=pos[k]||{pedido:o.pedido,item:o.item,desc:o.descricao||'',setup:0,setupEst:0,prod:0,prodEst:0,qtd:0,rodar:0,vnum:0,vden:0}); a.setup+=kNum(o.setup_real_min); a.setupEst+=kNum(o.setup_est_min); a.prod+=kNum(o.prod_real_min); a.prodEst+=kNum(o.prod_est_min); a.qtd+=kNum(o.qtd_real); a.rodar+=kRodar(o); a.vnum+=kNum(o.prod_real_min)*kNum(o.vel_est); a.vden+=kNum(o.prod_real_min); });
  var osRows=Object.keys(pos).map(function(k){return pos[k];}).map(function(a){ var vr=a.vden>0?(a.qtd/a.vden*60):0, vn=a.vden>0?(a.vnum/a.vden):0;
    return [a.pedido+'-'+a.item,kDescCurta(a.desc),kHM(a.setup)+' / '+kHM(a.setupEst),kHM(a.prod)+' / '+kHM(a.prodEst),kFmt(a.qtd)+' / '+kFmt(a.rodar),kFmt(vr)+' / '+kFmt(vn)]; });
  var os=pdfTabela([{t:'OS',l:true},{t:'Produto',l:true},{t:'Setup r/e'},{t:'Produção r/e'},{t:'Metros r/prev'},{t:'Vel. real/nom'}],osRows);
  // observações registradas pelo operador no período (consulta de leitura)
  var obsHtml='<div style="font-size:11px;color:#999;padding:4px 0">Nenhuma observação registrada no período.</div>';
  try{
    var ra=await supabaseClient.from('apontamentos').select('operacao_id,ts,motivo').eq('tipo','observacao').eq('operador_id',opId).order('ts',{ascending:true});
    if(ra&&!ra.error){
      var opById={}; KPI_OPS.forEach(function(o){ opById[o.operacao_id]=o; });
      var lista=(ra.data||[]).filter(function(a){ var ts=a.ts?new Date(a.ts).getTime():null; return kpiNoPeriodo(ts,per)&&(a.motivo||'').trim(); });
      if(lista.length){ obsHtml='<div class="rpt-obs">'+lista.map(function(a){ var o=opById[a.operacao_id]; var ctx=o?((o.pedido+'-'+o.item)+' · '+kGnome(o.grupo)+(o.maquina?(' · '+o.maquina):'')):''; var dt=a.ts?new Date(a.ts).toLocaleString('pt-BR').slice(0,16):'';
        return '<div class="o-item"><div class="o-meta">'+apEsc(dt)+(ctx?(' · '+apEsc(ctx)):'')+'</div>'+apEsc(a.motivo)+'</div>'; }).join('')+'</div>'; }
    }
  }catch(e){ obsHtml='<div style="font-size:11px;color:#c0392b;padding:4px 0">Não foi possível carregar as observações.</div>'; }
  var plSel=document.getElementById('kpi-periodo'); var perTxt=plSel?plSel.options[plSel.selectedIndex].text:'';
  var corpo='<div class="rpt-filtros"><span><b>Operador:</b> '+apEsc(nome)+'</span><span><b>Período:</b> '+apEsc(perTxt)+'</span></div>'+
    '<h2>Resumo do operador</h2>'+cards+
    '<h2>Comparativo real × estimado</h2>'+comp+
    '<div style="font-size:9.5px;color:#999;margin:-2px 0 6px">Desvio no tempo: positivo = demorou mais que o estimado. Metros: real × previsto a rodar. Velocidade: real × nominal da máquina.</div>'+
    '<h2>Paradas por motivo</h2>'+par+
    '<h2>Ordens produzidas <span style="font-size:10px;font-weight:400;color:#999">(real / estimado · vel. real / nominal)</span></h2>'+os+
    '<h2>Observações registradas nos apontamentos</h2>'+obsHtml;
  pdfAbrir('Relatório de Desempenho — '+nome,'Avaliação do operador no período',corpo);
}
// ===== Tempo "EM ANDAMENTO" (período Hoje) — só cards Tempo rodando e Paradas =====
// A view v_operacao_kpi só conta blocos FECHADOS (dur_apont casa inicio↔fim). Para uma OS
// com produção AINDA ABERTA (sem prod_fim) a view dá prod_real_min = 0 − paradas fechadas
// (pode ser NEGATIVO). Então, SÓ no frontend e SÓ no período "Hoje", calculamos setup/produção/
// parada dos itens abertos DIRETO do log (até agora, sempre ≥0) e usamos ISSO no lugar dos
// minutos da view para esses itens. A view, OEE e Performance ficam intactos (dado finalizado).
// Guarda: o SEGMENTO aberto atual com mais de 12h é tratado como esquecido e NÃO é somado.
var KPI_LIVE_CAP_MS=12*3600*1000;
// Percorre o log (espelha aplicar_apontamento) e acumula minutos por fase até 'nowMs'.
// Devolve {aberto, setupMin, prodMin, parMin}. Fecha o estado aberto em nowMs (com a guarda).
function kpiLiveBuckets(events, nowMs){
  var estado='aguardando', fase=null, since=null, setup=0, prod=0, par=0;
  function soma(t){ if(since==null)return; var d=t-since; if(d<0)d=0;
    if(estado==='em_setup')setup+=d; else if(estado==='em_producao')prod+=d; else if(estado==='parado')par+=d; }
  (events||[]).forEach(function(e){ var t=e.ts;
    switch(e.tipo){
      case 'setup_inicio': soma(t); estado='em_setup'; fase='setup'; since=t; break;
      case 'setup_fim': soma(t); estado='setup_ok'; since=null; break;
      case 'prod_inicio': soma(t); estado='em_producao'; fase='prod'; since=t; break;
      case 'prod_fim': soma(t); estado='finalizada'; since=null; break;
      case 'parada_inicio': soma(t); estado='parado'; since=t; break;
      case 'parada_fim': soma(t); estado=(fase==='prod')?'em_producao':'em_setup'; since=t; break;
      case 'reabertura': soma(t); estado='aguardando'; fase=null; since=null; break;
      default: break; // lancamento/setup_lancamento/observacao/validada: não mudam o estado
    }
  });
  var aberto=(estado==='em_setup'||estado==='em_producao'||estado==='parado');
  if(aberto && since!=null){ var d=nowMs-since; if(d>0 && d<=KPI_LIVE_CAP_MS)soma(nowMs); } // >12h: não soma o segmento aberto
  return {aberto:aberto, setupMin:setup/60000, prodMin:prod/60000, parMin:par/60000};
}
// Carrega os eventos dos itens com bloco (possivelmente) aberto e guarda só os que o LOG diz
// abertos agora — 1 query. Robusto a status defasado da view (deduz do log).
async function kpiCarregarLive(){
  window._kpiLive={};
  try{
    var abertas=KPI_OPS.filter(function(o){return o.status==='em_producao'||o.status==='em_setup'||o.status==='parado';});
    var ids=abertas.map(function(o){return o.operacao_id;});
    if(!ids.length)return;
    var r=await supabaseClient.from('apontamentos').select('operacao_id,tipo,ts').in('operacao_id',ids).order('ts',{ascending:true});
    if(r.error||!r.data)return;
    var byOp={}; r.data.forEach(function(a){(byOp[a.operacao_id]=byOp[a.operacao_id]||[]).push({tipo:a.tipo,ts:new Date(a.ts).getTime()});});
    var agora=Date.now();
    Object.keys(byOp).forEach(function(id){ var b=kpiLiveBuckets(byOp[id],agora); if(b.aberto)window._kpiLive[id]={events:byOp[id]}; });
  }catch(e){}
}
// Soma (min) os buckets de log dos opIds abertos, recalculando até nowMs.
function kpiLiveSomaLog(opIds, nowMs){
  var s={setupMin:0,prodMin:0,parMin:0};
  (opIds||[]).forEach(function(id){
    var o=window._kpiLive&&window._kpiLive[id]; if(!o||!o.events)return;
    var b=kpiLiveBuckets(o.events, nowMs);
    s.setupMin+=b.setupMin; s.prodMin+=b.prodMin; s.parMin+=b.parMin;
  });
  return s;
}
// Tick: recalcula o log dos itens abertos a cada 30s (eventos fixos, agora cresce) e faz
// patch SÓ dos 2 cards. Só com a aba KPIs montada e período "Hoje".
function kpiLiveTick(){
  var ctx=window._kpiLiveCtx; if(!ctx||!ctx.on)return;
  if((document.getElementById('kpi-periodo')||{}).value!=='0')return;
  var cards=document.getElementById('kpi-cards'); if(!cards)return;
  var lv=kpiLiveSomaLog(ctx.oIds, Date.now());
  var setup=ctx.baseSetup+lv.setupMin, prod=ctx.baseProd+lv.prodMin, rod=setup+prod, par=ctx.basePar+lv.parMin;
  var pct=(rod+par)>0?(par/(rod+par)*100):0, liveRod=lv.setupMin+lv.prodMin;
  var vRod=cards.querySelector('[data-livekey="rod"]'); if(vRod)vRod.innerHTML=kHM(rod);
  var fRod=cards.querySelector('[data-livefoot="rod"]'); if(fRod)fRod.textContent='Setup '+kHM(setup)+' + produção '+kHM(prod)+(liveRod>0?' · +'+kHM(liveRod)+' em andamento':'');
  var vPar=cards.querySelector('[data-livekey="par"]'); if(vPar)vPar.innerHTML=kHM(par);
  var fPar=cards.querySelector('[data-livefoot="par"]'); if(fPar)fPar.textContent=kFmt(pct)+'% do tempo'+(lv.parMin>0?' · +'+kHM(lv.parMin)+' em andamento':'');
}
// §36 fase 3 — APROPRIAÇÃO do lote no KPI/custo. No lote os itens rodam JUNTOS a mesma passada, então:
// (1) o REAL (tempo de máquina, metros rodados) é o MESMO para todos = o do líder (os três levaram os
//     15 min e viram passar os 35 m; NÃO divide);
// (2) o ESTIMADO é reapropriado às CARREIRAS DO LOTE (metros ∝ 1/carreiras): o item de 1000 et rodando
//     em 1 carreira estima 33 m; em 2 carreiras, metade. Assim rodado × estimado compara cada item com
//     o seu plano NAS carreiras do lote. Setup e velocidade não escalam com carreiras.
// Reescreve KPI_OPS "na fonte" (como a §37); marca _lote/_loteLider. Os TOTAIS por máquina/card contam a
// passada UMA vez (dedupe pelo líder no renderKpiTabelas). PURA p/ teste. Degrada sem os mapas do lote.
function kpiLoteApropriar(ops, loteByOp, liderByLote, loteCarrByOp, fichaCarrByOp, escalaByOp){
  if(!ops||!ops.length)return ops;
  var num=function(x){return Number(x)||0;};
  var byId={}; ops.forEach(function(o){ if(o&&o.operacao_id!=null)byId[o.operacao_id]=o; });
  var grupos={};
  ops.forEach(function(o){ var lid=o&&loteByOp?loteByOp[o.operacao_id]:null; if(lid!=null)(grupos[lid]=grupos[lid]||[]).push(o); });
  Object.keys(grupos).forEach(function(lid){
    var liderId=liderByLote?liderByLote[lid]:null, lider=(liderId!=null)?byId[liderId]:null;
    if(!lider)return;                              // líder fora do período → não apropria (degrada)
    // Snapshot do REAL do líder ANTES de reescrever (o líder também é reescrito no modo rateado,
    // então ler lider.* dentro do loop corromperia os membros processados depois).
    var L={setup:num(lider.setup_real_min),prod:num(lider.prod_real_min),parada:num(lider.parada_min),qtd:num(lider.qtd_real),desp:num(lider.desp_setup_real)};
    grupos[lid].forEach(function(o){
      var ehLider=(o.operacao_id===liderId);
      // ATRIBUIÇÃO: o membro foi produzido pelo MESMO operador/máquina e no MESMO momento do líder
      // (uma passada). O finalizar_lote grava os eventos do membro sem operador/máquina/prod_inicio, então
      // sem isto ele fica órfão (operador_id/maquina nulos, data só do prod_fim) e some das visões por operador.
      if(!ehLider){ o.operador_id=lider.operador_id; o.maquina=lider.maquina;
        o.data_ref=lider.data_ref; o.inicio_prod=lider.inicio_prod; o.fim_prod=lider.fim_prod; o.ultimo_evento=lider.ultimo_evento; }
      var esc=escalaByOp?num(escalaByOp[o.operacao_id]):0;
      if(esc>0){
        // MESMO PRODUTO: a passada é dividida por QUANTIDADE (frac = qtd_i/Σqtd = 1/escala). Cada OS
        // recebe a SUA fatia do real e mantém o estimado PRÓPRIO (33/66), igual ao custo (LOTE_FRAC).
        // Como as fatias somam a passada, NÃO dedupe (marca _loteRateado) — totais seguem corretos.
        var frac=1/esc;
        o.setup_real_min=L.setup*frac; o.prod_real_min=L.prod*frac; o.parada_min=L.parada*frac;
        o.qtd_real=L.qtd*frac; o.desp_setup_real=L.desp*frac;
        o._lote=lid; o._loteLider=ehLider; o._loteRateado=true;
        return;
      }
      // APROPRIAÇÃO (produtos diferentes): cada item mostra a passada INTEIRA (tempo+metros do líder) e o
      // ESTIMADO reapropriado às carreiras do lote (metros ∝ 1/carreiras). Os TOTAIS deduplicam pelo líder.
      o.setup_real_min=L.setup; o.prod_real_min=L.prod; o.parada_min=L.parada; o.qtd_real=L.qtd; o.desp_setup_real=L.desp;
      var lc=num(loteCarrByOp?loteCarrByOp[o.operacao_id]:0), fc=num(fichaCarrByOp?fichaCarrByOp[o.operacao_id]:0), s=0;
      if(lc>0&&fc>0&&lc!==fc)s=fc/lc;
      if(s>0&&s!==1){
        o.qtd_est=num(o.qtd_est)*s; o.qtd_rodar_est=num(o.qtd_rodar_est)*s;
        o.prod_est_min=num(o.prod_est_min)*s; o.desp_prod_est=num(o.desp_prod_est)*s;
      }
      o._lote=lid; o._loteLider=ehLider;
    });
  });
  return ops;
}
// Lote — CUSTO/MARGEM real (decisão do usuário, 2026-12-28). A passada é COMPARTILHADA. Regra:
//  • CLICHÊ = por produto, nas CARREIRAS DO LOTE (carreiras_item) — área cresce com as carreiras; NÃO rateia.
//  • SETUP (tempo + metros), TEMPO de produção, SUBSTRATO, demais materiais e FACA/ZINCO = RATEADOS por
//    f_i = carreiras_item ÷ Σ carreiras (cada produto paga a SUA fatia; a soma das N OS = 1 passada).
//  • METROS DE PRODUÇÃO exibidos = a TEIA (o item rodou a teia inteira); metros de SETUP e tempos = fatia.
// loteCustoReal é PURA (números) — custoRealOSLote monta as linhas. Substrato vem da TEIA DO LOTE
// (largura/MP do lote), não da ficha (cujo larg_substrato não reflete as carreiras do lote).
function loteCustoReal(lider, fi, largMm, mpValor, mpIcms){
  var n=function(x){return Number(x)||0;}; fi=n(fi); lider=lider||{};
  var setupMetros=fi*n(lider.desp_setup_real);        // metros de acerto rateados
  var teiaProd=n(lider.qtd_real);                      // metros de PRODUÇÃO da teia (exibidos cheios)
  var teiaTot=teiaProd+n(lider.desp_setup_real);       // substrato consumido = produção + acerto da teia
  var subM2=fi*teiaTot*(n(largMm)/1000);               // m² da FATIA do item (por carreiras)
  var subTotal=subM2*n(mpValor);
  return {setupMin:fi*n(lider.setup_real_min),prodMin:fi*n(lider.prod_real_min),parada:fi*n(lider.parada_min),
    setupMetros:setupMetros,teiaProd:teiaProd,subM2:subM2,subTotal:subTotal,subIcms:subTotal*n(mpIcms)/100};
}
function loteFracLabel(fi){ return 'fatia '+apFmt((Number(fi)||0)*100)+'%'; }
async function renderKPIs(){
  var cont=document.getElementById('kpi-conteudo');
  cont.innerHTML=loadingHtml();
  try{
    var r1=await supabaseClient.from('v_operacao_kpi').select('*');
    if(r1.error)throw r1.error;
    // Só operações que AINDA têm apontamento (data_ref = há ao menos um evento).
    // Assim um item totalmente estornado (apontamentos apagados) some dos KPIs;
    // um item só reaberto, que mantém os eventos, continua com seu histórico.
    KPI_OPS=(r1.data||[]).filter(function(o){return o.data_ref!=null;});
    try{ var r2=await supabaseClient.from('v_parada_detalhe').select('*'); KPI_PARADAS=(r2&&!r2.error&&r2.data)?r2.data:[]; }catch(e){ KPI_PARADAS=[]; }
    // materia-prima por OS (p/ KPIs de m2); degrada se o 20_ ainda nao foi aplicado
    try{ var r3=await supabaseClient.from('v_ordem_materia').select('*'); KPI_MAT={};
      (r3&&!r3.error&&r3.data||[]).forEach(function(x){ KPI_MAT[x.pedido+'-'+x.item]={larg:Number(x.largura_mm)||0,nome:x.mp_nome||null,forn:x.mp_fornecedor||null,valor:Number(x.mp_valor_m2)||0,icms:Number(x.mp_icms_pct)||0,ipi:Number(x.mp_ipi_pct)||0}; }); }catch(e){ KPI_MAT={}; }
    KPI_NOMES={};
    var ids=KPI_OPS.map(function(o){return o.operador_id;}).filter(Boolean);
    ids=ids.filter(function(v,i){return ids.indexOf(v)===i;});
    if(ids.length){ try{ var pr=await supabaseClient.from('profiles').select('id,nome').in('id',ids); (pr.data||[]).forEach(function(p){KPI_NOMES[p.id]=p.nome;}); }catch(e){} }
    try{ if(!window._meuUid){ window._meuUid=(await supabaseClient.auth.getUser()).data.user.id; } }catch(e){}
    // operador: visão pessoal — esconde os filtros de gestor, mantém o período
    ['kpi-grupo','kpi-maquina','kpi-operador','kpi-cliente','kpi-os'].forEach(function(id){ var el=document.getElementById(id); if(el)el.style.display=window._ehOperador?'none':''; });
    await kpiCarregarLive();
    // Corrige NA FONTE o tempo dos itens com produção AINDA ABERTA: a view dá prod_real_min
    // negativo (0 − paradas fechadas, sem prod_fim). Troca setup/produção/parada pelos valores
    // reais do LOG até agora (≥0, guarda de 12h). Como `rows` reusa estes objetos, conserta de
    // uma vez TODAS as tabelas (por máquina/OS/operador), popup e PDF. Os 2 cards do topo seguem
    // ticando à parte (pulam o item aberto e somam kpiLiveSomaLog). Não altera a view no banco.
    try{ var _agKpi=Date.now(); KPI_OPS.forEach(function(o){ var lv=window._kpiLive&&window._kpiLive[o.operacao_id]; if(!lv||!lv.events)return; var b=kpiLiveBuckets(lv.events,_agKpi); o.setup_real_min=b.setupMin; o.prod_real_min=b.prodMin; o.parada_min=b.parMin; }); }catch(e){}
    // Lote (fase 3): apropria o lote — real inteiro do líder em cada item + estimado nas carreiras do
    // lote (após o live, p/ usar o tempo já corrigido do líder). Degrada sem os mapas do lote.
    try{ kpiLoteApropriar(KPI_OPS, window.LOTE_OF_OP, window.LOTE_LIDER_OP, window.LOTE_CARR, window.OP_CARR, window.LOTE_ESCALA); }catch(e){}
    if(!window._kpiLiveTimer)window._kpiLiveTimer=setInterval(kpiLiveTick,30000);
    kpiPreencherFiltros();
    renderKpiTabelas();
  }catch(e){
    cont.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível carregar os KPIs.\n\nProvavelmente o 13_producao_apontamentos.sql atualizado (colunas vel_est/qtd_rodar_est/cliente/descrição na v_operacao_kpi + v_parada_detalhe) ainda não foi aplicado no banco.\n\nDetalhe: '+apEsc(e.message||e)+'</div>';
    document.getElementById('kpi-cards').innerHTML='';
  }
}
function kpiPreencherFiltros(){
  var gsel=document.getElementById('kpi-grupo');
  var grupos=KPI_OPS.map(function(o){return o.grupo;}).filter(Boolean);
  grupos=grupos.filter(function(v,i){return grupos.indexOf(v)===i;}).sort();
  gsel.innerHTML='<option value="">Todos os grupos</option>'+grupos.map(function(g){return '<option value="'+apEsc(g)+'">'+apEsc(kGnome(g))+'</option>';}).join('');
  kpiGrupoChange(true);
  var osel=document.getElementById('kpi-operador');
  var ops=KPI_OPS.map(function(o){return o.operador_id;}).filter(Boolean);
  ops=ops.filter(function(v,i){return ops.indexOf(v)===i;});
  osel.innerHTML='<option value="">Todos os operadores</option>'+ops.map(function(id){return '<option value="'+apEsc(id)+'">'+apEsc(KPI_NOMES[id]||'—')+'</option>';}).join('');
  var csel=document.getElementById('kpi-cliente');
  if(csel){
    var cur=csel.value;
    var cls=KPI_OPS.map(function(o){return o.cliente_nome;}).filter(Boolean);
    cls=cls.filter(function(v,i){return cls.indexOf(v)===i;}).sort();
    csel.innerHTML='<option value="">Todos os clientes</option>'+cls.map(function(c){return '<option value="'+apEsc(c)+'"'+(c===cur?' selected':'')+'>'+apEsc(c)+'</option>';}).join('');
  }
}
function kPct(real,base){ base=kNum(base); if(base<=0)return '—'; var d=(kNum(real)-base)/base*100; return (d>=0?'+':'')+kFmt(d)+'%'; }
function kPctD(delta,base){ base=kNum(base); if(base<=0)return '—'; var d=kNum(delta)/base*100; return (d>=0?'+':'')+kFmt(d)+'%'; }
function kDescCurta(d){ d=(d||'').toString(); return d.length>46?d.slice(0,45)+'…':d; }
// "a rodar" (cascata); OS antigas, sem o snapshot novo, caem no estimado liquido.
function kRodar(o){ var r=kNum(o.qtd_rodar_est); return r>0?r:kNum(o.qtd_est); }
// Base do desperdicio REAL (operacional) por etapa: o que a etapa precisa ENTREGAR
// de bom a seguinte = produção da próxima (qtd_rodar) + o ACERTO/setup da próxima
// (ela tb gasta material no setup). Ultima etapa = liquido final (qtd_est). Escala
// pela razao de qtd_est p/ transferir a unidade entre carreiras. Independe de filtros.
// O refugo de producao da etapa = rodado - base; o setup PROPRIO fica so em "Desp. setup".
function kBasesLiquidas(){
  var byOs={}; KPI_OPS.forEach(function(o){ var k=o.pedido+'-'+o.item; (byOs[k]=byOs[k]||[]).push(o); });
  var map={};
  Object.keys(byOs).forEach(function(k){
    var arr=byOs[k].slice().sort(function(a,b){return kNum(a.etapa_idx)-kNum(b.etapa_idx);});
    for(var i=0;i<arr.length;i++){
      var liq=kNum(arr[i].qtd_est), base;
      if(i===arr.length-1){ base=liq; }
      else { var nx=arr[i+1], nxLiq=kNum(nx.qtd_est), nxNeed=kRodar(nx)+kNum(nx.desp_setup_est); base=(nxLiq>0&&nxNeed>0)?(liq*nxNeed/nxLiq):liq; }
      map[arr[i].operacao_id]=base;
    }
  });
  return map;
}
function kBase(o){ var b=KPI_BASE[o.operacao_id]; return (b!=null)?b:kNum(o.qtd_est); }
// METRAGEM "da OS": metros NAO somam entre etapas (job sequencial + carreiras
// diferentes), entao usamos UMA etapa de referencia. Pega a 1a etapa (menor
// etapa_idx) que JA RODOU (qtd_real>0); se nenhuma rodou, a 1a com meta a rodar
// (>0). Assim etapas sem metragem (ex. pre-impressao/validacao) nao zeram o
// resumo quando nao ha filtro de maquina.
function kOsMetros(arr){
  var s=arr.slice().sort(function(a,b){return kNum(a.etapa_idx)-kNum(b.etapa_idx);});
  var run=null, est=null;
  for(var i=0;i<s.length;i++){ if(run==null&&kNum(s[i].qtd_real)>0)run=s[i]; if(est==null&&kRodar(s[i])>0)est=s[i]; }
  return run||est||s[0]||null;
}
function kpiGrupoChange(keep){
  var g=document.getElementById('kpi-grupo').value;
  var msel=document.getElementById('kpi-maquina');
  var maqs=KPI_OPS.filter(function(o){return !g||o.grupo===g;}).map(function(o){return o.maquina;}).filter(Boolean);
  maqs=maqs.filter(function(v,i){return maqs.indexOf(v)===i;}).sort();
  msel.innerHTML='<option value="">Todas as máquinas</option>'+maqs.map(function(m){return '<option value="'+apEsc(m)+'">'+apEsc(m)+'</option>';}).join('');
  if(keep!==true)renderKpiTabelas();
}
function kpiPeriodoChange(){
  var v=document.getElementById('kpi-periodo').value, show=v==='custom';
  document.getElementById('kpi-de').style.display=show?'inline-block':'none';
  document.getElementById('kpi-ate').style.display=show?'inline-block':'none';
  renderKpiTabelas();
}
function kpiPeriodo(){
  var v=document.getElementById('kpi-periodo').value;
  if(v==='tudo')return null;
  if(v==='custom'){
    var de=document.getElementById('kpi-de').value, ate=document.getElementById('kpi-ate').value;
    return {de:de?new Date(de+'T00:00:00').getTime():null, ate:ate?new Date(ate+'T23:59:59').getTime():null};
  }
  var dias=parseInt(v,10)||0, now=new Date();
  var start=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime()-dias*86400000;
  return {de:start, ate:null};
}
function kpiDataRef(o){ var d=o.data_ref||o.ultimo_evento||o.fim_prod||o.inicio_prod; return d?new Date(d).getTime():null; }
function kpiNoPeriodo(ts,per){ if(!per)return true; if(ts==null)return false; if(per.de!=null&&ts<per.de)return false; if(per.ate!=null&&ts>per.ate)return false; return true; }
// Visão pessoal do operador: só as operações em que ELE produziu (operador_id = seu uid).
// O RLS já restringe às máquinas dele; aqui filtra por quem de fato apontou a produção.
function renderKpiOperador(per){
  var meu=window._meuUid||'';
  var rows=KPI_OPS.filter(function(o){ if(meu&&o.operador_id!==meu)return false; return kpiNoPeriodo(kpiDataRef(o),per); });
  // Lote (§36 fase 3): os cards somam a passada UMA vez (pelo líder); a tabela "Minhas ordens" mostra
  // cada OS com o real inteiro (15 min / 35 m).
  var rowsA=rows.filter(function(o){ return !(o&&o._lote&&!o._loteLider&&!o._loteRateado); });
  var sSetup=0,sProd=0,sPar=0,sQtd=0,osSet={};
  rowsA.forEach(function(o){ sSetup+=kNum(o.setup_real_min); sProd+=kNum(o.prod_real_min); sPar+=kNum(o.parada_min); sQtd+=kNum(o.qtd_real); });
  rows.forEach(function(o){ osSet[o.pedido+'-'+o.item]=1; });
  var cards=document.getElementById('kpi-cards');
  if(cards)cards.innerHTML=[
    kpiCard({lbl:'Horas produtivas',icon:'play',tone:'ok',val:kHM(sProd),foot:'tempo rodando (sem setup)'}),
    kpiCard({lbl:'Setup',icon:'wrench',tone:'info',val:kHM(sSetup),foot:'tempo de acerto'}),
    kpiCard({lbl:'Paradas',icon:'pause',tone:'danger',val:kHM(sPar),foot:'tempo parado'}),
    kpiCard({lbl:'Produzido',icon:'layers',tone:'ok',val:kFmt(sQtd),unit:'m',foot:'metros lançados'}),
    kpiCard({lbl:'Ordens',icon:'box',tone:'accent',val:String(Object.keys(osSet).length),foot:'OS que você produziu'})
  ].join('');
  var pos={}; rows.forEach(function(o){ var k=o.pedido+'-'+o.item; var a=(pos[k]=pos[k]||{pedido:o.pedido,item:o.item,desc:o.descricao||'',prod:0,setup:0,qtd:0,ref:0}); a.prod+=kNum(o.prod_real_min); a.setup+=kNum(o.setup_real_min); a.qtd+=kNum(o.qtd_real); var r=kpiDataRef(o)||0; if(r>a.ref)a.ref=r; });
  var lista=Object.keys(pos).map(function(k){return pos[k];}).sort(function(a,b){return b.ref-a.ref;});
  var linhas=lista.map(function(a){ return [apEsc(a.pedido+'-'+a.item), apEsc(kDescCurta(a.desc)), kHM(a.prod), kHM(a.setup), kFmt(a.qtd)+' m']; });
  var tbl=kTbl([{t:'OS',l:true},{t:'Produto',l:true},{t:'Horas produtivas'},{t:'Setup'},{t:'Metros'}],linhas);
  document.getElementById('kpi-conteudo').innerHTML='<div class="kpanel"><div class="kpanel-h"><span class="kp-ic">'+kSvg('box',18)+'</span><h3>Minhas ordens</h3></div>'+(lista.length?('<div class="ktbl-card kpi-scroll">'+tbl+'</div>'):kpiEmpty('Nenhuma ordem no período','Suas ordens produzidas aparecem aqui.','box'))+'</div>';
}
function renderKpiTabelas(){
  if(!document.getElementById('kpi-conteudo'))return;
  var per=kpiPeriodo();
  // --- OPERADOR: visão pessoal (só o próprio desempenho) ---
  if(window._ehOperador){ renderKpiOperador(per); return; }
  var g=document.getElementById('kpi-grupo').value, m=document.getElementById('kpi-maquina').value, op=document.getElementById('kpi-operador').value;
  var cliEl=document.getElementById('kpi-cliente'), osEl=document.getElementById('kpi-os');
  var cli=cliEl?cliEl.value:'', os=osEl?(osEl.value||'').trim().toLowerCase():'';
  var rows=KPI_OPS.filter(function(o){
    if(g&&o.grupo!==g)return false;
    if(m&&o.maquina!==m)return false;
    if(op&&o.operador_id!==op)return false;
    if(cli&&(o.cliente_nome||'')!==cli)return false;
    if(os&&(''+o.pedido+'-'+o.item).toLowerCase().indexOf(os)<0)return false;
    return kpiNoPeriodo(kpiDataRef(o),per);
  });
  // Lote (§36 fase 3): cada item mostra o real INTEIRO (ver kpiLoteApropriar), mas a máquina rodou a
  // passada UMA vez — então os TOTAIS (cards, por máquina, por operador, m², OEE, gráficos) contam o
  // lote uma vez só, pelo líder. A tabela POR OS segue com todos (cada OS mostra 15 min / 35 m).
  var _loteMembro=function(o){ return o&&o._lote&&!o._loteLider&&!o._loteRateado; };
  var rowsA=rows.filter(function(o){ return !_loteMembro(o); });
  KPI_BASE=kBasesLiquidas();
  // ---- cards resumo (com comparativos em %) ----
  // Tempo e desp. setup SOMAM entre etapas (aditivos). Metros NAO somam entre
  // etapas (job sequencial + carreiras diferentes) -> usa a 1a etapa de cada OS.
  // Desperdicio/desvio sao PERDAS -> somam por etapa (cada etapa compara contra o
  // que ela entrega a seguinte = kBase, isolando-a). Assim filtrar 1 maquina mostra
  // SO a perda dela, e sem filtro a soma = perda da OS inteira. Metros "produzidos"
  // (1a etapa) e tempo seguem as regras proprias (nao somam / somam).
  // Período "Hoje": itens com produção AINDA ABERTA têm o tempo (setup/produção/parada)
  // calculado do LOG até agora — a view daria prod_real_min negativo p/ eles (ver topo). Só
  // p/ os cards Tempo rodando e Paradas; metros/desvio/desp. seguem da view, como antes.
  var _liveOn=(document.getElementById('kpi-periodo')||{}).value==='0';
  var _aberto=function(o){ return _liveOn && window._kpiLive && window._kpiLive[o.operacao_id]; };
  var sSetup=0,sProd=0,sPar=0,sDespS=0,sDespSEst=0,sProdEst=0,sRodadoAll=0,sRodarAll=0,sKBase=0;
  rowsA.forEach(function(o){ if(!_aberto(o)){ sSetup+=kNum(o.setup_real_min); sProd+=kNum(o.prod_real_min); sPar+=kNum(o.parada_min); } sDespS+=kNum(o.desp_setup_real); sDespSEst+=kNum(o.desp_setup_est); sProdEst+=kNum(o.prod_est_min); sRodadoAll+=kNum(o.qtd_real); sRodarAll+=kRodar(o); sKBase+=kBase(o); });
  var opsByOs={}; rowsA.forEach(function(o){ var k=o.pedido+'-'+o.item; (opsByOs[k]=opsByOs[k]||[]).push(o); });
  var sQtd=0,sRodar=0,sBase=0,nOs=0; Object.keys(opsByOs).forEach(function(k){ var o=kOsMetros(opsByOs[k]); if(!o)return; sQtd+=kNum(o.qtd_real); sRodar+=kRodar(o); sBase+=kNum(o.qtd_est); nOs++; });
  var _oIds=_liveOn?rows.filter(_aberto).map(function(o){return o.operacao_id;}):[];
  window._kpiLiveCtx={on:_liveOn, oIds:_oIds, baseSetup:sSetup, baseProd:sProd, basePar:sPar};
  var _live=_liveOn?kpiLiveSomaLog(_oIds, Date.now()):{setupMin:0,prodMin:0,parMin:0};
  sSetup+=_live.setupMin; sProd+=_live.prodMin; sPar+=_live.parMin; // em andamento (log) dos itens abertos
  var _liveRod=_live.setupMin+_live.prodMin;
  var rodando=sSetup+sProd, desvio=sProd-sProdEst, pctPar=(rodando+sPar)>0?(sPar/(rodando+sPar)*100):0;
  var dReal=sRodadoAll-sKBase, dPrev=sRodadoAll-sRodarAll; // refugo de producao por etapa (por maquina)
  var dRealFis=sQtd-sBase; // DESPERDICIO REAL no nivel-OS = material fisico = rodado da 1a etapa - liquido (NAO soma etapas: mesmo substrato nos 2 passes)
  var dPrevFis=sQtd-sRodar; // DESP. VS PREVISTO no nivel-OS = rodado da 1a etapa - previsto a rodar da 1a etapa (o plano ja embute a cascata; NAO soma etapas)
  // --- período anterior (mesmos filtros, janela imediatamente anterior) p/ comparativos reais ---
  var perAnt=kpiPeriodoAnterior(per), temAnt=!!perAnt, prevRows=[];
  if(perAnt){ prevRows=KPI_OPS.filter(function(o){
      if(g&&o.grupo!==g)return false; if(m&&o.maquina!==m)return false; if(op&&o.operador_id!==op)return false;
      if(cli&&(o.cliente_nome||'')!==cli)return false; if(os&&(''+o.pedido+'-'+o.item).toLowerCase().indexOf(os)<0)return false;
      if(_loteMembro(o))return false; // lote conta uma vez (pelo líder), igual aos cards atuais
      return kpiNoPeriodo(kpiDataRef(o),perAnt); }); }
  var pa=temAnt?kpiAgrega(prevRows):null;
  var aproAtual=(rodando+sPar)>0?(rodando/(rodando+sPar)*100):null;
  // atualiza subtítulo com o período
  var subEl=document.getElementById('kpi-subtitulo'); if(subEl){ var pl=document.getElementById('kpi-periodo'); var ptxt=pl?pl.options[pl.selectedIndex].text:''; subEl.textContent='Desempenho, produtividade e desvios · '+ptxt.toLowerCase(); }
  document.getElementById('kpi-cards').innerHTML=[
    kpiCard({lbl:'Tempo rodando',icon:'play',tone:'ok',val:kHM(rodando),foot:'Setup '+kHM(sSetup)+' + produção '+kHM(sProd)+(_liveRod>0?' · +'+kHM(_liveRod)+' em andamento':''),
      helpKey:'c_tempo',liveKey:'rod',
      badge:kpiCompBadge(rodando,pa?pa.rodando:0,temAnt,false)}),
    kpiCard({lbl:'Paradas',icon:'pause',tone:'danger',val:kHM(sPar),foot:kFmt(pctPar)+'% do tempo'+(_live.parMin>0?' · +'+kHM(_live.parMin)+' em andamento':''),
      helpKey:'c_paradas',liveKey:'par',
      badge:kpiCompBadge(sPar,pa?pa.par:0,temAnt,true)}),
    kpiCard({lbl:'Produzido',icon:'layers',tone:'ok',val:kFmt(sQtd),unit:'m',foot:'1ª etapa · '+nOs+' OS · líq. '+kFmt(sBase)+' m',
      helpKey:'c_produzido',
      badge:kpiCompBadge(sQtd,pa?pa.qtd1a:0,temAnt,false)}),
    kpiCard({lbl:'Desperdício real',icon:'trash',tone:'danger',val:(dRealFis>=0?'+':'')+kFmt(dRealFis),unit:'m',foot:(sQtd>0?kFmt(dRealFis/sQtd*100)+'% do produzido':'material (1ª etapa − líquido)'),
      helpKey:'c_desp_real',
      badge:(sBase>0?{cls:(dRealFis<=0?'up':'warn'),txt:(dRealFis>=0?'+':'')+kFmt(dRealFis/sBase*100)+'%',ctx:'a mais que o líquido'}:{cls:'neutral',txt:'—',ctx:'sem base'})}),
    kpiCard({lbl:'Desvio produção',icon:'target',tone:'warn',val:(desvio>=0?'+':'')+fmtMin(desvio),foot:'real × estimado',
      helpKey:'c_desvio_prod',
      badge:(sProdEst>0?{cls:(Math.abs(desvio/sProdEst*100)<=5?'warn':(desvio<=0?'up':'down')),arrow:kArrow(desvio>=0),txt:kPct(sProd,sProdEst),ctx:'vs estimado'}:{cls:'neutral',txt:'—',ctx:'vs estimado'})}),
    kpiCard({lbl:'Desvio setup',icon:'wrench',tone:'info',val:kFmt(sDespS),unit:'m',foot:'estim. '+kFmt(sDespSEst)+' m',
      helpKey:'c_desvio_setup',
      badge:(sDespSEst>0?{cls:(sDespS<=sDespSEst?'up':'down'),arrow:kArrow(sDespS>=sDespSEst),txt:kPct(sDespS,sDespSEst),ctx:'vs estimado'}:{cls:'neutral',txt:'—',ctx:'vs estimado'})})
  ].join('');
  // ---- por maquina (agrupado: Tempo | Metros) ----
  var pm={}; rowsA.forEach(function(o){ var k=(o.grupo||'')+'||'+(o.maquina||'(sem máquina)'); var a=(pm[k]=pm[k]||{grupo:o.grupo,maquina:o.maquina||'(sem máquina)',n:0,setup:0,prod:0,prodEst:0,qtd:0,rodar:0,base:0,despS:0,despSEst:0,velSum:0,velN:0}); a.n++; a.setup+=kNum(o.setup_real_min); a.prod+=kNum(o.prod_real_min); a.prodEst+=kNum(o.prod_est_min); a.qtd+=kNum(o.qtd_real); a.rodar+=kRodar(o); a.base+=kBase(o); a.despS+=kNum(o.desp_setup_real); a.despSEst+=kNum(o.desp_setup_est); if(kNum(o.vel_est)>0){a.velSum+=kNum(o.vel_est);a.velN++;} });
  var maqArr=Object.keys(pm).map(function(k){return pm[k];}).sort(function(a,b){return b.prod-a.prod;});
  var tMaq;
  if(!maqArr.length){ tMaq='<div class="ap-hint">Sem dados no período/seleção.</div>'; }
  else { tMaq='<table><thead>'+
    '<tr><th class="l" rowspan="2">Máquina</th><th rowspan="2">Ops</th>'+
    '<th class="grp sep" colspan="3">Tempo</th><th class="grp sep" colspan="4">Metros</th>'+
    '<th class="sep" rowspan="2">Vel. méd/prev</th></tr>'+
    '<tr><th class="sep">Setup</th><th>Produção real/est.</th><th>Desvio prod.</th>'+
    '<th class="sep">Produzido real/est.</th><th>Desp. real</th><th>Desp. vs prev</th><th>Desp. setup real/est</th></tr>'+
    '</thead><tbody>'+maqArr.map(function(a){
      var dReal=a.qtd-a.base, dPrev=a.qtd-a.rodar, dvT=a.prod-a.prodEst, velReal=a.prod>0?(a.qtd/a.prod*60):0, velPrev=a.velN>0?(a.velSum/a.velN):0;
      return '<tr><td class="l">'+apEsc(kGnome(a.grupo))+' · '+apEsc(a.maquina)+'</td><td>'+a.n+'</td>'+
        '<td class="sep">'+kHM(a.setup)+'</td><td>'+kHM(a.prod)+' / '+kHM(a.prodEst)+'</td>'+
        '<td>'+(dvT>=0?'+':'')+fmtMin(dvT)+' ('+kPctD(dvT,a.prodEst)+')</td>'+
        '<td class="sep">'+kFmt(a.qtd)+' / '+kFmt(a.rodar)+'</td>'+
        '<td>'+(dReal>=0?'+':'')+kFmt(dReal)+' ('+kPctD(dReal,a.base)+')</td>'+
        '<td>'+(dPrev>=0?'+':'')+kFmt(dPrev)+' ('+kPct(a.qtd,a.rodar)+')</td>'+
        '<td>'+kFmt(a.despS)+' / '+kFmt(a.despSEst)+'</td>'+
        '<td class="sep">'+kFmt(velReal)+' / '+kFmt(velPrev)+'</td></tr>';
    }).join('')+'</tbody></table>'; }
  // ---- por operador (com tempo de setup) ----
  var po={}; rowsA.forEach(function(o){ if(!o.operador_id)return; var a=(po[o.operador_id]=po[o.operador_id]||{id:o.operador_id,n:0,setup:0,prod:0,par:0,qtd:0}); a.n++; a.setup+=kNum(o.setup_real_min); a.prod+=kNum(o.prod_real_min); a.par+=kNum(o.parada_min); a.qtd+=kNum(o.qtd_real); });
  var opRows=Object.keys(po).map(function(k){return po[k];}).sort(function(a,b){return (b.setup+b.prod)-(a.setup+a.prod);}).map(function(a){ return [apEsc(KPI_NOMES[a.id]||'—'), String(a.n), kHM(a.setup), kHM(a.prod), kHM(a.par), kFmt(a.qtd)+' m']; });
  var tOp=kTbl([{t:'Operador',l:true},{t:'Ops'},{t:'Setup'},{t:'Horas produtivas'},{t:'Paradas'},{t:'Metros'}],opRows);
  // ---- paradas por motivo ----
  var pp=KPI_PARADAS.filter(function(d){ if(g&&d.grupo!==g)return false; if(m&&d.maquina!==m)return false; if(op&&d.operador_id&&d.operador_id!==op)return false; var ts=d.inicio?new Date(d.inicio).getTime():null; return kpiNoPeriodo(ts,per); });
  var pmt={}; pp.forEach(function(d){ var mo=d.motivo||'(sem motivo)'; var a=(pmt[mo]=pmt[mo]||{motivo:mo,n:0,min:0}); a.n++; a.min+=kNum(d.minutos); });
  var parRows=Object.keys(pmt).map(function(k){return pmt[k];}).sort(function(a,b){return b.min-a.min;}).map(function(a){ return [apEsc(a.motivo), String(a.n), kHM(a.min)]; });
  var tPar=kTbl([{t:'Motivo',l:true},{t:'Ocorrências'},{t:'Tempo'}],parRows);
  // ---- estimado x real por OS (agregado por OS; clique abre o detalhe) ----
  var pos={}; rows.forEach(function(o){ var k=o.pedido+'-'+o.item; var a=(pos[k]=pos[k]||{pedido:o.pedido,item:o.item,cliente:o.cliente_nome||'',desc:o.descricao||'',ops:[],despS:0,despSEst:0,rodadoAll:0,kbaseAll:0,rodarAll:0,prod:0,prodEst:0,ref:0}); a.ops.push(o); a.despS+=kNum(o.desp_setup_real); a.despSEst+=kNum(o.desp_setup_est); a.rodadoAll+=kNum(o.qtd_real); a.kbaseAll+=kBase(o); a.rodarAll+=kRodar(o); a.prod+=kNum(o.prod_real_min); a.prodEst+=kNum(o.prod_est_min); var r=kpiDataRef(o)||0; if(r>a.ref)a.ref=r; });
  var osList=Object.keys(pos).map(function(k){ var a=pos[k], f=kOsMetros(a.ops)||{}; a.qtd=kNum(f.qtd_real); a.rodar=kRodar(f); a.base=kNum(f.qtd_est); a.dReal=a.qtd-a.base; a.dPrev=a.qtd-a.rodar; return a; }).sort(function(a,b){return b.ref-a.ref;}).slice(0,200);
  var tDet=kOsTabela(osList);
  // ---- por materia-prima (m2; substrato consumido na 1a etapa que rodou da OS = producao + setup) ----
  // Independe de maquina/operador/grupo (substrato e consumido uma vez por OS);
  // respeita periodo + cliente + OS. Converte metros->m2 pela largura do produto.
  var matRowsOps=KPI_OPS.filter(function(o){
    if(cli&&(o.cliente_nome||'')!==cli)return false;
    if(os&&(''+o.pedido+'-'+o.item).toLowerCase().indexOf(os)<0)return false;
    if(_loteMembro(o))return false; // substrato da passada conta uma vez (pelo líder)
    return kpiNoPeriodo(kpiDataRef(o),per);
  });
  var matByOs={}; matRowsOps.forEach(function(o){ var k=o.pedido+'-'+o.item; (matByOs[k]=matByOs[k]||[]).push(o); });
  var matAgg={};
  Object.keys(matByOs).forEach(function(k){
    var ref=kOsMetros(matByOs[k]); if(!ref)return;
    if((''+(ref.unidade_est||'m'))!=='m')return; // so etapas em metros convertem p/ m2
    var info=KPI_MAT[k]||{}, larg=kNum(info.larg); if(larg<=0)return;
    // agrupa por material + fornecedor (cada fornecedor = sua linha)
    var nome=info.nome?(info.nome+(info.forn?(' · '+info.forn):'')):'(sem matéria-prima)';
    var a=(matAgg[nome]=matAgg[nome]||{nome:nome,nOs:0,m2Est:0,m2Real:0,custo:0,icms:0,ipi:0});
    // custo/impostos por OS (cada OS usa o SEU snapshot de preço) -> soma
    // substrato consumido = producao + SETUP (o acerto tambem gasta MP):
    // rodado real = qtd_real + desp_setup_real; estimado = previsto a rodar + desp. setup estimado
    var mEst=kRodar(ref)+kNum(ref.desp_setup_est), mReal=kNum(ref.qtd_real)+kNum(ref.desp_setup_real);
    var m2Est=mEst*larg/1000, m2Real=mReal*larg/1000, custo=m2Real*kNum(info.valor);
    a.nOs++; a.m2Est+=m2Est; a.m2Real+=m2Real; a.custo+=custo; a.icms+=custo*kNum(info.icms)/100; a.ipi+=custo*kNum(info.ipi)/100;
  });
  var matArr=Object.keys(matAgg).map(function(k){return matAgg[k];}).sort(function(a,b){return b.m2Real-a.m2Real;});
  var podeFin=!!window._podeEditar; // financeiro (custo/ICMS/IPI) só p/ gestor/editor — não expor a operador/visualizador
  var totM={nOs:0,m2Est:0,m2Real:0,custo:0,icms:0,ipi:0}, tMat, matFinHtml='';
  if(!matArr.length){ tMat=kpiEmpty('Sem m² no período','Requer matéria-prima com largura na ficha e o 20_materias_primas.sql aplicado.','box'); }
  else {
    var linhas=matArr.map(function(a){
      var falta=Math.max(0,a.m2Est-a.m2Real);
      totM.nOs+=a.nOs; totM.m2Est+=a.m2Est; totM.m2Real+=a.m2Real; totM.custo+=a.custo; totM.icms+=a.icms; totM.ipi+=a.ipi;
      return '<tr><td class="l">'+apEsc(a.nome)+'</td><td>'+a.nOs+'</td>'+
        '<td>'+kFmt(a.m2Est)+'</td><td>'+kFmt(a.m2Real)+'</td><td>'+kFmt(falta)+'</td>'+
        (podeFin?('<td>'+kBRL(a.custo)+'</td><td>'+kBRL(a.icms)+'</td><td>'+kBRL(a.ipi)+'</td>'):'')+'</tr>';
    }).join('');
    linhas+='<tr style="font-weight:700"><td class="l">Total</td><td>'+totM.nOs+'</td><td>'+kFmt(totM.m2Est)+'</td><td>'+kFmt(totM.m2Real)+'</td><td>'+kFmt(Math.max(0,totM.m2Est-totM.m2Real))+'</td>'+
      (podeFin?('<td>'+kBRL(totM.custo)+'</td><td>'+kBRL(totM.icms)+'</td><td>'+kBRL(totM.ipi)+'</td>'):'')+'</tr>';
    tMat='<div class="ktbl-card kpi-scroll"><table><thead><tr><th class="l">Matéria-prima</th><th>OS</th><th>m² estim.</th><th>m² rodado</th><th>m² a produzir</th>'+
      (podeFin?'<th>Custo bruto</th><th>ICMS</th><th>IPI</th>':'')+'</tr></thead><tbody>'+linhas+'</tbody></table></div>';
    matFinHtml='<div class="kfin-sum">'+
      '<div><div class="kf-l">m² rodado</div><div class="kf-v">'+kFmt(totM.m2Real)+'</div></div>'+
      '<div><div class="kf-l">m² a produzir</div><div class="kf-v">'+kFmt(Math.max(0,totM.m2Est-totM.m2Real))+'</div></div>'+
      (podeFin?('<div><div class="kf-l">Custo bruto</div><div class="kf-v" style="color:var(--accent)">'+kBRL(totM.custo)+'</div></div>'+
                '<div><div class="kf-l">ICMS</div><div class="kf-v">'+kBRL(totM.icms)+'</div></div>'+
                '<div><div class="kf-l">IPI</div><div class="kf-v">'+kBRL(totM.ipi)+'</div></div>'):'')+'</div>';
  }
  // ---- paradas (array p/ donut) ----
  var parArr=Object.keys(pmt).map(function(k){return pmt[k];}).sort(function(a,b){return b.min-a.min;});
  var totalParMin=0; parArr.forEach(function(p){totalParMin+=p.min;});
  // ---- OS com maior desvio de produção (top 10 por |desvio %| sobre o previsto a rodar) ----
  var osDesvio=osList.slice().map(function(a){ a._pct=a.rodar>0?(a.dPrev/a.rodar*100):0; return a; }).sort(function(a,b){return Math.abs(b._pct)-Math.abs(a._pct);});
  var osTop=osDesvio.slice(0,10);
  var osDesvHtml;
  if(!osTop.length){ osDesvHtml=kpiEmpty('Sem OS no período','As ordens com maior desvio aparecem quando houver produção apontada.','alert'); }
  else {
    osDesvHtml='<div class="ktbl-card kpi-scroll"><table><thead><tr><th class="l">OS</th><th class="l">Cliente</th><th class="l">Produto</th><th>Estimado (m)</th><th>Real (m)</th><th>Desvio</th><th>Desvio (%)</th></tr></thead><tbody>'+
      osTop.map(function(a){ var dp=kNum(a.dPrev); return '<tr class="kpi-os-row" onclick="kpiAbrirOS('+a.pedido+','+a.item+')">'+
        '<td class="l"><b>'+apEsc(a.pedido+'-'+a.item)+'</b></td><td class="l">'+apEsc(a.cliente||'—')+'</td>'+
        '<td class="l">'+apEsc(kDescCurta(a.desc))+'</td><td>'+kFmt(a.rodar)+'</td><td>'+kFmt(a.qtd)+'</td>'+
        '<td style="color:'+(dp>=0?'var(--danger)':'var(--ok)')+';font-weight:700">'+(dp>=0?'+':'')+kFmt(dp)+'</td>'+
        '<td style="color:'+(dp>=0?'var(--danger)':'var(--ok)')+';font-weight:700">'+(a._pct>=0?'+':'')+kFmt(a._pct)+'%</td></tr>'; }).join('')+
      '</tbody></table></div>'+
      (osDesvio.length>10?('<div style="margin-top:12px"><button class="kpi-morebtn" onclick="var e=document.getElementById(\'kpi-os-todas\');e.style.display=e.style.display===\'none\'?\'block\':\'none\';this.textContent=e.style.display===\'none\'?\'Ver todas as OS ('+osDesvio.length+')\':\'Ocultar\';">Ver todas as OS ('+osDesvio.length+')</button>'+
        '<div id="kpi-os-todas" style="display:none;margin-top:10px"><div class="kpi-scroll">'+tDet+'</div></div></div>'):'');
  }
  // série diária p/ gráficos (lote conta uma vez)
  var serie=kpiSerieDias(rowsA);
  // OEE / Disponibilidade (fase 2): horas disponíveis por sub (do 42_) + janela do período
  var dispMap={}; (MAQUINAS_SUB_DB||[]).forEach(function(s){ if(s&&s.horas_disp_dia!=null&&Number(s.horas_disp_dia)>0)dispMap[(s.grupo||'')+'||'+s.nome]=Number(s.horas_disp_dia); });
  var oee=window._dispReady?kpiOEE(rowsA,dispMap,kpiJanela(per,rowsA)):null;
  // export (dados já agregados; nada de consulta nova)
  window._kpiExport={
    'Resumo':[['Indicador','Valor'],['Tempo rodando (min)',rodando],['Setup (min)',sSetup],['Produção (min)',sProd],['Paradas (min)',sPar],['Produzido 1ª etapa (m)',sQtd],['Previsto a rodar (m)',sRodar],['Líquido (m)',sBase],['Desperdício real (m)',dRealFis],['Desvio produção (min)',desvio],['Desp. setup (m)',sDespS],['OS',nOs]],
    'Por maquina':[['Máquina','Ops','Setup (min)','Prod real (min)','Prod est (min)','Produzido (m)','Previsto (m)','Desp real (m)','Desp setup (m)']].concat(maqArr.map(function(a){return [kGnome(a.grupo)+' · '+a.maquina,a.n,Math.round(a.setup),Math.round(a.prod),Math.round(a.prodEst),Math.round(a.qtd),Math.round(a.rodar),Math.round(a.qtd-a.base),Math.round(a.despS)];})),
    'Por operador':[['Operador','Ops','Setup (min)','Prod (min)','Paradas (min)','Metros']].concat(Object.keys(po).map(function(k){var a=po[k];return [KPI_NOMES[a.id]||'—',a.n,Math.round(a.setup),Math.round(a.prod),Math.round(a.par),Math.round(a.qtd)];})),
    'Paradas':[['Motivo','Ocorrências','Minutos']].concat(parArr.map(function(p){return [p.motivo,p.n,Math.round(p.min)];})),
    'Materia-prima':[podeFin?['Matéria-prima','OS','m² estim.','m² rodado','Custo bruto','ICMS','IPI']:['Matéria-prima','OS','m² estim.','m² rodado']].concat(matArr.map(function(a){return podeFin?[a.nome,a.nOs,a.m2Est,a.m2Real,a.custo,a.icms,a.ipi]:[a.nome,a.nOs,a.m2Est,a.m2Real];})),
    'OS':[['OS','Cliente','Produto','Estimado (m)','Real (m)','Desvio (m)','Desvio %']].concat(osDesvio.map(function(a){return [a.pedido+'-'+a.item,a.cliente,a.desc,Math.round(a.rodar),Math.round(a.qtd),Math.round(a.dPrev),Math.round(a._pct)];}))
  };
  // snapshot estruturado p/ o relatório PDF (mesmos agregados já calculados; sem consulta nova)
  var plSel=document.getElementById('kpi-periodo');
  window._kpiReport={
    filtros:{ periodo:(plSel?plSel.options[plSel.selectedIndex].text:''), grupo:(g?kGnome(g):'Todos os grupos'), maquina:(m||'Todas as máquinas'), operador:(op?(KPI_NOMES[op]||'—'):'Todos os operadores'), cliente:(cli||'Todos os clientes'), os:(os||'') },
    cards:{ rodando:rodando, setup:sSetup, prod:sProd, par:sPar, pctPar:pctPar, qtd:sQtd, rodar:sRodar, base:sBase, despReal:dRealFis, desvio:desvio, despS:sDespS, despSEst:sDespSEst, nOs:nOs, aprov:aproAtual },
    maqArr:maqArr, parArr:parArr, totalParMin:totalParMin, matArr:matArr, totM:totM, podeFin:podeFin, osDesvio:osDesvio,
    operadores:Object.keys(po).map(function(k){return po[k];}), oee:oee, per:per
  };
  function kp(ic,titulo,sub,corpo,helpKey){ return '<div class="kpanel"><div class="kpanel-h"><span class="kp-ic">'+kSvg(ic,18)+'</span><h3>'+apEsc(titulo)+'</h3>'+(helpKey?kHelpModal(helpKey):'')+(sub?'<span class="kp-right">'+apEsc(sub)+'</span>':'')+'</div>'+corpo+'</div>'; }
  document.getElementById('kpi-conteudo').innerHTML=
    '<div class="kgrid-3">'+
      kp('chart','Produção: Real vs. Previsto','metros/dia',kpiChartProducao(serie),'p_producao')+
      kp('donut','Paradas por Motivo','',kpiChartParadas(parArr,totalParMin),'p_paradas')+
      kp('pulse','Aproveitamento de Tempo','rodando vs paradas',kpiChartAproveitamento(serie,aproAtual),'p_aprov')+
    '</div>'+
    '<div class="kpanel-wrap">'+kp('target','OEE / Disponibilidade','por sub-máquina',kpiPainelOEE(oee),'oee')+'</div>'+
    '<div class="kgrid-2">'+
      kp('cog','Desempenho por Máquina','clique p/ detalhar',kpiRankingMaquinas(maqArr),'p_maquina')+
      kp('box','Matéria-prima'+(podeFin?' (Custo de Produção)':''),'por OS',matFinHtml+tMat,'p_materia')+
    '</div>'+
    '<div class="kpanel-wrap">'+kp('alert','OS com Maior Desvio de Produção','',osDesvHtml,'p_os')+'</div>'+
    '<div class="kpanel-wrap">'+kp('target','Desempenho por Operador','',(Object.keys(po).length?('<div class="ktbl-card kpi-scroll">'+tOp+'</div>'):kpiEmpty('Sem apontamentos por operador','Aparece quando os operadores lançarem produção/setup.','target')),'p_operador')+'</div>';
}
// tabela de OS (linhas clicaveis -> popup de detalhe por maquina/etapa)
function kOsTabela(list){
  if(!list.length)return '<div class="ap-hint">Sem dados no período/seleção.</div>';
  var head='<thead>'+
    '<tr><th class="l" rowspan="2">OS</th><th class="l" rowspan="2">Cliente</th><th class="l" rowspan="2">Produto</th>'+
    '<th class="grp sep" colspan="4">Metros</th><th class="sep" rowspan="2">Tempo prod. real/est. (min)</th></tr>'+
    '<tr><th class="sep">Produzido real/est.</th><th>Desp. real</th><th>Desp. vs prev</th><th>Desp. setup real/est</th></tr></thead>';
  var body=list.map(function(a){ var dReal=kNum(a.dReal), dPrev=kNum(a.dPrev), pctR=a.base>0?(dReal/a.base*100):null;
    return '<tr class="kpi-os-row" onclick="kpiAbrirOS('+a.pedido+','+a.item+')">'+
      '<td class="l">'+apEsc(a.pedido+'-'+a.item)+'</td>'+
      '<td class="l">'+apEsc(a.cliente||'—')+'</td>'+
      '<td class="l">'+apEsc(kDescCurta(a.desc))+'</td>'+
      '<td class="sep">'+kFmt(a.qtd)+' / '+kFmt(a.rodar)+'</td>'+
      '<td>'+(dReal>=0?'+':'')+kFmt(dReal)+(pctR!=null?(' ('+(pctR>=0?'+':'')+kFmt(pctR)+'%)'):'')+'</td>'+
      '<td>'+(dPrev>=0?'+':'')+kFmt(dPrev)+' ('+kPctD(dPrev,a.rodar)+')</td>'+
      '<td>'+kFmt(a.despS)+' / '+kFmt(a.despSEst)+'</td>'+
      '<td class="sep">'+kFmt(a.prod)+' / '+kFmt(a.prodEst)+'</td></tr>';
  }).join('');
  return '<table>'+head+'<tbody>'+body+'</tbody></table>';
}
async function kpiAbrirOS(pedido,item){
  if(!Object.keys(KPI_BASE).length)KPI_BASE=kBasesLiquidas();
  var ops=KPI_OPS.filter(function(o){return ''+o.pedido===''+pedido && ''+o.item===''+item;})
    .sort(function(a,b){return kNum(a.etapa_idx)-kNum(b.etapa_idx);});
  if(!ops.length)return;
  var cli=ops[0].cliente_nome||'—', desc=ops[0].descricao||'';
  var tt=document.getElementById('kpi-os-titulo'); if(tt)tt.textContent='OS '+pedido+'-'+item;
  var tProd=0,tProdEst=0,tSetup=0,tSetupEst=0,tDespS=0,tDespSEst=0,tDReal=0,tDPrev=0,tRodAll=0,tRodarAll=0;
  var linhas=ops.map(function(o){
    var rodar=kRodar(o), base=kBase(o), qtd=kNum(o.qtd_real), prod=kNum(o.prod_real_min);
    tProd+=prod; tProdEst+=kNum(o.prod_est_min); tSetup+=kNum(o.setup_real_min); tSetupEst+=kNum(o.setup_est_min); tDespS+=kNum(o.desp_setup_real); tDespSEst+=kNum(o.desp_setup_est);
    tDReal+=(qtd-base); tDPrev+=(qtd-rodar); tRodAll+=qtd; tRodarAll+=rodar;
    var velReal=prod>0?(qtd/prod*60):0, velPrev=kNum(o.vel_est), dReal=qtd-base, dPrev=qtd-rodar;
    return '<tr>'+
      '<td class="l">'+apEsc(o.etapa_idx)+'. '+apEsc(kGnome(o.grupo))+'</td>'+
      '<td class="l">'+apEsc(o.maquina||'—')+'</td>'+
      '<td class="sep">'+fmtMin(kNum(o.setup_real_min))+' / '+fmtMin(kNum(o.setup_est_min))+'</td>'+
      '<td>'+fmtMin(prod)+' / '+fmtMin(kNum(o.prod_est_min))+'</td>'+
      '<td class="sep">'+kFmt(qtd)+' / '+kFmt(rodar)+'</td>'+
      '<td>'+(dReal>=0?'+':'')+kFmt(dReal)+' ('+kPctD(dReal,base)+')</td>'+
      '<td>'+(dPrev>=0?'+':'')+kFmt(dPrev)+' ('+kPct(qtd,rodar)+')</td>'+
      '<td>'+kFmt(kNum(o.desp_setup_real))+' / '+kFmt(kNum(o.desp_setup_est))+'</td>'+
      '<td class="sep">'+kFmt(velReal)+' / '+kFmt(velPrev)+'</td></tr>';
  }).join('');
  var head='<thead>'+
    '<tr><th class="l" rowspan="2">Etapa</th><th class="l" rowspan="2">Máquina</th>'+
    '<th class="grp sep" colspan="2">Tempo (min)</th><th class="grp sep" colspan="4">Metros</th>'+
    '<th class="sep" rowspan="2">Vel. méd/prev</th></tr>'+
    '<tr><th class="sep">Setup real/est.</th><th>Produção real/est.</th>'+
    '<th class="sep">Produzido real/est.</th><th>Desp. real</th><th>Desp. vs prev</th><th>Desp. setup real/est</th></tr></thead>';
  // Produzido do total = 1a etapa (metros nao somam); desperdicio = SOMA por etapa; tempos somam
  var f0=kOsMetros(ops)||{}, tQtd=kNum(f0.qtd_real), tRodar=kRodar(f0), tLiq=kNum(f0.qtd_est);
  var dRealT=tQtd-tLiq, dPrevT=tQtd-tRodar, pctRT=tLiq>0?(dRealT/tLiq*100):null; // Total (nivel-OS): desp. real e vs prev = 1a etapa (NAO somam etapas)
  var foot='<tr style="font-weight:700"><td class="l" colspan="2">Total <span style="font-weight:400">(nível-OS: produzido, desp. real e vs prev = 1ª etapa · não somam)</span></td>'+
    '<td class="sep">'+fmtMin(tSetup)+' / '+fmtMin(tSetupEst)+'</td><td>'+fmtMin(tProd)+' / '+fmtMin(tProdEst)+'</td>'+
    '<td class="sep">'+kFmt(tQtd)+' / '+kFmt(tRodar)+'</td>'+
    '<td>'+(dRealT>=0?'+':'')+kFmt(dRealT)+(pctRT!=null?(' ('+(pctRT>=0?'+':'')+kFmt(pctRT)+'%)'):'')+'</td>'+
    '<td>'+(dPrevT>=0?'+':'')+kFmt(dPrevT)+' ('+kPctD(dPrevT,tRodar)+')</td>'+
    '<td>'+kFmt(tDespS)+' / '+kFmt(tDespSEst)+'</td><td class="sep">—</td></tr>';
  document.getElementById('kpi-os-conteudo').innerHTML=
    '<div class="ap-hint" style="margin-bottom:8px">Cliente: <b>'+apEsc(cli)+'</b>'+(desc?' · '+apEsc(desc):'')+'</div>'+
    '<div class="kpi-scroll"><table>'+head+'<tbody>'+linhas+foot+'</tbody></table></div>'+
    '<div class="ap-hint" style="margin-top:8px">real/est. = realizado / estimado. <b>Desp. real</b> (por etapa) = refugo <b>operacional</b> da etapa = rodado − (o que a próxima precisa rodar + o acerto dela); a <b>última etapa</b> = rodado − líquido do produto. O setup de cada máquina fica <b>só</b> na coluna Desp. setup. <b>Desp. vs prev</b> (por etapa) = rodado − o previsto a rodar da etapa (cascata). Já no <b>Total</b> (nível-OS), tanto a <b>Desp. real</b> (rodado da 1ª etapa − líquido) quanto a <b>Desp. vs prev</b> (rodado da 1ª etapa − previsto da 1ª etapa, que já embute a cascata) usam a <b>1ª etapa</b> e <b>não</b> somam as etapas — é o mesmo substrato passando nas duas. Vel. em '+(ops[0].unidade_est==='un'?'un':'m')+'/h.</div>'+
    '<h4 style="margin:14px 0 4px">Ocorrências por etapa</h4>'+
    '<div id="kpi-os-ocorr" class="pcp-loading"><span class="pcp-spin"></span><span>Carregando apontamentos…</span></div>';
  document.getElementById('modal-kpi-os').style.display='flex';
  // ocorrencias por etapa: data/hora, operador, metragem e velocidade por trecho
  try{
    var ids=ops.map(function(o){return o.operacao_id;});
    var ra=await supabaseClient.from('apontamentos').select('operacao_id,tipo,ts,operador_id,maquina,motivo,qtd').in('operacao_id',ids).order('ts',{ascending:true});
    if(ra&&ra.error)throw ra.error;
    var evByOp={}; (ra.data||[]).forEach(function(a){ (evByOp[a.operacao_id]=evByOp[a.operacao_id]||[]).push(a); });
    var nids=(ra.data||[]).map(function(a){return a.operador_id;}).filter(function(v){return v&&!KPI_NOMES[v];});
    nids=nids.filter(function(v,i){return nids.indexOf(v)===i;});
    if(nids.length){ try{ var pr=await supabaseClient.from('profiles').select('id,nome').in('id',nids); (pr.data||[]).forEach(function(p){KPI_NOMES[p.id]=p.nome;}); }catch(e){} }
    var oc=document.getElementById('kpi-os-ocorr'); if(oc){ oc.className=''; oc.innerHTML=kpiOcorrenciasHtml(ops,evByOp); }
  }catch(e){ var oc2=document.getElementById('kpi-os-ocorr'); if(oc2)oc2.innerHTML='<span class="ap-hint">Não foi possível carregar os apontamentos: '+apEsc(e.message||e)+'</span>'; }
}
function fecharKpiOS(){ var el=document.getElementById('modal-kpi-os'); if(el)el.style.display='none'; }
function kpiNome(id){ return (id&&KPI_NOMES[id])||'—'; }
// historico de apontamentos (reusa apHistorico) com velocidade por trecho, p/ o popup de KPI
function kpiHistHtml(ev,unit){
  var rows=apHistorico(ev); if(!rows.length)return '<div class="ap-hint" style="padding:4px 0">Sem apontamentos.</div>';
  var u=apEsc(unit||'m');
  var IC={setup:'🔧',prod:'▶️',parada:'⏸️',validada:'✅',reabertura:'🔓',lanc:'➕',slanc:'➕',obs:'📝'};
  var LB={setup:'Setup',prod:'Produção',parada:'Parada',validada:'Validação',reabertura:'Reabertura',lanc:'Lançamento',slanc:'Trecho',obs:'Observação'};
  function lineHtml(r,child){
    var ponto=(r.k==='validada'||r.k==='reabertura'||r.k==='obs'||((r.k==='lanc'||r.k==='slanc')&&!r.fim));
    var dur=(r.fim?(r.fim-r.ini):0);
    var per=ponto?apDT(r.ini):(r.fim?(apDT(r.ini)+' → '+apDT(r.fim)+' · '+apClock(dur)):(apDT(r.ini)+' · <i>em andamento</i>'));
    var extra='';
    if(r.k==='setup')extra=(r.qtd!=null?(' · desp. '+kFmt(r.qtd)+' '+u):'')+(r.trechos>1?(' ('+r.trechos+' trechos)'):'');
    else if(r.k==='prod'){ var h=dur/3600000; extra=' · total '+kFmt(r.qtd)+' '+u+(r.trechos>1?(' ('+r.trechos+' trechos)'):'')+((h>0&&r.qtd>0)?(' · <b>'+kFmt(r.qtd/h)+' '+u+'/h</b>'):''); }
    else if(r.k==='lanc'){ var h2=dur/3600000; extra=' · '+kFmt(r.qtd)+' '+u+((h2>0&&r.qtd>0)?(' · '+kFmt(r.qtd/h2)+' '+u+'/h'):''); }
    else if(r.k==='slanc'){ extra=' · '+kFmt(r.qtd)+' '+u; }
    else if(r.k==='parada')extra=(r.motivo?(' · '+apEsc(r.motivo)):'');
    else if(r.k==='obs')extra=' · <i>'+apEsc(r.motivo||'')+'</i>';
    return '<div style="display:flex;gap:8px;align-items:baseline;font-size:12px;padding:3px 0;border-top:1px solid var(--border)'+(child?';padding-left:30px;opacity:.9':'')+'">'+
      '<span style="width:18px;flex:none;text-align:center">'+IC[r.k]+'</span>'+
      '<span style="width:78px;flex:none;font-weight:600">'+LB[r.k]+'</span>'+
      '<span style="flex:1">'+per+extra+'</span>'+
      '<span style="color:var(--text3);white-space:nowrap">'+apEsc(kpiNome(r.op))+(r.fimOp&&r.fimOp!==r.op?(' / '+apEsc(kpiNome(r.fimOp))):'')+'</span></div>';
  }
  return rows.map(function(r){
    var out=lineHtml(r,false);
    if((r.k==='prod'||r.k==='setup')&&r.lancs&&r.lancs.length){ out+=r.lancs.map(function(l){return lineHtml(l,true);}).join(''); }
    return out;
  }).join('');
}
function kpiOcorrenciasHtml(ops,evByOp){
  return ops.map(function(o){
    var ev=(evByOp[o.operacao_id]||[]), u=o.unidade_est||'m';
    return '<div style="margin-top:8px;padding:8px 10px;border:1px solid var(--border);border-radius:8px">'+
      '<div style="font-weight:600;font-size:13px">'+apEsc(o.etapa_idx)+'. '+apEsc(kGnome(o.grupo))+(o.maquina?(' · '+apEsc(o.maquina)):'')+'</div>'+
      kpiHistHtml(ev,u)+'</div>';
  }).join('');
}

// ===================== RENDER: PAINEL DE PRODUÇÃO =====================
// Visibilidade de um item para o OPERADOR: grupo permitido e, se há sub-máquina fixada
// para o grupo, só quando o item está nela. Para não-operador, sempre visível.
// (Fonte única usada pelo filtro do painel E pela contagem de stats — ajuste 1.)
function itemVisivelOperador(r){
  if(!window._ehOperador) return true;
  if(!(PERFIL && Array.isArray(PERFIL.maquinas_permitidas) && PERFIL.maquinas_permitidas.length)) return true;
  if(PERFIL.maquinas_permitidas.indexOf(r.grupo)<0) return false;
  var m=(PERFIL.submaquinas_permitidas&&typeof PERFIL.submaquinas_permitidas==='object')?PERFIL.submaquinas_permitidas:{};
  var subFixa=m[r.grupo];
  if(subFixa && r.sub!==subFixa) return false;
  return true;
}
function renderStats(){
  var c={EM_PRODUCAO:0,AGUARDANDO_FATURAMENTO:0,FATURADO:0,EM_CARTEIRA:0,NAO_PRODUCAO:0};
  var el=document.getElementById('stats-bar');
  if(window._ehOperador){
    // Operador: conta só o que ele realmente vê (grupo + sub-máquina fixada).
    var emProd=ITENS.filter(function(r){return r.status==='EM_PRODUCAO' && itemVisivelOperador(r);}).length;
    el.style.gridTemplateColumns='1fr';
    el.innerHTML='<div class="stat blue"><div class="label">Itens em produção nas suas máquinas</div><div class="value">'+emProd+'</div></div>';
    return;
  }
  ITENS.forEach(function(r){
    if((r.produto||'').substring(0,2)!=='PA')c.NAO_PRODUCAO++;
    c[r.status]=(c[r.status]||0)+1;
  });
  el.innerHTML=
    '<div class="stat blue"><div class="label">Em produção</div><div class="value">'+c.EM_PRODUCAO+'</div></div>'+
    '<div class="stat warn"><div class="label">Aguard. faturamento</div><div class="value">'+c.AGUARDANDO_FATURAMENTO+'</div></div>'+
    '<div class="stat ok"><div class="label">Faturado (recente)</div><div class="value">'+c.FATURADO+'</div></div>'+
    '<div class="stat gray"><div class="label">Em carteira</div><div class="value">'+c.EM_CARTEIRA+'</div></div>'+
    '<div class="stat accent"><div class="label">Itens não-produção</div><div class="value">'+c.NAO_PRODUCAO+'</div></div>';
}
function statusLabel(s){
  return{EM_PRODUCAO:'Em produção',AGUARDANDO_FATURAMENTO:'Aguard. faturamento',FATURADO:'Faturado',EM_CARTEIRA:'Em carteira'}[s]||s;
}
// Situacao (apontamento): setup / producao / parado / aguardando / falta de material.
function situacaoMatch(r,fSit){
  if(!fSit)return true;
  var ent=r.apEntry||null, st=ent?ent.status:null;
  if(fSit==='setup')return st==='em_setup'||st==='setup_ok';
  if(fSit==='producao')return st==='em_producao';
  if(fSit==='parado')return st==='parado';
  if(fSit==='aguardando')return st==='aguardando'||(r.status==='EM_PRODUCAO'&&!ent);
  if(fSit==='material'){
    var pend=(PEND[r.pedido+'|'+r.item]||[]);
    var pendMat=pend.some(function(p){return /material/i.test(p.tipo||'');});
    var paradoMat=(st==='parado'&&/material/i.test((ent&&ent.paradaMotivo)||''));
    return pendMat||paradoMat;
  }
  return true;
}
function itemPassaFiltro(r,busca,fStatus,fTipo,fMaquina,dataDe,dataAte,fVendedor,fSub,fSituacao){
  if(fStatus&&r.status!==fStatus)return false;
  if(fTipo==='PA'&&(r.produto||'').substring(0,2)!=='PA')return false;
  if(fTipo==='NAO_PA'&&(r.produto||'').substring(0,2)==='PA')return false;
  if(fMaquina&&r.grupo!==fMaquina)return false;
  if(fSub&&r.sub!==fSub)return false;
  if(fSituacao&&!situacaoMatch(r,fSituacao))return false;
  if(fVendedor&&r.vendedor!==fVendedor)return false;
  if((dataDe||dataAte)&&!(r.entrega instanceof Date))return false;
  if(dataDe&&r.entrega<dataDe)return false;
  if(dataAte&&r.entrega>dataAte)return false;
  if(busca){
    var alvo=(r.clienteNome+' '+r.produto+' '+r.produtoDesc+' '+r.pedido+' '+(r.pedidoCliente||'')).toLowerCase();
    if(alvo.indexOf(busca.toLowerCase())===-1)return false;
  }
  return true;
}
function limparPeriodo(){
  document.getElementById('filtro-data-de').value='';
  document.getElementById('filtro-data-ate').value='';
  renderPainel();
}
function atualizarOpcoesMaquina(){
  var sel=document.getElementById('filtro-maquina');
  var atual=sel.value;
  var presentes=[];
  ITENS.forEach(function(r){if(r.grupo&&presentes.indexOf(r.grupo)===-1)presentes.push(r.grupo);});
  var ordemGrupos=GRUPOS.map(function(g){return g.nome;});
  presentes.sort(function(a,b){return ordemGrupos.indexOf(a)-ordemGrupos.indexOf(b);});
  sel.innerHTML='<option value="">Todas as máquinas</option>'+presentes.map(function(g){return'<option value="'+g+'">'+dispNome(g)+'</option>';}).join('');
  sel.value=atual;
}
function atualizarOpcoesSubmaquina(){
  var selG=document.getElementById('filtro-maquina');
  var selS=document.getElementById('filtro-submaquina');
  var atual=selS.value;
  var gNome=selG.value;
  if(!gNome){
    selS.innerHTML='<option value="">Todas as sub-máquinas</option>';
    selS.value='';
    selS.disabled=true;
    return;
  }
  var gInfo=gInfoDe(gNome);
  var subs=(gInfo&&gInfo.subs)?gInfo.subs:[];
  selS.disabled=!subs.length;
  selS.innerHTML='<option value="">Todas as sub-máquinas</option>'+subs.map(function(s){return'<option value="'+s+'">'+s+'</option>';}).join('');
  selS.value=(subs.indexOf(atual)>=0)?atual:'';
}
function atualizarOpcoesVendedor(){
  var sel=document.getElementById('filtro-vendedor');
  var atual=sel.value;
  var presentes=[];
  ITENS.forEach(function(r){if(r.vendedor&&presentes.indexOf(r.vendedor)===-1)presentes.push(r.vendedor);});
  presentes.sort(function(a,b){return nomeVendedorExibicao(a).localeCompare(nomeVendedorExibicao(b));});
  sel.innerHTML='<option value="">Todos os vendedores</option>'+presentes.map(function(v){return'<option value="'+v+'">'+nomeVendedorExibicao(v)+'</option>';}).join('');
  sel.value=atual;
}
function toggleTodosGrupos(){
  var chaves=Object.keys(porGrupoAtual||{});
  var algumAberto=chaves.some(function(g){return !gruposRecolhidos[g];});
  chaves.forEach(function(g){gruposRecolhidos[g]=algumAberto;});
  renderPainel();
}
function abrirParametros(){
  var html='';
  GRUPOS.forEach(function(g){
    html+='<div class="param-grupo-titulo">'+(g.display||g.nome)+'</div>';
    html+='<table class="param-table"><thead><tr><th>Máquina</th><th>Velocidade (m/h ou un/h)</th><th>Setup fixo</th><th>Desperdício</th></tr></thead><tbody>';
    var linhas=g.subs&&g.subs.length?g.subs:[g.nome];
    linhas.forEach(function(nome){
      var chave=normChave(nome);
      var vel=VELOCIDADES[chave]!==undefined?VELOCIDADES[chave]:(VELOCIDADES[normChave(g.nome)]!==undefined?VELOCIDADES[normChave(g.nome)]:'—');
      var setup=SETUP_FIXO[g.nome]!==undefined?SETUP_FIXO[g.nome]+' min':'—';
      var desp=DESPERDICIO[g.nome]!==undefined?DESPERDICIO[g.nome]+' m':'—';
      html+='<tr><td>'+nome+'</td><td>'+vel+'</td><td>'+setup+'</td><td>'+desp+'</td></tr>';
    });
    html+='</tbody></table>';
  });
  document.getElementById('modal-parametros-conteudo').innerHTML=html;
  document.getElementById('modal-parametros').style.display='flex';
}
function fecharParametros(){document.getElementById('modal-parametros').style.display='none';}

// ===================== IMPRESSÃO =====================
// Gera um documento de impressão limpo (sem selects/inputs, só dados),
// agrupado por máquina/sub-máquina, no layout já usado no Facilitador/Visualizador.
// Abrimos em aba própria porque window.print() direto pode ser bloqueado
// quando a página roda dentro de um iframe (como no preview de artefato).
var PRINT_DOC_CSS='*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;margin:0;padding:24px}.barra-acoes{margin-bottom:18px;display:flex;gap:10px;align-items:center}.barra-acoes button{padding:10px 18px;font-size:14px;border-radius:6px;border:1px solid #C52E35;background:#C52E35;color:#fff;cursor:pointer}.barra-acoes button.fechar{background:#fff;color:#333;border-color:#999}.barra-acoes .dica{font-size:12px;color:#777}.folha{page-break-after:always;padding-bottom:10px}.folha:last-child{page-break-after:auto}.cab-impressao{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #C52E35;padding-bottom:6px;margin-bottom:10px}.cab-impressao h1{color:#C52E35;font-size:22px;margin:0}.cab-info{font-size:11px;color:#555}table.tb-impressao{width:100%;border-collapse:collapse;font-size:11px}table.tb-impressao th{background:#F5F5F5;border:1px solid #C52E35;color:#C52E35;padding:5px 6px;text-align:left}table.tb-impressao td{border:1px solid #ddd;padding:4px 6px}tr.sub-row td{background:#FBEAEA;color:#C52E35;font-weight:bold}td.cli-trunc{max-width:150px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rodape-impressao{display:flex;justify-content:space-between;font-size:11px;margin-top:6px}.assinatura-impressao{display:flex;justify-content:space-between;font-size:11px;margin-top:40px;color:#333}@media print{.barra-acoes{display:none}}';

function padItem3(v){var s=''+v;while(s.length<3){s='0'+s;}return s;}

function totalPorUnidadeImpressao(itens){
  var tots={};
  itens.forEach(function(r){
    var n=parseNum(r.saldo);
    if(!isNaN(n)){var u=r.um||'?';tots[u]=(tots[u]||0)+n;}
  });
  var partes=Object.keys(tots).map(function(u){return fmtQtd(tots[u])+' '+u;});
  // mesmo M/L exibido no painel (respeita Configuracoes da OS), nao o da planilha.
  // Lote: todos rodam a MESMA teia -> conta UMA vez pelo maior (nao soma os membros).
  var ml=0,un=0,seenL={};
  itens.forEach(function(r){
    var lid=r.opAtual&&r.opAtual.loteId;
    if(lid){ if(seenL[lid])return; seenL[lid]=true;
      var ms=itens.filter(function(x){return x.opAtual&&x.opAtual.loteId===lid;});
      var ld=ms.filter(function(x){return x.opAtual&&x.opAtual.loteLider;})[0]||ms[0];
      var mu=mlUnidadeExibida(ld), mm=loteTeiaML(lid, ld, ms);
      if(mu==='un')un+=mm; else ml+=mm; return;
    }
    var v=mlExibido(r)||0; if(mlUnidadeExibida(r)==='un')un+=v; else ml+=v;
  });
  if(ml>0)partes.push(fmtQtd(ml)+' M/L');
  if(un>0)partes.push(fmtQtd(un)+' batidas/páginas');
  return partes.join(' | ')||'-';
}

function linhaImpressaoHtml(r){
  var desc=(r.produtoDesc||'').split(' - ').slice(1).join(' - ');
  var cli=r.clienteNome||'';
  // mesmas pendencias abertas do painel (a observacao antiga de overrides.obs nao e mais usada)
  var pend=PEND[r.pedido+'|'+r.item]||[];
  var obs=pend.length?apEsc(pend.map(function(p){return p.tipo;}).join(', ')):'-';
  var partes=[];
  partes.push('<tr>');
  partes.push('<td>'+r.pedido+'</td>');
  partes.push('<td>'+padItem3(r.item)+'</td>');
  partes.push('<td>'+apEsc(r.produto||'')+'</td>');
  partes.push('<td class="cli-trunc" title="'+cli+'">'+cli+'</td>');
  partes.push('<td>'+desc+'</td>');
  partes.push('<td>'+apEsc(MP_NOME_POR_PA[r.produto]||'')+'</td>');
  partes.push('<td style="text-align:right">'+fmtQtd(r.saldo)+'</td>');
  partes.push('<td>'+(r.um||'')+'</td>');
  partes.push('<td>'+fmtData(r.entrega)+'</td>');
  partes.push('<td>'+obs+'</td>');
  partes.push('</tr>');
  return partes.join('');
}
// LOTE na impressão: uma linha com os itens empilhados (§36), espelhando o painel.
function linhaLoteImpressaoHtml(membros){
  function col(arr){return arr.join('<div style="border-top:1px dashed #ccc;margin:2px 0"></div>');}
  var lider=membros.filter(function(x){return x.opAtual&&x.opAtual.loteLider;})[0]||membros[0];
  var pedCol=col(membros.map(function(x){return apEsc(''+x.pedido);}));
  var itCol=col(membros.map(function(x){return padItem3(x.item);}));
  var paCol=col(membros.map(function(x){return apEsc(x.produto||'');}));
  var cliCol=col(membros.map(function(x){return apEsc(x.clienteNome||'');}));
  var descCol=col(membros.map(function(x){return apEsc((x.produtoDesc||'').split(' - ').slice(1).join(' - '));}));
  var mpCol=apEsc(MP_NOME_POR_PA[lider.produto]||'');
  var qtdCol=col(membros.map(function(x){return fmtQtd(x.saldo);}));
  var unCol=col(membros.map(function(x){return apEsc(x.um||'');}));
  var entCol=col(membros.map(function(x){return fmtData(x.entrega);}));
  var pendAll=[]; membros.forEach(function(x){var p=PEND[x.pedido+'|'+x.item]||[]; if(p.length)pendAll=pendAll.concat(p);});
  var obs=pendAll.length?apEsc(pendAll.map(function(p){return p.tipo;}).join(', ')):'-';
  return '<tr class="lote-print"><td>🔗 '+pedCol+'</td><td>'+itCol+'</td><td>'+paCol+'</td>'+
    '<td class="cli-trunc">'+cliCol+'</td><td>'+descCol+'</td><td>'+mpCol+'</td>'+
    '<td style="text-align:right">'+qtdCol+'</td><td>'+unCol+'</td><td>'+entCol+'</td><td>'+obs+'</td></tr>';
}
function mapLinhasImpressao(lista){
  var out=[],done={};
  lista.forEach(function(r){
    var lid=r.opAtual&&r.opAtual.loteId;
    if(lid&&!done[lid]){ var membros=lista.filter(function(x){return x.opAtual&&x.opAtual.loteId===lid;}); if(membros.length>=2){done[lid]=true; out.push(linhaLoteImpressaoHtml(membros)); return;} }
    if(lid&&done[lid]) return;
    out.push(linhaImpressaoHtml(r));
  });
  return out.join('');
}

function blocoGrupoImpressaoHtml(g,itensGrupo,gInfo){
  var dataEmissao=new Date().toLocaleDateString('pt-BR');
  var out=[];
  out.push('<div class="folha">');
  out.push('<div class="cab-impressao"><h1>'+dispNome(g)+'</h1>');
  out.push('<div class="cab-info">Programacao de Producao | Emissao: '+dataEmissao+' | '+itensGrupo.length+' pedido(s)</div></div>');
  out.push('<table class="tb-impressao"><thead><tr>');
  out.push('<th>Pedido</th><th>It</th><th>PA</th><th>Cliente</th><th>Descricao</th><th>Materia-prima</th><th>Qtd</th><th>Un.</th><th>Entrega</th><th>Observacao</th>');
  out.push('</tr></thead><tbody>');
  if(gInfo&&gInfo.subs&&gInfo.subs.length){
    var porSub={};
    itensGrupo.forEach(function(r){var s=r.sub||'Sem submaquina';(porSub[s]=porSub[s]||[]).push(r);});
    var chaves=Object.keys(porSub).sort(function(a,b){
      var ia=gInfo.subs.indexOf(a),ib=gInfo.subs.indexOf(b);
      if(a==='Sem submaquina')ia=999;
      if(b==='Sem submaquina')ib=999;
      if(ia===-1)ia=998;
      if(ib===-1)ib=998;
      return ia-ib;
    });
    chaves.forEach(function(s){
      var lista=porSub[s].slice().sort(ordComparePainel);
      out.push('<tr class="sub-row"><td colspan="10">&gt; '+s+' - '+lista.length+' pedido(s)</td></tr>');
      out.push(mapLinhasImpressao(lista));
    });
  }else{
    var lista2=itensGrupo.slice().sort(ordComparePainel);
    out.push(mapLinhasImpressao(lista2));
  }
  out.push('</tbody></table>');
  out.push('<div class="rodape-impressao"><span>Total: '+totalPorUnidadeImpressao(itensGrupo)+'</span><span>PCP - '+dataEmissao+'</span></div>');
  out.push('<div class="assinatura-impressao"><span>Operador: ______________________</span><span>Assinatura: ______________________</span><span>Data/Hora: ______________________</span></div>');
  out.push('</div>');
  return out.join('');
}

function imprimirFiltro(){
  var busca=document.getElementById('busca').value;
  var fStatus=document.getElementById('filtro-status').value;
  var fTipo=document.getElementById('filtro-tipo').value;
  var fMaquina=document.getElementById('filtro-maquina').value;
  var fSub=document.getElementById('filtro-submaquina').value;
  var fVendedor=document.getElementById('filtro-vendedor').value;
  var vDe=document.getElementById('filtro-data-de').value;
  var vAte=document.getElementById('filtro-data-ate').value;
  var dataDe=vDe?new Date(vDe+'T00:00:00'):null;
  var dataAte=vAte?new Date(vAte+'T23:59:59'):null;
  var filtrados=ITENS.filter(function(r){
    return itemPassaFiltro(r,busca,fStatus,fTipo,fMaquina,dataDe,dataAte,fVendedor,fSub,(document.getElementById('filtro-situacao')||{}).value)&&r.status==='EM_PRODUCAO';
  });
  if(!filtrados.length){alert('Nenhum item em producao para os filtros atuais.');return;}
  var porGrupo={};
  filtrados.forEach(function(r){var g=r.grupo||'(SEM GRUPO)';(porGrupo[g]=porGrupo[g]||[]).push(r);});
  var ordemGrupos=GRUPOS.map(function(x){return x.nome;});
  var chavesGrupo=Object.keys(porGrupo).sort(function(a,b){
    var ia=ordemGrupos.indexOf(a),ib=ordemGrupos.indexOf(b);
    if(ia===-1)ia=999;
    if(ib===-1)ib=999;
    return ia-ib;
  });
  var corpo=chavesGrupo.map(function(g){return blocoGrupoImpressaoHtml(g,porGrupo[g],gInfoDe(g));}).join('');
  var partesDoc=[];
  partesDoc.push('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">');
  partesDoc.push('<title>Impressao - Programacao de Producao</title>');
  partesDoc.push('<style>'+PRINT_DOC_CSS+'</style></head><body>');
  partesDoc.push(corpo);
  partesDoc.push('</bo'+'dy></ht'+'ml>');
  var docHtml=partesDoc.join('');
  // Imprime sem abrir aba/janela nova: usa um iframe invisível na própria
  // página. Evita o travamento que acontecia quando a janela de impressão
  // ficava "presa" à aba principal (era preciso fechá-la para destravar).
  var iframeAntigo=document.getElementById('iframe-impressao');
  if(iframeAntigo)iframeAntigo.parentNode.removeChild(iframeAntigo);
  var iframe=document.createElement('iframe');
  iframe.id='iframe-impressao';
  iframe.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(iframe);
  var doc=iframe.contentWindow.document;
  doc.open();doc.write(docHtml);doc.close();
  var jaImprimiu=false;
  function imprimirEremover(){
    if(jaImprimiu)return;
    jaImprimiu=true;
    try{iframe.contentWindow.focus();iframe.contentWindow.print();}catch(e){}
    setTimeout(function(){if(iframe.parentNode)iframe.parentNode.removeChild(iframe);},500);
  }
  iframe.onload=imprimirEremover;
  setTimeout(imprimirEremover,500);
}

function ordCompare(a,b){
  // itens com PRIORIDADE vao para o topo da fila (entre eles, a ordem do arraste vale)
  var pr=(a.prioridade?0:1)-(b.prioridade?0:1); if(pr)return pr;
  var oa=(a.ordem===undefined||a.ordem===null)?null:a.ordem;
  var ob=(b.ordem===undefined||b.ordem===null)?null:b.ordem;
  if(oa!==null&&ob!==null)return oa-ob;
  if(oa!==null&&ob===null)return -1;
  if(oa===null&&ob!==null)return 1;
  var da=a.entrega instanceof Date?a.entrega.getTime():9e15;
  var db=b.entrega instanceof Date?b.entrega.getTime():9e15;
  return da-db;
}

// Ordenacao da fila DENTRO de cada maquina/sub conforme o seletor "Ordenar por".
// Padrao 'manual' = prioridade por arrastar (ordCompare). Os demais sao ordenacoes
// rapidas, so-visuais; o arrastar continua disponivel e "fixa" a ordem manual (ver onDrop).
function painelOrdenarModo(){
  var el=document.getElementById('painel-ordenar');
  return el?el.value:'manual';
}
function ordComparePainel(a,b){
  // prioridade sempre no topo, em qualquer modo de ordenacao
  var pr=(a.prioridade?0:1)-(b.prioridade?0:1); if(pr)return pr;
  var modo=painelOrdenarModo();
  if(modo==='manual')return ordCompare(a,b);
  var r=0;
  if(modo==='entrega'){
    var da=a.entrega instanceof Date?a.entrega.getTime():9e15;
    var db=b.entrega instanceof Date?b.entrega.getTime():9e15;
    r=da-db;
  }else if(modo==='saldo'){
    var sa=parseNum(a.saldo); var sb=parseNum(b.saldo);
    if(isNaN(sa))sa=Infinity; if(isNaN(sb))sb=Infinity;
    r=sa-sb;
  }else{
    var va='',vb='';
    if(modo==='materia'){ va=MP_NOME_POR_PA[a.produto]||''; vb=MP_NOME_POR_PA[b.produto]||''; }
    else if(modo==='cliente'){ va=a.clienteNome||''; vb=b.clienteNome||''; }
    else if(modo==='produto'){ va=a.produto||''; vb=b.produto||''; }
    var ea=va?0:1, eb=vb?0:1; // vazios por ultimo
    if(ea!==eb)return ea-eb;
    r=va.localeCompare(vb,'pt',{sensitivity:'base',numeric:true});
  }
  return r!==0?r:ordCompare(a,b); // desempate estavel pela prioridade manual/entrega
}

function opcoesGrupoHtml(r){
  var op=GRUPOS.map(function(g){return'<option value="'+g.nome+'"'+(r.grupo===g.nome?' selected':'')+'>'+(g.display||g.nome)+'</option>';}).join('');
  return '<option value="">'+(r.grupo?'- selecionar -':'Definir máquina')+'</option>'+op;
}
function opcoesSubHtml(r,gInfo){
  if(!gInfo||!gInfo.subs||!gInfo.subs.length)return'';
  var op=gInfo.subs.map(function(s){return'<option value="'+s+'"'+(r.sub===s?' selected':'')+'>'+s+'</option>';}).join('');
  return '<select class="sel-sub" onchange="mudarSubManual(\''+r.key+'\',this.value)"><option value="">- sub-máquina -</option>'+op+'</select>';
}
function opcoesObsHtml(r){
  if(!window._podeEditar){
    return r.obs?('<span class="campo-leitura">'+r.obs+'</span>'):'<span class="campo-leitura sem-valor">—</span>';
  }
  var op=CATEGORIAS.map(function(o){return'<option value="'+o+'"'+(r.obs===o?' selected':'')+'>'+o+'</option>';}).join('');
  return '<select class="sel-obs '+(r.obs?'ativo':'')+'" onchange="mudarObsManual(\''+r.key+'\',this.value)"><option value="">- sem observação -</option>'+op+'</select>';
}

function linhaHtml(r,draggable){
  var pend=(PEND[r.pedido+'|'+r.item]||[]);
  var pendBadge=pend.length?('<span class="badge pend-badge" title="'+apEsc(pend.map(function(p){return p.tipo+(p.obs?(' — '+p.obs):'');}).join(' | '))+'">⚠ '+apEsc(pend.map(function(p){return p.tipo;}).join(', '))+'</span>'):'';
  var override=''; // a tag "editado" foi removida a pedido do usuário
  var tagFinalizado=r.finalizadoManual?'<span class="tag-override" style="background:rgba(31,157,102,.12);color:var(--ok)">finalizado manual</span>':'';
  var tagPreImpressao=(r.grupoOriginal==='DIGITAL'&&r.grupo==='PRE-IMPRESSAO')?'<span class="tag-override" style="background:#E7EFFB;color:#2563AF">aguardando liberação p/ Digital</span>':'';
  var gInfo=gInfoDe(r.grupo);
  var ent=r.apEntry||null;
  var temApont=!!ent;
  var apTimer=temApont?(' '+apTimerSpan(ent.timerSince,ent.timerSub)):'';
  var apStatusTxt='';
  if(ent){
    apStatusTxt=apEsc(AP_STATUS_LABEL[ent.status]||ent.status);
    if(ent.status==='parado'&&ent.paradaMotivo)apStatusTxt='Em espera · '+apEsc(ent.paradaMotivo);
  }
  var parcialTag=(ent&&ent.parcial)?' <span class="ap-badge ap-b-setup" style="font-size:10px;white-space:nowrap">Parcial · etapa anterior em andamento</span>':'';
  var apSubBadge=apStatusTxt?('<span class="ap-badge '+(AP_SUB_CLASS[ent.status]||'ap-b-aguard')+'" style="margin-left:4px;font-size:10px;white-space:nowrap">'+apStatusTxt+apTimer+'</span>'+parcialTag):'';
  var maquinaCell='';
  if(r.status==='EM_PRODUCAO'||r.status==='EM_CARTEIRA'){
    if(temApont){
      if(ent.status==='aguardando'&&window._podeEditar){
        // Programador atribui a sub-maquina (vai para a fila da maquina) SEM iniciar setup.
        var subsAp=(gInfo&&gInfo.subs)||[];
        if(subsAp.length){
          var optsAp='<option value="">— atribuir máquina —</option>'+subsAp.map(function(s){return '<option value="'+apEsc(s)+'"'+(r.sub===s?' selected':'')+'>'+apEsc(s)+'</option>';}).join('');
          maquinaCell='<select class="sel-maquina" onchange="atribuirMaquina(\''+(ent.opId||'')+'\',this.value)">'+optsAp+'</select>';
        }else{
          var nm0=r.grupo?dispNome(r.grupo):null;
          maquinaCell=nm0?('<span class="campo-leitura">'+nm0+'</span>'):'<span class="campo-leitura sem-valor">—</span>';
        }
      }else{
        // Em andamento: so leitura. Se ha sub-maquina escolhida, mostra SO ela.
        var nmA=r.sub?apEsc(r.sub):(r.grupo?dispNome(r.grupo):null);
        maquinaCell=nmA?('<span class="campo-leitura">'+nmA+'</span>'):'<span class="campo-leitura sem-valor">—</span>';
      }
    }else if(window._podeEditar){
      maquinaCell='<div class="maquina-cell"><select class="sel-maquina" onchange="mudarGrupoManual(\''+r.key+'\',this.value)">'+opcoesGrupoHtml(r)+'</select>'+opcoesSubHtml(r,gInfo)+'</div>';
      if(r.grupo==='BATIDA'){
        maquinaCell+='<div class="imgs-wrap">Imgs faca:<input type="number" min="1" step="1" class="imgs-input" value="'+(r.imagens||'')+'" placeholder="1" onchange="mudarImagensManual(\''+r.key+'\',this.value)"></div>';
      }
      maquinaCell+='<button class="btn-finalizar" onclick="finalizarItem(\''+r.key+'\')"><i class="ti ti-check"></i> Finalizar</button>';
      // Item em programacao manual (etapa OFF) que tem etapas de apontamento ja
      // finalizadas: permite REABRIR a ultima etapa finalizada (ex. CORTE) p/ retrabalho.
      if(r.apManual&&r.temApontFin){ maquinaCell+='<button class="btn-reabrir" onclick="reabrirEtapaAnterior(\''+r.key+'\')"><i class="ti ti-arrow-back-up"></i> Reabrir etapa</button>'; }
    }else{
      var nomeMaq=r.grupo?dispNome(r.grupo):null;
      var subTxt=r.sub?(' / '+r.sub):'';
      var imgsTxt=(r.grupo==='BATIDA'&&r.imagens)?(' &middot; Imgs faca: '+r.imagens):'';
      maquinaCell=nomeMaq?('<span class="campo-leitura">'+nomeMaq+subTxt+imgsTxt+'</span>'):'<span class="campo-leitura sem-valor">—</span>';
    }
  }
  if(r.status==='AGUARDANDO_FATURAMENTO'&&window._podeEditar&&(r.apFinalizado||r.finalizadoManual)){
    var _reab=r.apFinalizado?('reabrirApontamento(\''+r.key+'\')'):('reabrirItem(\''+r.key+'\')');
    maquinaCell='<button class="btn-reabrir" onclick="'+_reab+'"><i class="ti ti-arrow-back-up"></i> Reabrir</button>';
  }
  if(r.status==='EM_PRODUCAO'&&grupoApontamentoOn(r.grupo)&&(typeof perm!=='function'||perm('acao_apontar'))){
    // Lote (§36 fase 2): o membro NÃO aponta sozinho — o apontamento é conduzido pela op líder.
    var _emLote=!!(r.opAtual&&r.opAtual.loteId), _ehLider=_emLote&&!!r.opAtual.loteLider;
    if(_emLote&&!_ehLider){
      maquinaCell+='<span class="campo-leitura" title="Este item roda em lote — aponte pela op líder" style="color:var(--accent)">🔗 em lote</span>';
    }else{
      maquinaCell+='<button class="btn-apontar" onclick="abrirApontamento(\''+r.key+'\')"><i class="ti ti-stopwatch"></i> Apontamento'+(_ehLider?' do lote':'')+'</button>';
    }
  }
  // Botao unico "Ações": junta Ver ficha, Configurações da OS, Pendência e Prioridade
  // (o Apontamento fica a parte). Mostra para EM_PRODUCAO/EM_CARTEIRA quando ha alguma
  // acao disponivel (gestor/editor, ou ficha p/ qualquer papel). Sino = tem pendencia.
  if((r.status==='EM_PRODUCAO'||r.status==='EM_CARTEIRA')&&(window._podeEditar||r.produto)){
    maquinaCell+='<button class="btn-carr'+(pend.length?' pend-on':'')+'" title="Ações" onclick="abrirAcoes(\''+r.key+'\')" style="width:auto;gap:5px;padding:6px 10px">'+
      '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'+
      '<span style="font-size:12px">Ações</span>'+(pend.length?' <span style="color:var(--warn)">⚠</span>':'')+'</button>';
  }
  var tempo=r.status==='EM_PRODUCAO'?formatarTempo(tempoExibido(r)):null;
  var tempoCell=tempo?'<span class="tempo-tag">'+tempo+'</span>':'<span style="color:var(--text3);font-size:10px">—</span>';
  // M/L total + restante dirigidos pelo apontamento (etapa atual), quando houver
  // Fallback do M/L p/ grupo em modo manual (apontamento OFF): usa a estimativa da FICHA da
  // etapa do GRUPO onde o item esta (mlOpManual) — SO o M/L total. Item sem ficha (sem op)
  // mantem o M/L da planilha (r.ml). "M/L rest." segue "—" no modo manual.
  var oa=(!temApont)?mlOpManual(r):null;
  var mlFicha=oa?((Number(oa.setupDesp)||0)+((oa.qtdRodar!=null)?Number(oa.qtdRodar):(Number(oa.qtdEst)||0))):null;
  var mlUnit=(temApont&&ent.unidadeEst==='un')?'un':((oa&&oa.unidadeEst==='un')?'un':'m/l');
  // M/L TOTAL = acerto (setup) + produção a rodar (com desperdício). M/L rest. desconta
  // o acerto já feito (quando o setup foi finalizado) e a produção já lançada.
  var setupDesp=temApont?(ent.setupDesp||0):0;
  var prodRodar=temApont?((ent.qtdRodar!=null)?ent.qtdRodar:(ent.qtdEst!=null?ent.qtdEst:0)):0;
  var produzido=temApont?(ent.produzido||0):0;
  var setupOk=temApont&&['setup_ok','em_producao','parado','finalizada'].indexOf(ent.status)>=0;
  var mlTotal=temApont?(setupDesp+prodRodar):null;
  var prodRest=Math.max(0,prodRodar-produzido);
  var mlRest=(mlTotal!=null)?((setupOk?0:setupDesp)+prodRest):null;
  var mlCell=(mlTotal!=null)?(fmtQtd(mlTotal)+' '+mlUnit):((mlFicha!=null)?(fmtQtd(mlFicha)+' '+mlUnit):(r.ml?fmtQtd(r.ml)+' m/l':''));
  var mlRestCell=(mlRest!=null)?'<span class="tempo-tag">'+fmtQtd(mlRest)+' '+mlUnit+'</span>':'<span style="color:var(--text3);font-size:10px">—</span>';
  var handle=draggable?'<i class="ti ti-grip-vertical drag-handle"></i>':'';
  return '<tr'+(draggable?' draggable="true" data-key="'+r.key+'" ondragstart="onDragStart(event)" ondragover="onDragOver(event)" ondragleave="onDragLeave(event)" ondrop="onDrop(event)" ondragend="onDragEnd(event)"':'')+'>'+
    '<td>'+handle+(loteElegivel(r)?'<input type="checkbox" class="lote-chk" data-key="'+r.key+'"'+(LOTE[r.key]?' checked':'')+' onchange="loteMarcar(this)">':'')+(r.prioridade?'<span title="Prioridade" style="color:var(--accent);font-weight:800;margin-right:3px">❗</span>':'')+r.pedido+'-'+r.item+((r.opAtual&&r.opAtual.loteId)?(' '+((window._podeEditar||rjGrupoOperadorMonta(r.grupo))?'<span role="button" tabindex="0" title="Gerenciar lote (desfazer / remover item)" style="cursor:pointer;color:var(--accent)" onclick="rjGerenciar('+jsAttr(r.opAtual.loteId)+')">🔗</span>':'<span title="Em lote de produção (roda junto com outros itens)" style="color:var(--accent)">🔗</span>')):'')+'</td>'+
    '<td>'+(r.clienteNome||'')+'</td>'+
    '<td>'+(r.produto||'')+'<div class="desc">'+(r.produtoDesc||'').split(' - ').slice(1).join(' - ')+'</div></td>'+
    '<td>'+apEsc(MP_NOME_POR_PA[r.produto]||'')+'</td>'+
    '<td>'+fmtData(r.entrega)+'</td>'+
    '<td>'+(r.saldo!==null&&r.saldo!==undefined?fmtQtd(r.saldo)+' '+(r.um||''):'')+'</td>'+
    '<td>'+mlCell+'</td>'+
    '<td>'+mlRestCell+'</td>'+
    '<td>'+tempoCell+'</td>'+
    '<td>'+((apSubBadge&&r.status==='EM_PRODUCAO')?(apSubBadge):('<span class="badge '+r.status.toLowerCase()+'">'+statusLabel(r.status)+'</span>'+apSubBadge))+override+tagFinalizado+tagPreImpressao+'</td>'+
    '<td>'+maquinaCell+'</td>'+
    '<td class="'+(pend.length?'pcp-obs-pend':'pcp-obs-vazio')+'" title="'+apEsc(pend.length?pend.map(function(p){return p.tipo+(p.obs?(' — '+p.obs):'');}).join(' | '):'')+'">'+apEsc(pend.length?pend.map(function(p){return p.tipo;}).join(', '):'sem observação')+'</td>'+
    '</tr>';
}

// ===== LOTE: uma única linha com os N itens empilhados por coluna (visual; §36) =====
// Carga da fila: no lote os itens rodam a MESMA teia (uma passada), então NÃO soma o M/L
// nem o tempo dos membros — conta o lote UMA vez pelo MAIOR (a teia = o item mais longo).
// Metros da TEIA do lote (um valor, não a soma nem a estimativa individual por ficha).
// L = LOTE_TEIA[lid] (maior necessidade entre as carreiras do LOTE) com o fator de desperdício
// e o setup do líder (carreiras-independentes). Fallback: maior mlExibido dos membros.
function loteTeiaML(lid, lider, membros){
  var L=(window.LOTE_TEIA&&LOTE_TEIA[lid]!=null)?Number(LOTE_TEIA[lid]):0;
  var ent=lider&&lider.apEntry;
  if(L>0&&ent){
    var liq=Number(ent.qtdEst)||0, rodar=(ent.qtdRodar!=null)?Number(ent.qtdRodar):liq;
    var wf=(liq>0)?(rodar/liq):1, setup=Number(ent.setupDesp)||0;
    return L*wf+setup;
  }
  var mx=0; (membros||[]).forEach(function(x){var v=(typeof mlExibido==='function')?(mlExibido(x)||0):0; if(v>mx)mx=v;});
  return mx;
}
function loteTeiaHoras(lid, lider){
  var L=(window.LOTE_TEIA&&LOTE_TEIA[lid]!=null)?Number(LOTE_TEIA[lid]):0;
  var ent=lider&&lider.apEntry, h=(typeof tempoExibido==='function')?(tempoExibido(lider)||0):0;
  if(L>0&&ent){
    var liq=Number(ent.qtdEst)||0, rodar=(ent.qtdRodar!=null)?Number(ent.qtdRodar):liq;
    var wf=(liq>0)?(rodar/liq):1;
    if(rodar>0) return h*((L*wf)/rodar);
  }
  return h;
}
function cargaFila(lista){
  var ml=0,horas=0,seen={};
  lista.forEach(function(r){
    var lid=r.opAtual&&r.opAtual.loteId;
    if(lid){
      if(seen[lid])return; seen[lid]=true;
      var ms=lista.filter(function(x){return x.opAtual&&x.opAtual.loteId===lid;});
      var ld=ms.filter(function(x){return x.opAtual&&x.opAtual.loteLider;})[0]||ms[0];
      ml+=loteTeiaML(lid, ld, ms); horas+=loteTeiaHoras(lid, ld); return;
    }
    ml+=mlExibido(r)||0; horas+=(tempoExibido(r)||0);
  });
  return {ml:ml,horas:horas};
}
// Colapsa os membros de um lote numa linha combinada; mantém o render normal p/ o resto.
function mapLinhasPainel(lista,draggable){
  var out=[], done={};
  lista.forEach(function(r){
    var lid=r.opAtual&&r.opAtual.loteId;
    if(lid&&!done[lid]){
      var membros=lista.filter(function(x){return x.opAtual&&x.opAtual.loteId===lid;});
      if(membros.length>=2){ done[lid]=true; out.push(linhaLoteHtml(membros,draggable)); return; }
    }
    if(lid&&done[lid]) return; // membro já incluído na linha combinada
    out.push(linhaHtml(r,draggable));
  });
  return out.join('');
}
function linhaLoteHtml(membros,draggable){
  var lider=membros.filter(function(x){return x.opAtual&&x.opAtual.loteLider;})[0]||membros[0];
  var lid=lider.opAtual.loteId, lent=lider.apEntry||null;
  function col(arr){return arr.join('<div style="border-top:1px dashed var(--border);margin:3px 0"></div>');}
  var ger=(window._podeEditar||rjGrupoOperadorMonta(lider.grupo))
    ? '<span role="button" tabindex="0" title="Gerenciar lote (desfazer / remover item)" style="cursor:pointer;color:var(--accent)" onclick="rjGerenciar('+jsAttr(lid)+')">🔗</span> '
    : '<span title="Lote de produção" style="color:var(--accent)">🔗</span> ';
  var pedCol=ger+col(membros.map(function(x){return (x.prioridade?'<span title="Prioridade" style="color:var(--accent);font-weight:800;margin-right:3px">❗</span>':'')+apEsc(x.pedido+'-'+x.item);}));
  var cliCol=col(membros.map(function(x){return apEsc(x.clienteNome||'');}));
  var prodCol=col(membros.map(function(x){return apEsc(x.produto||'')+'<div class="desc">'+apEsc((x.produtoDesc||'').split(' - ').slice(1).join(' - '))+'</div>';}));
  var mpCol=apEsc(MP_NOME_POR_PA[lider.produto]||'');
  var entCol=col(membros.map(function(x){return apEsc(fmtData(x.entrega));}));
  var saldoCol=col(membros.map(function(x){return (x.saldo!=null?apEsc(fmtQtd(x.saldo)+' '+(x.um||'')):'');}));
  // No lote todos rodam a MESMA teia (uma passada) — mostra UM valor (a teia, pelas carreiras do
  // lote, com setup+desperdício do líder), não a soma nem a estimativa individual por ficha.
  var _ulL=(lider.apEntry&&lider.apEntry.unidadeEst==='un')?'un':'m/l';
  var _teia=loteTeiaML(lid, lider, membros);
  var mlCol=apEsc(fmtQtd(_teia))+' '+_ulL+'<div style="color:var(--text3);font-size:10px">teia (todos juntos)</div>';
  // M/L rest. = teia − produzido na teia (o líder conduz a produção). Em aguardando = a teia inteira.
  var _lprod=(lider.apEntry&&lider.apEntry.produzido)?(Number(lider.apEntry.produzido)||0):0;
  var _lrest=Math.max(0,_teia-_lprod);
  var mlRestCol=apEsc(fmtQtd(_lrest))+' '+_ulL;
  var tempo=(lider.status==='EM_PRODUCAO')?formatarTempo(loteTeiaHoras(lid, lider)):null;
  var tempoCell=tempo?'<span class="tempo-tag">'+tempo+'</span>':'<span style="color:var(--text3);font-size:10px">—</span>';
  var lstatus=lent?(AP_STATUS_LABEL[lent.status]||lent.status):'Aguardando';
  var statusCell='<span class="ap-badge '+((lent&&AP_SUB_CLASS[lent.status])||'ap-b-aguard')+'" style="font-size:10px;white-space:nowrap">'+apEsc(lstatus)+' · lote de '+membros.length+'</span>';
  var btns='';
  if(lider.status==='EM_PRODUCAO'&&grupoApontamentoOn(lider.grupo)&&(typeof perm!=='function'||perm('acao_apontar'))){
    btns+='<button class="btn-apontar" onclick="abrirApontamento('+jsAttr(lider.key)+')"><i class="ti ti-stopwatch"></i> Apontamento do lote</button>';
  }
  btns+='<button class="btn-carr" title="Ações" onclick="abrirAcoesLote('+jsAttr(lid)+')" style="width:auto;gap:5px;padding:6px 10px">'+
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg><span style="font-size:12px">Ações</span></button>';
  // Máquina: em AGUARDANDO (gestor/editor) oferece o select de sub-máquina (atribui a sub do LÍDER;
  // os membros herdam na re-renderização). Em andamento fica só-leitura (a sub escolhida).
  var _lsubs=(gInfoDe(lider.grupo)&&gInfoDe(lider.grupo).subs)||[];
  var maqCell;
  if(lent&&lent.status==='aguardando'&&window._podeEditar&&_lsubs.length){
    var _lopts='<option value="">— atribuir máquina —</option>'+_lsubs.map(function(s){return '<option value="'+apEsc(s)+'"'+(lider.sub===s?' selected':'')+'>'+apEsc(s)+'</option>';}).join('');
    maqCell='<select class="sel-maquina" onchange="atribuirMaquina(\''+(lent.opId||'')+'\',this.value)">'+_lopts+'</select>'+btns;
  }else{
    maqCell=(lider.sub?'<div class="campo-leitura" style="margin-bottom:4px">'+apEsc(lider.sub)+'</div>':'')+btns;
  }
  var pendAll=[]; membros.forEach(function(x){var p=(typeof PEND!=='undefined'&&PEND)?(PEND[x.pedido+'|'+x.item]||[]):[]; if(p&&p.length)pendAll=pendAll.concat(p);});
  var obsCell=pendAll.length?apEsc(pendAll.map(function(p){return p.tipo;}).join(', ')):'sem observação';
  return '<tr class="lote-row" style="background:rgba(197,46,53,.045)" title="Lote de '+membros.length+' itens rodando juntos">'+
    '<td style="vertical-align:top">'+pedCol+'</td>'+
    '<td style="vertical-align:top">'+cliCol+'</td>'+
    '<td style="vertical-align:top">'+prodCol+'</td>'+
    '<td style="vertical-align:top">'+mpCol+'</td>'+
    '<td style="vertical-align:top">'+entCol+'</td>'+
    '<td style="vertical-align:top">'+saldoCol+'</td>'+
    '<td style="vertical-align:top">'+mlCol+'</td>'+
    '<td style="vertical-align:top">'+mlRestCol+'</td>'+
    '<td style="vertical-align:top">'+tempoCell+'</td>'+
    '<td style="vertical-align:top">'+statusCell+'</td>'+
    '<td style="vertical-align:top">'+maqCell+'</td>'+
    '<td style="vertical-align:top" class="'+(pendAll.length?'pcp-obs-pend':'pcp-obs-vazio')+'">'+obsCell+'</td>'+
    '</tr>';
}
// Ações do lote: submenu por item (reusa abrirAcoes) + Gerenciar lote (rjGerenciar).
function abrirAcoesLote(loteId){
  var membros=ITENS.filter(function(x){return x.opAtual&&x.opAtual.loteId===loteId;});
  var o=document.getElementById('modal-acoes-lote');
  if(!o){o=document.createElement('div');o.id='modal-acoes-lote';o.className='modal-overlay';o.style.display='none';o.onclick=function(e){if(e.target===o)o.style.display='none';};document.body.appendChild(o);}
  var linhas=membros.map(function(x){
    return '<tr><td>'+apEsc(x.pedido+'-'+x.item)+'</td><td>'+apEsc(x.produto||'')+'</td>'+
      '<td style="text-align:right"><button class="btn-sec" style="width:auto;margin:0;padding:4px 10px" onclick="document.getElementById(\'modal-acoes-lote\').style.display=\'none\';abrirAcoes('+jsAttr(x.key)+')">Ações</button></td></tr>';
  }).join('');
  o.innerHTML='<div class="modal-box" style="max-width:560px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><h3 style="margin:0;font-size:16px">Ações do lote</h3><button class="carr-x" onclick="document.getElementById(\'modal-acoes-lote\').style.display=\'none\'">✕</button></div>'+
    '<div class="ap-hint" style="margin-bottom:8px">Ações por item do lote (ficha, configurações da OS, pendência, prioridade):</div>'+
    '<table class="tbl" style="width:100%;font-size:12.5px"><tbody>'+linhas+'</tbody></table>'+
    '<div style="display:flex;gap:8px;justify-content:space-between;margin-top:14px"><button class="btn-sec" onclick="document.getElementById(\'modal-acoes-lote\').style.display=\'none\'">Fechar</button>'+
    '<button class="btn-primary" style="background:var(--accent)" onclick="document.getElementById(\'modal-acoes-lote\').style.display=\'none\';rjGerenciar('+jsAttr(loteId)+')">Gerenciar lote</button></div></div>';
  o.style.display='flex';
}
function theadPainelHtml(itens){
  return '<thead><tr>'+
    '<th>'+(itens.some(loteElegivel)?'<input type="checkbox" class="lote-todos" title="Selecionar todos desta lista" onchange="loteMarcarTodos(this)">':'')+'Pedido-Item</th><th>Cliente</th><th>Produto</th><th>Matéria-prima</th><th>Entrega</th><th>Saldo</th><th>M/L</th><th>M/L rest.</th><th>Tempo rest.</th><th>Status</th><th>Máquina</th><th>Obs</th>'+
    '</tr></thead>';
}
function tabelaHtml(itens,draggable){
  if(!itens.length)return'<div class="vazio">Nenhum item nesta categoria.</div>';
  return '<table>'+theadPainelHtml(itens)+'<tbody>'+mapLinhasPainel(itens,draggable)+'</tbody></table>';
}
// Um cabecalho por grupo; cada sub-maquina e um <tbody> aberto por uma faixa.
function tabelaSubsHtml(blocos){
  var todos=blocos.reduce(function(a,b){return a.concat(b.lista);},[]);
  return '<table>'+theadPainelHtml(todos)+blocos.map(function(b){
    return '<tbody><tr class="sub-band"><td colspan="12">'+
      (b.lista.some(loteElegivel)?'<input type="checkbox" class="lote-sub" title="Selecionar todos desta máquina" onchange="loteMarcarTodos(this)">':'')+
      apEsc(b.nome)+'<span class="sub-qtd">'+b.lista.length+' itens</span>'+barraCargaHtml(b.horas,b.ml)+'</td></tr>'+
      mapLinhasPainel(b.lista,true)+'</tbody>';
  }).join('')+'</table>';
}

function renderPainel(){
  // Lote (§36): membros herdam a sub-máquina/grupo da LÍDER (rodam juntos) — caem na mesma
  // fila e são renderizados como UMA linha combinada (linhaLoteHtml). Visual; não grava nada.
  (function(){ if(typeof ITENS==='undefined'||!ITENS)return; var byLote={};
    ITENS.forEach(function(r){var l=r.opAtual&&r.opAtual.loteId; if(l)(byLote[l]=byLote[l]||[]).push(r);});
    Object.keys(byLote).forEach(function(l){var ms=byLote[l]; var ld=ms.filter(function(x){return x.opAtual.loteLider;})[0]||ms[0];
      ms.forEach(function(x){ if(x!==ld){ x.sub=ld.sub; x.grupo=ld.grupo; } }); }); })();
  renderStats();
  atualizarOpcoesMaquina();
  atualizarOpcoesSubmaquina();
  atualizarOpcoesVendedor();
  var busca=document.getElementById('busca').value;
  var fStatus=document.getElementById('filtro-status').value;
  var fTipo=document.getElementById('filtro-tipo').value;
  var fMaquina=document.getElementById('filtro-maquina').value;
  var fSub=document.getElementById('filtro-submaquina').value;
  var fVendedor=document.getElementById('filtro-vendedor').value;
  var vDe=document.getElementById('filtro-data-de').value;
  var vAte=document.getElementById('filtro-data-ate').value;
  var dataDe=vDe?new Date(vDe+'T00:00:00'):null;
  var dataAte=vAte?new Date(vAte+'T23:59:59'):null;
  var filtrados=ITENS.filter(function(r){return itemPassaFiltro(r,busca,fStatus,fTipo,fMaquina,dataDe,dataAte,fVendedor,fSub,(document.getElementById('filtro-situacao')||{}).value);});

  // Operador: só os grupos atribuídos a ele e, se há sub-máquina fixada num grupo, só os
  // itens dessa sub (ajuste 1, opção B). itemVisivelOperador é a fonte única (ver renderStats).
  var emProducao=filtrados.filter(function(r){return r.status==='EM_PRODUCAO' && itemVisivelOperador(r);});
  var porGrupo={};
  emProducao.forEach(function(r){var g=r.grupo||'(SEM GRUPO)';(porGrupo[g]=porGrupo[g]||[]).push(r);});
  porGrupoAtual=porGrupo;

  var html='';
  var ordemGrupos=GRUPOS.map(function(g){return g.nome;});
  Object.keys(porGrupo).sort(function(a,b){
    var ia=ordemGrupos.indexOf(a),ib=ordemGrupos.indexOf(b);
    if(ia===-1)ia=999;if(ib===-1)ib=999;
    return ia-ib;
  }).forEach(function(g){
    var itens=porGrupo[g];
    var gInfo=gInfoDe(g);
    var recolhido=gruposRecolhidos[g]?' recolhido':'';
    var _cgG=cargaFila(itens); var horasTotal=_cgG.horas, mlTotalGrupo=_cgG.ml;

    html+='<div class="grupo-card'+recolhido+'">'+
      '<div class="grupo-header" onclick="toggleGrupo(\''+g+'\')">'+
        '<div class="grupo-nome"><i class="ti ti-chevron-down seta"></i>'+
        '<div class="grupo-icon">'+dispIcon(g)+'</div>'+imagemGrupoHtml(g)+'<span class="grupo-titulo">'+dispNome(g)+'</span></div>'+
        '<div class="grupo-count">'+itens.length+' itens</div>'+
      '</div>';

    if(gInfo&&gInfo.subs&&gInfo.subs.length){
      // agrupa por sub-máquina: cada sub é uma fila/máquina física independente
      var porSub={};
      itens.forEach(function(r){var s=r.sub||'(sem sub-máquina definida)';(porSub[s]=porSub[s]||[]).push(r);});
      var chavesSub=Object.keys(porSub).sort(function(a,b){
        var ia=gInfo.subs.indexOf(a),ib=gInfo.subs.indexOf(b);
        if(ia===-1)ia=999;if(ib===-1)ib=999;
        return ia-ib;
      });
      html+=barraCargaHtml(horasTotal,mlTotalGrupo,' · '+gInfo.subs.length+' máquinas no grupo');
      var blocos=chavesSub.map(function(s){
        var lista=porSub[s].slice().sort(ordComparePainel);
        var cg=cargaFila(lista);
        return {nome:s,lista:lista,horas:cg.horas,ml:cg.ml};
      });
      html+='<div class="table-wrap">'+tabelaSubsHtml(blocos)+'</div>';
    }else{
      var lista=itens.slice().sort(ordComparePainel);
      html+=barraCargaHtml(horasTotal,mlTotalGrupo)+'<div class="table-wrap">'+tabelaHtml(lista,true)+'</div>';
    }
    html+='</div>';
  });

  var secoes=window._ehOperador?[]:[
    {chave:'SECAO_AGUARDANDO',titulo:'Aguardando faturamento',lista:filtrados.filter(function(r){return r.status==='AGUARDANDO_FATURAMENTO';})},
    {chave:'SECAO_CARTEIRA',titulo:'Em carteira / aguardando início de produção',lista:filtrados.filter(function(r){return r.status==='EM_CARTEIRA';})},
    {chave:'SECAO_FATURADO',titulo:'Faturado (recente)',lista:filtrados.filter(function(r){return r.status==='FATURADO';})}
  ];
  secoes.forEach(function(s){
    if(!s.lista.length)return;
    porGrupoAtual[s.chave]=s.lista; // para o "recolher/expandir tudo" alcançar também estas seções
    var recolhido=gruposRecolhidos[s.chave]?' recolhido':'';
    html+='<div class="grupo-card'+recolhido+'">'+
      '<div class="grupo-header" onclick="toggleGrupo(\''+s.chave+'\')">'+
        '<div class="grupo-nome"><i class="ti ti-chevron-down seta"></i>'+s.titulo+'</div><div class="grupo-count">'+s.lista.length+' itens</div>'+
      '</div>'+
      '<div class="table-wrap">'+tabelaHtml(s.lista,false)+'</div>'+
    '</div>';
  });

  if(!html)html='<div class="vazio">Nenhum item encontrado com os filtros atuais.</div>';
  document.getElementById('content-painel').innerHTML=html;
  lotePodar();
  loteAtualizar();
}

function toggleGrupo(g){gruposRecolhidos[g]=!gruposRecolhidos[g];renderPainel();}

function mudarGrupoManual(key,val){
  setOverride(key,{grupo:val,sub:''});
  processarTudo();
}
function mudarSubManual(key,val){
  setOverride(key,{sub:val});
  processarTudo();
}
function mudarObsManual(key,val){
  setOverride(key,{obs:val});
  processarTudo();
}
function mudarImagensManual(key,val){
  var n=parseFloat((val||'').toString().replace(',','.'));
  setOverride(key,{imagens:(n&&n>0)?n:null});
  processarTudo();
}
function finalizarItem(key){
  if(!confirm('Marcar este item como FINALIZADO? Ele sai da máquina e vai para "Aguardando faturamento".'))return;
  var hoje=new Date();
  var iso=hoje.getFullYear()+'-'+('0'+(hoje.getMonth()+1)).slice(-2)+'-'+('0'+hoje.getDate()).slice(-2);
  (async function(){ await setOverride(key,{finalizado_em:iso}); processarTudo(); })();
}
function reabrirItem(key){
  if(!confirm('Reabrir este item? Ele volta para produção na máquina em que estava.'))return;
  (async function(){ await setOverride(key,{finalizado_em:null}); processarTudo(); })();
}
// Reabre uma OS finalizada PELO APONTAMENTO: insere 'reabertura' na ULTIMA etapa, que
// volta para produção (setup_ok, ou aguardando em validação). Dali o gestor corrige ou
// estorna (ex.: "Excluir último apontamento" no modal). Só gestor/editor.
// Estorna a OS INTEIRA (todas as etapas): apaga todos os apontamentos e volta tudo
// para 'aguardando'. Só gestor (RLS: delete de apontamentos = sou_gestor; update de
// ordem_operacoes = posso_editar). Para zerar item de teste de uma vez, sem ir etapa a etapa.
async function estornarOS(key){
  var r=ITENS.find(function(x){return x.key===key;}); if(!r)return;
  if(!confirm('ESTORNAR a OS inteira?\n\nApaga TODOS os apontamentos de TODAS as etapas e volta tudo para aguardando. Ação irreversível.'))return;
  try{
    var ro=await supabaseClient.from('ordens').select('id').eq('pedido',r.pedido).eq('item',r.item).maybeSingle();
    if(ro.error||!ro.data)throw (ro.error||new Error('OS não encontrada na camada de apontamento.'));
    var rop=await supabaseClient.from('ordem_operacoes').select('id').eq('ordem_id',ro.data.id);
    if(rop.error)throw rop.error;
    var ids=(rop.data||[]).map(function(o){return o.id;});
    if(ids.length){
      var del=await supabaseClient.from('apontamentos').delete().in('operacao_id',ids);
      if(del.error)throw del.error;
      var upd=await supabaseClient.from('ordem_operacoes').update({status:'aguardando',maquina:null}).in('id',ids);
      if(upd.error)throw upd.error;
    }
    fecharApontamento();
    await recarregarDoBanco(true,true);
  }catch(e){ alert('Não foi possível estornar a OS.\n'+(e.message||e)); }
}
async function reabrirApontamento(key){
  var r=ITENS.find(function(x){return x.key===key;}); if(!r)return;
  if(!confirm('Reabrir esta OS? A última etapa volta para AGUARDANDO — será preciso refazer o setup (Iniciar setup) antes de produzir.'))return;
  try{
    var ro=await supabaseClient.from('ordens').select('id').eq('pedido',r.pedido).eq('item',r.item).maybeSingle();
    if(ro.error||!ro.data)throw (ro.error||new Error('OS não encontrada na camada de apontamento.'));
    var rop=await supabaseClient.from('ordem_operacoes').select('id').eq('ordem_id',ro.data.id).order('etapa_idx',{ascending:false}).limit(1);
    if(rop.error||!rop.data||!rop.data.length)throw (rop.error||new Error('OS sem operações.'));
    var ins=await supabaseClient.from('apontamentos').insert({operacao_id:rop.data[0].id,tipo:'reabertura'});
    if(ins.error)throw ins.error;
    await recarregarDoBanco(true,true);
  }catch(e){ alert('Não foi possível reabrir: '+(e.message||e)); }
}
// Reabre a ETAPA FINALIZADA MAIS AVANCADA (ex.: CORTE) de um item que esta em
// programacao manual numa etapa OFF (ex.: REVISORA). Insere 'reabertura' nessa op
// -> ela volta p/ producao e o item retorna p/ aquela etapa (apontamento). Clicar
// de novo sobe mais uma etapa p/ tras. So gestor/editor.
async function reabrirEtapaAnterior(key){
  var r=ITENS.find(function(x){return x.key===key;}); if(!r)return;
  if(!confirm('Reabrir a última etapa finalizada (ex.: Corte) para retrabalho? Ela volta para AGUARDANDO — refaça o setup antes de produzir.'))return;
  try{
    var ro=await supabaseClient.from('ordens').select('id').eq('pedido',r.pedido).eq('item',r.item).maybeSingle();
    if(ro.error||!ro.data)throw (ro.error||new Error('OS não encontrada na camada de apontamento.'));
    var rop=await supabaseClient.from('ordem_operacoes').select('id,etapa_idx,grupo').eq('ordem_id',ro.data.id).eq('status','finalizada').order('etapa_idx',{ascending:false}).limit(1);
    if(rop.error||!rop.data||!rop.data.length)throw (rop.error||new Error('Nenhuma etapa finalizada para reabrir.'));
    var ins=await supabaseClient.from('apontamentos').insert({operacao_id:rop.data[0].id,tipo:'reabertura'});
    if(ins.error)throw ins.error;
    await recarregarDoBanco(true,true);
  }catch(e){ alert('Não foi possível reabrir a etapa: '+(e.message||e)); }
}

// ===================== SELEÇÃO EM LOTE (programação manual) =====================
// Só itens que já têm "Finalizar"/troca de máquina individual (sem apontamento ativo).
var LOTE={};
var LOTE_OCUPADO=false;
function loteElegivel(r){
  if(r.status!=='EM_PRODUCAO'&&r.status!=='EM_CARTEIRA') return false;
  // §34 (mover/finalizar): itens sem apontamento ativo, gestor/editor
  var kind34 = !!window._podeEditar && !r.apEntry;
  // "Rodar junto" (§36/consolidação): etapa atual aguardando num grupo ON
  return kind34 || rjElegivel(r);
}
// Operador do digital pode montar lote na máquina dele (flag operador_monta_lote do grupo, 48_).
function rjGrupoOperadorMonta(grupo){
  if(!window._loteReady) return false;
  var g=(MAQUINAS_GRUPOS_DB||[]).filter(function(x){return x.nome===grupo;})[0];
  return !!(g&&g.operador_monta_lote);
}
function rjPodeSelecionar(r){
  return !!window._ehOperador && (typeof itemVisivelOperador!=='function'||itemVisivelOperador(r)) && rjGrupoOperadorMonta(r.grupo);
}
// Item apto a "rodar junto": etapa atual AGUARDANDO (setup não iniciado), grupo dirigido por apontamento,
// ainda fora de lote. Permitido a gestor/editor sempre; operador só no digital (flag do grupo).
function rjElegivel(r){
  if(!(r.status==='EM_PRODUCAO' && r.opAtual && r.opAtual.status==='aguardando')) return false;
  if(r.opAtual.loteId) return false;
  if(typeof grupoApontamentoOn==='function' && !grupoApontamentoOn(r.grupo)) return false;
  return !!window._podeEditar || rjPodeSelecionar(r);
}
function rjLinhasSelecionadas(){
  return Object.keys(LOTE).map(function(k){ return ITENS.filter(function(r){return r.key===k;})[0]; }).filter(Boolean);
}
function loteRegistros(keys,campos,uid,agora){
  return keys.map(function(k){
    var p=k.split('|');
    return Object.assign({pedido:parseInt(p[0]),item:parseInt(p[1]),entrega_key:p[2]||'SEM-DATA'},campos,
      {atualizado_por:uid,atualizado_em:agora,ausente_desde:null});
  });
}
function loteMarcar(el){
  var k=el.getAttribute('data-key');
  if(el.checked)LOTE[k]=true; else delete LOTE[k];
  loteAtualizar();
}
function loteEscopo(el){ return el.closest(el.classList.contains('lote-sub')?'tbody':'table'); }
function loteMarcarTodos(el){
  loteEscopo(el).querySelectorAll('.lote-chk').forEach(function(c){
    c.checked=el.checked;
    var k=c.getAttribute('data-key');
    if(el.checked)LOTE[k]=true; else delete LOTE[k];
  });
  loteAtualizar();
}
function loteLimpar(){ LOTE={}; renderPainel(); }
// Item que saiu da tela (filtro, outra pessoa finalizou) sai da seleção: nunca agir no que não se vê.
function lotePodar(){
  var vis={};
  document.querySelectorAll('#content-painel .lote-chk').forEach(function(c){vis[c.getAttribute('data-key')]=true;});
  Object.keys(LOTE).forEach(function(k){if(!vis[k])delete LOTE[k];});
}
function loteAtualizar(){
  document.querySelectorAll('#content-painel .lote-todos, #content-painel .lote-sub').forEach(function(h){
    var t=loteEscopo(h), total=t.querySelectorAll('.lote-chk').length, n=t.querySelectorAll('.lote-chk:checked').length;
    h.checked=n>0&&n===total; h.indeterminate=n>0&&n<total;
  });
  var bar=document.getElementById('lote-bar'); if(!bar)return;
  var qtd=Object.keys(LOTE).length;
  if(!qtd){bar.style.display='none';return;}
  document.getElementById('lote-qtd').textContent=qtd+(qtd===1?' item selecionado':' itens selecionados');
  // Botões: "Rodar junto" quando a seleção (≥2) é toda apta e do mesmo grupo; Mover/Finalizar só gestor/editor.
  var selRows=rjLinhasSelecionadas();
  var rjOk=selRows.length>=2 && selRows.length===qtd && selRows.every(rjElegivel)
           && selRows.every(function(r){return r.grupo===selRows[0].grupo;});
  var btnRj=document.getElementById('lote-btn-rj'); if(btnRj)btnRj.style.display=rjOk?'':'none';
  var btnsEd=document.getElementById('lote-btns-edit'); if(btnsEd)btnsEd.style.display=(window._podeEditar?'contents':'none');
  var sel=document.getElementById('lote-grupo'), atual=sel.value;
  sel.innerHTML='<option value="">- máquina de destino -</option>'+GRUPOS.map(function(g){return '<option value="'+apEsc(g.nome)+'">'+apEsc(g.display||g.nome)+'</option>';}).join('');
  sel.value=atual;
  if(bar.style.display==='none'){bar.style.display='flex';loteSubs();}
  var cab=document.querySelector('.header');
  bar.style.top=((cab?cab.offsetHeight:0)+8)+'px';
}
function loteSubs(){
  var g=gInfoDe(document.getElementById('lote-grupo').value);
  var el=document.getElementById('lote-sub');
  var subs=(g&&g.subs)||[];
  el.innerHTML='<option value="">- sem sub-máquina -</option>'+subs.map(function(s){return '<option value="'+apEsc(s)+'">'+apEsc(s)+'</option>';}).join('');
  el.style.display=subs.length?'':'none';
}
function loteResumo(keys){
  var nomes=keys.slice(0,15).map(function(k){var p=k.split('|');return p[0]+'-'+p[1];}).join(', ');
  return nomes+(keys.length>15?' e mais '+(keys.length-15):'');
}
async function loteGravar(keys,campos){
  if(LOTE_OCUPADO)return false;
  LOTE_OCUPADO=true;
  try{
    var uid=(await supabaseClient.auth.getUser()).data.user.id;
    // um unico upsert: ou grava o lote inteiro, ou nada
    var r=await supabaseClient.from('overrides').upsert(loteRegistros(keys,campos,uid,new Date().toISOString()),{onConflict:'pedido,item,entrega_key'});
    if(r.error)throw r.error;
    keys.forEach(function(k){OVERRIDES[k]=Object.assign({},OVERRIDES[k]||{},campos);});
    LOTE={};
    processarTudo();
    return true;
  }catch(e){
    alert('Não foi possível salvar o lote: '+(e.message||e));
    console.error(e);
    return false;
  }finally{ LOTE_OCUPADO=false; }
}
// Divide a seleção do "Mover" entre dois caminhos: OVERRIDE (itens manuais, sem apontamento —
// o painel respeita overrides.grupo/sub) e APONTAMENTO (itens dirigidos por apontamento, cuja
// máquina/fila vem de ordem_operacoes.maquina — o override é IGNORADO pelo painel, por isso a
// sub é atribuída por atribuirMaquina). Itens com apontamento cuja etapa atual não é no grupo de
// destino não mudam por aqui (troca de grupo é roteiro / Configurações da OS). Função PURA.
function lotePlanoMover(rows, grupoDest, subDest){
  var plano={manual:[], apont:[], grupoDif:[]};
  (rows||[]).forEach(function(r){
    if(!r) return;
    if(r.apEntry && r.opAtual && r.opAtual.opId){
      if(r.grupo===grupoDest) plano.apont.push({key:r.key, opId:r.opAtual.opId});
      else plano.grupoDif.push(r.key);
    } else {
      plano.manual.push(r.key);
    }
  });
  return plano;
}
async function loteMover(){
  var rows=rjLinhasSelecionadas(); if(!rows.length)return;
  var grupo=document.getElementById('lote-grupo').value;
  var sub=document.getElementById('lote-sub').value;
  if(!grupo){alert('Escolha a máquina de destino.');return;}
  var plano=lotePlanoMover(rows,grupo,sub);
  // A fila dos itens com apontamento é POR SUB-MÁQUINA; sem sub escolhida não há o que atribuir.
  if(plano.apont.length && !sub){ alert('Para itens com apontamento, escolha a sub-máquina de destino (a fila é por sub-máquina).'); return; }
  var total=plano.manual.length+plano.apont.length;
  if(!total){ alert('Nenhum item desta seleção pode ir para '+dispNome(grupo)+(sub?' / '+sub:'')+(plano.grupoDif.length?'.\n\nOs itens com apontamento selecionados estão numa etapa de outro grupo (troque pelo roteiro / Configurações da OS).':'.'));return; }
  if(!confirm('Mover '+total+' item(ns) para '+dispNome(grupo)+(sub?' / '+sub:'')+'?\n\n'+loteResumo(rows.map(function(r){return r.key;}))))return;
  // 1) manuais -> override (grupo+sub). loteGravar limpa LOTE e re-renderiza do estado em memória.
  if(plano.manual.length){ if(!await loteGravar(plano.manual,{grupo:grupo,sub:sub}))return; }
  // 2) apontamento -> atribui a sub na operação atual (skipReload=true p/ recarregar 1x só).
  if(plano.apont.length){
    try{
      for(var i=0;i<plano.apont.length;i++){ await atribuirMaquina(plano.apont[i].opId, sub, true); }
    }catch(e){ alert('Não foi possível atribuir a sub-máquina de alguns itens: '+(e.message||e)); }
    LOTE={};
    await recarregarDoBanco(true,true);
  }
  // Avisos do que NÃO mudou de fila.
  var avisos=[];
  if(plano.grupoDif.length) avisos.push(plano.grupoDif.length+' item(ns) com apontamento não mudaram: a etapa atual deles não é em '+dispNome(grupo)+' (troca de grupo é pelo roteiro / Configurações da OS): '+loteResumo(plano.grupoDif));
  var ficaram=ITENS.filter(function(r){return plano.manual.indexOf(r.key)>=0&&r.grupo!==grupo;});
  if(ficaram.length) avisos.push(ficaram.length+' item(ns) manuais não mudaram de fila porque a etapa dessa máquina já foi finalizada na OS: '+loteResumo(ficaram.map(function(r){return r.key;})));
  if(avisos.length) alert(avisos.join('\n\n'));
}
async function loteFinalizar(){
  var keys=Object.keys(LOTE); if(!keys.length)return;
  if(!confirm('Marcar '+keys.length+' item(ns) como FINALIZADO? Eles saem das máquinas e vão para "Aguardando faturamento".\n\n'+loteResumo(keys)))return;
  var h=new Date();
  var iso=h.getFullYear()+'-'+('0'+(h.getMonth()+1)).slice(-2)+'-'+('0'+h.getDate()).slice(-2);
  await loteGravar(keys,{finalizado_em:iso});
}

// ===================== RODAR JUNTO (consolidação de produção — fase 1) =====================
// Funções PURAS da apropriação (testadas em tests/js/lote.test.mjs). Mesmo passo garantido pela
// trava: toda carreira rende a mesma qtd de etiquetas por metro. "Somar e distribuir nas carreiras":
// distribui N carreiras ∝ quantidade (cada item ≥1), metros = o que satisfaz o item mais apertado.
function loteDistribuiCarreiras(qtds, N){
  qtds=(qtds||[]).map(function(q){return (Number(q)>0)?Number(q):0;});
  var k=qtds.length; if(k===0) return [];
  N=Math.max(Math.round(Number(N)||0), k); // nunca menos de 1 por item
  var S=qtds.reduce(function(a,b){return a+b;},0);
  var base=[], rem=[], used=0, i;
  if(S<=0){ for(i=0;i<k;i++)base.push(1); used=k; i=0; while(used<N){base[i%k]++;used++;i++;} return base; }
  for(i=0;i<k;i++){ var ideal=N*qtds[i]/S; var b=Math.max(1,Math.floor(ideal)); base.push(b); rem.push(ideal-Math.floor(ideal)); used+=b; }
  while(used>N){ var idx=-1,mn=Infinity; for(var j=0;j<k;j++){ if(base[j]>1&&rem[j]<mn){mn=rem[j];idx=j;} } if(idx<0)break; base[idx]--; rem[idx]=Infinity; used--; }
  while(used<N){ var idx2=-1,mx=-1; for(var j2=0;j2<k;j2++){ if(rem[j2]>mx){mx=rem[j2];idx2=j2;} } if(idx2<0)idx2=0; base[idx2]++; rem[idx2]=-1; used++; }
  return base;
}
// itens=[{qtd,carr}], passo em mm. Retorna metros da teia (o maior necessário entre as carreiras).
function loteMetros(itens, passoMm){
  var p=(Number(passoMm)||0)/1000; if(p<=0) return 0;
  var L=0; (itens||[]).forEach(function(it){ var c=(Number(it.carr)>0)?Number(it.carr):1; var q=(Number(it.qtd)>0)?Number(it.qtd):0; var need=q*p/c; if(need>L)L=need; });
  return L;
}
// Orquestra: qtds (etiquetas pedidas), N carreiras, passo mm -> {carr, metros, out(etiquetas), sobra}.
function loteApropria(qtds, N, passoMm){
  qtds=(qtds||[]).map(function(q){return (Number(q)>0)?Number(q):0;});
  var carr=loteDistribuiCarreiras(qtds, N);
  var L=loteMetros(qtds.map(function(q,i){return {qtd:q,carr:carr[i]};}), passoMm);
  var p=(Number(passoMm)||0)/1000;
  var out=carr.map(function(c){ return p>0 ? c*L/p : 0; });
  var sobra=out.map(function(o,i){ return o-qtds[i]; });
  return {carr:carr, metros:L, out:out, sobra:sobra};
}

var RJ=null;
function rjFechar(){ var o=document.getElementById('modal-rj'); if(o)o.style.display='none'; RJ=null; }
function rjMsg(o,html){ var b=o.querySelector('.modal-box'); if(b)b.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="margin:0;font-size:16px">Rodar junto</h3><button class="carr-x" onclick="rjFechar()">✕</button></div><div class="ap-hint" style="white-space:normal">'+html+'</div><div style="margin-top:14px"><button class="btn-sec" onclick="rjFechar()">Fechar</button></div>'; }
async function rjAbrir(){
  var rows=rjLinhasSelecionadas();
  if(rows.length<2){alert('Selecione ao menos 2 itens para rodar junto.');return;}
  if(!rows.every(function(r){return r.grupo===rows[0].grupo;})){alert('Os itens precisam estar no mesmo grupo/etapa.');return;}
  if(!rows.every(rjElegivel)){alert('Todos os itens precisam estar AGUARDANDO (setup não iniciado) e fora de outro lote.');return;}
  if(!window._loteReady){alert('Recurso indisponível: aplique o 48_producao_lotes.sql e recarregue.');return;}
  var o=document.getElementById('modal-rj');
  if(!o){ o=document.createElement('div'); o.id='modal-rj'; o.className='modal-overlay'; o.style.display='none'; o.onclick=function(ev){if(ev.target===o)rjFechar();}; document.body.appendChild(o); }
  o.innerHTML='<div class="modal-box" style="max-width:860px"><div class="pcp-loading"><span class="pcp-spin"></span><span>Carregando…</span></div></div>';
  o.style.display='flex';
  try{
    var opIds=rows.map(function(r){return r.opAtual.opId;});
    var opsR=await supabaseClient.from('ordem_operacoes').select('id,ordem_id,grupo,carreiras,qtd_est,unidade_est,status,lote_id').in('id',opIds);
    if(opsR.error)throw opsR.error; var ops=opsR.data||[];
    var ordR=await supabaseClient.from('ordens').select('id,pedido,item,produto_codigo,mp_id,mp_largura_mm').in('id',ops.map(function(x){return x.ordem_id;}));
    if(ordR.error)throw ordR.error; var ordById={}; (ordR.data||[]).forEach(function(x){ordById[x.id]=x;});
    var pcods=Array.from(new Set((ordR.data||[]).map(function(x){return x.produto_codigo;}).filter(Boolean)));
    var prodR=await supabaseClient.from('produtos').select('codigo_pa,alt_etiqueta,gap_etiqueta,materia_prima_id,larg_substrato').in('codigo_pa',pcods);
    if(prodR.error)throw prodR.error; var prodBy={}; (prodR.data||[]).forEach(function(p){prodBy[p.codigo_pa]=p;});
    var itens=[], incompat=[];
    ops.forEach(function(op){
      var ord=ordById[op.ordem_id]||{}, prod=prodBy[ord.produto_codigo]||{};
      var passo=(Number(prod.alt_etiqueta)||0)+(Number(prod.gap_etiqueta)||0), carr=Number(op.carreiras)||1, unm=op.unidade_est;
      var et=(unm==='m'&&passo>0)?(Number(op.qtd_est)||0)*carr*1000/passo:0;
      var mp=(ord.mp_id!=null)?ord.mp_id:((prod.materia_prima_id!=null)?prod.materia_prima_id:null);
      var larg=(ord.mp_largura_mm!=null)?Number(ord.mp_largura_mm):(Number(prod.larg_substrato)||0);
      var reason=null;
      if(op.status!=='aguardando')reason='não está aguardando';
      else if(op.lote_id)reason='já em lote';
      else if(unm!=='m')reason='etapa não é em metros';
      else if(!(passo>0))reason='ficha sem passo (alt+gap)';
      itens.push({opId:op.id,ordemId:op.ordem_id,pedido:ord.pedido,item:ord.item,pa:ord.produto_codigo,passo:passo,mp:mp,larg:larg,et:et,carr:carr});
      if(reason)incompat.push((ord.pedido!=null?ord.pedido+'-'+ord.item:op.id)+' ('+reason+')');
    });
    if(incompat.length){ rjMsg(o,'Não dá para montar o lote:<br>'+incompat.map(apEsc).join('<br>')); return; }
    var p0=itens[0].passo, mp0=itens[0].mp;
    if(itens.some(function(it){return Math.abs(it.passo-p0)>0.001;})){ rjMsg(o,'Os itens têm <b>passos diferentes</b> (alt+gap). Só dá para rodar junto com o mesmo passo.'); return; }
    if(itens.some(function(it){return String(it.mp)!==String(mp0);})){ rjMsg(o,'Os itens têm <b>matérias-primas diferentes</b>. Só dá para rodar junto na mesma MP.'); return; }
    // MESMO PRODUTO (todos o mesmo PA): modo simples — 1 corrida nas carreiras da ficha, soma as qtds.
    var pa0=itens[0].pa, mesmoP=!!pa0 && itens.every(function(it){return it.pa===pa0;});
    if(mesmoP && !window._loteMesmoReady){ mesmoP=false; } // RPC montar_lote_mesmo_produto ausente -> cai no modo padrão
    if(mesmoP){
      RJ={ grupo:rows[0].grupo, itens:itens, passo:p0, mp:mp0, largura:itens[0].larg||0,
           mesmoProduto:true, carrFicha:Math.max(1, Number(itens[0].carr)||1) };
    } else {
      RJ={ grupo:rows[0].grupo, itens:itens, passo:p0, mp:mp0, largura:itens[0].larg||0,
           carr:loteDistribuiCarreiras(itens.map(function(it){return it.et;}), itens.length) };
    }
    rjRender(o);
  }catch(e){ rjMsg(o,'Não foi possível carregar.<br>'+apEsc(e&&e.message||e)); }
}
function rjRender(o){
  if(RJ&&RJ.mesmoProduto)return rjRenderMesmo(o);
  var larg=RJ.largura||0;
  var head='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><div><h3 style="margin:0;font-size:16px">Rodar junto — '+apEsc(dispNome?dispNome(RJ.grupo):RJ.grupo)+'</h3><div style="font-size:12px;color:var(--text3)">mesma MP e mesmo passo · '+RJ.itens.length+' itens</div></div><button class="carr-x" onclick="rjFechar()">✕</button></div>';
  var cfg='<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end;margin:10px 0 4px">'+
    '<label class="f-fld" style="margin:0">Largura da teia (mm)<input id="rj-larg" type="number" min="0" step="0.1" value="'+apEsc(larg)+'" style="width:120px"></label>'+
    '<label class="f-fld" style="margin:0">Carreiras (total)<input id="rj-n" type="number" min="'+RJ.itens.length+'" value="'+RJ.carr.reduce(function(a,b){return a+b;},0)+'" onchange="rjSetN(this.value)" style="width:90px"></label>'+
    '<div class="ap-hint" style="flex:1;min-width:160px">Passo (alt+gap): <b>'+apFmt(RJ.passo)+' mm</b>. As carreiras são distribuídas ∝ quantidade; ajuste item a item se precisar.</div>'+
    '</div>';
  var rowsHtml=RJ.itens.map(function(it,i){
    return '<tr><td>'+apEsc((it.pedido!=null?it.pedido+'-'+it.item:'—'))+'</td>'+
      '<td>'+apEsc(it.pa||'')+'</td>'+
      '<td style="text-align:right">'+fmtQtd(Math.round(it.et))+'</td>'+
      '<td style="text-align:center"><input type="number" min="1" value="'+RJ.carr[i]+'" onchange="rjSetCarr('+i+',this.value)" style="width:64px;text-align:center"></td>'+
      '<td style="text-align:right" id="rj-out-'+i+'">—</td>'+
      '<td style="text-align:right" id="rj-sobra-'+i+'">—</td></tr>';
  }).join('');
  var tbl='<table class="tbl" style="width:100%;font-size:12.5px"><thead><tr>'+
    '<th>Pedido-Item</th><th>Produto</th><th style="text-align:right">Pedido (et)</th><th style="text-align:center">Carreiras</th><th style="text-align:right">Produz (et)</th><th style="text-align:right">Sobra (et)</th></tr></thead><tbody>'+rowsHtml+'</tbody></table>';
  var foot='<div id="rj-foot" style="display:flex;gap:18px;flex-wrap:wrap;margin:12px 2px;font-size:13px"></div>';
  var btns='<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button class="btn-sec" onclick="rjFechar()">Cancelar</button><button class="btn-primary" id="rj-btn-montar" onclick="rjConfirmar()">Montar lote</button></div>';
  o.querySelector('.modal-box').innerHTML=head+cfg+tbl+foot+btns;
  rjPinta();
}
function rjPinta(){
  if(!RJ)return;
  if(RJ.mesmoProduto)return rjPintaMesmo();
  var N=RJ.carr.reduce(function(a,b){return a+b;},0);
  var L=loteMetros(RJ.itens.map(function(it,i){return {qtd:it.et,carr:RJ.carr[i]};}), RJ.passo);
  var p=(RJ.passo||0)/1000, sobraTot=0;
  RJ.itens.forEach(function(it,i){
    var out=p>0?RJ.carr[i]*L/p:0, sob=out-it.et; sobraTot+=sob;
    var co=document.getElementById('rj-out-'+i); if(co)co.textContent=fmtQtd(Math.round(out));
    var cs=document.getElementById('rj-sobra-'+i); if(cs){ cs.textContent=(sob>0.5?'+':'')+fmtQtd(Math.round(sob)); cs.style.color=sob>0.5?'var(--accent)':'var(--text3)'; }
    var ci=document.querySelectorAll('#modal-rj tbody input[type=number]')[i]; if(ci&&String(ci.value)!==String(RJ.carr[i]))ci.value=RJ.carr[i];
  });
  var nIn=document.getElementById('rj-n'); if(nIn&&String(nIn.value)!==String(N))nIn.value=N;
  var f=document.getElementById('rj-foot');
  if(f)f.innerHTML='<div>Metros da teia: <b>'+apFmt(L)+' m</b></div><div>Carreiras: <b>'+N+'</b></div><div>Sobra total: <b style="color:'+(sobraTot>0.5?'var(--accent)':'var(--text3)')+'">'+(sobraTot>0.5?'+':'')+fmtQtd(Math.round(sobraTot))+' et</b></div>';
}
function rjSetN(v){ if(!RJ)return; var N=Math.max(parseInt(v)||RJ.itens.length, RJ.itens.length); RJ.carr=loteDistribuiCarreiras(RJ.itens.map(function(it){return it.et;}), N); rjPinta(); }
function rjSetCarr(i,v){ if(!RJ)return; var c=Math.max(parseInt(v)||1,1); RJ.carr[i]=c; rjPinta(); }
async function rjConfirmar(){
  if(!RJ||!RJ.itens)return;
  if(RJ.mesmoProduto)return rjConfirmarMesmo();
  var N=RJ.carr.reduce(function(a,b){return a+b;},0);
  var larg=parseFloat((document.getElementById('rj-larg')||{}).value); if(!(larg>0))larg=RJ.largura||0;
  var p=(RJ.passo||0)/1000, L=loteMetros(RJ.itens.map(function(it,i){return {qtd:it.et,carr:RJ.carr[i]};}), RJ.passo);
  var payload=RJ.itens.map(function(it,i){ var out=p>0?RJ.carr[i]*L/p:0; return {operacao_id:it.opId, carreiras_item:RJ.carr[i], qtd_est:Math.round(out)}; });
  var btn=document.getElementById('rj-btn-montar'); if(btn){btn.disabled=true;btn.textContent='Montando…';}
  try{
    var r=await supabaseClient.rpc('montar_lote',{p_grupo:RJ.grupo,p_substrato_mp_id:RJ.mp,p_largura:larg,p_passo:RJ.passo,p_carreiras:N,p_itens:payload});
    if(r.error)throw r.error;
    rjFechar(); LOTE={};
    await recarregarDoBanco(true,true);
  }catch(e){
    if(btn){btn.disabled=false;btn.textContent='Montar lote';}
    alert('Não foi possível montar o lote: '+(e&&e.message||e));
  }
}

// ---- MESMO PRODUTO: 1 corrida nas carreiras da ficha, soma as quantidades (1 setup) ----
function rjRenderMesmo(o){
  var larg=RJ.largura||0;
  var head='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><div><h3 style="margin:0;font-size:16px">Rodar junto (mesmo produto) — '+apEsc(dispNome?dispNome(RJ.grupo):RJ.grupo)+'</h3><div style="font-size:12px;color:var(--text3)">'+apEsc(RJ.itens[0].pa||'')+' · '+RJ.itens.length+' pedidos · 1 setup</div></div><button class="carr-x" onclick="rjFechar()">✕</button></div>';
  var cfg='<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end;margin:10px 0 4px">'+
    '<label class="f-fld" style="margin:0">Largura da teia (mm)<input id="rj-larg" type="number" min="0" step="0.1" value="'+apEsc(larg)+'" style="width:120px"></label>'+
    '<label class="f-fld" style="margin:0">Carreiras<input id="rj-n" type="number" min="1" value="'+RJ.carrFicha+'" onchange="rjSetCarrFicha(this.value)" style="width:90px"></label>'+
    '<div class="ap-hint" style="flex:1;min-width:180px">Passo (alt+gap): <b>'+apFmt(RJ.passo)+' mm</b>. Mesmo produto: roda os pedidos JUNTOS nas carreiras da ficha; a saída é dividida por pedido.</div>'+
    '</div>';
  var rowsHtml=RJ.itens.map(function(it){
    return '<tr><td>'+apEsc((it.pedido!=null?it.pedido+'-'+it.item:'—'))+'</td>'+
      '<td>'+apEsc(it.pa||'')+'</td>'+
      '<td style="text-align:right">'+fmtQtd(Math.round(it.et))+'</td></tr>';
  }).join('');
  var tbl='<table class="tbl" style="width:100%;font-size:12.5px"><thead><tr>'+
    '<th>Pedido-Item</th><th>Produto</th><th style="text-align:right">Pedido (et)</th></tr></thead><tbody>'+rowsHtml+'</tbody></table>';
  var foot='<div id="rj-foot" style="display:flex;gap:18px;flex-wrap:wrap;margin:12px 2px;font-size:13px"></div>';
  var btns='<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button class="btn-sec" onclick="rjFechar()">Cancelar</button><button class="btn-primary" id="rj-btn-montar" onclick="rjConfirmar()">Montar lote</button></div>';
  o.querySelector('.modal-box').innerHTML=head+cfg+tbl+foot+btns;
  rjPinta();
}
function rjMesmoTeia(){ var c=Math.max(1,Number(RJ.carrFicha)||1), S=RJ.itens.reduce(function(a,it){return a+(Number(it.et)||0);},0); var p=(RJ.passo||0)/1000; return p>0?(S*p/c):0; }
function rjPintaMesmo(){
  if(!RJ)return;
  var S=RJ.itens.reduce(function(a,it){return a+(Number(it.et)||0);},0), L=rjMesmoTeia();
  var f=document.getElementById('rj-foot');
  if(f)f.innerHTML='<div>Combinado: <b>'+fmtQtd(Math.round(S))+' et</b></div><div>Metros da teia: <b>'+apFmt(L)+' m</b></div><div>Carreiras: <b>'+Math.max(1,Number(RJ.carrFicha)||1)+'</b></div><div>Setups: <b>1</b></div>';
  var nIn=document.getElementById('rj-n'); if(nIn&&String(nIn.value)!==String(RJ.carrFicha))nIn.value=RJ.carrFicha;
}
function rjSetCarrFicha(v){ if(!RJ)return; RJ.carrFicha=Math.max(1,parseInt(v)||1); rjPinta(); }
async function rjConfirmarMesmo(){
  if(!RJ||!RJ.itens)return;
  var N=Math.max(1,Number(RJ.carrFicha)||1);
  var larg=parseFloat((document.getElementById('rj-larg')||{}).value); if(!(larg>0))larg=RJ.largura||0;
  var payload=RJ.itens.map(function(it){ return {operacao_id:it.opId, qtd_est:Math.round(Number(it.et)||0)}; });
  var btn=document.getElementById('rj-btn-montar'); if(btn){btn.disabled=true;btn.textContent='Montando…';}
  try{
    var r=await supabaseClient.rpc('montar_lote_mesmo_produto',{p_grupo:RJ.grupo,p_substrato_mp_id:RJ.mp,p_largura:larg,p_passo:RJ.passo,p_carreiras:N,p_itens:payload});
    if(r.error)throw r.error;
    rjFechar(); LOTE={};
    await recarregarDoBanco(true,true);
  }catch(e){
    if(btn){btn.disabled=false;btn.textContent='Montar lote';}
    alert('Não foi possível montar o lote: '+(e&&e.message||e));
  }
}

// Gerenciar lote (desfazer / remover item) — decisão 7.7: antes do setup livre p/ quem montou,
// depois de iniciado só gestor (a RPC faz a barreira real; a UI só mostra as opções).
function rjGerFechar(){ var o=document.getElementById('modal-rjg'); if(o)o.style.display='none'; }
async function rjGerenciar(loteId){
  var o=document.getElementById('modal-rjg');
  if(!o){ o=document.createElement('div'); o.id='modal-rjg'; o.className='modal-overlay'; o.style.display='none'; o.onclick=function(ev){if(ev.target===o)rjGerFechar();}; document.body.appendChild(o); }
  o.innerHTML='<div class="modal-box" style="max-width:640px"><div class="pcp-loading"><span class="pcp-spin"></span><span>Carregando…</span></div></div>';
  o.style.display='flex';
  try{
    var lr=await supabaseClient.from('producao_lotes').select('id,grupo,status,largura_mm,passo_mm,carreiras').eq('id',loteId).maybeSingle();
    if(lr.error)throw lr.error;
    var lote=lr.data;
    var head='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><h3 style="margin:0;font-size:16px">Gerenciar lote</h3><button class="carr-x" onclick="rjGerFechar()">✕</button></div>';
    if(!lote || lote.status==='cancelado'){ o.querySelector('.modal-box').innerHTML=head+'<div class="ap-hint">Este lote não existe mais (desfeito).</div><div style="margin-top:12px"><button class="btn-sec" onclick="rjGerFechar();renderPainel()">Fechar</button></div>'; return; }
    var ir=await supabaseClient.from('lote_itens').select('operacao_id,carreiras_item,qtd_est,ordens(pedido,item,produto_codigo),ordem_operacoes(status)').eq('lote_id',loteId);
    if(ir.error)throw ir.error;
    var itens=ir.data||[];
    var podeGer=!!window._podeEditar||rjGrupoOperadorMonta(lote.grupo);
    // "iniciado" pelo estado REAL das ops (o lote.status pode seguir 'aberto' até a fase 2) — espelha a RPC.
    var iniciado=(lote.status!=='aberto')||itens.some(function(it){return (((it.ordem_operacoes||{}).status)||'aguardando')!=='aguardando';});
    var info='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">'+apEsc(dispNome?dispNome(lote.grupo):lote.grupo)+' · status <b>'+apEsc(lote.status)+'</b> · '+apFmt(lote.largura_mm)+' mm · '+lote.carreiras+' carreiras · passo '+apFmt(lote.passo_mm)+' mm</div>';
    var linhas=itens.map(function(it){
      var od=it.ordens||{}, oo=it.ordem_operacoes||{};
      var podeRem=podeGer && (!iniciado || !!window._podeEditar);
      var btn=podeRem?'<button class="btn-sec" style="width:auto;margin:0;padding:4px 10px" onclick="rjRemoverItem('+jsAttr(loteId)+','+jsAttr(it.operacao_id)+')">Remover</button>':'';
      return '<tr><td>'+apEsc((od.pedido!=null?od.pedido+'-'+od.item:'—'))+'</td><td>'+apEsc(od.produto_codigo||'')+'</td><td style="text-align:center">'+it.carreiras_item+'</td><td style="text-align:right">'+fmtQtd(Math.round(Number(it.qtd_est)||0))+'</td><td style="text-align:center">'+apEsc((oo.status||'')+'')+'</td><td style="text-align:right">'+btn+'</td></tr>';
    }).join('');
    var tbl='<table class="tbl" style="width:100%;font-size:12.5px"><thead><tr><th>Pedido-Item</th><th>Produto</th><th style="text-align:center">Carr.</th><th style="text-align:right">Produz (et)</th><th style="text-align:center">Etapa</th><th></th></tr></thead><tbody>'+linhas+'</tbody></table>';
    var aviso=iniciado?'<div class="ap-hint" style="margin-top:10px">Lote já iniciado: só o gestor pode desfazer/remover.</div>':'';
    var desfBtn=(podeGer && (!iniciado || !!window._podeEditar))?'<button class="btn-primary" style="background:var(--accent)" onclick="rjDesfazer('+jsAttr(loteId)+')">Desfazer lote inteiro</button>':'';
    var footer='<div style="display:flex;gap:8px;justify-content:space-between;margin-top:14px"><button class="btn-sec" onclick="rjGerFechar()">Fechar</button>'+desfBtn+'</div>';
    o.querySelector('.modal-box').innerHTML=head+info+tbl+aviso+footer;
  }catch(e){ var b=o.querySelector('.modal-box'); if(b)b.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível carregar o lote.\n'+apEsc(e&&e.message||e)+'</div><div style="margin-top:12px"><button class="btn-sec" onclick="rjGerFechar()">Fechar</button></div>'; }
}
async function rjRemoverItem(loteId, opId){
  if(!confirm('Remover este item do lote? Ele volta a rodar sozinho.'))return;
  try{
    var r=await supabaseClient.rpc('remover_item_lote',{p_lote:loteId,p_operacao:opId});
    if(r.error)throw r.error;
    await recarregarDoBanco(true,true);
    rjGerenciar(loteId); // re-renderiza (se sobrou <2, a RPC cancela o lote e o popup avisa)
  }catch(e){ alert('Não foi possível remover: '+(e&&e.message||e)); }
}
async function rjDesfazer(loteId){
  if(!confirm('Desfazer o lote inteiro? Todos os itens voltam a rodar sozinhos.'))return;
  try{
    var r=await supabaseClient.rpc('cancelar_lote',{p_lote:loteId});
    if(r.error)throw r.error;
    rjGerFechar(); await recarregarDoBanco(true,true);
  }catch(e){ alert('Não foi possível desfazer: '+(e&&e.message||e)); }
}

// ===================== ARRASTAR E SOLTAR (prioridade na fila) =====================
function onDragStart(e){
  dragState={srcKey:e.currentTarget.getAttribute('data-key')};
  e.dataTransfer.effectAllowed='move';
}
function onDragOver(e){e.preventDefault();e.currentTarget.classList.add('drag-over');}
function onDragLeave(e){e.currentTarget.classList.remove('drag-over');}
function onDragEnd(e){
  document.querySelectorAll('tr.drag-over').forEach(function(el){el.classList.remove('drag-over');});
}
function onDrop(e){
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  if(!dragState)return;
  var dstKey=e.currentTarget.getAttribute('data-key');
  var srcKey=dragState.srcKey;
  dragState=null;
  if(!dstKey||srcKey===dstKey)return;
  var src=ITENS.find(function(r){return r.key===srcKey;});
  var dst=ITENS.find(function(r){return r.key===dstKey;});
  if(!src||!dst)return;
  // só reordena dentro do mesmo grupo+sub (mesma fila física)
  if(src.grupo!==dst.grupo||(src.sub||'')!==(dst.sub||'')){
    alert('Só é possível reordenar itens dentro da mesma máquina/fila.');
    return;
  }
  // usa a ordem EXIBIDA no momento (seletor "Ordenar por") como ponto de partida do arraste
  var lista=ITENS.filter(function(r){return r.grupo===dst.grupo&&(r.sub||'')===(dst.sub||'');}).sort(ordComparePainel);
  var si=lista.findIndex(function(r){return r.key===srcKey;});
  var di=lista.findIndex(function(r){return r.key===dstKey;});
  if(si<0||di<0)return;
  var moved=lista.splice(si,1)[0];
  lista.splice(di,0,moved);
  // atualiza a ordem de toda a fila numa unica chamada ao banco (rapido,
  // independente de quantos itens tem a fila)
  var itensComOrdem=lista.map(function(r,idx){return{key:r.key,ordem:(idx+1)*10};});
  (async function(){
    await salvarOrdensEmLote(itensComOrdem);
    // arrastar "fixa" a ordem manual: volta o seletor p/ Prioridade e mostra a nova fila
    var selOrd=document.getElementById('painel-ordenar'); if(selOrd)selOrd.value='manual';
    processarTudo();
  })();
}

// ===================== BOTÃO "AÇÕES" (popup por item do painel) =====================
// Junta num so lugar: Prioridade (gestor/editor), Ver ficha, Configurações da OS e
// Pendencia. O Apontamento fica fora (botao proprio). Reusa as funcoes existentes.
var ACOES_KEY=null;
function abrirAcoes(key){
  var r=ITENS.find(function(x){return x.key===key;}); if(!r)return;
  ACOES_KEY=key;
  var pode=!!window._podeEditar, btns=[];
  if(pode){
    btns.push('<button class="'+(r.prioridade?'ap-btn':'ap-btn-sec')+'" onclick="acaoPrioridade()">'+(r.prioridade?'❗ Remover prioridade':'❗ Marcar prioridade')+'</button>');
  }
  if(r.produto){
    btns.push('<button class="ap-btn-sec" onclick="acaoVerFicha()">📄 Ver ficha técnica</button>');
  }
  if(pode && r.status==='EM_PRODUCAO' && r.opAtual && r.opAtual.opId){
    btns.push('<button class="ap-btn-sec" onclick="acaoConfigOS()">⚙ Configurações desta OS</button>');
  }
  if(pode && (r.status==='EM_PRODUCAO'||r.status==='EM_CARTEIRA')){
    var pend=(PEND[r.pedido+'|'+r.item]||[]);
    btns.push('<button class="ap-btn-sec" onclick="acaoPendencia()">⚠ Pendência / impedimento'+(pend.length?(' ('+pend.length+')'):'')+'</button>');
  }
  var desc=(r.produtoDesc||'').split(' - ').slice(1).join(' - ');
  var html='<div class="modal-overlay" id="modal-acoes" onclick="if(event.target===this)fecharAcoes()">'+
    '<div class="modal-box" style="max-width:420px">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>Ações · '+apEsc(r.pedido+'-'+r.item)+(r.prioridade?' ❗':'')+'</b><button class="ap-btn-sec" onclick="fecharAcoes()">Fechar</button></div>'+
      '<div style="font-size:12px;color:var(--text3);margin-bottom:12px">'+apEsc(r.produto||'')+(desc?(' · '+apEsc(desc)):'')+'</div>'+
      '<div style="display:flex;flex-direction:column;gap:8px">'+(btns.join('')||'<span class="ap-hint">Sem ações disponíveis.</span>')+'</div>'+
    '</div></div>';
  var old=document.getElementById('modal-acoes'); if(old)old.parentNode.removeChild(old);
  document.body.insertAdjacentHTML('beforeend',html);
}
function fecharAcoes(){ var el=document.getElementById('modal-acoes'); if(el)el.parentNode.removeChild(el); }
function acaoItem(){ return ITENS.find(function(x){return x.key===ACOES_KEY;}); }
function acaoVerFicha(){ var r=acaoItem(); if(!r)return; fecharAcoes(); verFichaItem(r.produto,r.pedido,r.item); }
function acaoConfigOS(){ var r=acaoItem(); if(!r)return; fecharAcoes(); abrirConfigOS(r.pedido,r.item); }
function acaoPendencia(){ var r=acaoItem(); if(!r)return; fecharAcoes(); abrirPendencia(r.pedido,r.item); }
async function acaoPrioridade(){ var r=acaoItem(); if(!r)return; var novo=!r.prioridade; fecharAcoes(); await togglePrioridade(r.pedido,r.item,r.entregaKey,novo); }
// Marca/desmarca prioridade do item (overrides.prioridade). Gestor/editor.
async function togglePrioridade(pedido,item,entregaKey,val){
  var bk=pedido+'|'+item+'|'+(entregaKey||'SEM-DATA');
  try{
    var uid=(await supabaseClient.auth.getUser()).data.user.id;
    OVERRIDES[bk]=Object.assign({},OVERRIDES[bk]||{},{prioridade:!!val});
    var reg={pedido:parseInt(pedido),item:parseInt(item),entrega_key:entregaKey||'SEM-DATA',
      prioridade:!!val,atualizado_por:uid,atualizado_em:new Date().toISOString(),ausente_desde:null};
    var r=await supabaseClient.from('overrides').upsert(reg,{onConflict:'pedido,item,entrega_key'});
    if(r.error)throw r.error;
    processarTudo();
  }catch(e){ alert('Não foi possível alterar a prioridade. A migration 27_ foi aplicada?\n'+(e.message||e)); }
}

// ===================== CATEGORIAS DE OBSERVAÇÃO =====================
function renderCategorias(){
  var el=document.getElementById('lista-categorias');
  if(!CATEGORIAS.length){el.innerHTML='<div class="vazio">Nenhuma categoria cadastrada.</div>';return;}
  el.innerHTML=CATEGORIAS.map(function(c,idx){
    return '<div class="cat-item"><span>'+c+'</span><button onclick="removerCategoria('+idx+')" title="Remover"><i class="ti ti-x"></i></button></div>';
  }).join('');
}
async function adicionarCategoria(){
  var input=document.getElementById('nova-categoria');
  var val=(input.value||'').trim();
  if(!val)return;
  if(CATEGORIAS.indexOf(val)>=0){alert('Essa categoria já existe.');return;}
  try{
    var r=await supabaseClient.from('categorias_obs').insert({nome:val,ordem:CATEGORIAS.length+1});
    if(r.error) throw r.error;
    CATEGORIAS.push(val);
    input.value='';
    renderCategorias();
  }catch(e){ alert('Não foi possível salvar a categoria: '+(e.message||e)); }
}
async function removerCategoria(idx){
  var nome=CATEGORIAS[idx];
  try{
    var r=await supabaseClient.from('categorias_obs').delete().eq('nome',nome);
    if(r.error) throw r.error;
    CATEGORIAS.splice(idx,1);
    renderCategorias();
  }catch(e){ alert('Não foi possível remover a categoria: '+(e.message||e)); }
}

// ===================== GESTÃO DE NOMES DE VENDEDORES (só gestor) =====================
// VENDEDORES_DEPARA (codigo -> nome) e a tabela 'vendedores' no banco.
// A lista de vendedores existentes vem da base de clientes (RAW.clientes).
function renderVendedores(){
  var el=document.getElementById('lista-vendedores');
  // reunir codigos de vendedor vistos nos clientes + os ja no de/para
  var codigos={};
  (RAW.clientes||[]).forEach(function(c){
    if(c.codigo_vendedor){
      if(!codigos[c.codigo_vendedor])codigos[c.codigo_vendedor]=c.vendedor||c.codigo_vendedor;
    }
  });
  Object.keys(VENDEDORES_DEPARA).forEach(function(cod){ if(!codigos[cod])codigos[cod]=cod; });
  var lista=Object.keys(codigos).sort();
  if(!lista.length){el.innerHTML='<div class="vazio">Nenhum vendedor encontrado. Faça o upload da base de clientes.</div>';return;}
  el.innerHTML='<table style="width:100%;border-collapse:collapse;font-size:13px">'+
    '<thead><tr><th style="text-align:left;padding:8px;color:var(--text3)">Código</th>'+
    '<th style="text-align:left;padding:8px;color:var(--text3)">Nome no iQuattro</th>'+
    '<th style="text-align:left;padding:8px;color:var(--text3)">Nome exibido</th>'+
    '<th style="padding:8px"></th></tr></thead><tbody>'+
    lista.map(function(cod){
      var nomeQuattro=(codigos[cod]||'').replace(/^\d+\s*-\s*/,'');
      var nomeExib=VENDEDORES_DEPARA[cod]||'';
      return '<tr>'+
        '<td style="padding:8px;border-top:1px solid var(--border2)">'+cod+'</td>'+
        '<td style="padding:8px;border-top:1px solid var(--border2);color:var(--text3)">'+nomeQuattro+'</td>'+
        '<td style="padding:8px;border-top:1px solid var(--border2)">'+
          '<input class="obs-input" style="width:180px" value="'+(nomeExib||'').replace(/"/g,'&quot;')+'" placeholder="(usa nome do iQuattro)" onchange="salvarVendedorNomeInline(\''+cod+'\',this.value)">'+
        '</td>'+
        '<td style="padding:8px;border-top:1px solid var(--border2);text-align:right">'+
          (nomeExib?'<button class="btn-sec" onclick="removerVendedorNome(\''+cod+'\')">Limpar</button>':'')+
        '</td>'+
      '</tr>';
    }).join('')+'</tbody></table>';
}
async function salvarVendedorNomeBanco(codigo,nome){
  var r=await supabaseClient.from('vendedores').upsert({codigo:codigo,nome_exibicao:nome},{onConflict:'codigo'});
  if(r.error)throw r.error;
  VENDEDORES_DEPARA[codigo]=nome;
}
async function salvarVendedorNome(){
  var cod=(document.getElementById('vend-codigo').value||'').trim();
  var nome=(document.getElementById('vend-nome').value||'').trim();
  if(!cod||!nome){alert('Informe o código e o nome.');return;}
  try{
    await salvarVendedorNomeBanco(cod,nome);
    document.getElementById('vend-codigo').value='';
    document.getElementById('vend-nome').value='';
    renderVendedores();
  }catch(e){ alert('Não foi possível salvar: '+(e.message||e)); }
}
async function salvarVendedorNomeInline(codigo,nome){
  nome=(nome||'').trim();
  try{
    if(!nome){ await removerVendedorNome(codigo,true); return; }
    await salvarVendedorNomeBanco(codigo,nome);
  }catch(e){ alert('Não foi possível salvar: '+(e.message||e)); }
}
async function removerVendedorNome(codigo,silencioso){
  if(!silencioso&&!confirm('Voltar a usar o nome padrão do iQuattro para este vendedor?'))return;
  try{
    var r=await supabaseClient.from('vendedores').delete().eq('codigo',codigo);
    if(r.error)throw r.error;
    delete VENDEDORES_DEPARA[codigo];
    renderVendedores();
  }catch(e){ alert('Não foi possível remover: '+(e.message||e)); }
}

// ===================== GESTÃO DE MÁQUINAS (só gestor) =====================
var MODO_OPTS_MAQ=[['por_cor','Por cor (impressão)'],['fixo','Fixo'],['unidade','Por unidade (batida)'],['validacao','Validação (sem tempo)']];
function pNumMaq(gi,campo,label,val){
  return '<label style="display:inline-flex;flex-direction:column;gap:3px;font-size:11px;color:var(--text3);margin:0 12px 8px 0">'+label+
    '<input class="obs-input" style="width:150px" type="number" min="0" value="'+(val!=null?val:0)+'" onchange="setParamGrupoNum('+gi+',\''+campo+'\',this.value)"></label>';
}
function renderMaquinas(){
  var el=document.getElementById('lista-maquinas');
  if(!MAQUINAS_GRUPOS_DB.length){
    el.innerHTML='<div class="vazio">A configuração de máquinas ainda está no padrão do sistema. Rode a migração no banco (09_maquinas.sql) para personalizar aqui.</div>';
    return;
  }
  var grupos=MAQUINAS_GRUPOS_DB.slice().sort(function(a,b){return a.ordem_exibicao-b.ordem_exibicao;});
  el.innerHTML=grupos.map(function(g){
    var gi=MAQUINAS_GRUPOS_DB.indexOf(g);
    var modo=g.modo||'fixo', ehValid=(modo==='validacao');
    var dunit=modo==='unidade'?'un':'m', velunit=modo==='unidade'?'un/h':'m/h';
    var idBase=g.nome.replace(/[^a-zA-Z0-9]/g,"");
    var subs=MAQUINAS_SUB_DB.filter(function(s){return s.grupo===g.nome;}).sort(function(a,b){return a.ordem_exibicao-b.ordem_exibicao;});
    var modoSel='<select class="obs-input" style="width:180px" onchange="setModoGrupo('+gi+',this.value)">'+
      MODO_OPTS_MAQ.map(function(m){return '<option value="'+m[0]+'"'+(modo===m[0]?' selected':'')+'>'+m[1]+'</option>';}).join('')+'</select>';
    var params;
    if(ehValid){
      params='<div style="font-size:12px;color:var(--text3)">Etapa de validação/análise — sem velocidade, setup, desperdício ou acabamento.</div>';
    }else{
      var setupDesp = (modo==='por_cor')
        ? pNumMaq(gi,'setup_min_cor','Setup por cor (min)',g.setup_min_cor)+pNumMaq(gi,'desp_m_cor','Desperdício setup por cor (m)',g.desp_m_cor)
        : (modo==='unidade')
          ? pNumMaq(gi,'setup_min','Setup (min)',g.setup_min)+pNumMaq(gi,'desp_un','Desperdício setup (un)',g.desp_un)
          : pNumMaq(gi,'setup_min','Setup (min)',g.setup_min)+pNumMaq(gi,'desperdicio_m','Desperdício setup (m)',g.desperdicio_m);
      params=
        '<div style="display:flex;flex-wrap:wrap;align-items:flex-end">'+
          pNumMaq(gi,'velocidade','Velocidade ('+velunit+')',g.velocidade)+
          pNumMaq(gi,'desp_prod_pct','Desperdício produtivo (%)',g.desp_prod_pct)+
          setupDesp+
        '</div>'+
        '<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px;margin-top:4px">'+
          '<div style="font-size:11px;color:var(--text3)">Acabamentos que aplica:<br>'+
            '<label style="font-size:12px;color:var(--text);margin-right:12px"><input type="checkbox" '+(g.aplica_verniz?'checked':'')+' onchange="setParamGrupoBool('+gi+',\'aplica_verniz\',this.checked)"> Verniz</label>'+
            '<label style="font-size:12px;color:var(--text)"><input type="checkbox" '+(g.aplica_laminacao?'checked':'')+' onchange="setParamGrupoBool('+gi+',\'aplica_laminacao\',this.checked)"> Laminação</label></div>'+
          pNumMaq(gi,'acab_min','Setup por acabamento (min)',g.acab_min)+
          pNumMaq(gi,'acab_desp','Desperdício por acabamento ('+dunit+')',g.acab_desp)+
        '</div>';
    }
    var subsHtml = ehValid ? '' :
      '<div style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px">'+
        (subs.length?subs.map(function(s){
          return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">'+
            '<span style="flex:0 0 200px;font-weight:600">'+apEsc(s.nome)+'</span>'+
            '<span style="font-size:12px;color:var(--text3)">Velocidade:</span>'+
            '<input class="obs-input" style="width:110px" type="number" value="'+(s.velocidade!=null?s.velocidade:'')+'" placeholder="usa grupo" onchange="atualizarVelocidadeSub('+s.id+',this.value)">'+
            (window._mpTipoReady?('<span style="font-size:12px;color:var(--text3)">R$/h:</span><input class="obs-input" style="width:90px" type="number" step="0.01" value="'+(CUSTO_HORA_SUB[String(s.id)]!=null?CUSTO_HORA_SUB[String(s.id)]:'')+'" placeholder="0,00" onchange="atualizarCustoHoraSub('+s.id+',this.value)">'):'')+
            (window._dispReady?('<span style="font-size:12px;color:var(--text3)" title="Horas disponíveis por dia (turno fixo) — base da Disponibilidade/OEE. Dias úteis seg–sex.">Horas/dia:</span><input class="obs-input" style="width:80px" type="number" step="0.5" min="0" max="24" value="'+(s.horas_disp_dia!=null?s.horas_disp_dia:'')+'" placeholder="ex. 8,5" onchange="atualizarDispSub('+s.id+',this.value)">'):'')+
            '<label style="font-size:12px;color:var(--text);display:inline-flex;align-items:center;gap:4px" title="Calcula por página (carreiras × repetições), como a batida. Ex.: VOREY."><input type="checkbox" '+(s.por_pagina?'checked':'')+' onchange="atualizarPorPaginaSub('+s.id+',this.checked)"> por página</label>'+
            (s.por_pagina?('<span style="font-size:12px;color:var(--text3)">Págs/h:</span><input class="obs-input" style="width:100px" type="number" value="'+(s.velocidade_pagina!=null?s.velocidade_pagina:'')+'" placeholder="páginas/h" onchange="atualizarVelocidadePaginaSub('+s.id+',this.value)">'):'')+
            '<button class="btn-sec" onclick="removerSubMaquina('+s.id+')">Remover</button>'+
          '</div>';
        }).join(''):'<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Sem máquinas físicas.</div>')+
        '<div style="display:flex;gap:8px;margin-top:8px">'+
          '<input class="obs-input" id="sub-nome-'+idBase+'" style="flex:0 0 200px" placeholder="Nova máquina física">'+
          '<input class="obs-input" id="sub-vel-'+idBase+'" style="width:110px" type="number" placeholder="Veloc. (opc.)">'+
          '<button class="btn-sec" onclick="adicionarSubMaquina(\''+g.nome.replace(/\'/g,"")+'\')">+ máquina</button>'+
        '</div>'+
      '</div>';
    var aberto=!!_maqAberto[idBase];
    var modoLabel=(MODO_OPTS_MAQ.filter(function(m){return m[0]===modo;})[0]||[null,modo])[1];
    var velTxt=ehValid?'—':((g.velocidade!=null&&g.velocidade!=='')?(g.velocidade+' '+velunit):'—');
    var cabecalho=
      '<div class="maq-head" onclick="toggleMaqGrupo(\''+idBase+'\')">'+
        '<i class="ti ti-chevron-'+(aberto?'down':'right')+' maq-chev"></i>'+
        '<div class="grupo-icon">'+apEsc(g.icon||'??')+'</div>'+
        '<span class="maq-nome">'+apEsc(g.display||g.nome)+'</span>'+
        '<span class="maq-chip">'+apEsc(modoLabel)+'</span>'+
        '<span class="maq-vel">'+apEsc(velTxt)+'</span>'+
        '<span class="maq-apont '+(g.apontamento_ativo?'on':'')+'">'+(g.apontamento_ativo?'Apontamento ON':'Manual')+'</span>'+
      '</div>';
    var corpo=aberto?('<div class="maq-body">'+
        '<div class="maq-topline"><span class="ap-hint">Modo</span>'+modoSel+
          '<label class="maq-apont-lbl" title="Liga o fluxo de apontamento neste grupo; desligado = programação manual"><input type="checkbox" '+(g.apontamento_ativo?'checked':'')+' onchange="toggleApontamentoGrupo('+gi+',this.checked)"> Apontamento ativo</label>'+
          (window._roloReady?('<label class="maq-apont-lbl" title="Operador aponta a PRODUÇÃO deste grupo em rolos (o setup segue em metros). A conversão rolo→metros usa as etiquetas/rolo da ficha."><input type="checkbox" '+(g.aponta_rolo?'checked':'')+' onchange="setParamGrupoBool('+gi+',\'aponta_rolo\',this.checked)"> Apontar produção em rolo</label>'):'')+
          (window._loteReady?('<label class="maq-apont-lbl" title="Permite que o OPERADOR deste grupo monte lote (Rodar junto). Gestor/editor montam lote em qualquer grupo, independente disto."><input type="checkbox" '+(g.operador_monta_lote?'checked':'')+' onchange="setParamGrupoBool('+gi+',\'operador_monta_lote\',this.checked)"> Operador pode montar lote</label>'):'')+
          '<button class="btn-sec" style="margin-left:auto" onclick="removerGrupoMaquina(\''+g.nome.replace(/\'/g,"")+'\')">Remover grupo</button></div>'+
        params+subsHtml+
      '</div>'):'';
    return '<div class="maq-row'+(aberto?' aberto':'')+'">'+cabecalho+corpo+'</div>';
  }).join('');
}
var _maqAberto={};
function toggleMaqGrupo(idBase){ _maqAberto[idBase]=!_maqAberto[idBase]; renderMaquinas(); }
async function saveGrupoParam(nome,payload,reRender){
  try{ var r=await supabaseClient.from('maquinas_grupos').update(payload).eq('nome',nome); if(r.error)throw r.error; await recarregarConfigMaquinas(!reRender); }
  catch(e){ alert('Não foi possível salvar o parâmetro: '+(e.message||e)); }
}
function setParamGrupoNum(gi,campo,val){ var g=MAQUINAS_GRUPOS_DB[gi]; if(!g)return; var p={}; p[campo]=parseFloat(val)||0; saveGrupoParam(g.nome,p,false); }
function setParamGrupoBool(gi,campo,val){ var g=MAQUINAS_GRUPOS_DB[gi]; if(!g)return; var p={}; p[campo]=!!val; saveGrupoParam(g.nome,p,false); }
// Chave do rollout hibrido: alem de salvar, reprocessa o painel para refletir na hora.
async function toggleApontamentoGrupo(gi,val){
  var g=MAQUINAS_GRUPOS_DB[gi]; if(!g)return;
  try{ await saveGrupoParam(g.nome,{apontamento_ativo:!!val},false); }catch(e){}
  if(typeof recarregarDoBanco==='function') recarregarDoBanco(true,true);
}
function setModoGrupo(gi,modo){ var g=MAQUINAS_GRUPOS_DB[gi]; if(!g)return; saveGrupoParam(g.nome,{modo:modo},true); }
async function adicionarGrupoMaquina(){
  var nome=(document.getElementById('mg-nome').value||'').trim().toUpperCase();
  var icon=(document.getElementById('mg-icon').value||'').trim();
  var fluxo=parseInt(document.getElementById('mg-fluxo').value);
  if(!nome){alert('Informe o nome do grupo.');return;}
  try{
    var ordem=(MAQUINAS_GRUPOS_DB.length+1)*10;
    var r=await supabaseClient.from('maquinas_grupos').insert({nome:nome,display:nome,icon:icon||'??',ordem_fluxo:fluxo,setup_min:0,desperdicio_m:0,ordem_exibicao:ordem});
    if(r.error)throw r.error;
    document.getElementById('mg-nome').value='';
    document.getElementById('mg-icon').value='';
    await recarregarConfigMaquinas();
  }catch(e){ alert('Não foi possível adicionar: '+(e.message||e)); }
}
async function removerGrupoMaquina(nome){
  if(!confirm('Remover o grupo "'+nome+'" e todas as suas sub-máquinas?'))return;
  try{
    var r=await supabaseClient.from('maquinas_grupos').delete().eq('nome',nome);
    if(r.error)throw r.error;
    await recarregarConfigMaquinas();
  }catch(e){ alert('Não foi possível remover: '+(e.message||e)); }
}
async function adicionarSubMaquina(grupo){
  var idBase=grupo.replace(/[^a-zA-Z0-9]/g,"");
  var nome=(document.getElementById('sub-nome-'+idBase).value||'').trim().toUpperCase();
  var vel=parseInt(document.getElementById('sub-vel-'+idBase).value);
  if(!nome){alert('Informe o nome da sub-máquina.');return;}
  try{
    var qtd=MAQUINAS_SUB_DB.filter(function(s){return s.grupo===grupo;}).length;
    var r=await supabaseClient.from('maquinas_sub').insert({grupo:grupo,nome:nome,velocidade:isNaN(vel)?null:vel,ordem_exibicao:(qtd+1)});
    if(r.error)throw r.error;
    await recarregarConfigMaquinas();
  }catch(e){ alert('Não foi possível adicionar: '+(e.message||e)); }
}
async function removerSubMaquina(id){
  if(!confirm('Remover esta sub-máquina?'))return;
  try{
    var r=await supabaseClient.from('maquinas_sub').delete().eq('id',id);
    if(r.error)throw r.error;
    await recarregarConfigMaquinas();
  }catch(e){ alert('Não foi possível remover: '+(e.message||e)); }
}
async function atualizarVelocidadeSub(id,val){
  var vel=parseInt(val);
  try{
    var r=await supabaseClient.from('maquinas_sub').update({velocidade:isNaN(vel)?null:vel}).eq('id',id);
    if(r.error)throw r.error;
    await recarregarConfigMaquinas(true);
  }catch(e){ alert('Não foi possível salvar: '+(e.message||e)); }
}
// Fase 2 (OEE): horas disponíveis/dia (turno fixo) por sub-máquina. Requer o 42_ (_dispReady).
async function atualizarDispSub(id,val){
  if(!window._dispReady){ alert('Aplique o 42_maquina_disponibilidade.sql para usar as horas/dia.'); return; }
  var h=val===''||val==null?null:parseFloat(String(val).replace(',','.'));
  if(h!=null&&(isNaN(h)||h<0||h>24)){ alert('Informe horas/dia entre 0 e 24.'); return; }
  try{
    var r=await supabaseClient.from('maquinas_sub').update({horas_disp_dia:h}).eq('id',id);
    if(r.error)throw r.error;
    await recarregarConfigMaquinas(true);
  }catch(e){ alert('Não foi possível salvar: '+(e.message||e)); }
}
// VOREY: marca a sub-maquina como "por pagina" (carreiras x repeticoes, como a batida).
async function atualizarPorPaginaSub(id,val){
  try{
    var r=await supabaseClient.from('maquinas_sub').update({por_pagina:!!val}).eq('id',id);
    if(r.error)throw r.error;
    await recarregarConfigMaquinas();
  }catch(e){ alert('Não foi possível salvar. A migration 26_ foi aplicada?\n'+(e.message||e)); }
}
async function atualizarVelocidadePaginaSub(id,val){
  var v=parseFloat(val);
  try{
    var r=await supabaseClient.from('maquinas_sub').update({velocidade_pagina:isNaN(v)?null:v}).eq('id',id);
    if(r.error)throw r.error;
    await recarregarConfigMaquinas(true);
  }catch(e){ alert('Não foi possível salvar: '+(e.message||e)); }
}
async function recarregarConfigMaquinas(silencioso){
  var res=await Promise.all([
    supabaseClient.from('maquinas_grupos').select('*'),
    supabaseClient.from('maquinas_sub').select('*')
  ]);
  if(res[0].data)MAQUINAS_GRUPOS_DB=res[0].data;
  if(res[1].data)MAQUINAS_SUB_DB=res[1].data;
  reconstruirMaquinas();
  if(!silencioso)renderMaquinas();
  processarTudo();
}

function uAtualizarCampos(){
  var papel=document.getElementById('u-papel').value;
  var ehOperador=(papel==='visualizador_maquina');
  // operador usa usuario+senha; os demais usam e-mail (convite)
  document.getElementById('u-bloco-email').style.display=ehOperador?'none':'block';
  document.getElementById('u-bloco-operador').style.display=ehOperador?'block':'none';
  document.getElementById('u-bloco-vendedor').style.display=(papel==='representante')?'block':'none';
  document.getElementById('u-bloco-maquinas').style.display=ehOperador?'block':'none';
  // popular vendedores e maquinas se necessario
  if(papel==='representante')popularVendedoresSelect();
  if(ehOperador)popularMaquinasSelect();
}
function popularVendedoresSelect(){
  var sel=document.getElementById('u-vendedor');
  if(sel.options.length>1)return; // ja populado
  var vistos={};
  var opts='<option value="">- selecione -</option>';
  (RAW.clientes||[]).forEach(function(c){
    if(c.codigo_vendedor&&!vistos[c.codigo_vendedor]){
      vistos[c.codigo_vendedor]=true;
      opts+='<option value="'+c.codigo_vendedor+'">'+nomeVendedorExibicao(c.vendedor||c.codigo_vendedor)+'</option>';
    }
  });
  sel.innerHTML=opts;
}
function popularMaquinasSelect(){
  var sel=document.getElementById('u-maquinas');
  if(sel.options.length>0)return;
  sel.innerHTML=GRUPOS.map(function(g){return'<option value="'+g.nome+'">'+(g.display||g.nome)+'</option>';}).join('');
}

async function criarUsuario(){
  var papel=document.getElementById('u-papel').value;
  var nome=(document.getElementById('u-nome').value||'').trim();
  var msg=document.getElementById('u-msg');
  if(!nome){msg.textContent='Informe o nome.';return;}

  var payload={acao:'criar',nome:nome,papel:papel};

  if(papel==='visualizador_maquina'){
    payload.usuario=(document.getElementById('u-usuario').value||'').trim();
    payload.senha=document.getElementById('u-senha').value||'';
    var sel=document.getElementById('u-maquinas');
    payload.maquinas_permitidas=Array.prototype.slice.call(sel.selectedOptions).map(function(o){return o.value;});
    if(!payload.usuario||!payload.senha){msg.textContent='Informe usuário e senha do operador.';return;}
    if(!payload.maquinas_permitidas.length){msg.textContent='Selecione ao menos uma máquina.';return;}
  }else{
    payload.email=(document.getElementById('u-email').value||'').trim();
    if(!payload.email){msg.textContent='Informe o e-mail.';return;}
    if(papel==='representante'){
      payload.codigo_vendedor=document.getElementById('u-vendedor').value;
      if(!payload.codigo_vendedor){msg.textContent='Selecione o vendedor.';return;}
    }
  }

  msg.textContent='Criando...';
  try{
    var sessao=await supabaseClient.auth.getSession();
    var token=sessao.data.session.access_token;
    var resp=await fetch(SUPABASE_URL+'/functions/v1/gerenciar-usuarios',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
      body:JSON.stringify(payload)
    });
    var r=await resp.json();
    if(!resp.ok||r.error){throw new Error(r.error||'Falha ao criar.');}
    msg.textContent='Usuário criado com sucesso.';
    // limpar campos
    document.getElementById('u-nome').value='';
    document.getElementById('u-email').value='';
    document.getElementById('u-usuario').value='';
    document.getElementById('u-senha').value='';
    carregarListaUsuarios();
  }catch(e){
    msg.textContent='Erro: '+(e.message||e);
  }
}

async function carregarListaUsuarios(){
  var el=document.getElementById('lista-usuarios');
  el.innerHTML=loadingHtml('Carregando...');
  try{
    var r=await supabaseClient.rpc('listar_usuarios');
    if(r.error)throw r.error;
    var us=r.data||[];
    window._usersLista=us;
    if(!us.length){el.innerHTML='<div class="vazio">Nenhum usuário cadastrado.</div>';return;}
    el.innerHTML='<table style="width:100%;border-collapse:collapse;font-size:13px">'+
      '<thead><tr><th style="text-align:left;padding:8px;color:var(--text3)">Nome</th>'+
      '<th style="text-align:left;padding:8px;color:var(--text3)">Login / E-mail</th>'+
      '<th style="text-align:left;padding:8px;color:var(--text3)">Papel</th>'+
      '<th style="text-align:left;padding:8px;color:var(--text3)">Vínculo</th>'+
      '<th style="padding:8px"></th></tr></thead><tbody>'+
      us.map(function(u){
        var vinc='';
        u.eh_operador=(u.login_ou_email||'').indexOf('@')<0; // operador: login sem @
        if(u.papel==='representante'&&u.codigo_vendedor)vinc=nomeVendedorExibicao(u.codigo_vendedor);
        if(u.papel==='visualizador_maquina'&&u.maquinas_permitidas)vinc=(u.maquinas_permitidas||[]).join(', ');
        return '<tr>'+
          '<td style="padding:8px;border-top:1px solid var(--border2)">'+(u.nome||'')+'</td>'+
          '<td style="padding:8px;border-top:1px solid var(--border2)">'+(u.login_ou_email||'')+'</td>'+
          '<td style="padding:8px;border-top:1px solid var(--border2)">'+rotuloPapel(u.papel)+'</td>'+
          '<td style="padding:8px;border-top:1px solid var(--border2)">'+vinc+'</td>'+
          '<td style="padding:8px;border-top:1px solid var(--border2);text-align:right">'+
            '<button class="btn-sec" onclick="editarUsuario(\''+u.id+'\')">Editar</button> '+
            '<button class="btn-sec" onclick="redefinirSenhaUsuario(\''+u.id+'\',\''+(u.nome||'').replace(/\'/g,"")+'\')">Redefinir senha</button> '+
            '<button class="btn-sec" onclick="removerUsuario(\''+u.id+'\',\''+(u.nome||'').replace(/\'/g,"")+'\')">Remover</button>'+
          '</td>'+
        '</tr>';
      }).join('')+'</tbody></table>';
  }catch(e){
    el.innerHTML='<div class="vazio">Erro ao listar: '+(e.message||e)+'</div>';
  }
}

async function redefinirSenhaUsuario(id,nome){
  var nova=prompt('Nova senha para "'+nome+'" (mínimo 6 caracteres):');
  if(nova===null)return;
  nova=nova.trim();
  if(nova.length<6){alert('A senha deve ter ao menos 6 caracteres.');return;}
  try{
    var sessao=await supabaseClient.auth.getSession();
    var token=sessao.data.session.access_token;
    var resp=await fetch(SUPABASE_URL+'/functions/v1/gerenciar-usuarios',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
      body:JSON.stringify({acao:'redefinir_senha',id:id,senha:nova})
    });
    var r=await resp.json();
    if(!resp.ok||r.error)throw new Error(r.error||'Falha ao redefinir.');
    alert('Senha redefinida com sucesso.');
  }catch(e){
    alert('Erro ao redefinir: '+(e.message||e));
  }
}
async function removerUsuario(id,nome){
  if(!confirm('Remover o acesso de "'+nome+'"? Esta ação não pode ser desfeita.'))return;
  try{
    var sessao=await supabaseClient.auth.getSession();
    var token=sessao.data.session.access_token;
    var resp=await fetch(SUPABASE_URL+'/functions/v1/gerenciar-usuarios',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
      body:JSON.stringify({acao:'remover',id:id})
    });
    var r=await resp.json();
    if(!resp.ok||r.error)throw new Error(r.error||'Falha ao remover.');
    carregarListaUsuarios();
  }catch(e){
    alert('Erro ao remover: '+(e.message||e));
  }
}

// Edicao de usuario (gestor): altera nome/papel/vinculo direto em profiles (RLS: "gestor gerencia").
// O login/e-mail de acesso NAO muda aqui (dependeria da Edge Function/auth).
function editarUsuario(id){
  var u=(window._usersLista||[]).filter(function(x){return x.id===id;})[0];
  if(!u){alert('Usuário não encontrado. Recarregue a lista.');return;}
  window._ueUser=u;
  document.getElementById('ue-id').value=u.id;
  document.getElementById('ue-nome').value=u.nome||'';
  document.getElementById('ue-papel').value=u.papel||'editor';
  document.getElementById('ue-msg').textContent='';
  ueAtualizarCampos();
  document.getElementById('modal-user-edit').style.display='flex';
}
function ueAtualizarCampos(){
  var papel=document.getElementById('ue-papel').value, u=window._ueUser||{};
  document.getElementById('ue-bloco-vendedor').style.display=(papel==='representante')?'block':'none';
  document.getElementById('ue-bloco-maquinas').style.display=(papel==='visualizador_maquina')?'block':'none';
  document.getElementById('ue-bloco-sub').style.display='none';
  if(papel==='representante'){
    var sv=document.getElementById('ue-vendedor'), vistos={}, opts='<option value="">- selecione -</option>';
    (RAW.clientes||[]).forEach(function(c){ if(c.codigo_vendedor&&!vistos[c.codigo_vendedor]){vistos[c.codigo_vendedor]=true;opts+='<option value="'+apEsc(c.codigo_vendedor)+'">'+apEsc(nomeVendedorExibicao(c.vendedor||c.codigo_vendedor))+'</option>';} });
    sv.innerHTML=opts; if(u.codigo_vendedor)sv.value=u.codigo_vendedor;
  }
  if(papel==='visualizador_maquina'){
    var cur={}; (u.maquinas_permitidas||[]).forEach(function(g){cur[g]=true;});
    document.getElementById('ue-maquinas').innerHTML=GRUPOS.map(function(g){return '<option value="'+apEsc(g.nome)+'"'+(cur[g.nome]?' selected':'')+'>'+apEsc(g.display||g.nome)+'</option>';}).join('');
    ueRenderSubs();
  }
}
// Ajuste 1: p/ cada grupo selecionado que tenha sub-máquinas, um select "Todas" (= grupo
// inteiro) ou uma sub-máquina específica. Só aparece com o 47_ aplicado (_subMaqReady).
function ueRenderSubs(){
  var box=document.getElementById('ue-bloco-sub'); if(!box)return;
  if(!window._subMaqReady){ box.style.display='none'; return; }
  var sel=document.getElementById('ue-maquinas');
  var grupos=Array.prototype.slice.call(sel.selectedOptions).map(function(o){return o.value;});
  var u=window._ueUser||{};
  var subMap=(u.submaquinas_permitidas&&typeof u.submaquinas_permitidas==='object')?u.submaquinas_permitidas:{};
  var html='';
  grupos.forEach(function(g){
    var gInfo=gInfoDe(g);
    var subs=(gInfo&&gInfo.subs)?gInfo.subs:[];
    if(!subs.length)return; // grupo sem sub-máquinas: nada a escolher (vê o grupo inteiro)
    var atual=subMap[g]||'';
    html+='<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">'+
      '<span style="min-width:150px;font-size:12px">'+apEsc(dispNome(g))+'</span>'+
      '<select class="ue-sub-sel sel-maquina" data-grupo="'+apEsc(g)+'" style="flex:1">'+
      '<option value="">Todas as máquinas do grupo</option>'+
      subs.map(function(s){return '<option value="'+apEsc(s)+'"'+(atual===s?' selected':'')+'>'+apEsc(s)+'</option>';}).join('')+
      '</select></div>';
  });
  document.getElementById('ue-submaquinas').innerHTML=html||'<div class="ap-hint">Os grupos selecionados não têm sub-máquinas — o operador vê o grupo inteiro.</div>';
  box.style.display=grupos.length?'block':'none';
}
async function salvarUsuarioEdit(){
  var id=document.getElementById('ue-id').value, papel=document.getElementById('ue-papel').value;
  var nome=(document.getElementById('ue-nome').value||'').trim(), msg=document.getElementById('ue-msg');
  if(!nome){msg.textContent='Informe o nome.';return;}
  if(id===window._meuUid && papel!=='gestor' && !confirm('Você está alterando o SEU próprio papel para "'+rotuloPapel(papel)+'". Isso pode remover seu acesso de gestor. Continuar?'))return;
  var payload={nome:nome,papel:papel,codigo_vendedor:null,maquinas_permitidas:null};
  if(window._subMaqReady) payload.submaquinas_permitidas={}; // limpa sub-máquina p/ não-operador
  if(papel==='representante'){ var cv=document.getElementById('ue-vendedor').value; if(!cv){msg.textContent='Selecione o vendedor.';return;} payload.codigo_vendedor=cv; }
  if(papel==='visualizador_maquina'){
    var ms=Array.prototype.slice.call(document.getElementById('ue-maquinas').selectedOptions).map(function(o){return o.value;}); if(!ms.length){msg.textContent='Selecione ao menos uma máquina.';return;} payload.maquinas_permitidas=ms;
    if(window._subMaqReady){ var subMap={}; document.querySelectorAll('#ue-submaquinas .ue-sub-sel').forEach(function(s){ var g=s.getAttribute('data-grupo'); if(g&&s.value&&ms.indexOf(g)>=0) subMap[g]=s.value; }); payload.submaquinas_permitidas=subMap; }
  }
  msg.textContent='Salvando…';
  try{
    var r=await supabaseClient.from('profiles').update(payload).eq('id',id);
    if(r.error)throw r.error;
    fecharUserEdit();
    carregarListaUsuarios();
  }catch(e){ msg.textContent='Erro ao salvar: '+(e.message||e); }
}
function fecharUserEdit(){ document.getElementById('modal-user-edit').style.display='none'; }

function statusClienteLabel(s){
  return{EM_PRODUCAO:'Em produção',EM_CARTEIRA:'Em produção',AGUARDANDO_FATURAMENTO:'Finalizado, aguardando faturamento',FATURADO:'Faturado'}[s]||s;
}

// ===================== APONTAMENTO (integração produção) =====================
// Conversa com as tabelas de 13_producao_apontamentos.sql (ordens,
// ordem_operacoes, apontamentos, motivos_parada). Enquanto o schema nao
// estiver aplicado no banco, mostra um aviso amigavel (degradacao graciosa).
var AP_KEY=null, AP_ORDEM=null, AP_OPS=[], AP_MODOS={}, AP_MOTIVOS=[], AP_EVENTOS={}, _apTick=null, AP_PASSO=0, AP_EPR=0;
var AP_OPERADORES={}, AP_USERS=[];
function apEventos(id){return AP_EVENTOS[id]||[];}
function apTs(x){return new Date(x.ts).getTime();}
function apUltTs(ev,tipo){for(var i=ev.length-1;i>=0;i--)if(ev[i].tipo===tipo)return apTs(ev[i]);return null;}
function apSomaPares(ev,ini,fim){var t=0,st=null;ev.forEach(function(x){if(x.tipo===ini)st=apTs(x);else if(x.tipo===fim&&st!=null){t+=apTs(x)-st;st=null;}});return t;}
function apParadasRodada(ev){var pi=apUltTs(ev,'prod_inicio');if(pi==null)return 0;var t=0,st=null;ev.forEach(function(x){var ts=apTs(x);if(x.tipo==='parada_inicio'&&ts>=pi)st=ts;else if(x.tipo==='parada_fim'&&st!=null){t+=ts-st;st=null;}});return t;}
function apSomaLanc(ev){var q=0;ev.forEach(function(x){if(x.tipo==='lancamento')q+=Number(x.qtd)||0;});return q;}
function apSetupMetros(ev){var q=0;ev.forEach(function(x){if(x.tipo==='setup_fim')q+=Number(x.qtd)||0;});return q;}
// Trechos de setup (setup_lancamento) e se a producao ja comecou (p/ fase da parada).
function apSomaSetupLanc(ev){var q=0;ev.forEach(function(x){if(x.tipo==='setup_lancamento')q+=Number(x.qtd)||0;});return q;}
function apTemProdInicio(ev){return ev.some(function(x){return x.tipo==='prod_inicio';});}
function apMsMin(ms){return ms/60000;}
function apClock(ms){if(ms<0)ms=0;var s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),ss=s%60;function z(n){return(n<10?'0':'')+n;}return (h>0?h+':':'')+z(m)+':'+z(ss);}
// Cronometro ancorado no relogio do CLIENTE (evita travar em 0 por diferenca
// de horario cliente/servidor): base = tempo ja decorrido no momento do render,
// anchor = Date.now() do render; a cada tick soma o delta do cliente.
function apTick(){var now=Date.now();document.querySelectorAll('[data-aptimer]').forEach(function(sp){var base=parseInt(sp.getAttribute('data-base'),10)||0;var anchor=parseInt(sp.getAttribute('data-anchor'),10)||now;var v=base+(now-anchor);if(v<0)v=0;sp.textContent=apClock(v);});}
function apTimerSpan(sinceTs,subMs,extraCls){
  if(!sinceTs)return '';
  var base=Math.max(0, Date.now()-sinceTs-(subMs||0));
  return '<span class="ap-timer'+(extraCls?' '+extraCls:'')+'" data-aptimer data-base="'+base+'" data-anchor="'+Date.now()+'">'+apClock(base)+'</span>';
}
function apEnsureTick(){if(_apTick)return;_apTick=setInterval(apTick,1000);apTick();}
apEnsureTick(); // relógio global único: atualiza TODOS os timers (fila + modal)
var AP_LABEL={aguardando:['Aguardando','ap-b-aguard'],em_setup:['Em setup','ap-b-setup'],
  setup_ok:['Setup concluído','ap-b-setup'],em_producao:['Em produção','ap-b-prod'],
  parado:['Parado','ap-b-parado'],finalizada:['Finalizada','ap-b-fim']};
var AP_LABEL_MODO={por_cor:'Por cor',fixo:'Fixo',unidade:'Por unidade',validacao:'Validação'};
function apEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
// Argumento seguro p/ handler inline (onclick="fn(...)"): JSON escapa \ " e controles;
// apEsc escapa p/ o contexto HTML do atributo. Usar SEM aspas em volta: fn('+jsAttr(x)+').
function jsAttr(s){return apEsc(JSON.stringify(String(s==null?'':s)));}
function apNum(id){var el=document.getElementById(id);return el&&el.value!==''?parseFloat(el.value):null;}
function apFmt(n){return n==null?'—':(Math.round(n*100)/100).toString().replace('.',',');}
// Ícones inline (Lucide-style) — a fonte Tabler não carrega no ambiente (§11), então
// todo ícone do modal de apontamento é SVG inline com currentColor.
var AP_ICONS={
  play:'<polygon points="6 4 20 12 6 20" fill="currentColor" stroke="none"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
  pause:'<rect x="7" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.4" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  trash:'<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>',
  timer:'<path d="M10 2h4"/><path d="M12 14l3-2.5"/><circle cx="12" cy="14" r="8"/>',
  gauge:'<path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  layers:'<path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z"/><path d="m3.5 12 8.5 4.5L20.5 12"/>',
  cog:'<circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.5a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-2.87 1.2V21a2 2 0 0 1-4 0v-.09a1.7 1.7 0 0 0-2.87-1.2l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 3.6 13.5H3a2 2 0 0 1 0-4h.09a1.7 1.7 0 0 0 1.2-2.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H10a1.7 1.7 0 0 0 1-1.56V3a2 2 0 0 1 4 0v.09a1.7 1.7 0 0 0 2.87 1.2l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V10a1.7 1.7 0 0 0 1.56 1H21a2 2 0 0 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.5Z"/>',
  clockplus:'<circle cx="11" cy="12" r="8.5"/><path d="M11 7.5V12l2.5 1.5"/>',
  message:'<path d="M21 14a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/>',
  unlock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.9-1"/>',
  history:'<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.3"/><path d="M3.5 3.5v5h5"/><path d="M12 7.5V12l3 1.8"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  setup:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'
};
function apIcon(name){var p=AP_ICONS[name]||'';return '<svg class="apx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';}
function apSubs(grupo){return MAQUINAS_SUB_DB.filter(function(s){return s.grupo===grupo;});}
// Sub-máquina fixada do OPERADOR p/ um grupo (ajuste 1). null = sem trava (gestor/editor
// ou operador sem sub indicada). Trava a escolha de máquina no apontamento à sub dele.
function apSubFixaOperador(grupo){
  if(!window._ehOperador || !PERFIL) return null;
  var m=(PERFIL.submaquinas_permitidas&&typeof PERFIL.submaquinas_permitidas==='object')?PERFIL.submaquinas_permitidas:{};
  return m[grupo]||null;
}
// VOREY: sub-maquina que calcula por pagina (carreiras x repeticoes).
function subEhPagina(grupo,nome){return (MAQUINAS_SUB_DB||[]).some(function(s){return s.grupo===grupo&&s.nome===nome&&s.por_pagina;});}
function grupoTemPagina(grupo){return (MAQUINAS_SUB_DB||[]).some(function(s){return s.grupo===grupo&&s.por_pagina;});}
// BATIDA (ou outro grupo em modo 'unidade'): tambem informa carreiras x repeticoes no setup.
function grupoEhUnidade(grupo){var g=(MAQUINAS_GRUPOS_DB||[]).filter(function(x){return x.nome===grupo;})[0];return !!(g&&g.modo==='unidade');}
// Precisa informar carreiras x repeticoes no setup? (VOREY por pagina OU grupo unidade)
function setupPorImagens(grupo){return grupoTemPagina(grupo)||grupoEhUnidade(grupo);}
// Rotulo da unidade de uma operacao p/ os campos (metros / paginas / batidas).
function apUnidadeLabel(op){
  if(op&&op.unidade_est==='un') return grupoEhUnidade(op&&op.grupo)?'batidas':'páginas';
  return 'metros';
}
// ===================== APONTAMENTO DE PRODUÇÃO EM ROLOS (troqueladoras) =====================
// Grupo com aponta_rolo=true (45_): o operador aponta a PRODUÇÃO em rolos; o sistema continua
// gravando METROS (conversão aqui, no cliente). Só p/ ops em metro (unidade_est='m'); o SETUP
// segue em metros. Puras e testáveis (Camada B). Fórmula idêntica à do estimarEtapa:
//   etiquetas = rolos*epr + parcial ; metros = (etiquetas/carreiras) * passo/1000
function grupoApontaRolo(grupo){ if(!window._roloReady) return false; var g=(MAQUINAS_GRUPOS_DB||[]).filter(function(x){return x.nome===grupo;})[0]; return !!(g&&g.aponta_rolo); }
function apRoloOn(op){ return !!(op && grupoApontaRolo(op.grupo) && (op.unidade_est==='m' || !op.unidade_est)); }
function rolosParaEtiq(rolos,parcial,epr){ return (Number(rolos)||0)*(Number(epr)||0)+(Number(parcial)||0); }
function rolosParaMetros(rolos,parcial,epr,carreiras,passo){ var etiq=rolosParaEtiq(rolos,parcial,epr); var c=Math.max(1,Number(carreiras)||1); var p=Number(passo)||0; return (etiq>0&&p>0)?(etiq/c)*p/1000:0; }
// Inverso (só exibição): a partir dos metros gravados, quantos ROLOS equivalem (pode ser
// fracionário quando houve rolo parcial). rolos = metros*carreiras*1000 / (passo*epr).
function metrosParaRolos(metros,epr,carreiras,passo){ var c=Math.max(1,Number(carreiras)||1), p=Number(passo)||0, e=Number(epr)||0; return (p>0&&e>0)?(Number(metros)||0)*c*1000/(p*e):0; }
// Previa (cliente) da etapa por imagens ao mexer em carreiras/repeticoes, ANTES de
// iniciar o setup. Mesma conta do servidor: etiquetas / (carreiras x repeticoes).
function apPreviaCalc(op,carr,rep){
  if(!op)return '';
  carr=Math.max(1,parseInt(carr)||1); rep=Math.max(1,parseInt(rep)||1);
  var img=carr*rep;
  var etiq = (op.unidade_est==='un')
    ? (Number(op.qtd_est)||0)*(Number(op.carreiras)||1)*(Number(op.repeticoes)||1)
    : (AP_PASSO>0 ? (Number(op.qtd_est)||0)*(Number(op.carreiras)||1)*1000/AP_PASSO : 0);
  if(!(etiq>0)) return '<span style="opacity:.7">= '+img+' img/golpe</span>';
  var liq=etiq/img;
  var ratio=(Number(op.qtd_est)>0)?(Number(op.qtd_rodar_est)/Number(op.qtd_est)):1;
  var rodar=liq*ratio;
  var lbl=grupoEhUnidade(op.grupo)?'batidas':'páginas';
  var maq=(document.getElementById('ap-maq-'+op.id)||{}).value||op.maquina||'';
  var sub=(MAQUINAS_SUB_DB||[]).filter(function(s){return s.grupo===op.grupo&&s.nome===maq;})[0];
  var vel=sub?(sub.por_pagina?(Number(sub.velocidade_pagina)||0):(Number(sub.velocidade)||0)):0;
  if(!(vel>0)){ var g=(MAQUINAS_GRUPOS_DB||[]).filter(function(x){return x.nome===op.grupo;})[0]; vel=g?(Number(g.velocidade)||0):0; }
  var tempo=(vel>0)?(' · ~'+formatarTempo(rodar/vel)):'';
  return '<b>≈ rodar '+fmtQtd(rodar)+' '+lbl+'</b>'+tempo+' <span style="opacity:.7">('+img+' img/golpe)</span>';
}
function apPreviaSetup(opId){
  var op=AP_OPS.find(function(o){return o.id===opId;}); if(!op)return;
  var el=document.getElementById('ap-prev-'+opId); if(!el)return;
  el.innerHTML=apPreviaCalc(op,apNum('ap-carr-'+opId),apNum('ap-rep-'+opId));
}

function abrirApontamento(key){
  var r=ITENS.find(function(x){return x.key===key;}); if(!r)return;
  AP_KEY=key;
  document.getElementById('ap-titulo').textContent='Apontamento · '+r.pedido+'-'+r.item;
  var _slot=document.getElementById('ap-estorno-slot'); if(_slot)_slot.innerHTML='';
  document.getElementById('ap-conteudo').innerHTML='<div class="ap-op"><div class="pcp-loading"><span class="pcp-spin"></span><span>Carregando…</span></div></div>';
  document.getElementById('modal-apontamento').style.display='flex';
  apCarregar(r);
}
function fecharApontamento(){document.getElementById('modal-apontamento').style.display='none';AP_KEY=null;
  if(typeof recarregarDoBanco==='function')recarregarDoBanco(true,true); // atualiza as filas pelo apontamento
}
var AP_STATUS_LABEL={aguardando:'Aguardando',em_setup:'Em setup',setup_ok:'Setup concluído',em_producao:'Em produção',parado:'Em espera'};
var AP_SUB_CLASS={aguardando:'ap-b-aguard',em_setup:'ap-b-setup',setup_ok:'ap-b-setup',em_producao:'ap-b-prod',parado:'ap-b-parado'};
// Programador atribui a sub-maquina a uma operacao AGUARDANDO (sem iniciar setup):
// o item entra na fila daquela maquina. (Gestor/editor, via RLS.)
// ===================== OPTIMISTIC LOCKING (edicao concorrente de OS) =====================
// Trava otimista das operacoes: cada UPDATE em ordem_operacoes bumpa lock_version
// (trigger do 40_). O cliente le a versao ao ABRIR o editor e grava com CAS
// (where lock_version=<lido>). Se outro usuario alterou a mesma OS no meio, o CAS
// casa 0 linhas -> AVISA e recarrega, sem sobrescrever silenciosamente.
// opLockConflito e PURA (testavel): true = a operacao mudou desde o baseline.
function opLockConflito(baseline, atual){
  if(!baseline) return false;   // sem baseline capturado, nada a comparar
  if(!atual) return true;       // a operacao sumiu/foi reconstruida por outro usuario
  return Number(atual.lock_version) !== Number(baseline.lock_version);
}
function alertaConflitoOS(){
  recarregarDoBanco(true,true);
  alert('⚠ Outro usuário alterou esta OS enquanto você editava. Suas mudanças NÃO foram salvas. Os dados foram recarregados — confira e, se ainda precisar, refaça a alteração.');
}
async function atribuirMaquina(opId,maquina,skipReload){
  if(!opId)return;
  try{
    // Le a versao atual (baseline do CAS) + base p/ recalcular tempo pela sub-maquina.
    var cur=(await supabaseClient.from('ordem_operacoes').select('lock_version,qtd_rodar_est,qtd_est').eq('id',opId).maybeSingle()).data||{};
    var upd={maquina:maquina||null};
    // Gestor atribuindo: ja ajusta a velocidade/tempo estimado pela sub-maquina
    // (ex.: VOREY 600 vs BROTECH 2000), para o painel refletir antes do setup.
    if(maquina){
      var v=getVelocidade({sub:maquina});
      if(v!=null&&v>0){
        var base=(cur.qtd_rodar_est!=null)?Number(cur.qtd_rodar_est):(Number(cur.qtd_est)||0);
        upd.vel_est=v; if(base>0)upd.prod_est_min=base/v*60;
      }
    }
    // CAS otimista: so grava se ninguem alterou a operacao desde a leitura acima.
    var q=supabaseClient.from('ordem_operacoes').update(upd).eq('id',opId);
    if(cur.lock_version!=null) q=q.eq('lock_version',cur.lock_version);
    var r=await q.select('id');
    if(r.error)throw r.error;
    if(cur.lock_version!=null && (!r.data||!r.data.length)){ alertaConflitoOS(); return; }
    if(!skipReload) recarregarDoBanco(true,true);
  }catch(e){ if(skipReload)throw e; alert('Não foi possível atribuir a máquina.\n'+(e.message||e)); }
}
// Selecao da maquina DENTRO do modal de apontamento (etapa aguardando): persiste a
// maquina igual ao painel, para o item ja migrar para a fila da sub-maquina. So p/
// gestor/editor; para o operador a maquina e definida ao iniciar o setup (RLS).
async function apAtribuirMaquina(opId,maq){
  if(!window._podeEditar)return;
  await atribuirMaquina(opId,maq);
  var r=ITENS.find(function(x){return x.key===AP_KEY;});
  if(r)await apCarregar(r); // re-renderiza o modal (velocidade/tempo estimado atualizados)
}
// Troca de máquina no setup: gestor/editor persiste (re-renderiza); operador só alterna o
// bloco carreiras×repetições conforme a sub escolhida (VOREY sim, BROTECH não).
function apSetupMaqSel(opId,maq,grupo){
  if(window._podeEditar){ apAtribuirMaquina(opId,maq); return; }
  var pg=document.getElementById('ap-pag-'+opId); if(!pg)return;
  pg.style.display=(grupoEhUnidade(grupo)||(maq&&subEhPagina(grupo,maq)))?'inline-flex':'none';
}
// ===================== AJUSTE DE CARREIRAS DESTA RODADA (gestor/editor) =====================
// Override pontual de carreiras numa OS (ex.: material mais estreito). NAO altera a ficha do
// produto nem outras OS. So antes de iniciar a producao da etapa. Recalcula a estimativa da
// propria operacao a partir dos valores ja gravados (metros ~ 1/carreiras; cascata preservada).
var CARR_OP=null, CARR_OPS=[], CARR_INFO={};
async function abrirCarreiras(opId){
  try{
    var op=(await supabaseClient.from('ordem_operacoes').select('*').eq('id',opId).maybeSingle()).data;
    if(!op){ alert('Operação não encontrada.'); return; }
    if(['em_producao','parado','finalizada'].indexOf(op.status)>=0){ alert('Esta etapa já iniciou a produção — a carreira desta rodada não pode mais ser alterada.'); recarregarDoBanco(true,true); return; }
    var ops=(await supabaseClient.from('ordem_operacoes').select('*').eq('ordem_id',op.ordem_id).order('etapa_idx')).data||[];
    var od=(await supabaseClient.from('ordens').select('pedido,item,produto_codigo').eq('id',op.ordem_id).maybeSingle()).data||{};
    CARR_OP=op; CARR_OPS=ops; CARR_INFO=od;
    renderCarreirasPopup();
  }catch(e){ alert('Não foi possível abrir o ajuste de carreiras.\n'+(e.message||e)); }
}
function carrCalc(newCarr){
  var op=CARR_OP, ops=CARR_OPS;
  var carrOld=Math.max(1,Number(op.carreiras)||1), carrNew=Math.max(1,Number(newCarr)||1);
  var newQtd=(Number(op.qtd_est)||0)*(carrOld/carrNew);
  var sorted=ops.slice().sort(function(a,b){return (a.etapa_idx||0)-(b.etapa_idx||0);});
  var idx=sorted.findIndex(function(x){return x.id===op.id;});
  var pct=0;
  for(var k=idx;k<sorted.length;k++){ var q=Number(sorted[k].qtd_est)||0, dp=Number(sorted[k].desp_prod_est)||0; if(q>0)pct+=dp/q; }
  var setupNext=0;
  for(var k2=idx+1;k2<sorted.length;k2++){ if(sorted[k2].unidade_est===op.unidade_est)setupNext+=Number(sorted[k2].desp_setup_est)||0; }
  var newRodar=newQtd/Math.max(0.05,1-pct)+setupNext;
  var vel=Number(op.vel_est)||0;
  var rateI=(Number(op.qtd_est)||0)>0?((Number(op.desp_prod_est)||0)/(Number(op.qtd_est)||1)):0;
  return {carrNew:carrNew,qtd:newQtd,rodar:newRodar,prod:(vel>0?(newRodar/vel*60):0),despProd:newQtd*rateI};
}
function carrUnit(){ return (CARR_OP&&CARR_OP.unidade_est==='un')?'batidas':'m/l'; }
function carreirasOnInput(){
  var v=parseInt((document.getElementById('carr-input')||{}).value,10)||1;
  var c=carrCalc(v), u=carrUnit(), pv=document.getElementById('carr-preview');
  if(pv)pv.innerHTML='Metros líquidos: <b>'+apFmt(c.qtd)+' '+u+'</b> · a rodar: <b>'+apFmt(c.rodar)+' '+u+'</b> · tempo prod.: <b>'+formatarTempo((c.prod||0)/60)+'</b>';
}
function renderCarreirasPopup(){
  var op=CARR_OP, info=CARR_INFO;
  var o=document.getElementById('carr-modal');
  if(!o){ o=document.createElement('div'); o.id='carr-modal'; o.className='carr-ov'; document.body.appendChild(o); }
  o.innerHTML='<div class="carr-box">'+
    '<div class="carr-h"><b>Carreiras desta rodada</b><button class="carr-x" onclick="fecharCarreiras()">✕</button></div>'+
    '<div class="carr-sub">'+apEsc((info.produto_codigo||'')+' · pedido '+(info.pedido||'')+'-'+(info.item||'')+' · etapa '+(dispNome(op.grupo)||op.grupo))+'</div>'+
    '<div class="carr-row"><span>Carreiras da ficha / atual</span><b>'+(op.carreiras||1)+'</b></div>'+
    '<div class="carr-row"><label for="carr-input">Carreiras desta rodada</label><input id="carr-input" type="number" min="1" step="1" value="'+(op.carreiras||1)+'" oninput="carreirasOnInput()"></div>'+
    '<div id="carr-preview" class="carr-prev"></div>'+
    '<div class="carr-note">Afeta só esta OS (esta rodada). A ficha do produto não muda.</div>'+
    '<div class="carr-actions"><button class="btn-sec" onclick="fecharCarreiras()">Cancelar</button><button class="btn-primary" onclick="salvarCarreiras()">Salvar</button></div>'+
  '</div>';
  o.style.display='flex';
  carreirasOnInput();
}
function fecharCarreiras(){ var o=document.getElementById('carr-modal'); if(o)o.style.display='none'; }
async function salvarCarreiras(){
  try{
    var op=CARR_OP; if(!op)return;
    var v=parseInt((document.getElementById('carr-input')||{}).value,10)||1; if(v<1)v=1;
    if(v===Number(op.carreiras)){ fecharCarreiras(); return; }
    var c=carrCalc(v);
    // CAS otimista: op.lock_version veio da leitura em abrirCarreiras.
    var q=supabaseClient.from('ordem_operacoes').update({carreiras:v,qtd_est:c.qtd,qtd_rodar_est:c.rodar,prod_est_min:c.prod,desp_prod_est:c.despProd}).eq('id',op.id);
    if(op.lock_version!=null) q=q.eq('lock_version',op.lock_version);
    var r=await q.select('id');
    if(r.error)throw r.error;
    if(op.lock_version!=null && (!r.data||!r.data.length)){ fecharCarreiras(); alertaConflitoOS(); return; }
    try{ await supabaseClient.from('apontamentos').insert({operacao_id:op.id,tipo:'observacao',motivo:'Carreiras desta rodada: '+(op.carreiras||1)+' → '+v}); }catch(e){}
    fecharCarreiras();
    recarregarDoBanco(true,true);
  }catch(e){ alert('Não foi possível salvar as carreiras.\n'+(e.message||e)); }
}
// ===================== PENDÊNCIAS / IMPEDIMENTOS (gestor/editor) =====================
var PEND_TIPOS=['Solicitar faca','Solicitar clichê','Aguardando material','Outro'];
var PEND_CTX={ordemId:null,pedido:null,item:null,produto:'',lista:[]};
var PEND_USERS=[], PEND_USER_NOME={};
async function carregarPendUsers(){
  if(PEND_USERS.length)return;
  try{ var r=await supabaseClient.from('profiles').select('id,nome').order('nome'); if(!r.error){ PEND_USERS=r.data||[]; PEND_USER_NOME={}; PEND_USERS.forEach(function(u){PEND_USER_NOME[u.id]=u.nome;}); } }catch(e){}
}
async function atualizarBadgePendencias(){
  try{ if(!window._meuUid){ window._meuUid=(await supabaseClient.auth.getUser()).data.user.id; } }catch(e){}
  var meu=window._meuUid||'', n=0;
  Object.keys(PEND).forEach(function(k){ (PEND[k]||[]).forEach(function(p){ if(p.responsavel_id&&p.responsavel_id===meu)n++; }); });
  var b=document.getElementById('sb-pend-badge');
  if(b){ if(n>0){ b.textContent=(n>99?'99+':n); b.style.display=''; } else { b.style.display='none'; } }
  return n;
}
function toastInfo(msg){
  var t=document.createElement('div'); t.className='pcp-toast'; t.textContent=msg; document.body.appendChild(t);
  setTimeout(function(){ t.classList.add('show'); },30);
  setTimeout(function(){ t.classList.remove('show'); setTimeout(function(){ if(t.parentNode)t.parentNode.removeChild(t); },320); },6500);
}
async function notificarPendencias(){
  var n=await atualizarBadgePendencias();
  if(n>0 && !window._pendToastShown){ toastInfo('Você tem '+n+' pendência(s) sob sua responsabilidade.'); window._pendToastShown=true; }
}
async function abrirPendencia(pedido,item){
  try{
    await carregarPendUsers();
    var od=(await supabaseClient.from('ordens').select('id,produto_codigo').eq('pedido',pedido).eq('item',item).maybeSingle()).data;
    if(!od){ alert('Esta OS ainda não existe na camada de apontamento (suba os pedidos em aberto).'); return; }
    var lista=(await supabaseClient.from('ordem_pendencias').select('*').eq('ordem_id',od.id).eq('status','aberta').order('criado_em')).data||[];
    PEND_CTX={ordemId:od.id,pedido:pedido,item:item,produto:od.produto_codigo||'',lista:lista};
    renderPendenciaPopup();
  }catch(e){ alert('Não foi possível abrir as pendências.\n'+(e.message||e)); }
}
function renderPendenciaPopup(){
  var c=PEND_CTX;
  var o=document.getElementById('pend-modal');
  if(!o){ o=document.createElement('div'); o.id='pend-modal'; o.className='carr-ov'; document.body.appendChild(o); }
  var abertas=c.lista.map(function(p){
    return '<div class="pend-item"><div><b>'+apEsc(p.tipo)+'</b>'+(p.obs?('<div class="pend-obs">'+apEsc(p.obs)+'</div>'):'')+'</div>'+
      '<button class="btn-sec" onclick="resolverPendencia(\''+p.id+'\')">Resolver</button></div>';
  }).join('')||'<div class="carr-note" style="margin:6px 0">Nenhuma pendência aberta.</div>';
  var opts=PEND_TIPOS.map(function(t){return '<option value="'+apEsc(t)+'">'+apEsc(t)+'</option>';}).join('');
  o.innerHTML='<div class="carr-box">'+
    '<div class="carr-h"><b>Pendências / impedimentos</b><button class="carr-x" onclick="fecharPendencia()">✕</button></div>'+
    '<div class="carr-sub">'+apEsc((c.produto||'')+' · pedido '+c.pedido+'-'+c.item)+'</div>'+
    '<div class="pend-lista">'+abertas+'</div>'+
    '<div class="carr-row" style="margin-top:12px"><label for="pend-tipo">Nova pendência</label><select id="pend-tipo" class="pend-sel">'+opts+'</select></div>'+
    '<div class="carr-row"><label for="pend-resp">Responsável</label><select id="pend-resp" class="pend-sel"><option value="">— sem responsável —</option>'+PEND_USERS.map(function(u){return '<option value="'+apEsc(u.id)+'">'+apEsc(u.nome)+'</option>';}).join('')+'</select></div>'+
    '<div class="carr-row"><label for="pend-dsol">Data de solicitação</label><input type="date" id="pend-dsol" class="pend-sel"></div>'+
    '<div class="carr-row"><label for="pend-dprev">Previsão de chegada</label><input type="date" id="pend-dprev" class="pend-sel"></div>'+
    '<textarea id="pend-obs" class="pend-ta" placeholder="Observação (opcional): nº da faca, material, etc."></textarea>'+
    '<div class="carr-actions"><button class="btn-sec" onclick="fecharPendencia()">Fechar</button><button class="btn-primary" onclick="salvarPendencia()">Adicionar pendência</button></div>'+
  '</div>';
  o.style.display='flex';
}
function fecharPendencia(){ var o=document.getElementById('pend-modal'); if(o)o.style.display='none'; }
async function salvarPendencia(){
  try{
    var c=PEND_CTX; if(!c.ordemId)return;
    var tipo=(document.getElementById('pend-tipo')||{}).value||'Outro';
    var obs=((document.getElementById('pend-obs')||{}).value||'').trim();
    var dsol=((document.getElementById('pend-dsol')||{}).value||'')||null;
    var dprev=((document.getElementById('pend-dprev')||{}).value||'')||null;
    var resp=((document.getElementById('pend-resp')||{}).value||'')||null;
    var r=await supabaseClient.from('ordem_pendencias').insert({ordem_id:c.ordemId,tipo:tipo,obs:obs||null,data_solicitacao:dsol,previsao_chegada:dprev,responsavel_id:resp});
    if(r.error)throw r.error;
    fecharPendencia();
    pendRefreshTab();
    recarregarDoBanco(true,true);
  }catch(e){ alert('Não foi possível salvar a pendência.\n'+(e.message||e)); }
}
async function resolverPendencia(id){
  if(!confirm('Marcar esta pendência como RESOLVIDA?'))return;
  try{
    var r=await supabaseClient.from('ordem_pendencias').update({status:'resolvida',resolvido_em:new Date().toISOString(),resolvido_por:(window._meuUid||null)}).eq('id',id);
    if(r.error)throw r.error;
    fecharPendencia();
    pendRefreshTab();
    recarregarDoBanco(true,true);
  }catch(e){ alert('Não foi possível resolver a pendência.\n'+(e.message||e)); }
}
function pendRefreshTab(){ var v=document.getElementById('pendencias-view'); if(v&&v.style.display!=='none'&&typeof renderPendencias==='function')renderPendencias(); }
// ===================== CONFIGURAÇÕES DESTA OS (roteiro/carreiras pontuais) =====================
// Abre uma mini-ficha SO desta OS, pre-preenchida com o padrao. Alteracoes valem so para esta
// OS (reconstroi o ordem_operacoes dela) e marcam ordens.roteiro_custom=true p/ a materializacao
// automatica nao sobrescrever. NAO altera a ficha do produto nem outras OS.
var OSR={ordemId:null,pedido:null,item:null,produto:'',o:{},prod:{},conv:[],ops:[],started:false,roteiro:[]};
function osrGmap(){ var m={}; (MAQUINAS_GRUPOS_DB||[]).forEach(function(g){m[g.nome]=g;}); return m; }
function osrGrupoCfg(nome){ return osrGmap()[nome]||{}; }
// ===================== VER FICHA (popup só-leitura a partir do painel) =====================
function fecharVerFicha(){ var o=document.getElementById('modal-verficha'); if(o)o.style.display='none'; }
function vfEsc(x){ return (x==null||x==='')?'—':apEsc(x); }
async function verFichaItem(pa,pedido,item){
  pa=(pa||'').trim();
  var o=document.getElementById('modal-verficha');
  if(!o){ o=document.createElement('div'); o.id='modal-verficha'; o.className='modal-overlay'; o.style.display='none';
    o.onclick=function(ev){ if(ev.target===o)fecharVerFicha(); }; document.body.appendChild(o); }
  o.innerHTML='<div class="modal-box" style="max-width:560px"><div class="pcp-loading"><span class="pcp-spin"></span><span>Carregando…</span></div></div>';
  o.style.display='flex';
  try{
    var prod=(await supabaseClient.from('produtos').select('*').eq('codigo_pa',pa).maybeSingle()).data;
    var pode=!!window._podeEditar;
    var head='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px">'+
      '<div><h3 style="margin:0;font-size:16px">Ficha técnica</h3>'+
      '<div style="font-size:12px;color:var(--text3)">'+vfEsc(pa)+(pedido?(' · OS '+apEsc(pedido+'-'+item)):'')+'</div></div>'+
      '<button class="carr-x" onclick="fecharVerFicha()">✕</button></div>';
    if(!prod){
      o.querySelector('.modal-box').innerHTML=head+'<div class="ap-hint">Este produto ainda não tem ficha técnica cadastrada.</div>'+
        (pode?'<div style="margin-top:14px"><button class="btn-primary" onclick="fecharVerFicha();abrirFicha('+jsAttr(pa)+')">Cadastrar ficha</button></div>':'');
      return;
    }
    var etapas=(await supabaseClient.from('produto_etapas').select('*').eq('produto_codigo',pa).order('ordem')).data||[];
    var convs=(await supabaseClient.from('produto_conversoes').select('*').eq('produto_codigo',pa)).data||[];
    // matéria-prima vinculada (se o 20_ aplicado e houver vínculo)
    var mp=null;
    if(prod.materia_prima_id!=null){ mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(prod.materia_prima_id);})[0]||null; }
    var passo=(Number(prod.alt_etiqueta)||0)+(Number(prod.gap_etiqueta)||0);
    function row(k,v){ return '<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid var(--border)"><span style="color:var(--text3)">'+k+'</span><b style="text-align:right">'+v+'</b></div>'; }
    var mpNome=mp?(apEsc(mp.nome)+(mp.fornecedor?(' · '+apEsc(mp.fornecedor)):'')):vfEsc(prod.substrato);
    var bloco='<div style="margin:6px 0 2px;font-weight:600">'+apEsc(prod.descricao||pa)+'</div>';
    bloco+=row('Matéria-prima', mpNome);
    bloco+=row('Largura substrato', (prod.larg_substrato!=null?apFmt(prod.larg_substrato)+' mm':'—'));
    if(pode&&mp){
      bloco+=row('Valor/m²', kBRL(mp.valor_m2));
      bloco+=row('ICMS', vfEsc(mp.icms_pct)+'%');
      bloco+=row('IPI', vfEsc(mp.ipi_pct)+'%');
    }
    bloco+=row('Etiqueta (L × A)', (prod.larg_etiqueta!=null?apFmt(prod.larg_etiqueta):'—')+' × '+(prod.alt_etiqueta!=null?apFmt(prod.alt_etiqueta):'—')+' mm');
    bloco+=row('Gap / passo', apFmt(Number(prod.gap_etiqueta)||0)+' / '+apFmt(passo)+' mm');
    bloco+=row('Cores', vfEsc(prod.cores));
    // roteiro
    var rot=etapas.length?('<div style="margin-top:12px;font-weight:600">Roteiro</div>'+etapas.map(function(e,i){
      var ac=[]; if(e.acab_verniz)ac.push('verniz'); if(e.acab_laminacao)ac.push('laminação');
      var extra=' · carr '+(e.carreiras||1)+((e.repeticoes&&e.repeticoes>1)?(' · rep '+e.repeticoes):'')+(ac.length?(' · '+ac.join('+')):'');
      var gnome=(typeof dispNome==='function'&&dispNome(e.grupo))||e.grupo;
      return '<div style="padding:4px 0;border-bottom:1px solid var(--border)">'+(i+1)+'. <b>'+apEsc(gnome)+'</b><span style="color:var(--text3)">'+apEsc(extra)+'</span></div>';
    }).join('')):'<div class="ap-hint" style="margin-top:12px">Sem roteiro cadastrado.</div>';
    // conversões
    var cv=convs.length?('<div style="margin-top:12px;font-weight:600">Conversões</div>'+convs.map(function(c){return '<div style="padding:3px 0;color:var(--text3)">1 '+apEsc(c.um)+' = <b style="color:var(--text)">'+apFmt(c.fator)+'</b> etiquetas</div>';}).join('')):'';
    var footer=pode?('<div style="margin-top:16px;display:flex;gap:8px"><button class="btn-sec" onclick="fecharVerFicha();abrirFicha('+jsAttr(pa)+')">Editar ficha</button><button class="btn-sec" onclick="fecharVerFicha()">Fechar</button></div>'):'<div style="margin-top:16px"><button class="btn-sec" onclick="fecharVerFicha()">Fechar</button></div>';
    o.querySelector('.modal-box').innerHTML=head+bloco+rot+cv+footer;
  }catch(e){
    var box=o.querySelector('.modal-box'); if(box)box.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível carregar a ficha.\n'+apEsc(e.message||e)+'</div><div style="margin-top:12px"><button class="btn-sec" onclick="fecharVerFicha()">Fechar</button></div>';
  }
}
// ===================== CLIENTES / PREÇOS DO PRODUTO (vínculo p/ margem) =====================
var PPC={pa:'',prod:null,rows:[],conv:[]};
function fecharPrecos(){ var o=document.getElementById('modal-precos'); if(o)o.style.display='none'; }
function ppcUms(){ var set=[]; (PPC.conv||[]).forEach(function(c){ var u=(c.um||'').toUpperCase(); if(u&&set.indexOf(u)<0)set.push(u); }); ['UN','MI'].forEach(function(u){ if(set.indexOf(u)<0)set.push(u); }); return set; }
function ppcUmSelect(id,val){ var v=(val||'MI').toUpperCase(); return '<select id="'+id+'" style="padding:5px;border-radius:6px;border:1px solid var(--border);background:var(--card);color:var(--text)">'+ppcUms().map(function(u){return '<option value="'+apEsc(u)+'"'+(u===v?' selected':'')+'>'+apEsc(u)+'</option>';}).join('')+'</select>'; }
function cliFantasia(c){ return c?((c.nome_reduzido||c.nome||'')):''; }
function cliFantasiaPlain(cod){ var c=(CLIENTES_FISCAL||[]).filter(function(x){return String(x.cliente_codigo)===String(cod);})[0]; return c?(cliFantasia(c)+(c.uf?(' · '+c.uf):'')):''; }
function ppcCliNome(cod){ var c=(CLIENTES_FISCAL||[]).filter(function(x){return String(x.cliente_codigo)===String(cod);})[0]; return c?apEsc(cliFantasia(c)+(c.uf?(' · '+c.uf):'')):''; }
function ppcResolveCli(txt){
  var s=(''+(txt||'')).trim(); if(!s)return null;
  var cod=s.indexOf(' — ')>=0?s.split(' — ')[0].trim():s;
  var c=(CLIENTES_FISCAL||[]).filter(function(x){return String(x.cliente_codigo)===String(cod);})[0];
  if(c)return {cliente_codigo:String(c.cliente_codigo)};
  // permite codigo digitado manualmente (sem FK)
  return {cliente_codigo:cod};
}
async function abrirPrecosCliente(pa){
  if(!window._podeEditar){ alert('Sem permissão.'); return; }
  pa=(pa||'').trim(); PPC={pa:pa,prod:null,rows:[],conv:[]};
  var o=document.getElementById('modal-precos');
  if(!o){ o=document.createElement('div'); o.id='modal-precos'; o.className='modal-overlay'; o.style.display='none';
    o.onclick=function(ev){ if(ev.target===o)fecharPrecos(); }; document.body.appendChild(o); }
  o.innerHTML='<div class="modal-box" style="max-width:min(980px,96vw);width:100%"><div class="pcp-loading"><span class="pcp-spin"></span><span>Carregando…</span></div></div>';
  o.style.display='flex';
  try{
    PPC.prod=(await supabaseClient.from('produtos').select('codigo_pa,descricao').eq('codigo_pa',pa).maybeSingle()).data;
    PPC.conv=(await supabaseClient.from('produto_conversoes').select('*').eq('produto_codigo',pa)).data||[];
    if(!(CLIENTES_FISCAL&&CLIENTES_FISCAL.length)){ var rc=await supabaseClient.from('clientes_fiscal').select('*').order('nome'); if(!rc.error)CLIENTES_FISCAL=rc.data||[]; }
    var rp=await supabaseClient.from('produto_preco_cliente').select('*').eq('produto_codigo',pa).order('id');
    if(rp.error)throw rp.error;
    PPC.rows=rp.data||[];
    renderPrecosBody();
  }catch(e){
    var box=o.querySelector('.modal-box'); if(box)box.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível carregar.\nAplique o 32_margem.sql + 33_margem_impostos.sql e recarregue.\n'+apEsc(e.message||e)+'</div><div style="margin-top:12px"><button class="btn-sec" onclick="fecharPrecos()">Fechar</button></div>';
  }
}
function renderPrecosBody(){
  var o=document.getElementById('modal-precos'); if(!o)return;
  var pa=PPC.pa, p=PPC.prod;
  var head='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px">'+
    '<div><h3 style="margin:0;font-size:16px">Clientes e preços</h3>'+
    '<div style="font-size:12px;color:var(--text3)">'+apEsc(pa)+(p&&p.descricao?(' · '+apEsc(p.descricao)):'')+'</div></div>'+
    '<button class="carr-x" onclick="fecharPrecos()">✕</button></div>';
  var dl='';
  var th='<thead><tr style="color:var(--text3);font-size:11px;text-transform:uppercase"><th style="text-align:left;padding:4px 6px">Cliente</th><th style="padding:4px 6px">Preço (R$)</th><th style="padding:4px 6px">Por</th><th style="padding:4px 6px">Com nota</th><th style="padding:4px 6px">Comissão %</th><th style="padding:4px 6px"></th></tr></thead>';
  var rows=(PPC.rows||[]).map(function(r){
    var nome=ppcCliNome(r.cliente_codigo)||('<span style="color:var(--text3)">(cód. não encontrado)</span>');
    return '<tr>'+
      '<td style="padding:4px 6px"><b>'+apEsc(r.cliente_codigo)+'</b><div style="font-size:11px;color:var(--text3)">'+nome+'</div></td>'+
      '<td style="padding:4px 6px"><input id="ppc-preco-'+r.id+'" type="number" step="0.0001" value="'+apEsc(r.preco)+'" style="width:100px;padding:5px;border-radius:6px;border:1px solid var(--border);background:var(--card);color:var(--text)"></td>'+
      '<td style="padding:4px 6px">'+ppcUmSelect('ppc-um-'+r.id,r.preco_um)+'</td>'+
      '<td style="padding:4px 6px;text-align:center"><input id="ppc-nota-'+r.id+'" type="checkbox" '+(r.com_nota?'checked':'')+'></td>'+
      '<td style="padding:4px 6px"><input id="ppc-com-'+r.id+'" type="number" step="0.01" value="'+apEsc(r.comissao_pct||0)+'" style="width:72px;padding:5px;border-radius:6px;border:1px solid var(--border);background:var(--card);color:var(--text)"></td>'+
      '<td style="padding:4px 6px;white-space:nowrap"><button class="btn-sec" onclick="ppcSalvar('+r.id+')">Salvar</button> <button class="btn-sec" onclick="ppcRemover('+r.id+')">✕</button></td>'+
    '</tr>';
  }).join('');
  if(!(PPC.rows||[]).length) rows='<tr><td colspan="6" style="padding:10px;color:var(--text3)">Nenhum cliente vinculado a este produto.</td></tr>';
  var tabela='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">'+th+'<tbody>'+rows+'</tbody></table></div>';
  var addForm='<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">'+
    '<div style="font-weight:600;font-size:13px;margin-bottom:6px">Adicionar cliente</div>'+
    '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end">'+
      '<div style="min-width:260px"><div style="font-size:11px;color:var(--text3)">Cliente (nome ou código)</div>'+
        '<input id="ppc-add-cli" autocomplete="off" placeholder="digite para buscar…" oninput="ppcCliBusca()" style="width:260px;padding:6px;border-radius:6px;border:1px solid var(--border);background:var(--card);color:var(--text)">'+
        '<input type="hidden" id="ppc-add-cli-cod">'+
        '<div id="ppc-add-cli-res" style="display:none;margin-top:4px;max-height:220px;overflow:auto;border:1px solid var(--border);border-radius:8px;background:var(--card)"></div></div>'+
      '<div><div style="font-size:11px;color:var(--text3)">Preço (R$)</div><input id="ppc-add-preco" type="number" step="0.0001" style="width:100px;padding:6px;border-radius:6px;border:1px solid var(--border);background:var(--card);color:var(--text)"></div>'+
      '<div><div style="font-size:11px;color:var(--text3)">Por</div>'+ppcUmSelect('ppc-add-um','MI')+'</div>'+
      '<div style="text-align:center"><div style="font-size:11px;color:var(--text3)">Com nota</div><input id="ppc-add-nota" type="checkbox" checked style="margin-top:8px"></div>'+
      '<div><div style="font-size:11px;color:var(--text3)">Comissão %</div><input id="ppc-add-com" type="number" step="0.01" value="0" style="width:72px;padding:6px;border-radius:6px;border:1px solid var(--border);background:var(--card);color:var(--text)"></div>'+
      '<button class="btn-primary" onclick="ppcAdd()">Adicionar</button>'+
    '</div>'+(!(CLIENTES_FISCAL&&CLIENTES_FISCAL.length)?'<div class="ap-hint" style="margin-top:8px">Nenhum cliente importado ainda — use a aba <b>Clientes</b> para importar, ou digite o código manualmente.</div>':'')+
  '</div>';
  o.querySelector('.modal-box').innerHTML=head+dl+tabela+addForm;
}
async function ppcSalvar(id){
  if(!window._podeEditar)return;
  var pr=Number((document.getElementById('ppc-preco-'+id)||{}).value)||0;
  var nt=!!((document.getElementById('ppc-nota-'+id)||{}).checked);
  var cm=Number((document.getElementById('ppc-com-'+id)||{}).value)||0;
  var um=((document.getElementById('ppc-um-'+id)||{}).value)||'MI';
  try{ var r=await supabaseClient.from('produto_preco_cliente').update({preco:pr,preco_um:um,com_nota:nt,comissao_pct:cm,atualizado_em:new Date().toISOString()}).eq('id',id); if(r.error)throw r.error; abrirPrecosCliente(PPC.pa); }
  catch(e){ alert('Não foi possível salvar.\n'+(e.message||e)); }
}
async function ppcRemover(id){
  if(!window._podeEditar)return; if(!confirm('Remover este vínculo de cliente/preço?'))return;
  try{ var r=await supabaseClient.from('produto_preco_cliente').delete().eq('id',id); if(r.error)throw r.error; abrirPrecosCliente(PPC.pa); }
  catch(e){ alert('Não foi possível remover.\n'+(e.message||e)); }
}
async function ppcAdd(){
  if(!window._podeEditar)return;
  var cod=((document.getElementById('ppc-add-cli-cod')||{}).value||'').trim();
  var cli=cod?{cliente_codigo:cod}:ppcResolveCli((document.getElementById('ppc-add-cli')||{}).value);
  if(!cli||!cli.cliente_codigo){ alert('Informe o cliente (nome ou código).'); return; }
  var pr=Number((document.getElementById('ppc-add-preco')||{}).value)||0;
  var nt=!!((document.getElementById('ppc-add-nota')||{}).checked);
  var cm=Number((document.getElementById('ppc-add-com')||{}).value)||0;
  var um=((document.getElementById('ppc-add-um')||{}).value)||'MI';
  try{
    var r=await supabaseClient.from('produto_preco_cliente').upsert({produto_codigo:PPC.pa,cliente_codigo:cli.cliente_codigo,preco:pr,preco_um:um,com_nota:nt,comissao_pct:cm,atualizado_em:new Date().toISOString()},{onConflict:'produto_codigo,cliente_codigo'});
    if(r.error)throw r.error; abrirPrecosCliente(PPC.pa);
  }catch(e){ alert('Não foi possível adicionar.\n'+(e.message||e)); }
}
function ppcCliBusca(){
  var inp=document.getElementById('ppc-add-cli'), res=document.getElementById('ppc-add-cli-res'), h=document.getElementById('ppc-add-cli-cod'); if(!inp||!res)return;
  if(h)h.value='';
  var q=(inp.value||'').toLowerCase().trim();
  var lista=(CLIENTES_FISCAL||[]);
  if(q)lista=lista.filter(function(c){ return [c.cliente_codigo,c.nome,c.nome_reduzido].some(function(v){return (''+(v||'')).toLowerCase().indexOf(q)>=0;}); });
  lista=lista.slice(0,40);
  if(!q||!lista.length){ res.style.display='none'; res.innerHTML=''; return; }
  res.innerHTML=lista.map(function(c){ var lab=c.cliente_codigo+' · '+cliFantasia(c)+(c.uf?(' ('+c.uf+')'):''); return '<div style="padding:6px 9px;cursor:pointer;border-bottom:1px solid var(--border);font-size:13px" onmousedown="ppcCliPick('+jsAttr(String(c.cliente_codigo))+','+jsAttr(lab)+')">'+apEsc(lab)+'</div>'; }).join('');
  res.style.display='block';
}
function ppcCliPick(cod,lab){ var inp=document.getElementById('ppc-add-cli'), h=document.getElementById('ppc-add-cli-cod'), res=document.getElementById('ppc-add-cli-res'); if(inp)inp.value=lab; if(h)h.value=cod; if(res){res.style.display='none';res.innerHTML='';} }
async function abrirConfigOS(pedido,item){
  try{
    var od=(await supabaseClient.from('ordens').select('*').eq('pedido',pedido).eq('item',item).maybeSingle()).data;
    if(!od){ alert('Esta OS ainda não existe na camada de apontamento.'); return; }
    var ops=(await supabaseClient.from('ordem_operacoes').select('*').eq('ordem_id',od.id).order('etapa_idx')).data||[];
    var pa=od.produto_codigo||'';
    var prod=pa?((await supabaseClient.from('produtos').select('*').eq('codigo_pa',pa).maybeSingle()).data||{}):{};
    var conv=pa?((await supabaseClient.from('produto_conversoes').select('*').eq('produto_codigo',pa)).data||[]):[];
    var fichaEt=pa?((await supabaseClient.from('produto_etapas').select('*').eq('produto_codigo',pa).order('ordem')).data||[]):[];
    var started=ops.some(function(o){return o.status!=='aguardando';});
    var fichaByGrupo={}; fichaEt.forEach(function(e){ if(!fichaByGrupo[e.grupo])fichaByGrupo[e.grupo]=e; });
    var roteiro=ops.map(function(o){
      var fe=fichaByGrupo[o.grupo]||{};
      return {grupo:o.grupo,carreiras:o.carreiras||1,repeticoes:fe.repeticoes||1,acab_verniz:!!o.acab_verniz,acab_laminacao:!!o.acab_laminacao,status:o.status,opId:o.id};
    });
    // snapshot de MP da OS (fallback p/ a MP do produto se a OS ainda nao tem snapshot)
    var mpId=(od.mp_id!=null)?od.mp_id:((prod.materia_prima_id!=null)?prod.materia_prima_id:null);
    var mpLarg=(od.mp_largura_mm!=null)?od.mp_largura_mm:((prod.larg_substrato!=null)?prod.larg_substrato:null);
    OSR={ordemId:od.id,pedido:pedido,item:item,produto:pa,o:od,prod:prod,conv:conv,ops:ops,started:started,roteiro:roteiro,mpId:mpId,mpLarg:mpLarg};
    renderConfigOS();
  }catch(e){ alert('Não foi possível abrir as configurações da OS.\n'+(e.message||e)); }
}
function osrComputarRows(roteiro){
  var o={id:OSR.ordemId,qtd:OSR.o.qtd,um:OSR.o.um}, gmap=osrGmap();
  var ests=roteiro.map(function(e){ var g=gmap[e.grupo]||{}; return {e:e,g:g,est:estimarEtapa(OSR.prod,o,g,e,OSR.conv)}; });
  return ests.map(function(it,i){
    var pct=0,setupNext=0;
    for(var k=i;k<ests.length;k++){ pct+=(Number(ests[k].g.desp_prod_pct)||0)/100; }
    for(var k2=i+1;k2<ests.length;k2++){ if(ests[k2].est.unit===it.est.unit)setupNext+=(Number(ests[k2].est.desp)||0); }
    var denom=Math.max(0.05,1-pct), qtdRodar=(Number(it.est.qtd)||0)/denom+setupNext, vel=Number(it.est.vel)||0;
    return {etapa_idx:i+1,grupo:it.e.grupo,carreiras:it.e.carreiras||1,repeticoes:it.e.repeticoes||1,acab_verniz:!!it.e.acab_verniz,acab_laminacao:!!it.e.acab_laminacao,
      unidade_est:it.est.unit,qtd_est:it.est.qtd,qtd_rodar_est:qtdRodar,setup_est_min:it.est.setup,
      prod_est_min:(vel>0?(qtdRodar/vel*60):0),desp_setup_est:it.est.desp,desp_prod_est:it.est.despProd,vel_est:vel};
  });
}
function renderConfigOS(){
  var o=document.getElementById('osr-modal');
  if(!o){ o=document.createElement('div'); o.id='osr-modal'; o.className='carr-ov'; document.body.appendChild(o); }
  var started=OSR.started;
  function grpOpts(sel){ return (GRUPOS||[]).map(function(g){ return '<option value="'+apEsc(g.nome)+'"'+(g.nome===sel?' selected':'')+'>'+apEsc(g.display||g.nome)+'</option>'; }).join(''); }
  var rows=OSR.roteiro.map(function(e,i){
    var g=osrGrupoCfg(e.grupo), modo=g.modo||'fixo', canEdit=!started||e.status==='aguardando';
    var grpCtrl=(!started)?('<select class="ap-input" style="min-width:150px" onchange="osrSetGrupo('+i+',this.value)">'+grpOpts(e.grupo)+'</select>'):('<b>'+apEsc(dispNome(e.grupo))+'</b>');
    var carrCtrl='<span class="ap-hint">Carreiras</span><input class="ap-input" type="number" min="1" style="width:66px" value="'+(e.carreiras||1)+'"'+(canEdit?'':' disabled')+' onchange="osrSetCarr('+i+',this.value)">';
    var repCtrl=(modo==='unidade')?('<span class="ap-hint">Repetições</span><input class="ap-input" type="number" min="1" style="width:66px" value="'+(e.repeticoes||1)+'"'+(canEdit?'':' disabled')+' onchange="osrSetRep('+i+',this.value)"><span class="ap-hint">= '+(Math.max(1,e.carreiras||1)*Math.max(1,e.repeticoes||1))+' img</span>'):'';
    var acab='';
    if(g.aplica_verniz||g.aplica_laminacao){
      acab='<div class="f-row" style="margin-top:4px"><span class="ap-hint">Acab.:</span>'+
        (g.aplica_verniz?'<label class="f-chk"><input type="checkbox" '+(e.acab_verniz?'checked':'')+(canEdit?'':' disabled')+' onchange="osrSetAcab('+i+',\'v\',this.checked)"> Verniz</label>':'')+
        (g.aplica_laminacao?'<label class="f-chk"><input type="checkbox" '+(e.acab_laminacao?'checked':'')+(canEdit?'':' disabled')+' onchange="osrSetAcab('+i+',\'l\',this.checked)"> Laminação</label>':'')+'</div>';
    }
    var chip=started?('<span class="ap-chip">'+apEsc(e.status==='aguardando'?'aguardando':(AP_STATUS_LABEL[e.status]||e.status))+'</span>'):'';
    var tools=(!started)?('<button class="ap-btn-sec" onclick="osrMove('+i+',-1)">↑</button><button class="ap-btn-sec" onclick="osrMove('+i+',1)">↓</button><button class="ap-btn-sec" onclick="osrRemove('+i+')">remover</button>'):'';
    return '<div class="f-et"><div class="f-row"><b>'+(i+1)+'.</b> '+grpCtrl+chip+carrCtrl+repCtrl+tools+'</div>'+acab+'</div>';
  }).join('')||'<div class="ap-hint">Sem etapas.</div>';
  var addCtrl=(!started)?('<div class="f-row" style="margin-top:8px"><select id="osr-add" class="ap-input">'+grpOpts('')+'</select><button class="ap-btn-sec" onclick="osrAdd()">+ Adicionar etapa</button></div>'):'';
  var banner=started
    ?'<div class="carr-note" style="color:#b5770a">OS já iniciada — o roteiro está travado; dá para ajustar só as carreiras/repetições das etapas ainda não iniciadas.</div>'
    :'<div class="carr-note">Edite o roteiro só desta OS (ex.: rodar numa máquina fora da ficha). A ficha do produto não muda.</div>';
  // Matéria-prima desta OS (snapshot congelado). Trocar aqui vale SÓ p/ esta OS.
  var mpBlock='';
  if(window._mpReady){
    var mpSel=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(OSR.mpId);})[0];
    var fornTxt=mpSel?(mpSel.fornecedor?('<span class="ap-hint">Fornecedor:</span> <b>'+apEsc(mpSel.fornecedor)+'</b>'):'<span class="ap-hint">sem fornecedor cadastrado</span>'):'<span class="ap-hint">sem matéria-prima selecionada</span>';
    mpBlock='<div class="f-et"><div class="f-row"><b>Matéria-prima desta OS</b></div>'+
      '<div class="f-row" style="margin-top:4px"><select class="ap-input" style="min-width:210px" onchange="osrSetMP(this.value)">'+fichaMPOptions(OSR.mpId)+'</select>'+
      '<span class="ap-hint">Largura (mm)</span><input class="ap-input" type="number" step="0.01" style="width:94px" value="'+(OSR.mpLarg!=null?apEsc(OSR.mpLarg):'')+'" onchange="osrSetLarg(this.value)"></div>'+
      '<div class="f-row" style="margin-top:4px">'+fornTxt+'</div>'+
      '<div class="carr-note" style="margin-top:4px">Congela o custo (valor/ICMS/IPI) nesta OS. Mudar o cadastro depois não altera esta OS.</div></div>';
  }
  o.innerHTML='<div class="carr-box carr-box-wide">'+
    '<div class="carr-h"><b>Configurações desta OS</b><button class="carr-x" onclick="fecharConfigOS()">✕</button></div>'+
    '<div class="carr-sub">'+apEsc((OSR.produto||'')+' · pedido '+OSR.pedido+'-'+OSR.item)+'</div>'+
    banner+mpBlock+'<div class="osr-lista">'+rows+'</div>'+addCtrl+
    '<div class="carr-actions"><button class="btn-sec" onclick="fecharConfigOS()">Cancelar</button><button class="btn-primary" onclick="salvarConfigOS()">Salvar roteiro desta OS</button></div>'+
  '</div>';
  o.style.display='flex';
}
function fecharConfigOS(){ var o=document.getElementById('osr-modal'); if(o)o.style.display='none'; }
function osrSetGrupo(i,v){ OSR.roteiro[i].grupo=v; renderConfigOS(); }
function osrSetMP(v){ OSR.mpId=v?Number(v):null; var mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(OSR.mpId);})[0]; if(mp&&mp.largura_mm!=null)OSR.mpLarg=mp.largura_mm; renderConfigOS(); }
function osrSetLarg(v){ var n=parseFloat(v); OSR.mpLarg=isNaN(n)?null:n; }
function osrSetCarr(i,v){ OSR.roteiro[i].carreiras=Math.max(1,parseInt(v,10)||1); }
function osrSetRep(i,v){ OSR.roteiro[i].repeticoes=Math.max(1,parseInt(v,10)||1); }
function osrSetAcab(i,f,c){ if(f==='v')OSR.roteiro[i].acab_verniz=c; else OSR.roteiro[i].acab_laminacao=c; }
function osrMove(i,d){ var j=i+d; if(j<0||j>=OSR.roteiro.length)return; var t=OSR.roteiro[i]; OSR.roteiro[i]=OSR.roteiro[j]; OSR.roteiro[j]=t; renderConfigOS(); }
function osrRemove(i){ OSR.roteiro.splice(i,1); renderConfigOS(); }
function osrAdd(){ var g=(document.getElementById('osr-add')||{}).value; if(!g)return; OSR.roteiro.push({grupo:g,carreiras:1,repeticoes:1,acab_verniz:false,acab_laminacao:false,status:'aguardando'}); renderConfigOS(); }
async function salvarConfigOS(){
  try{
    if(!OSR.ordemId)return;
    if(!OSR.roteiro.length){ alert('O roteiro desta OS não pode ficar vazio.'); return; }
    var rows=osrComputarRows(OSR.roteiro);
    // Baseline do optimistic locking (versao lida ao ABRIR o popup).
    var expected=(OSR.ops||[]).map(function(o){ return {id:o.id, lock_version:o.lock_version}; });
    // Caminho ATOMICO (41_): a RPC faz check-e-grava numa transacao com row locks,
    // fechando a janela de concorrencia. Fallback para o caminho cliente se a RPC
    // ainda nao existir (app publicavel antes/depois do 41_).
    function _rpcAusente(m){ return /PGRST202|Could not find the function|does not exist|schema cache/i.test(''+(m||'')); }
    var usouRpc=false;
    try{
      var rr=await supabaseClient.rpc('salvar_config_os',{p_ordem_id:OSR.ordemId,p_expected:expected,p_started:!!OSR.started,p_rows:rows});
      if(rr&&rr.error){
        var msg=(rr.error.message||'')+' '+(rr.error.code||'');
        if(/CONFLITO_VERSAO/.test(msg)){ fecharConfigOS(); alertaConflitoOS(); return; }
        if(_rpcAusente(msg)){ usouRpc=false; } else { throw rr.error; }
      } else { usouRpc=true; }
    }catch(eRpc){
      if(!_rpcAusente(eRpc&&eRpc.message)) throw eRpc;  // erro real: propaga ao catch externo
      usouRpc=false;                                    // RPC ausente: cai no fallback
    }
    if(!usouRpc){
      // FALLBACK (sem a RPC 41_): pre-checagem de versao (nao-atomica) + CAS por operacao.
      var _at=(await supabaseClient.from('ordem_operacoes').select('id,lock_version,status').eq('ordem_id',OSR.ordemId)).data||[];
      var _by={}; _at.forEach(function(o){_by[o.id]=o;});
      var _conf=(_at.length!==(OSR.ops||[]).length) || (OSR.ops||[]).some(function(b){ return opLockConflito(b,_by[b.id]); });
      if(_conf){ fecharConfigOS(); alertaConflitoOS(); return; }
      if(!OSR.started){
        var rins=rows.map(function(row){ row.ordem_id=OSR.ordemId; return row; });
        var del=await supabaseClient.from('ordem_operacoes').delete().eq('ordem_id',OSR.ordemId); if(del.error)throw del.error;
        var ins=await supabaseClient.from('ordem_operacoes').insert(rins); if(ins.error)throw ins.error;
      }else{
        var opsSorted=OSR.ops.slice().sort(function(a,b){return (a.etapa_idx||0)-(b.etapa_idx||0);});
        for(var i=0;i<opsSorted.length;i++){
          var op=opsSorted[i]; if(op.status!=='aguardando')continue; var row=rows[i]; if(!row)continue;
          var q=supabaseClient.from('ordem_operacoes').update({carreiras:row.carreiras,qtd_est:row.qtd_est,qtd_rodar_est:row.qtd_rodar_est,prod_est_min:row.prod_est_min,desp_prod_est:row.desp_prod_est,desp_setup_est:row.desp_setup_est,setup_est_min:row.setup_est_min,vel_est:row.vel_est,unidade_est:row.unidade_est}).eq('id',op.id);
          if(op.lock_version!=null) q=q.eq('lock_version',op.lock_version);
          var u=await q.select('id'); if(u.error)throw u.error;
          if(op.lock_version!=null && (!u.data||!u.data.length)){ fecharConfigOS(); alertaConflitoOS(); return; }
        }
      }
      var ur=await supabaseClient.from('ordens').update({roteiro_custom:true}).eq('id',OSR.ordemId);
      if(ur.error)throw ur.error;
    }
    // snapshot de MP desta OS (congela custo) via RPC transacional set_ordem_mp:
    // grava tecnicos em ordens + financeiro na sidecar ordens_mp_custo, atomico
    // (gate sou_gestor() no banco). try/catch degrada se a RPC ainda nao existir
    // (este frontend NAO deve ser publicado antes do 38c_rpc_set_ordem_mp.sql).
    if(window._mpReady){
      var _mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(OSR.mpId);})[0];
      var _larg=(OSR.mpLarg!=null?OSR.mpLarg:(_mp?_mp.largura_mm:null));
      var rr=await supabaseClient.rpc('set_ordem_mp',{
        p_ordem_id:OSR.ordemId,
        p_mp_id:_mp?_mp.id:null,
        p_mp_nome:_mp?_mp.nome:null,
        p_mp_largura:_larg,
        p_mp_valor_m2:_mp?_mp.valor_m2:null,
        p_mp_icms_pct:_mp?_mp.icms_pct:null,
        p_mp_ipi_pct:_mp?_mp.ipi_pct:null,
        p_mp_fornecedor:_mp?(_mp.fornecedor||null):null
      });
      // rpc() NAO lanca: erro vem em rr.error. QUALQUER falha (inclusive RPC ausente)
      // e tratada como ERRO EXPLICITO — sem degradacao silenciosa (item 3). Aqui o
      // roteiro/ops JA foram salvos, entao e GRAVACAO PARCIAL: informa, NAO reverte
      // o que ja persistiu e deixa o usuario reabrir e salvar de novo (snapshot idempotente).
      if(rr&&rr.error){
        fecharConfigOS();
        recarregarDoBanco(true,true);
        alert('Gravação PARCIAL: o roteiro desta OS foi salvo, mas o CUSTO da matéria-prima NÃO foi gravado.\n\nReabra a configuração da OS e salve novamente para registrar o custo.\n\nDetalhe: '+(rr.error.message||rr.error));
        return;
      }
    }
    fecharConfigOS();
    recarregarDoBanco(true,true);
  }catch(e){ alert('Não foi possível salvar o roteiro desta OS.\n'+(e.message||e)); }
}
function pFmtData(v){ if(!v)return '—'; var s=''+v; var m=s.match(/^(\d{4})-(\d{2})-(\d{2})/); if(m)return m[3]+'/'+m[2]+'/'+m[1]; var d=new Date(s); return isNaN(d.getTime())?'—':(('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear()); }
var PEND_ROWS={};
async function pendSetData(id,campo,val){
  try{ var upd={}; upd[campo]=val||null; var r=await supabaseClient.from('ordem_pendencias').update(upd).eq('id',id); if(r.error)throw r.error; if(PEND_ROWS[id])PEND_ROWS[id][campo]=val||null; }
  catch(e){ alert('Não foi possível salvar a data.\n'+(e.message||e)); renderPendencias(); }
}
function pFmtDataHora(v){ if(!v)return '—'; var d=new Date(v); if(isNaN(d.getTime()))return pFmtData(v); return pFmtData(v)+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); }
async function pendSetResp(id,val){
  try{ var r=await supabaseClient.from('ordem_pendencias').update({responsavel_id:val||null}).eq('id',id); if(r.error)throw r.error; if(PEND_ROWS[id])PEND_ROWS[id].responsavel_id=val||null; }
  catch(e){ alert('Não foi possível salvar o responsável.\n'+(e.message||e)); renderPendencias(); }
}
async function pendEditObs(id){
  await carregarPendUsers();
  var p=PEND_ROWS[id]||{}, hist=[];
  try{ hist=(await supabaseClient.from('pendencia_observacoes').select('*').eq('pendencia_id',id).order('criado_em',{ascending:false})).data||[]; }catch(e){}
  var o=document.getElementById('pendobs-modal');
  if(!o){ o=document.createElement('div'); o.id='pendobs-modal'; o.className='carr-ov'; document.body.appendChild(o); }
  var base=p.obs?('<div class="pend-obs-h"><span class="pend-obs-meta">Observação inicial</span>'+apEsc(p.obs)+'</div>'):'';
  var lista=hist.map(function(h){ return '<div class="pend-obs-h"><span class="pend-obs-meta">'+apEsc(pFmtDataHora(h.criado_em))+' · '+apEsc(PEND_USER_NOME[h.autor_id]||'—')+'</span>'+apEsc(h.texto)+'</div>'; }).join('');
  var corpo=(base+lista)||'<div class="carr-note" style="margin:6px 0">Sem observações ainda.</div>';
  o.innerHTML='<div class="carr-box"><div class="carr-h"><b>Observações da pendência</b><button class="carr-x" onclick="pendObsFechar()">✕</button></div>'+
    '<div class="pend-obs-lista">'+corpo+'</div>'+
    '<textarea id="pendobs-ta" class="pend-ta" placeholder="Nova observação…"></textarea>'+
    '<div class="carr-actions"><button class="btn-sec" onclick="pendObsFechar()">Fechar</button><button class="btn-primary" onclick="pendObsSalvar(\''+id+'\')">Adicionar observação</button></div></div>';
  o.style.display='flex';
}
function pendObsFechar(){ var o=document.getElementById('pendobs-modal'); if(o)o.style.display='none'; }
async function pendObsSalvar(id){
  try{ var v=((document.getElementById('pendobs-ta')||{}).value||'').trim(); if(!v)return;
    var r=await supabaseClient.from('pendencia_observacoes').insert({pendencia_id:id,texto:v}); if(r.error)throw r.error;
    pendEditObs(id); }
  catch(e){ alert('Não foi possível salvar a observação.\n'+(e.message||e)); }
}
async function renderPendencias(){
  var el=document.getElementById('pendencias-conteudo'); if(!el)return;
  var selT=document.getElementById('pend-f-tipo');
  if(selT&&selT.options.length<=1){ PEND_TIPOS.forEach(function(t){ var o=document.createElement('option'); o.value=t; o.textContent=t; selT.appendChild(o); }); }
  var ftipo=(document.getElementById('pend-f-tipo')||{}).value||'';
  var fstatus=(document.getElementById('pend-f-status')||{}).value; if(fstatus===undefined)fstatus='aberta';
  var fresp=(document.getElementById('pend-f-resp')||{}).value||'';
  var q=(((document.getElementById('pend-f-busca')||{}).value)||'').toLowerCase().trim();
  el.innerHTML=loadingHtml();
  try{
    await carregarPendUsers();
    var selR=document.getElementById('pend-f-resp');
    if(selR&&selR.options.length<=1){ PEND_USERS.forEach(function(u){ var o=document.createElement('option'); o.value=u.id; o.textContent=u.nome; selR.appendChild(o); }); }
    var sel=supabaseClient.from('ordem_pendencias').select('*, ordens(pedido,item,produto_codigo,descricao_origem,entrega,cliente_nome)');
    if(fstatus)sel=sel.eq('status',fstatus);
    if(ftipo)sel=sel.eq('tipo',ftipo);
    if(fresp)sel=sel.eq('responsavel_id',fresp);
    var rows=(await sel.order('criado_em',{ascending:false})).data||[];
    rows=rows.filter(function(p){ var od=p.ordens||{}; if(!q)return true; return ((od.cliente_nome||'')+' '+(od.produto_codigo||'')+' '+(od.descricao_origem||'')+' '+(od.pedido||'')+'-'+(od.item||'')).toLowerCase().indexOf(q)>=0; });
    PEND_ROWS={}; rows.forEach(function(p){ PEND_ROWS[p.id]=p; });
    if(!rows.length){ el.innerHTML='<div class="ent-vazio">Nenhuma pendência com os filtros atuais.</div>'; return; }
    var body=rows.map(function(p){
      var od=p.ordens||{};
      var desc=(od.descricao_origem||'').split(' - ').slice(1).join(' - ')||(od.descricao_origem||'');
      var editavel=(p.status==='aberta'&&window._podeEditar);
      function dataCell(campo){
        if(editavel)return '<td class="qtd"><input type="date" class="pend-din" value="'+apEsc(p[campo]||'')+'" onchange="pendSetData(\''+p.id+'\',\''+campo+'\',this.value)"></td>';
        return '<td class="qtd">'+apEsc(pFmtData(p[campo]))+'</td>';
      }
      function respCell(){
        if(editavel){ var o='<option value="">—</option>'+PEND_USERS.map(function(u){return '<option value="'+apEsc(u.id)+'"'+(p.responsavel_id===u.id?' selected':'')+'>'+apEsc(u.nome)+'</option>';}).join(''); return '<td><select class="pend-din pend-sel-resp" onchange="pendSetResp(\''+p.id+'\',this.value)">'+o+'</select></td>'; }
        return '<td>'+apEsc(p.responsavel_id?(PEND_USER_NOME[p.responsavel_id]||'—'):'—')+'</td>';
      }
      var acoes=editavel
        ? '<button class="btn-sec" onclick="pendEditObs(\''+p.id+'\')">Obs</button> <button class="btn-primary" onclick="resolverPendencia(\''+p.id+'\')">Resolver</button>'
        : (p.status==='resolvida'?'<span style="color:var(--ok,#128a52)">resolvida</span>':'');
      return '<tr>'+
        '<td class="qtd"><b>'+apEsc((od.pedido||'')+'-'+(od.item||''))+'</b></td>'+
        '<td class="qtd">'+apEsc(od.produto_codigo||'')+'</td>'+
        '<td>'+apEsc(desc)+'</td>'+
        '<td>'+apEsc(od.cliente_nome||'')+'</td>'+
        '<td class="qtd">'+apEsc(pFmtData(od.entrega))+'</td>'+
        '<td><span class="badge pend-badge">'+apEsc(p.tipo)+'</span>'+(p.obs?('<div class="desc">'+apEsc(p.obs)+'</div>'):'')+'</td>'+
        '<td class="qtd">'+apEsc(pFmtData(p.criado_em))+'</td>'+
        dataCell('data_solicitacao')+
        dataCell('previsao_chegada')+
        respCell()+
        '<td class="pend-acoes">'+acoes+'</td>'+
      '</tr>';
    }).join('');
    el.innerHTML='<div class="table-wrap"><table class="ent-tbl"><thead><tr><th>Pedido-Item</th><th>PA</th><th>Descrição</th><th>Cliente</th><th>Entrega</th><th>Pendência</th><th>Aberta em</th><th>Solicitação</th><th>Previsão</th><th>Responsável</th><th></th></tr></thead><tbody>'+body+'</tbody></table></div>';
  }catch(e){ el.innerHTML='<div class="ent-vazio">Erro ao carregar as pendências. O schema 15_ atualizado foi aplicado?<br>'+apEsc(e.message||e)+'</div>'; }
}
// ===================== ABA LISTAS (editar opções do sistema — só gestor) =====================
var LISTAS_CFG=[
  {tabela:'motivos_parada', titulo:'Motivos de parada', sub:'Opções que o operador escolhe ao registrar uma parada no apontamento.', temAtivo:true},
  {tabela:'pendencia_tipos', titulo:'Tipos de pendência', sub:'Opções do botão de pendência e do filtro da aba Pendências.', temAtivo:true},
  {tabela:'categorias_obs', titulo:'Categorias de observação', sub:'Opções de categoria usadas nas observações.', temAtivo:false}
];
var LISTAS_DADOS={};
async function renderListas(){
  var el=document.getElementById('listas-conteudo'); if(!el)return;
  el.innerHTML=loadingHtml();
  try{
    var html='';
    for(var i=0;i<LISTAS_CFG.length;i++){
      var cfg=LISTAS_CFG[i], rows=[];
      try{ rows=(await supabaseClient.from(cfg.tabela).select('*').order('ordem')).data||[]; }catch(e){ rows=[]; }
      LISTAS_DADOS[cfg.tabela]=rows;
      var temAtivo=cfg.temAtivo;
      var items=rows.map(function(r,idx){
        var inativo=(temAtivo&&r.ativo===false);
        return '<div class="lst-item'+(inativo?' off':'')+'"><span class="lst-nome">'+apEsc(r.nome)+(inativo?' <span class="lst-tag">inativo</span>':'')+'</span>'+
          '<span class="lst-acts">'+(temAtivo?('<button class="btn-sec" onclick="listaToggle(\''+cfg.tabela+'\','+idx+')">'+(inativo?'Ativar':'Inativar')+'</button>'):'')+
          '<button class="btn-sec" onclick="listaRemover(\''+cfg.tabela+'\','+idx+')" title="Excluir">✕</button></span></div>';
      }).join('')||'<div class="ap-hint">Nenhum item cadastrado.</div>';
      html+='<div class="lst-card"><h3>'+apEsc(cfg.titulo)+'</h3><div class="lst-sub">'+apEsc(cfg.sub)+'</div>'+
        '<div class="lst-lista">'+items+'</div>'+
        '<div class="lst-add"><input id="lst-new-'+cfg.tabela+'" placeholder="Novo item…" onkeydown="if(event.key===\'Enter\'){event.preventDefault();listaAdicionar(\''+cfg.tabela+'\');}"><button class="btn-primary" onclick="listaAdicionar(\''+cfg.tabela+'\')">Adicionar</button></div></div>';
    }
    el.innerHTML=html;
  }catch(e){ el.innerHTML='<div class="ent-vazio">Erro ao carregar as listas.<br>'+apEsc(e.message||e)+'</div>'; }
}
async function listaAdicionar(tabela){
  var inp=document.getElementById('lst-new-'+tabela); var val=((inp||{}).value||'').trim(); if(!val)return;
  var rows=LISTAS_DADOS[tabela]||[];
  if(rows.some(function(r){return (r.nome||'').toLowerCase()===val.toLowerCase();})){ alert('Esse item já existe.'); return; }
  var cfg=LISTAS_CFG.filter(function(c){return c.tabela===tabela;})[0]||{};
  var payload=(cfg.temAtivo!==false)?{nome:val,ordem:rows.length+1,ativo:true}:{nome:val,ordem:rows.length+1};
  try{ var r=await supabaseClient.from(tabela).insert(payload); if(r.error)throw r.error; renderListas(); }
  catch(e){ alert('Não foi possível adicionar.\n'+(e.message||e)); }
}
async function listaToggle(tabela,idx){
  var r=(LISTAS_DADOS[tabela]||[])[idx]; if(!r)return;
  try{ var u=await supabaseClient.from(tabela).update({ativo:(r.ativo===false)}).eq('nome',r.nome); if(u.error)throw u.error; renderListas(); }
  catch(e){ alert('Não foi possível alterar.\n'+(e.message||e)); }
}
async function listaRemover(tabela,idx){
  var r=(LISTAS_DADOS[tabela]||[])[idx]; if(!r)return;
  if(!confirm('Excluir "'+r.nome+'"? (itens já lançados não são afetados)'))return;
  try{ var d=await supabaseClient.from(tabela).delete().eq('nome',r.nome); if(d.error)throw d.error; renderListas(); }
  catch(e){ alert('Não foi possível excluir.\n'+(e.message||e)); }
}
// ===================== ABA MATÉRIAS-PRIMAS (cadastro) =====================
function mpNum(x){ return (x===''||x==null||isNaN(Number(x)))?null:Number(x); }
function mpFmt(n){ return (n==null||n==='')?'—':(Math.round(Number(n)*10000)/10000).toString().replace('.',','); }
async function renderMaterias(){
  var el=document.getElementById('materias-conteudo'); if(!el)return;
  mpCancelar();
  el.innerHTML=loadingHtml();
  try{
    var r=await supabaseClient.from('materias_primas').select('*').order('nome');
    if(r.error)throw r.error;
    MATERIAS_PRIMAS=r.data||[];
    if(MATERIAS_PRIMAS.length){ window._mpTipoReady=('tipo' in MATERIAS_PRIMAS[0]); }
    else { try{ var pr=await supabaseClient.from('materias_primas').select('tipo').limit(1); window._mpTipoReady=!pr.error; }catch(_){ window._mpTipoReady=false; } }
    var ready=!!window._mpTipoReady;
    var pode=!!window._podeEditar;
    if(!MATERIAS_PRIMAS.length){ el.innerHTML='<div class="ap-hint">Nenhuma matéria-prima cadastrada ainda.'+(pode?' Use “+ Nova matéria-prima”.':'')+'</div>'; return; }
    var body=MATERIAS_PRIMAS.map(function(mp){
      var inativo=(mp.ativo===false);
      var acts=pode?('<span class="mp-acts">'+
        '<button class="btn-sec" onclick="mpEditar('+mp.id+')">Editar</button>'+
        '<button class="btn-sec" onclick="mpToggle('+mp.id+')">'+(inativo?'Ativar':'Inativar')+'</button>'+
        '<button class="btn-sec" onclick="mpRemover('+mp.id+')" title="Excluir">✕</button></span>'):'';
      return '<tr'+(inativo?' class="off"':'')+'>'+
        '<td class="l">'+apEsc(mp.nome)+(inativo?'<span class="mp-tag">inativo</span>':'')+'</td>'+
        '<td class="l">'+vfEsc(mp.fornecedor)+'</td>'+
        (ready?('<td class="l">'+apEsc(mpTipoDesc(mp))+'</td>'):'')+
        '<td>'+mpFmt(mp.largura_mm)+'</td>'+
        '<td>'+(ready?mpValorCol(mp):mpFmt(mp.valor_m2))+'</td>'+
        '<td>'+mpFmt(mp.icms_pct)+'</td>'+
        '<td>'+mpFmt(mp.ipi_pct)+'</td>'+
        '<td class="l">'+acts+'</td></tr>';
    }).join('');
    el.innerHTML='<div class="mp-card" style="padding:0;overflow-x:auto"><table><thead><tr>'+
      '<th class="l">Matéria-prima</th><th class="l">Fornecedor</th>'+(ready?'<th class="l">Tipo</th>':'')+'<th>Largura (mm)</th><th>Valor (R$)</th><th>ICMS (%)</th><th>IPI (%)</th><th class="l"></th>'+
      '</tr></thead><tbody>'+body+'</tbody></table></div>';
  }catch(e){ el.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível carregar as matérias-primas.\n\nProvavelmente o 20_materias_primas.sql ainda não foi aplicado no banco.\n\nDetalhe: '+apEsc(e.message||e)+'</div>'; }
}
var MPTIPO_LABEL={substrato:'Substrato',laminacao:'Laminação',verniz:'Verniz',tinta:'Tinta',cliche:'Clichê',ribbon:'Ribbon',stamping:'Stamping'};
function mpValorCol(mp){
  var t=mp.tipo||'substrato';
  if(t==='ribbon')return mpFmt(mp.valor_rolo)+' <span style="color:var(--text3);font-size:11px">/rolo</span>';
  if(t==='verniz'||(t==='tinta'&&mp.sub_id==null))return mpFmt(mp.preco_kg)+' <span style="color:var(--text3);font-size:11px">/kg</span>';
  if(t==='cliche')return mpFmt(mp.valor_m2)+' <span style="color:var(--text3);font-size:11px">/cm²</span>';
  return mpFmt(mp.valor_m2)+' <span style="color:var(--text3);font-size:11px">/m²</span>';
}
function mpTipoDesc(mp){
  var t=MPTIPO_LABEL[mp.tipo]||mp.tipo||'Substrato';
  if(mp.tipo==='tinta'){
    if(mp.sub_id!=null){ var s=(MAQUINAS_SUB_DB||[]).filter(function(x){return String(x.id)===String(mp.sub_id);})[0]; t+=' · digital'+(s?(' '+s.nome):'')+(mp.tinta_branca?' (branca)':''); }
    else t+=' · flexo';
  }
  return t;
}
function mpSet(id,v){ var e=document.getElementById(id); if(e)e.value=(v!=null?v:''); }
function mpAplicarTipo(tipo){
  tipo=tipo||'substrato';
  var aplic=((document.getElementById('mp-tinta-aplic')||{}).value)||'flexo';
  var td=(tipo==='tinta'&&aplic==='digital'), tf=(tipo==='tinta'&&aplic==='flexo');
  var vl=document.getElementById('mpf-valor'); if(vl&&vl.childNodes[0])vl.childNodes[0].nodeValue=(tipo==='cliche'?'R$/cm² do clichê':'Valor por m² (R$)');
  var show={
    'mpf-aplic': tipo==='tinta',
    'mpf-larg':  (tipo==='substrato'||tipo==='ribbon'),
    'mpf-valor': (tipo==='substrato'||tipo==='laminacao'||tipo==='stamping'||tipo==='cliche'||td),
    'mpf-gram':  (tipo==='verniz'||tf),
    'mpf-precokg':(tipo==='verniz'||tf),
    'mpf-sub':   td,
    'mpf-branca':td,
    'mpf-compr': tipo==='ribbon',
    'mpf-rolo':  tipo==='ribbon',
    'mpf-setup': (tipo==='laminacao'||tipo==='verniz'||tipo==='stamping'),
    'mpf-gcliche':(tipo==='verniz'||tipo==='stamping'),
    'mpf-gzinco':tipo==='stamping'
  };
  Object.keys(show).forEach(function(id){ var e=document.getElementById(id); if(e)e.style.display=show[id]?'':'none'; });
}
function mpPreencher(mp){
  mp=mp||{};
  mpSet('mp-id',mp.id!=null?mp.id:'');
  mpSet('mp-nome',mp.nome||''); mpSet('mp-forn',mp.fornecedor||'');
  mpSet('mp-larg',mp.largura_mm); mpSet('mp-valor',mp.valor_m2);
  mpSet('mp-icms',mp.icms_pct); mpSet('mp-ipi',mp.ipi_pct);
  var subSel=document.getElementById('mp-sub');
  if(subSel){ var digSubs=(MAQUINAS_SUB_DB||[]).filter(function(s){return /digital/i.test(s.grupo||'');});
    subSel.innerHTML='<option value="">—</option>'+digSubs.map(function(s){return '<option value="'+s.id+'">'+apEsc((s.grupo||'')+' · '+(s.nome||''))+'</option>';}).join(''); }
  var ready=!!window._mpTipoReady, tl=document.getElementById('mp-tipo-label');
  if(tl)tl.style.display=ready?'':'none';
  if(ready){
    mpSet('mp-tipo',mp.tipo||'substrato');
    mpSet('mp-gram',mp.gramatura); mpSet('mp-precokg',mp.preco_kg);
    mpSet('mp-compr',mp.comprimento_m); mpSet('mp-rolo',mp.valor_rolo); mpSet('mp-setup',mp.setup_m);
    var gc=document.getElementById('mp-gcliche'); if(gc)gc.checked=!!mp.gera_cliche;
    var gz=document.getElementById('mp-gzinco'); if(gz)gz.checked=!!mp.gera_zinco;
    var ap=document.getElementById('mp-tinta-aplic'); if(ap)ap.value=(mp.sub_id!=null?'digital':'flexo');
    if(subSel)subSel.value=(mp.sub_id!=null?String(mp.sub_id):'');
    var br=document.getElementById('mp-branca'); if(br)br.checked=!!mp.tinta_branca;
    mpAplicarTipo(mp.tipo||'substrato');
  } else {
    mpAplicarTipo('substrato'); // sem o 31_: so os campos de substrato
  }
  document.getElementById('mp-form').style.display='block';
}
function mpNovo(){ if(!window._podeEditar){alert('Sem permissão para editar.');return;} mpPreencher({}); document.getElementById('mp-nome').focus(); }
function mpEditar(id){ var mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(id);})[0]; if(mp)mpPreencher(mp); }
function mpCancelar(){ var f=document.getElementById('mp-form'); if(f)f.style.display='none'; }
async function mpSalvar(){
  if(!window._podeEditar){alert('Sem permissão para editar.');return;}
  var nome=(document.getElementById('mp-nome').value||'').trim();
  if(!nome){ alert('Informe o nome da matéria-prima.'); return; }
  var id=document.getElementById('mp-id').value;
  var payload={nome:nome,fornecedor:(document.getElementById('mp-forn').value||'').trim()||null,largura_mm:mpNum(document.getElementById('mp-larg').value),
    valor_m2:mpNum(document.getElementById('mp-valor').value)||0,
    icms_pct:mpNum(document.getElementById('mp-icms').value)||0,
    ipi_pct:mpNum(document.getElementById('mp-ipi').value)||0,
    atualizado_em:new Date().toISOString()};
  if(window._mpTipoReady){
    payload.tipo=(document.getElementById('mp-tipo')||{}).value||'substrato';
    payload.gramatura=mpNum(document.getElementById('mp-gram').value)||0;
    payload.preco_kg=mpNum(document.getElementById('mp-precokg').value)||0;
    payload.comprimento_m=mpNum(document.getElementById('mp-compr').value)||0;
    payload.valor_rolo=mpNum(document.getElementById('mp-rolo').value)||0;
    payload.setup_m=mpNum(document.getElementById('mp-setup').value)||0;
    payload.gera_cliche=!!(document.getElementById('mp-gcliche')||{}).checked;
    payload.gera_zinco=!!(document.getElementById('mp-gzinco')||{}).checked;
    var _aplic=((document.getElementById('mp-tinta-aplic')||{}).value)||'flexo';
    if(payload.tipo==='tinta'&&_aplic==='digital'){
      payload.sub_id=Number((document.getElementById('mp-sub')||{}).value)||null;
      payload.tinta_branca=!!(document.getElementById('mp-branca')||{}).checked;
    } else { payload.sub_id=null; payload.tinta_branca=false; }
  }
  try{
    var r;
    if(id){ r=await supabaseClient.from('materias_primas').update(payload).eq('id',Number(id)); }
    else { r=await supabaseClient.from('materias_primas').insert(payload); }
    if(r.error)throw r.error;
    renderMaterias();
  }catch(e){ alert('Não foi possível salvar.\n'+(e.message||e)); }
}
async function mpToggle(id){
  var mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(id);})[0]; if(!mp)return;
  try{ var u=await supabaseClient.from('materias_primas').update({ativo:(mp.ativo===false),atualizado_em:new Date().toISOString()}).eq('id',Number(id)); if(u.error)throw u.error; renderMaterias(); }
  catch(e){ alert('Não foi possível alterar.\n'+(e.message||e)); }
}
async function mpRemover(id){
  var mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(id);})[0]; if(!mp)return;
  if(!confirm('Excluir "'+mp.nome+'"?\nOs produtos vinculados apenas ficam sem matéria-prima (não são apagados).'))return;
  try{ var d=await supabaseClient.from('materias_primas').delete().eq('id',Number(id)); if(d.error)throw d.error; renderMaterias(); }
  catch(e){ alert('Não foi possível excluir.\n'+(e.message||e)); }
}

function pendPanelHtml(){
  var piks=Object.keys(PEND); if(!piks.length)return '';
  var info={}; (ITENS||[]).forEach(function(r){ var k=r.pedido+'|'+r.item; if(!info[k])info[k]={cliente:r.clienteNome||'',produto:r.produto||''}; });
  var total=0, rows='';
  piks.forEach(function(k){
    var arr=PEND[k]||[]; if(!arr.length)return;
    var p=k.split('|'), nf=info[k]||{};
    arr.forEach(function(it){
      total++;
      rows+='<div class="pp-row"><div><b>'+apEsc(p[0]+'-'+p[1])+'</b> · '+apEsc(nf.cliente||'')+' <span style="color:var(--text3)">'+apEsc(nf.produto||'')+'</span><br><b style="color:#b5770a">'+apEsc(it.tipo)+'</b>'+(it.obs?(' — '+apEsc(it.obs)):'')+'</div>'+
        (window._podeEditar?('<button class="btn-sec" onclick="resolverPendencia(\''+it.id+'\')">Resolver</button>'):'')+'</div>';
    });
  });
  if(!total)return '';
  return '<div class="pend-panel"><h3>⚠ Pendências / impedimentos ('+total+')</h3>'+rows+'</div>';
}
function apAviso(msg){
  document.getElementById('ap-conteudo').innerHTML='<div class="ap-op"><div class="ap-hint" style="white-space:pre-wrap">'+apEsc(msg)+'</div></div>';
}

async function apCarregar(r){
  try{
    try{ var gm=await supabaseClient.from('maquinas_grupos').select('nome,modo');
      AP_MODOS={}; (gm.data||[]).forEach(function(g){AP_MODOS[g.nome]=g.modo;}); }catch(e){ AP_MODOS={}; }
    try{ var mt=await supabaseClient.from('motivos_parada').select('nome').eq('ativo',true).order('ordem');
      AP_MOTIVOS=(mt.data||[]).map(function(x){return x.nome;}); }catch(e){ AP_MOTIVOS=[]; }
    if(!AP_MOTIVOS.length)AP_MOTIVOS=['Almoço','Fim de expediente','Troca de clichê','Quebra de máquina','Falta de material','Manutenção'];
    var ro=await supabaseClient.from('ordens').select('*').eq('pedido',r.pedido).eq('item',r.item).maybeSingle();
    if(ro.error) throw ro.error;
    AP_ORDEM=ro.data;
    AP_PASSO=0; AP_EPR=0;
    try{ if(AP_ORDEM&&AP_ORDEM.produto_codigo){ var _cols=window._roloReady?'alt_etiqueta,gap_etiqueta,etiquetas_por_rolo':'alt_etiqueta,gap_etiqueta'; var pp=await supabaseClient.from('produtos').select(_cols).eq('codigo_pa',AP_ORDEM.produto_codigo).maybeSingle(); if(pp&&pp.data){ AP_PASSO=(Number(pp.data.alt_etiqueta)||0)+(Number(pp.data.gap_etiqueta)||0); AP_EPR=Number(pp.data.etiquetas_por_rolo)||0; } } }catch(e){ AP_PASSO=0; AP_EPR=0; }
    if(!AP_ORDEM){ apAviso('Esta OS ainda não existe na camada de apontamento.\n\nApós aplicar o schema 13_producao_apontamentos.sql e subir os pedidos em aberto, a OS e suas operações (geradas pela ficha técnica) aparecem aqui.'); return; }
    var rop=await supabaseClient.from('ordem_operacoes').select('*').eq('ordem_id',AP_ORDEM.id).order('etapa_idx');
    if(rop.error) throw rop.error;
    AP_OPS=rop.data||[];
    if(!AP_OPS.length){
      var paCod=AP_ORDEM.produto_codigo||(r.produto||'');
      document.getElementById('ap-conteudo').innerHTML='<div class="ap-op"><div class="ap-hint">OS sem operações. O produto <b>'+apEsc(paCod)+'</b> precisa de ficha técnica (roteiro de máquinas) para gerar as etapas e o cálculo.</div><div class="ap-actions"><button class="ap-btn" onclick="abrirFichaDaOS()">'+apIcon('plus')+' Cadastrar / editar ficha técnica</button></div></div>';
      return;
    }
    // carrega os eventos (apontamentos) para mostrar histórico, totais e cronômetro
    AP_EVENTOS={};
    var opIds=AP_OPS.map(function(o){return o.id;});
    if(opIds.length){
      var evr=await supabaseClient.from('apontamentos').select('*').in('operacao_id',opIds).order('ts');
      (evr.data||[]).forEach(function(e){(AP_EVENTOS[e.operacao_id]=AP_EVENTOS[e.operacao_id]||[]).push(e);});
    }
    // nomes dos operadores que aparecem no historico (degrada p/ '—' se a RLS nao liberar)
    AP_OPERADORES={};
    var _ev=[]; Object.keys(AP_EVENTOS).forEach(function(k){_ev=_ev.concat(AP_EVENTOS[k]);});
    var operIds=_ev.map(function(e){return e.operador_id;}).filter(Boolean);
    operIds=operIds.filter(function(v,i){return operIds.indexOf(v)===i;});
    if(operIds.length){ try{ var pr=await supabaseClient.from('profiles').select('id,nome').in('id',operIds);
      (pr.data||[]).forEach(function(p){AP_OPERADORES[p.id]=p.nome;}); }catch(e){} }
    // gestor pode indicar o operador no lancamento manual: carrega a lista uma vez
    if(PERFIL&&PERFIL.papel==='gestor'&&!AP_USERS.length){ try{ var us=await supabaseClient.from('profiles').select('id,nome').order('nome');
      AP_USERS=(us.data||[]).filter(function(u){return u.nome;}); }catch(e){} }
    apRender(r);
  }catch(e){
    apAviso('Não foi possível carregar o apontamento.\n\nProvavelmente o schema 13_producao_apontamentos.sql ainda não foi aplicado no banco.\n\nDetalhe técnico: '+(e.message||e));
  }
}

function apRender(r){
  var html='';
  // CADEIA de etapas acionaveis: a 1a nao-finalizada + as seguintes enquanto a anterior ja lancou metragem.
  var apStartIdx=-1; for(var si=0;si<AP_OPS.length;si++){ if(AP_OPS[si].status!=='finalizada'){apStartIdx=si;break;} }
  var apReady={};
  if(apStartIdx>=0){
    for(var rj=apStartIdx;rj<AP_OPS.length&&AP_OPS[rj].status!=='finalizada';rj++){
      apReady[rj]=true;
      if(apEventos(AP_OPS[rj].id).filter(function(e){return e.tipo==='lancamento';}).length===0)break;
    }
  }
  for(var i=0;i<AP_OPS.length;i++){
    var op=AP_OPS[i];
    var estado = op.status==='finalizada' ? 'done' : (apReady[i] ? 'current' : 'future');
    html+=apRenderOp(r,op,estado);
  }
  var ehGestorAp=PERFIL&&PERFIL.papel==='gestor';
  var temEvts=AP_OPS.some(function(o){return apEventos(o.id).length;});
  // Estorno vai para o cabeçalho do modal (danger), respeitando permissão (gestor) + existir evento.
  var slot=document.getElementById('ap-estorno-slot');
  if(slot) slot.innerHTML=(ehGestorAp&&temEvts)
    ? '<button class="apx-danger" onclick="estornarOS(\''+r.key+'\')">'+apIcon('trash')+' Estornar OS inteira (apaga todos os apontamentos)</button>'
    : '';
  document.getElementById('ap-conteudo').innerHTML=html;
  apEnsureTick();
}

// ---- Historico de apontamentos (uma linha por bloco, em ordem cronologica) ----
function apNomeOp(id){return (id&&AP_OPERADORES[id])||'—';}
function apDT(ts){var d=new Date(ts);function z(n){return(n<10?'0':'')+n;}return z(d.getDate())+'/'+z(d.getMonth()+1)+' '+z(d.getHours())+':'+z(d.getMinutes());}
function apHistorico(ev){
  // Hierarquia: Setup, depois Produção (total dos lançamentos) com cada lançamento
  // como SUBGRUPO (filho) da produção. O bloco de produção é criado no prod_inicio e
  // fica na posição cronológica certa; os lançamentos não viram linhas de topo.
  var rows=[],openS=null,openP=null,openPar=null,prevTs=null;
  ev.forEach(function(x){
    var ts=apTs(x);
    if(x.tipo==='setup_inicio'){openS={k:'setup',ini:ts,fim:null,qtd:null,trechos:0,lancs:[],op:x.operador_id,aberto:true};rows.push(openS);}
    else if(x.tipo==='setup_lancamento'){
      var sli=(openS&&prevTs!=null)?prevTs:ts;
      var slrow={k:'slanc',ini:sli,fim:ts,qtd:Number(x.qtd)||0,op:x.operador_id};
      if(openS){openS.lancs.push(slrow);openS.trechos++;}
      else{slrow.fim=null;rows.push(slrow);}
    }
    else if(x.tipo==='setup_fim'){if(openS){openS.fim=ts;openS.qtd=Number(x.qtd)||0;openS.fimOp=x.operador_id;openS.aberto=false;}else{rows.push({k:'setup',ini:ts,fim:ts,qtd:Number(x.qtd)||0,op:x.operador_id});}openS=null;}
    else if(x.tipo==='prod_inicio'){openP={k:'prod',ini:ts,fim:null,qtd:0,trechos:0,lancs:[],op:x.operador_id,aberto:true};rows.push(openP);}
    else if(x.tipo==='lancamento'){
      var li=(openP&&prevTs!=null)?prevTs:ts;
      var lrow={k:'lanc',ini:li,fim:ts,qtd:Number(x.qtd)||0,op:x.operador_id};
      if(openP){openP.lancs.push(lrow);openP.qtd+=lrow.qtd;openP.trechos++;}
      else{lrow.fim=null;rows.push(lrow);} // lançamento fora de produção (raro): fica avulso
    }
    else if(x.tipo==='prod_fim'){if(openP){openP.fim=ts;openP.fimOp=x.operador_id;openP.aberto=false;}openP=null;}
    else if(x.tipo==='parada_inicio'){openPar=x;}
    else if(x.tipo==='parada_fim'){rows.push({k:'parada',ini:openPar?apTs(openPar):ts,fim:ts,motivo:openPar?openPar.motivo:'',op:(openPar||x).operador_id});openPar=null;}
    else if(x.tipo==='validada'){rows.push({k:'validada',ini:ts,fim:null,op:x.operador_id});}
    else if(x.tipo==='reabertura'){rows.push({k:'reabertura',ini:ts,fim:null,op:x.operador_id});}
    else if(x.tipo==='observacao'){rows.push({k:'obs',ini:ts,fim:null,op:x.operador_id,motivo:x.motivo,id:x.id});}
    prevTs=ts;
  });
  // setup aberto já está em rows (push no setup_inicio), com aberto:true e trechos coletados
  // produção ainda aberta já está em rows (push no prod_inicio), com aberto:true e qtd acumulado
  if(openPar)rows.push({k:'parada',ini:apTs(openPar),fim:null,motivo:openPar.motivo,op:openPar.operador_id,aberto:true});
  rows.sort(function(a,b){return a.ini-b.ini;});
  return rows;
}
function apHistoricoHtml(ev,unit,opId,ehGestor){
  var rows=apHistorico(ev); if(!rows.length)return '';
  var _opH=AP_OPS.find(function(o){return o.id===opId;});  // p/ sufixo "(N rolos)" no modo rolo
  // ícone + classe de ponto (cor) por tipo de evento
  var ICN={setup:'setup',prod:'play',parada:'pause',validada:'check',reabertura:'unlock',lanc:'plus',slanc:'plus',obs:'message'};
  var DOT={setup:'d-setup',prod:'d-prod',parada:'d-parada',validada:'d-done',reabertura:'',lanc:'d-prod',slanc:'d-setup',obs:''};
  var LB={setup:'Setup',prod:'Produção',parada:'Parada',validada:'Validação',reabertura:'Reabertura',lanc:'Lançamento',slanc:'Trecho',obs:'Observação'};
  function rowHtml(r,child){
    var ponto=(r.k==='validada'||r.k==='reabertura'||r.k==='obs'||((r.k==='lanc'||r.k==='slanc')&&!r.fim));
    var live=((r.k==='prod'||r.k==='setup'||r.k==='parada')&&!r.fim);
    var per=ponto?apDT(r.ini):(r.fim?(apDT(r.ini)+' → '+apDT(r.fim)+' · '+apClock(r.fim-r.ini)):(apDT(r.ini)+' · <i>em andamento</i>'));
    var extra='';
    if(r.k==='setup')extra=(r.qtd!=null?(' · desp. '+apFmt(r.qtd)+' '+apEsc(unit||'m')):'')+(r.trechos>1?(' ('+r.trechos+' trechos)'):'');
    else if(r.k==='prod')extra=' · total '+apFmt(r.qtd)+' '+apEsc(unit||'')+apRolosSuf(r.qtd,_opH)+(r.trechos>1?(' ('+r.trechos+' trechos)'):'');
    else if(r.k==='lanc')extra=' · '+apFmt(r.qtd)+' '+apEsc(unit||'')+apRolosSuf(r.qtd,_opH);
    else if(r.k==='slanc')extra=' · '+apFmt(r.qtd)+' '+apEsc(unit||'');
    else if(r.k==='parada')extra=(r.motivo?(' · '+apEsc(r.motivo)):'');
    else if(r.k==='obs')extra=' · <i>'+apEsc(r.motivo||'')+'</i>';
    var nome=apEsc(apNomeOp(r.op))+(r.fimOp&&r.fimOp!==r.op?(' / '+apEsc(apNomeOp(r.fimOp))):'');
    var del=(r.k==='obs'&&ehGestor&&r.id)?' <a href="#" class="apx-del" title="Excluir observação" onclick="apExcluirObs(\''+r.id+'\',\''+(opId||'')+'\');return false">✕</a>':'';
    return '<div class="apx-tl-row'+(child?' apx-tl-child':'')+(live?' is-live':'')+'">'+
      '<span class="apx-tl-rail"><span class="apx-tl-dot '+(DOT[r.k]||'')+'"></span></span>'+
      '<span class="apx-tl-ic">'+apIcon(ICN[r.k]||'plus')+'</span>'+
      '<span class="apx-tl-body"><span class="apx-tl-main"><span class="apx-tl-lbl">'+LB[r.k]+'</span>'+
        '<span class="apx-tl-meta">'+per+extra+'</span>'+
        '<span class="apx-tl-op">'+nome+del+'</span></span></span></div>';
  }
  var li=rows.map(function(r){
    var out=rowHtml(r,false);
    if((r.k==='prod'||r.k==='setup')&&r.lancs&&r.lancs.length){ out+=r.lancs.map(function(l){return rowHtml(l,true);}).join(''); }
    return out;
  }).join('');
  return '<details class="apx-hist"'+(rows.length<=8?' open':'')+'>'+
    '<summary class="apx-hist-head">'+apIcon('history')+'Histórico de apontamentos ('+rows.length+')</summary>'+
    '<div class="apx-tl">'+li+'</div></details>';
}

// ---- Lancamento manual (retroativo) — via RPC apontamento_manual ----
function apManualFormHtml(op){
  var ehGestor=PERFIL&&PERFIL.papel==='gestor';
  var roloOn=apRoloOn(op)&&AP_EPR>0;  // modo rolo (troqueladora): PRODUÇÃO em rolos, SETUP em metros
  var operSel=ehGestor?('<label class="ap-ml-f" style="display:flex;flex-direction:column;font-size:11px;color:#666;gap:2px">Operador<select class="ap-sel" id="ap-mo-'+op.id+'">'+AP_USERS.map(function(u){return '<option value="'+apEsc(u.id)+'">'+apEsc(u.nome)+'</option>';}).join('')+'</select></label>'):'';
  function fld(lbl,inner){return '<label class="ap-ml-f" style="display:flex;flex-direction:column;font-size:11px;color:#666;gap:2px">'+lbl+inner+'</label>';}
  // VOREY/batida ainda nao iniciada: no manual tambem informa maquina + carreiras x
  // repeticoes, para recalcular a etapa (igual ao Iniciar setup) antes de gravar o bloco.
  var mManualPag=grupoEhUnidade(op.grupo)||(!!op.maquina&&subEhPagina(op.grupo,op.maquina));
  var pagManual=(op.status==='aguardando'&&setupPorImagens(op.grupo))
    ? fld('Máquina','<select class="ap-sel" id="ap-mmaq-'+op.id+'" onchange="apManualMaqSel(\''+op.id+'\','+jsAttr(op.grupo)+')"><option value="">— máquina —</option>'+apSubs(op.grupo).map(function(s){return '<option value="'+apEsc(s.nome)+'"'+(op.maquina===s.nome?' selected':'')+'>'+apEsc(s.nome)+'</option>';}).join('')+'</select>')
      +'<span id="ap-mpag-'+op.id+'" style="display:'+(mManualPag?'inline-flex':'none')+';gap:8px;align-items:flex-end">'+
        fld('Carreiras','<input class="ap-input" type="number" min="1" id="ap-mcarr-'+op.id+'" style="width:76px" value="'+apEsc(op.carreiras||1)+'">')
      +fld('Repetições','<input class="ap-input" type="number" min="1" id="ap-mrep-'+op.id+'" style="width:76px" value="'+apEsc(op.repeticoes||1)+'">')+'</span>'
    : '';
  return '<div id="ap-manual-'+op.id+'" class="apx-manual-form" style="display:none">'+
    '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end">'+
      fld('Bloco','<select class="ap-sel" id="ap-mb-'+op.id+'"'+(roloOn?' onchange="apManualBlocoSel(\''+op.id+'\')"':'')+'><option value="producao">Produção</option><option value="setup">Setup</option></select>')+
      pagManual+
      fld('Data','<input class="ap-input" type="date" id="ap-md-'+op.id+'" style="width:140px">')+
      fld('Início','<input class="ap-input" type="time" id="ap-mi-'+op.id+'" style="width:110px">')+
      fld('Fim','<input class="ap-input" type="time" id="ap-mf-'+op.id+'" style="width:110px">')+
      (roloOn
        ? ('<label class="ap-ml-f ap-mprod-'+op.id+'" style="display:flex;flex-direction:column;font-size:11px;color:#666;gap:2px">Rolos<input class="ap-input" type="number" min="0" id="ap-mrl-'+op.id+'" style="width:92px"></label>'+
           '<label class="ap-ml-f ap-mprod-'+op.id+'" style="display:flex;flex-direction:column;font-size:11px;color:#666;gap:2px">Etiq. parcial<input class="ap-input" type="number" min="0" id="ap-mrp-'+op.id+'" style="width:110px"></label>'+
           '<label class="ap-ml-f ap-msetup-'+op.id+'" style="display:none;flex-direction:column;font-size:11px;color:#666;gap:2px">Metros (setup)<input class="ap-input" type="number" min="0" id="ap-mm-'+op.id+'" style="width:110px"></label>')
        : fld(apUnidadeLabel(op).charAt(0).toUpperCase()+apUnidadeLabel(op).slice(1),'<input class="ap-input" type="number" min="0" id="ap-mm-'+op.id+'" style="width:110px">'))+
      operSel+
    '</div>'+
    '<div class="ap-actions" style="margin-top:8px"><button class="ap-btn" onclick="apManualRegistrar(\''+op.id+'\')">'+apIcon('check')+' Registrar</button>'+
      '<button class="ap-btn-sec" onclick="apManualToggle(\''+op.id+'\')">Cancelar</button></div>'+
    '<div class="ap-hint" style="margin-top:4px">Para quando esqueceu de iniciar/finalizar. Valor em '+apEsc(apUnidadeLabel(op))+' = desperdício (setup) ou produzido (produção).</div>'+
  '</div>';
}
function apManualToggle(opId){var el=document.getElementById('ap-manual-'+opId);if(!el)return;el.style.display=el.style.display==='none'?'block':'none';}
// Lançamento manual: mostra carreiras×repetições só se a máquina escolhida for por página (VOREY) / batida.
function apManualMaqSel(opId,grupo){
  var mmaq=(document.getElementById('ap-mmaq-'+opId)||{}).value||'';
  var pg=document.getElementById('ap-mpag-'+opId); if(!pg)return;
  pg.style.display=(grupoEhUnidade(grupo)||(mmaq&&subEhPagina(grupo,mmaq)))?'inline-flex':'none';
}
// Modo rolo no manual: Produção usa rolos+parcial; Setup usa metros. Alterna pelo Bloco.
function apManualBlocoSel(opId){
  var bl=(document.getElementById('ap-mb-'+opId)||{}).value;
  var prod=document.querySelectorAll('.ap-mprod-'+opId), setup=document.querySelectorAll('.ap-msetup-'+opId);
  for(var i=0;i<prod.length;i++) prod[i].style.display=(bl==='producao')?'flex':'none';
  for(var j=0;j<setup.length;j++) setup[j].style.display=(bl==='setup')?'flex':'none';
}
async function apManualRegistrar(opId){
  var bloco=(document.getElementById('ap-mb-'+opId)||{}).value;
  var data=(document.getElementById('ap-md-'+opId)||{}).value;
  var hi=(document.getElementById('ap-mi-'+opId)||{}).value;
  var hf=(document.getElementById('ap-mf-'+opId)||{}).value;
  // Modo rolo: no bloco PRODUÇÃO converte rolos+parcial -> metros (grava metros, como hoje).
  var _opRl=AP_OPS.find(function(o){return o.id===opId;});
  var m=((document.getElementById('ap-mb-'+opId)||{}).value==='producao' && _opRl && apRoloOn(_opRl) && AP_EPR>0)
    ? rolosParaMetros(apNum('ap-mrl-'+opId),apNum('ap-mrp-'+opId),AP_EPR,_opRl.carreiras,AP_PASSO)
    : apNum('ap-mm-'+opId);
  if(!data||!hi||!hf){alert('Informe data, início e fim.');return;}
  var ini=new Date(data+'T'+hi), fim=new Date(data+'T'+hf);
  if(isNaN(ini.getTime())||isNaN(fim.getTime())){alert('Data/horário inválidos.');return;}
  if(!(ini<fim)){alert('O fim deve ser depois do início.');return;}
  if(fim.getTime()>Date.now()+5*60000){alert('O fim não pode estar no futuro.');return;}
  if(m==null||m<0){alert('Informe o valor.');return;}
  var oper=null; var sel=document.getElementById('ap-mo-'+opId); if(sel)oper=sel.value||null;
  // VOREY/batida ainda aguardando: recalcula a etapa (maquina + carreiras x repeticoes)
  // ANTES de gravar o bloco, igual ao Iniciar setup. So quando o form mostra esses campos.
  var opM=AP_OPS.find(function(o){return o.id===opId;});
  var mmaqEl=document.getElementById('ap-mmaq-'+opId), mmaq=mmaqEl?(mmaqEl.value||''):'';
  // Só recalcula por página (carreiras×repetições) se a sub escolhida for POR PÁGINA
  // (VOREY) ou o grupo for unidade (batida). BROTECH (metro) não entra aqui.
  if(opM&&opM.status==='aguardando'&&mmaqEl&&mmaq&&(subEhPagina(opM.grupo,mmaq)||grupoEhUnidade(opM.grupo))){
    var mcarr=parseInt(apNum('ap-mcarr-'+opId))||0, mrep=parseInt(apNum('ap-mrep-'+opId))||0;
    if(mcarr<=0||mrep<=0){alert('Informe carreiras e repetições.');return;}
    try{
      var rr=await supabaseClient.rpc('recalcular_op_imagens',{p_operacao:opId,p_maquina:mmaq,p_carreiras:mcarr,p_repeticoes:mrep});
      if(rr&&rr.error)throw rr.error;
    }catch(e){ var mm=(e.message||e)+''; if(/recalcular_op_imagens|PGRST202|function|does not exist/i.test(mm)) alert('Precisa aplicar a migration 29_ (função recalcular_op_imagens).'); else alert('Não foi possível recalcular a etapa.\n'+mm); return; }
  }
  try{
    var res=await supabaseClient.rpc('apontamento_manual',{p_operacao:opId,p_bloco:bloco,p_ini:ini.toISOString(),p_fim:fim.toISOString(),p_metros:m,p_operador:oper,p_motivo:null});
    if(res.error)throw res.error;
    // Lote: o lançamento manual de PRODUÇÃO fecha só a op da LÍDER; oferecer finalizar o lote inteiro
    // (fecha os membros com a metragem da teia), igual ao "Finalizar lote" do fluxo ao vivo. §36
    if(bloco==='producao' && opM && opM.lote_id && opM.lote_lider){
      if(confirm('Este é o item LÍDER de um lote.\n\nFinalizar o LOTE inteiro agora? Os outros itens serão fechados com a metragem da teia e cada um segue sozinho para a próxima fase.')){
        try{ var rl=await supabaseClient.rpc('finalizar_lote',{p_lote:opM.lote_id}); if(rl&&rl.error)throw rl.error; }
        catch(e2){ var m2=(e2.message||e2)+''; if(/finalizar_lote|PGRST202|function|does not exist/i.test(m2)) alert('Precisa aplicar o 49_producao_lotes_apontamento.sql (função finalizar_lote).'); else alert('O lançamento foi gravado, mas não foi possível finalizar o lote.\n'+m2); }
      }
    }
    var r=ITENS.find(function(x){return x.key===AP_KEY;}); await apCarregar(r);
  }catch(e){
    var msg=(e.message||e)+'';
    if(/apontamento_manual|PGRST202|function|does not exist/i.test(msg))
      alert('O lançamento manual precisa da função do banco.\n\nAplique o 13_producao_apontamentos.sql atualizado (função apontamento_manual) e tente de novo.');
    else alert('Não foi possível registrar o lançamento manual.\n'+msg);
  }
}
// Badge premium (classe apx + ícone + rótulo) por status/modo. Só visual.
function apBadge(op,modo){
  var map={
    aguardando:['apx-b-aguard','', 'Aguardando'],
    em_setup:['apx-b-setup','setup','Em setup'],
    setup_ok:['apx-b-setup','check','Setup concluído'],
    em_producao:['apx-b-prod','play','Em produção'],
    parado:['apx-b-parado','pause','Parado'],
    finalizada:['apx-b-done','check', modo==='validacao'?'Validada':'Finalizada']
  };
  var m=map[op.status]||map.aguardando;
  return '<span class="apx-badge '+m[0]+'">'+(m[1]?apIcon(m[1]):'')+m[2]+'</span>';
}
// Classe de estado p/ o trilho lateral do card.
function apStateCls(op){
  if(op.status==='em_producao')return 'apx-s-prod';
  if(op.status==='em_setup'||op.status==='setup_ok')return 'apx-s-setup';
  if(op.status==='parado')return 'apx-s-parado';
  if(op.status==='finalizada')return 'apx-s-done';
  return '';
}
// Faixa de indicadores (dados e unidades do PCP; NÃO recalcula nada).
function apMetricsHtml(op,unit){
  if(op.setup_est_min==null&&op.prod_est_min==null) return '<div class="ap-est ap-hint" style="margin-top:12px">Estimativa ainda não calculada.</div>';
  function cell(ic,lbl,val){return '<div class="apx-metric"><span class="apx-metric-ic">'+apIcon(ic)+'</span><span class="apx-metric-txt"><span class="apx-metric-lbl">'+lbl+'</span><span class="apx-metric-val">'+val+'</span></span></div>';}
  var out='';
  if(op.setup_est_min!=null) out+=cell('timer','Setup estimado',fmtMin(op.setup_est_min)+(op.desp_setup_est!=null?(' · '+apFmt(op.desp_setup_est)+' '+apEsc(unit)):''));
  if(op.prod_est_min!=null) out+=cell('cog','Produção estimada',fmtMin(op.prod_est_min));
  if(op.qtd_rodar_est!=null) out+=cell('target','Meta a rodar',apFmt(op.qtd_rodar_est)+' '+apEsc(unit));
  else if(op.qtd_est!=null) out+=cell('target','Quantidade',apFmt(op.qtd_est)+' '+apEsc(unit));
  if(op.qtd_rodar_est!=null&&op.qtd_est!=null) out+=cell('layers','Líquido',apFmt(op.qtd_est));
  if(op.vel_est) out+=cell('gauge','Velocidade',apFmt(op.vel_est));
  return '<div class="apx-metrics">'+out+'</div>';
}
function apRenderOp(r,op,estado){
  var modo=AP_MODOS[op.grupo]||'fixo';
  var disp=(typeof dispNome==='function'&&dispNome(op.grupo))||op.grupo;
  // Lote (§36 fase 2): a LÍDER conduz; o membro não aponta sozinho.
  var ehLiderLote=!!(op.lote_id&&op.lote_lider), ehMembroLote=!!(op.lote_id&&!op.lote_lider);
  // LÍDER: a passada é a TEIA (carreiras do lote), não a estimativa individual da op. Ajusta
  // a op SÓ p/ exibição do modal (faixa/progresso/meta) — a gravação usa os metros reais lançados.
  if(ehLiderLote && window.LOTE_TEIA && Number(LOTE_TEIA[op.lote_id])>0 && Number(op.qtd_est)>0){
    var _Lt=Number(LOTE_TEIA[op.lote_id]), _ft=_Lt/Number(op.qtd_est);
    op=Object.assign({},op,{qtd_est:_Lt,
      qtd_rodar_est:(op.qtd_rodar_est!=null?op.qtd_rodar_est*_ft:null),
      prod_est_min:(op.prod_est_min!=null?op.prod_est_min*_ft:null)});
  }
  function head(badgeHtml,extraChip){
    return '<div class="apx-ophead"><span class="apx-rail"></span>'+
      '<span class="apx-opname">'+apEsc(op.etapa_idx)+'. '+apEsc(disp)+'</span>'+
      (op.maquina?'<span class="apx-chip">'+apEsc(op.maquina)+'</span>':'')+
      (extraChip?'<span class="apx-chip">'+apEsc(extraChip)+'</span>':'')+
      badgeHtml+'</div>';
  }
  // Gate de sequencia: etapas cujas anteriores nao terminaram ficam so informativas (acordeão recolhido).
  if(estado==='future'){
    var estF=apMetricsHtml(op,apUnidadeLabel(op));
    return '<details class="apx-next"><summary>'+apIcon('chevron').replace('apx-ic','apx-ic apx-chev')+
      '<span class="apx-opname">'+apEsc(op.etapa_idx)+'. '+apEsc(disp)+'</span>'+
      '<span class="apx-chip">'+apEsc(AP_LABEL_MODO[modo]||modo)+'</span>'+
      '<span class="apx-badge apx-b-aguard">Aguardando etapa anterior</span></summary>'+
      '<div class="apx-next-body">'+estF+'</div></details>';
  }
  if(!grupoApontamentoOn(op.grupo)){
    return '<div class="ap-op">'+head('<span class="apx-badge apx-b-aguard" style="margin-left:auto">Programação manual</span>')+
      '<div class="apx-opbody"><div class="ap-est ap-hint">Grupo com apontamento <b>desligado</b> — produção programada manualmente pelo gestor, sem apontamento. Ligue em <b>Máquinas → Apontamento ativo</b> quando o operador estiver pronto.</div></div></div>';
  }
  if(ehMembroLote){
    return '<div class="ap-op">'+head('<span class="apx-badge apx-b-aguard" style="margin-left:auto">Em lote</span>')+
      '<div class="apx-opbody"><div class="ap-est ap-hint">🔗 Este item roda em <b>lote de produção</b>, conduzido pela op <b>líder</b>. Aponte o setup/produção pela líder; ao <b>Finalizar lote</b>, este item recebe a sua parte automaticamente e segue sozinho para a próxima fase.</div></div></div>';
  }
  var ev=apEventos(op.id);
  var unit=apUnidadeLabel(op);
  var somaL=apSomaLanc(ev), setupMs=apSomaPares(ev,'setup_inicio','setup_fim'), setupMet=apSetupMetros(ev);
  var lancChips=ev.filter(function(x){return x.tipo==='lancamento';}).map(function(l,k){return '<span class="apx-chip">#'+(k+1)+': '+apFmt(l.qtd)+' '+apEsc(unit)+apRolosSuf(l.qtd,op)+'</span>';}).join(' ');
  var vsep='<span class="apx-vsep"></span>';
  var acoes='', fb='';
  if(modo==='validacao'){
    acoes = op.status==='finalizada'
      ? '<button class="ap-btn-sec" onclick="apAcao(\''+op.id+'\',\'reabertura\')">'+apIcon('unlock')+' Reabrir</button>'
      : '<button class="ap-btn" onclick="apAcao(\''+op.id+'\',\'validada\')">'+apIcon('check')+' Validar e finalizar</button>';
    fb=op.status==='finalizada'?'<div class="ap-est ap-hint">Validada.</div>':'<div class="ap-est ap-hint">Etapa de validação — sem tempo/metragem. Valide para avançar.</div>';
  } else if(op.status==='aguardando'){
    var subs=apSubs(op.grupo);
    // Ajuste 1: operador fixado numa sub-máquina NÃO escolhe outra — o select trava na dele.
    var subFixaOp=apSubFixaOperador(op.grupo);
    if(subFixaOp) subs=subs.filter(function(s){return s.nome===subFixaOp;});
    var maqIni=op.maquina||subFixaOp||''; // pré-seleção p/ o operador travado
    var sel = subs.length ? '<select class="ap-sel" id="ap-maq-'+op.id+'" onchange="apSetupMaqSel(\''+op.id+'\',this.value,'+jsAttr(op.grupo)+')">'+(subFixaOp?'':'<option value="">— máquina —</option>')+subs.map(function(s){return '<option value="'+apEsc(s.nome)+'"'+(maqIni===s.nome?' selected':'')+'>'+apEsc(s.nome)+'</option>';}).join('')+'</select>' : '';
    // Carreiras × repetições: só p/ a máquina POR PÁGINA (ex.: VOREY) ou grupo em modo
    // unidade (batida). No CORTE, BROTECH roda em metro e NÃO mostra estes campos.
    // O bloco só aparece quando a sub selecionada é por página (alterna em apSetupMaqSel).
    var mostraPag=grupoEhUnidade(op.grupo)||(!!maqIni&&subEhPagina(op.grupo,maqIni));
    var pagIn = setupPorImagens(op.grupo)
      ? '<span id="ap-pag-'+op.id+'" style="display:'+(mostraPag?'inline-flex':'none')+';gap:8px;align-items:center;flex-wrap:wrap">'+
        '<span class="ap-hint">Carreiras × repetições:</span>'+
        '<input class="ap-input" id="ap-carr-'+op.id+'" type="number" min="1" style="width:84px" title="Carreiras" value="'+apEsc(op.carreiras||1)+'" placeholder="carreiras" oninput="apPreviaSetup(\''+op.id+'\')">'+
        '<input class="ap-input" id="ap-rep-'+op.id+'" type="number" min="1" style="width:84px" title="Repetições" value="'+apEsc(op.repeticoes||1)+'" placeholder="repetições" oninput="apPreviaSetup(\''+op.id+'\')">'+
        '<span id="ap-prev-'+op.id+'" class="ap-hint">'+apPreviaCalc(op,op.carreiras,op.repeticoes)+'</span></span>'
      : '';
    acoes = sel+pagIn+'<button class="ap-btn" onclick="apIniciarSetup(\''+op.id+'\')">'+apIcon('play')+' Iniciar setup</button>';
  } else if(op.status==='em_setup'){
    var somaSetup=apSomaSetupLanc(ev);
    var setupChips=ev.filter(function(x){return x.tipo==='setup_lancamento';}).map(function(l,k){return '<span class="apx-chip">#'+(k+1)+': '+apFmt(l.qtd)+' '+apEsc(unit)+'</span>';}).join(' ');
    fb='<div class="apx-progress">'+apIcon('timer')+'<span>Setup em andamento: <b>'+apTimerSpan(apUltTs(ev,'setup_inicio'),0)+'</b></span>'+
       (somaSetup>0?'<span>Acerto lançado: <b>'+apFmt(somaSetup)+' '+apEsc(unit)+'</b></span>':'')+'</div>'+
       (setupChips?'<div class="ap-est">'+setupChips+'</div>':'');
    var motS = '<select class="ap-sel" id="ap-mot-'+op.id+'">'+AP_MOTIVOS.map(function(m){return '<option>'+apEsc(m)+'</option>';}).join('')+'</select>';
    acoes = '<input class="ap-input" id="ap-sl-'+op.id+'" type="number" min="0" placeholder="'+apEsc(unit)+' deste trecho"><button class="ap-btn" onclick="apSetupLancar(\''+op.id+'\')">'+apIcon('plus')+' Lançar</button>'+
      vsep+motS+'<button class="ap-btn-sec" onclick="apSetupParada(\''+op.id+'\')">'+apIcon('pause')+' Parada</button>'+
      '<button class="ap-btn" onclick="apFinalizarSetup(\''+op.id+'\')">'+apIcon('stop')+' Finalizar setup</button>';
  } else if(op.status==='setup_ok'){
    fb='<div class="apx-progress">'+apIcon('check')+'<span>Setup concluído: <b>'+fmtMin(apMsMin(setupMs))+'</b></span><span>desperdício <b>'+apFmt(setupMet)+' '+apEsc(unit||'m')+'</b></span></div>';
    acoes = '<button class="ap-btn" onclick="apAcao(\''+op.id+'\',\'prod_inicio\')">'+apIcon('play')+' Iniciar produção</button>';
  } else if(op.status==='em_producao'){
    var _roloProd=apRoloOn(op)&&AP_EPR>0;
    var _roloSemEpr=apRoloOn(op)&&!(AP_EPR>0);
    fb='<div class="apx-progress">'+apIcon('play')+'<span>Produzido: <b>'+apFmt(somaL)+' '+apEsc(unit)+'</b>'+apRolosSuf(somaL,op)+' <span style="opacity:.75">(meta a rodar '+apFmt(op.qtd_rodar_est!=null?op.qtd_rodar_est:op.qtd_est)+')</span></span><span>Tempo produtivo: <b>'+apTimerSpan(apUltTs(ev,'prod_inicio'),apParadasRodada(ev))+'</b></span></div>'+
      (_roloSemEpr?'<div class="ap-est ap-hint" style="color:var(--warn)">Produto sem “etiquetas por rolo” cadastrado — apontando em metros. Cadastre na ficha para apontar em rolos.</div>':'')+
      (ehLiderLote?'<div class="ap-est ap-hint" style="color:var(--accent)">🔗 Lote de produção — os metros lançados valem para a <b>teia inteira</b>; ao <b>Finalizar lote</b>, cada item recebe a sua parte e segue sozinho para a próxima fase.</div>':'')+
      (lancChips?'<div class="ap-est">'+lancChips+'</div>':'');
    var mot = '<select class="ap-sel" id="ap-mot-'+op.id+'">'+AP_MOTIVOS.map(function(m){return '<option>'+apEsc(m)+'</option>';}).join('')+'</select>';
    var lancIn = _roloProd
      ? '<input class="ap-input" id="ap-rl-'+op.id+'" type="number" min="0" step="1" style="width:92px" placeholder="rolos" oninput="apRoloPrev(\''+op.id+'\')">'+
        '<input class="ap-input" id="ap-rp-'+op.id+'" type="number" min="0" step="1" style="width:120px" placeholder="etiq. parcial" oninput="apRoloPrev(\''+op.id+'\')">'+
        '<span id="ap-rlprev-'+op.id+'" class="ap-hint"><span style="opacity:.7">1 rolo = '+fmtQtd(AP_EPR)+' etiq</span></span>'
      : '<input class="ap-input" id="ap-lq-'+op.id+'" type="number" min="0" placeholder="'+apEsc(unit)+' deste trecho">';
    acoes = lancIn+'<button class="ap-btn" onclick="apLancar(\''+op.id+'\')">'+apIcon('play')+' Lançar</button>'+
      vsep+mot+'<button class="ap-btn-sec" onclick="apParada(\''+op.id+'\')">'+apIcon('pause')+' Parada</button>'+
      (ehLiderLote
        ? '<button class="ap-btn" onclick="apFinalizarLote('+jsAttr(op.lote_id)+')">'+apIcon('stop')+' Finalizar lote</button>'
        : '<button class="ap-btn" onclick="apFinalizarProducao(\''+op.id+'\')">'+apIcon('stop')+' Finalizar</button>');
  } else if(op.status==='parado'){
    var emSetupPar=!apTemProdInicio(ev);  // sem prod_inicio -> parada durante o SETUP
    var ultPar=ev.filter(function(x){return x.tipo==='parada_inicio';}).slice(-1)[0];
    fb='<div class="apx-progress">'+apIcon('pause')+'<span>Parado — <b>'+apEsc(ultPar?ultPar.motivo:'')+'</b> há '+apTimerSpan(ultPar?apTs(ultPar):0,0)+'</span><span>'+(emSetupPar?('Acerto: <b>'+apFmt(apSomaSetupLanc(ev))+' '+apEsc(unit)+'</b>'):('Produzido: <b>'+apFmt(somaL)+' '+apEsc(unit)+'</b>'+apRolosSuf(somaL,op)))+'</span></div>';
    acoes = '<button class="ap-btn" onclick="apAcao(\''+op.id+'\',\'parada_fim\')">'+apIcon('play')+' Retomar '+(emSetupPar?'setup':'produção')+'</button>';
  } else if(op.status==='finalizada'){
    var prodMs=apSomaPares(ev,'prod_inicio','prod_fim')-apSomaPares(ev,'parada_inicio','parada_fim');
    fb='<div class="apx-progress">'+apIcon('check')+'<span>setup: <b>'+fmtMin(apMsMin(setupMs))+'</b></span><span>produção: <b>'+fmtMin(apMsMin(Math.max(0,prodMs)))+'</b></span><span>produzido: <b>'+apFmt(somaL)+' '+apEsc(unit)+'</b>'+apRolosSuf(somaL,op)+'</span><span>desp. setup: <b>'+apFmt(setupMet)+'</b></span></div>';
    acoes = '<button class="ap-btn-sec" onclick="apAcao(\''+op.id+'\',\'reabertura\')">'+apIcon('unlock')+' Reabrir</button>';
  }
  // Faixa de indicadores (não na validação, que não tem metragem/tempo).
  var metrics = (modo==='validacao') ? '' : apMetricsHtml(op,unit);
  var ehGestor=PERFIL&&PERFIL.papel==='gestor';
  // Lançamento manual: SÓ gestor/editor (window._podeEditar). O operador nunca vê o botão.
  // (A RLS real é a RPC apontamento_manual, que rejeita quem não é gestor/editor — 46_.)
  var podeManual=modo!=='validacao'&&window._podeEditar&&((estado==='current')||(estado==='done'&&ehGestor));
  var manual=podeManual
    ? '<div class="apx-aux"><button class="ap-btn-sec" onclick="apManualToggle(\''+op.id+'\')">'+apIcon('clockplus')+' Lançamento manual</button></div>'+apManualFormHtml(op)
    : '';
  var obs='<div class="apx-obs"><input class="ap-input" id="ap-obs-'+op.id+'" placeholder="Observação / ocorrência (ex.: máquina patinando)"><button class="ap-btn-sec" onclick="apObservar(\''+op.id+'\')">'+apIcon('message')+' Observação</button></div>';
  var temEvOp=ev.some(function(x){return x.tipo!=='observacao';});
  var delLast=(ehGestor&&temEvOp)?'<div class="apx-aux"><button class="ap-btn-sec" style="color:var(--accent)" onclick="apExcluirUltimo(\''+op.id+'\')">'+apIcon('trash')+' Excluir último apontamento</button></div>':'';
  var hist=apHistoricoHtml(ev,unit,op.id,ehGestor);
  return '<div class="ap-op '+apStateCls(op)+'">'+
    head(apBadge(op,modo),AP_LABEL_MODO[modo]||modo)+
    '<div class="apx-opbody">'+metrics+fb+'<div class="ap-actions">'+acoes+'</div>'+manual+obs+delLast+hist+'</div>'+
  '</div>';
}

async function apIniciarSetup(opId){
  var op=AP_OPS.find(function(o){return o.id===opId;}); if(!op)return;
  var subs=apSubs(op.grupo), maq=null;
  if(subs.length){ var el=document.getElementById('ap-maq-'+opId); maq=el?el.value:''; if(!maq){alert('Selecione a máquina física.');return;} }
  // VOREY (sub por pagina) ou BATIDA (grupo unidade): recalcula a etapa por
  // carreiras x repeticoes via RPC (o operador nao faz UPDATE direto na op; a RPC
  // valida e insere o setup_inicio). Idempotente (recalcula das etiquetas).
  if(maq && (subEhPagina(op.grupo, maq) || grupoEhUnidade(op.grupo))){
    var carr=parseInt(apNum('ap-carr-'+opId))||0, rep=parseInt(apNum('ap-rep-'+opId))||0;
    if(carr<=0||rep<=0){ alert('Informe carreiras e repetições (maiores que zero).'); return; }
    try{
      var res=await supabaseClient.rpc('iniciar_setup_pagina',{p_operacao:opId,p_maquina:maq,p_carreiras:carr,p_repeticoes:rep});
      if(res&&res.error)throw res.error;
      var r=ITENS.find(function(x){return x.key===AP_KEY;}); await apCarregar(r);
    }catch(e){ var m=(e.message||e)+''; if(/iniciar_setup_pagina|PGRST202|function|does not exist/i.test(m)) alert('Precisa aplicar as migrations 26_/28_ (função iniciar_setup_pagina).'); else alert('Não foi possível iniciar o setup.\n'+m); }
    return;
  }
  await apAcao(opId,'setup_inicio',{maquina:maq});
}
// Modo rolo ativo p/ esta op (grupo aponta_rolo + op em metro + produto com etiq/rolo).
function apRoloOnById(opId){ var op=AP_OPS.find(function(o){return o.id===opId;}); return !!(op&&apRoloOn(op)&&AP_EPR>0); }
// Qtd de produção a GRAVAR (sempre em METROS): no modo rolo converte rolos+parcial -> metros.
function apProdQtd(opId){ var op=AP_OPS.find(function(o){return o.id===opId;}); if(op&&apRoloOn(op)&&AP_EPR>0){ return rolosParaMetros(apNum('ap-rl-'+opId),apNum('ap-rp-'+opId),AP_EPR,op.carreiras,AP_PASSO); } return apNum('ap-lq-'+opId); }
// Prévia ao vivo do campo rolo: etiquetas e metros equivalentes.
function apRoloPrev(opId){ var op=AP_OPS.find(function(o){return o.id===opId;}); if(!op)return; var el=document.getElementById('ap-rlprev-'+opId); if(!el)return; var etiq=rolosParaEtiq(apNum('ap-rl-'+opId),apNum('ap-rp-'+opId),AP_EPR); var m=rolosParaMetros(apNum('ap-rl-'+opId),apNum('ap-rp-'+opId),AP_EPR,op.carreiras,AP_PASSO); el.innerHTML=etiq>0?('<b>= '+fmtQtd(etiq)+' etiq ≈ '+apFmt(m)+' m</b>'):('<span style="opacity:.7">1 rolo = '+fmtQtd(AP_EPR)+' etiq</span>'); }
// Sufixo "(N rolos)" p/ exibir ao lado dos metros no histórico/chips, só no modo rolo.
function apRolosSuf(metros,op){ if(!(op&&apRoloOn(op)&&AP_EPR>0&&AP_PASSO>0))return ''; var r=metrosParaRolos(metros,AP_EPR,op.carreiras,AP_PASSO); if(!(r>0))return ''; return ' <span style="opacity:.7">('+fmtQtd(r)+' rolo'+(r===1?'':'s')+')</span>'; }
async function apLancar(opId){
  var q=apProdQtd(opId); if(!q||q<=0){alert(apRoloOnById(opId)?'Informe os rolos (ou as etiquetas do rolo parcial).':'Informe a metragem do trecho.');return;}
  await apAcao(opId,'lancamento',{qtd:q});
}
// Lançar é OBRIGATÓRIO p/ registrar quantidade: Parada/Finalizar NÃO consomem o campo.
// Se houver valor digitado e não lançado, bloqueia e pede p/ clicar em "Lançar" antes
// (evita perder a metragem silenciosamente e tira a dúvida sobre o botão).
async function apParada(opId){
  var q=apProdQtd(opId); if(q&&q>0){ alert('Você digitou uma quantidade que ainda não foi lançada.\n\nClique em "Lançar" antes de registrar a parada.'); return; }
  var el=document.getElementById('ap-mot-'+opId); var motivo=el?el.value:'';
  await apAcao(opId,'parada_inicio',{motivo:motivo});
}
// Finalizar PRODUCAO: só fecha a etapa. A metragem entra exclusivamente pelo "Lançar".
// Trava se houver valor digitado não lançado; e confirma a produção ZERADA (caso estoque).
async function apFinalizarProducao(opId){
  var q=apProdQtd(opId);
  if(q&&q>0){ alert('Você digitou uma quantidade que ainda não foi lançada.\n\nClique em "Lançar" antes de finalizar a produção.'); return; }
  var jaProd=apSomaLanc(apEventos(opId));
  if(!(jaProd>0)){
    if(!confirm('Nenhuma metragem foi lançada — a produção ficará ZERADA.\n\nFinalizar mesmo assim? (use apenas quando a produção foi atendida sem metragem, ex.: a partir de estoque.)'))return;
  }
  await apAcao(opId,'prod_fim');
}
// Finalizar o LOTE inteiro (líder + membros) numa transação (RPC finalizar_lote, 49_).
// Mesmas travas do Finalizar normal: metragem não lançada bloqueia; produção zerada confirma.
// Ao fim, fecha o modal e recarrega (os itens saem de produção e seguem individuais na próxima fase).
async function apFinalizarLote(loteId){
  var op=AP_OPS.find(function(o){return o.lote_id===loteId&&o.lote_lider;})||AP_OPS.find(function(o){return o.lote_id===loteId;});
  if(op){
    var q=apProdQtd(op.id);
    if(q&&q>0){ alert('Você digitou uma quantidade que ainda não foi lançada.\n\nClique em "Lançar" antes de finalizar o lote.'); return; }
    var jaProd=apSomaLanc(apEventos(op.id));
    if(!(jaProd>0)){
      if(!confirm('Nenhuma metragem foi lançada — a produção do lote ficará ZERADA.\n\nFinalizar o lote mesmo assim? (use apenas quando a produção foi atendida sem metragem, ex.: a partir de estoque.)'))return;
    }
  }
  if(!confirm('Finalizar o LOTE inteiro? Todos os itens serão finalizados, cada um recebe a sua parte e segue sozinho para a próxima fase.'))return;
  try{
    var res=await supabaseClient.rpc('finalizar_lote',{p_lote:loteId});
    if(res&&res.error)throw res.error;
    fecharApontamento();
  }catch(e){ var m=(e.message||e)+''; if(/finalizar_lote|PGRST202|function|does not exist/i.test(m)) alert('Precisa aplicar o 49_producao_lotes_apontamento.sql (função finalizar_lote).'); else alert('Não foi possível finalizar o lote.\n'+m); }
}
// Lançar TRECHO de setup (setup_lancamento) — igual ao Lançar da produção.
async function apSetupLancar(opId){
  var q=apNum('ap-sl-'+opId); if(!q||q<=0){alert('Informe o valor do trecho de setup.');return;}
  await apAcao(opId,'setup_lancamento',{qtd:q});
}
// Parada DURANTE o setup: NÃO consome o trecho digitado; bloqueia se houver valor não lançado.
async function apSetupParada(opId){
  var q=apNum('ap-sl-'+opId); if(q&&q>0){ alert('Você digitou um valor de acerto que ainda não foi lançado.\n\nClique em "Lançar" antes de registrar a parada.'); return; }
  var el=document.getElementById('ap-mot-'+opId); var motivo=el?el.value:'';
  await apAcao(opId,'parada_inicio',{motivo:motivo});
}
// Finalizar SETUP: o desperdício = SOMA dos trechos LANÇADOS (o acerto entra só pelo "Lançar").
// Grava esse TOTAL no setup_fim (a view de KPI continua lendo dele; sem mudança no banco).
async function apFinalizarSetup(opId){
  var q=apNum('ap-sl-'+opId); if(q&&q>0){ alert('Você digitou um valor de acerto que ainda não foi lançado.\n\nClique em "Lançar" antes de finalizar o setup.'); return; }
  var total=apSomaSetupLanc(apEventos(opId));
  if(!(total>0)){
    if(!confirm('O acerto de setup ficará ZERADO.\n\nFinalizar o setup mesmo assim?'))return;
  }
  await apAcao(opId,'setup_fim',{qtd:total});
}
async function apAcao(opId,tipo,extra,silencioso){
  try{
    var payload=Object.assign({operacao_id:opId,tipo:tipo}, extra||{});
    var ins=await supabaseClient.from('apontamentos').insert(payload);
    if(ins.error) throw ins.error;
    if(!silencioso){ var r=ITENS.find(function(x){return x.key===AP_KEY;}); await apCarregar(r); }
  }catch(e){ alert('Não foi possível registrar o apontamento.\n'+(e.message||e)); }
}
async function apObservar(opId){
  var el=document.getElementById('ap-obs-'+opId); var txt=el?(el.value||'').trim():'';
  if(!txt){alert('Escreva a observação.');return;}
  var op=AP_OPS.find(function(o){return o.id===opId;});
  await apAcao(opId,'observacao',{motivo:txt, maquina:(op&&op.maquina)||null});
}
async function apExcluirUltimo(opId){
  if(!confirm('Excluir o ÚLTIMO apontamento desta etapa? O status é recalculado. Ação irreversível.'))return;
  try{
    var res=await supabaseClient.rpc('excluir_ultimo_apontamento',{p_operacao:opId});
    if(res&&res.error)throw res.error;
    var r=ITENS.find(function(x){return x.key===AP_KEY;}); await apCarregar(r);
  }catch(e){ var m=(e.message||e)+''; if(/excluir_ultimo_apontamento|PGRST202|function|does not exist/i.test(m)) alert('Precisa aplicar o 13_ atualizado (função excluir_ultimo_apontamento).'); else alert('Não foi possível excluir.\n'+m); }
}
async function apExcluirObs(id,opId){
  if(!confirm('Excluir esta observação?'))return;
  try{
    var res=await supabaseClient.rpc('excluir_observacao',{p_id:id});
    if(res&&res.error)throw res.error;
    var r=ITENS.find(function(x){return x.key===AP_KEY;}); await apCarregar(r);
  }catch(e){ var m=(e.message||e)+''; if(/excluir_observacao|PGRST202|function|does not exist/i.test(m)) alert('Precisa aplicar o 13_ atualizado (função excluir_observacao).'); else alert('Não foi possível excluir a observação.\n'+m); }
}

// ===================== FICHA TECNICA (produtos) + MATERIALIZACAO =====================
var FICHA_PA=null, FICHA_ROTEIRO=[], FICHA_CONV=[], FICHA_GRUPOS=[], FICHA_ACAB=[];
function fval(id){var e=document.getElementById(id);return e?e.value:'';}
function fnum(id){var e=document.getElementById(id);return e&&e.value!==''?parseFloat(e.value):0;}
function grupoFicha(nome){return FICHA_GRUPOS.filter(function(g){return g.nome===nome;})[0]||{};}

function abrirFichaDaOS(){
  var pa=(AP_ORDEM&&AP_ORDEM.produto_codigo)||'';
  if(!pa&&AP_KEY){ var r=ITENS.find(function(x){return x.key===AP_KEY;}); pa=(r&&r.produto)||''; }
  abrirFicha(pa);
}
async function abrirFicha(codigoPa){
  if(!window._podeEditar){ alert('Sem permissão para editar fichas.'); return; }
  FICHA_PA=(codigoPa||'').toUpperCase();
  document.getElementById('ficha-titulo').textContent='Ficha técnica · '+FICHA_PA;
  document.getElementById('ficha-conteudo').innerHTML='<div class="ap-op"><div class="pcp-loading"><span class="pcp-spin"></span><span>Carregando…</span></div></div>';
  document.getElementById('modal-ficha').style.display='flex';
  try{
    FICHA_GRUPOS=(await supabaseClient.from('maquinas_grupos').select('*')).data||[];
    var prod=(await supabaseClient.from('produtos').select('*').eq('codigo_pa',FICHA_PA).maybeSingle()).data;
    FICHA_CONV=(await supabaseClient.from('produto_conversoes').select('*').eq('produto_codigo',FICHA_PA)).data||[];
    FICHA_ROTEIRO=(await supabaseClient.from('produto_etapas').select('*').eq('produto_codigo',FICHA_PA).order('ordem')).data||[];
    if(!FICHA_CONV.length)FICHA_CONV=[{um:'MI',fator:1000}];
    FICHA_ACAB=await carregarFichaAcab(FICHA_PA);
    renderFicha(prod||{});
  }catch(e){ document.getElementById('ficha-conteudo').innerHTML='<div class="ap-op"><div class="ap-hint">Erro ao carregar a ficha. O schema 13_ foi aplicado?\n'+apEsc(e.message||e)+'</div></div>'; }
}
function fecharFicha(){document.getElementById('modal-ficha').style.display='none';}
// Espelho: abre uma NOVA ficha pre-preenchida com os parametros de outra (codigo em
// branco p/ voce digitar o novo). Copia dimensoes, MP, conversoes e roteiro.
async function espelharFicha(pa){
  if(!window._podeEditar){ alert('Sem permissão para editar fichas.'); return; }
  pa=(pa||'').toUpperCase();
  FICHA_PA=null;
  document.getElementById('ficha-titulo').textContent='Nova ficha · espelho de '+pa;
  document.getElementById('ficha-conteudo').innerHTML='<div class="ap-op"><div class="pcp-loading"><span class="pcp-spin"></span><span>Carregando…</span></div></div>';
  document.getElementById('modal-ficha').style.display='flex';
  try{
    FICHA_GRUPOS=(await supabaseClient.from('maquinas_grupos').select('*')).data||[];
    var src=(await supabaseClient.from('produtos').select('*').eq('codigo_pa',pa).maybeSingle()).data||{};
    FICHA_CONV=((await supabaseClient.from('produto_conversoes').select('*').eq('produto_codigo',pa)).data||[]).map(function(c){return {um:c.um,fator:c.fator};});
    FICHA_ROTEIRO=((await supabaseClient.from('produto_etapas').select('*').eq('produto_codigo',pa).order('ordem')).data||[]).map(function(e){return {grupo:e.grupo,carreiras:e.carreiras||1,repeticoes:e.repeticoes||1,acab_verniz:!!e.acab_verniz,acab_laminacao:!!e.acab_laminacao,maquina_custo:e.maquina_custo||null};});
    FICHA_ACAB=await carregarFichaAcab(pa);
    if(!FICHA_CONV.length)FICHA_CONV=[{um:'MI',fator:1000}];
    // produto "novo" sem codigo_pa (campo fica editavel); demais parametros copiados
    var novo={descricao:src.descricao||'',materia_prima_id:src.materia_prima_id,larg_substrato:src.larg_substrato,
      larg_etiqueta:src.larg_etiqueta,alt_etiqueta:src.alt_etiqueta,gap_etiqueta:src.gap_etiqueta,cores:src.cores,
      custo_faca:src.custo_faca,ocupacao_tinta:src.ocupacao_tinta,espaco_carreiras:src.espaco_carreiras,
      esqueleto_lateral:src.esqueleto_lateral,ribbon_id:src.ribbon_id,carreiras_ribbon:src.carreiras_ribbon,
      chapado:src.chapado,tinta_branca:src.tinta_branca,impressao:src.impressao,carreiras:src.carreiras,repeticoes:src.repeticoes};
    renderFicha(novo);
  }catch(e){ document.getElementById('ficha-conteudo').innerHTML='<div class="ap-op"><div class="ap-hint">Erro ao espelhar a ficha.\n'+apEsc(e.message||e)+'</div></div>'; }
}

function renderFicha(p){
  var grupos=FICHA_GRUPOS.slice().sort(function(a,b){return (a.ordem_exibicao||0)-(b.ordem_exibicao||0);});
  var optsGrupo=grupos.map(function(g){return '<option value="'+apEsc(g.nome)+'">'+apEsc(g.display||g.nome)+'</option>';}).join('');
  var ready=!!window._mpTipoReady;
  var html=
  // ----- Dados técnicos -----
  '<div class="f-sub">Dados técnicos</div>'+
  '<div class="f-grid">'+
    '<label class="f-fld">Código (PA)<input id="f-pa" value="'+apEsc(FICHA_PA)+'" placeholder="PA000000000000"'+(FICHA_PA?' readonly':'')+'></label>'+
    '<label class="f-fld">Impressão<select id="f-imp" onchange="fichaAplicarImpressao()"><option value="sem">Sem impressão</option><option value="digital">Digital</option><option value="flexo">Flexográfica</option></select></label>'+
    '<label class="f-fld" style="grid-column:1/-1">Descrição<input id="f-desc" value="'+apEsc(p.descricao||'')+'"></label>'+
    '<label class="f-fld">Largura etiqueta (mm)<input id="f-let" type="number" value="'+apEsc(p.larg_etiqueta!=null?p.larg_etiqueta:'')+'"></label>'+
    '<label class="f-fld">Altura etiqueta (mm)<input id="f-aet" type="number" value="'+apEsc(p.alt_etiqueta!=null?p.alt_etiqueta:'')+'" oninput="renderFichaRoteiro()"></label>'+
    '<label class="f-fld">Gap / espaço entre repetições (mm)<input id="f-gap" type="number" value="'+apEsc(p.gap_etiqueta!=null?p.gap_etiqueta:0)+'" oninput="renderFichaRoteiro()"></label>'+
    (window._roloReady?('<label class="f-fld">Etiquetas por rolo <span class="ap-hint" style="font-weight:400">apontamento em rolo (troqueladoras)</span><input id="f-erolo" type="number" min="0" value="'+apEsc(p.etiquetas_por_rolo!=null?p.etiquetas_por_rolo:'')+'"></label>'):'')+
    (ready?('<label class="f-fld fimp-flexo">Espaço entre carreiras (mm)<input id="f-espcarr" type="number" step="0.01" value="'+apEsc(p.espaco_carreiras!=null?p.espaco_carreiras:0)+'"></label>'):'')+
    (ready?('<label class="f-fld fimp-flexo">Número de carreiras<input id="f-carr" type="number" min="1" value="'+apEsc(p.carreiras!=null?p.carreiras:1)+'"></label>'):'')+
    (ready?('<label class="f-fld fimp-flexo">Repetições (altura+gap)<input id="f-rep" type="number" min="1" value="'+apEsc(p.repeticoes!=null?p.repeticoes:1)+'"></label>'):'')+
    (ready?('<label class="f-fld fimp-flexo">Esqueleto lateral (mm)<input id="f-esq" type="number" step="0.01" value="'+apEsc(p.esqueleto_lateral!=null?p.esqueleto_lateral:0)+'"></label>'):'')+
  '</div>'+
  // ----- Cores e processos (só impresso) -----
  '<div class="f-sub fimp-impresso">Cores e processos</div>'+
  '<div class="f-grid fimp-impresso">'+
    '<label class="f-fld">Nº de cores<input id="f-cores" type="number" value="'+apEsc(p.cores!=null?p.cores:0)+'" oninput="renderFichaRoteiro()"></label>'+
    (ready?('<label class="f-fld fimp-flexo">Ocupação de tinta (%)<input id="f-ocup" type="number" step="0.01" value="'+apEsc(p.ocupacao_tinta!=null?p.ocupacao_tinta:0)+'"></label>'):'')+
    (ready?('<label class="f-fld fimp-flexo f-chk" style="flex-direction:row;align-items:center;gap:6px"><input id="f-chapado" type="checkbox" '+(p.chapado?'checked':'')+'> Chapado (sem clichê de cor)</label>'):'')+
    (ready?('<label class="f-fld fimp-digital f-chk" style="flex-direction:row;align-items:center;gap:6px"><input id="f-branca" type="checkbox" '+(p.tinta_branca?'checked':'')+'> Tinta branca (digital)</label>'):'')+
  '</div>'+
  // ----- Acabamentos -----
  (ready?('<div class="f-sub">Acabamentos <span class="ap-hint" style="font-weight:400">verniz, laminação, cold/hot stamping</span></div>'+
    '<div id="f-acab"></div>'+
    '<div class="f-row" style="margin-top:4px"><select class="ap-sel" id="f-nacab" style="max-width:320px"><option value="">— escolher acabamento —</option>'+fichaAcabAddOptions()+'</select><button class="ap-btn-sec" onclick="fichaAddAcab()">+ Adicionar acabamento</button></div>'):'')+
  // ----- Matéria-prima -----
  '<div class="f-sub">Matéria-prima</div>'+
  '<div class="f-grid">'+
    '<label class="f-fld">Substrato<select id="f-mp" onchange="fichaMPChange()">'+fichaMPOptions(p.materia_prima_id)+'</select></label>'+
    '<label class="f-fld">Largura substrato (mm) <span class="ap-hint" style="font-weight:400">p/ conversão m²</span><input id="f-lsub" type="number" value="'+apEsc(p.larg_substrato!=null?p.larg_substrato:'')+'"></label>'+
  '</div>'+
  // ----- Ribbon -----
  (ready?('<div class="f-sub">Ribbon</div><div class="f-grid">'+
    '<label class="f-fld">Ribbon<select id="f-ribbon">'+fichaRibbonOptions(p.ribbon_id)+'</select></label>'+
    '<label class="f-fld">Carreiras de ribbon<input id="f-carrib" type="number" min="1" value="'+apEsc(p.carreiras_ribbon!=null?p.carreiras_ribbon:1)+'"></label>'+
  '</div>'):'')+
  // ----- Conversões -----
  '<div class="f-sub">Unidades de medida (conversão) <span class="ap-hint" style="font-weight:400">unidade da base → etiquetas</span></div>'+
  '<div id="f-conv"></div>'+
  '<div class="f-row" style="margin-top:4px"><input class="ap-input" id="f-nconv-um" placeholder="Unidade (ROLO, CAIXA)" style="width:160px"><input class="ap-input" id="f-nconv-f" type="number" placeholder="etiquetas" style="width:110px"><button class="ap-btn-sec" onclick="fichaAddConv()">+ Adicionar</button></div>'+
  // ----- Roteiro de produção (INALTERADO — o painel/produção lê daqui) -----
  '<div class="f-sub">Roteiro de produção <span class="ap-hint" style="font-weight:400">grupos na ordem; acabamento por etapa</span></div>'+
  '<div id="f-roteiro"></div>'+
  '<div class="f-row" style="margin-top:4px"><select class="ap-sel" id="f-netapa" style="max-width:220px">'+optsGrupo+'</select><button class="ap-btn-sec" onclick="fichaAddEtapa()">+ Adicionar etapa</button></div>'+
  // ----- Custos -----
  (ready?('<div class="f-sub">Custos</div><div class="f-grid"><label class="f-fld">Faca (R$) <span class="ap-hint" style="font-weight:400">fixo por pedido</span><input id="f-faca" type="number" step="0.01" value="'+apEsc(p.custo_faca!=null?p.custo_faca:0)+'"></label></div>'):
    '<div class="f-sub">Custos</div><div class="ap-hint">Aplique o 31_custo_mp.sql e clique em “Recarregar do banco” para liberar os campos de custo.</div>')+
  (ready?('<div id="f-custo-prev" style="margin-top:8px"></div><div class="f-row" style="margin-top:6px"><button class="ap-btn-sec" onclick="custoFichaPreview()">Calcular custo (1.000 et.)</button></div>'):'')+
  '<div class="ap-actions" style="margin-top:16px"><button class="ap-btn" onclick="salvarFicha()"><i class="ti ti-check"></i> Salvar ficha e materializar</button></div>';
  document.getElementById('ficha-conteudo').innerHTML=html;
  renderFichaConv(); renderFichaRoteiro(); renderFichaAcab();
  var impSel=document.getElementById('f-imp'); if(impSel)impSel.value=(p.impressao||'flexo');
  fichaAplicarImpressao();
}
function fichaAplicarImpressao(){
  var imp=((document.getElementById('f-imp')||{}).value)||'flexo';
  var impresso=(imp==='digital'||imp==='flexo'), root=document.getElementById('ficha-conteudo'); if(!root)return;
  function setCls(cls,on){ var es=root.querySelectorAll('.'+cls); for(var i=0;i<es.length;i++)es[i].style.display=on?'':'none'; }
  setCls('fimp-impresso',impresso); setCls('fimp-flexo',imp==='flexo'); setCls('fimp-digital',imp==='digital');
}
function renderFichaConv(){
  document.getElementById('f-conv').innerHTML=FICHA_CONV.map(function(c,i){
    return '<div class="f-row" style="margin-bottom:5px"><input class="ap-input" style="width:160px" value="'+apEsc(c.um||'')+'" onchange="FICHA_CONV['+i+'].um=this.value.toUpperCase()"><span class="ap-hint">= 1 un vale</span><input class="ap-input" type="number" style="width:110px" value="'+apEsc(c.fator!=null?c.fator:0)+'" onchange="FICHA_CONV['+i+'].fator=parseFloat(this.value)||0"><span class="ap-hint">etiquetas</span><button class="ap-btn-sec" onclick="FICHA_CONV.splice('+i+',1);renderFichaConv()">remover</button></div>';
  }).join('')||'<div class="ap-hint">Sem conversões. Por padrão MI=1000 e UN=1.</div>';
}
function fichaAddConv(){
  var um=(fval('f-nconv-um')||'').trim().toUpperCase(), f=fnum('f-nconv-f');
  if(!um){alert('Informe a unidade.');return;}
  FICHA_CONV.push({um:um,fator:f}); document.getElementById('f-nconv-um').value='';document.getElementById('f-nconv-f').value=''; renderFichaConv();
}
function renderFichaRoteiro(){
  var cores=fnum('f-cores'), passo=fnum('f-aet')+fnum('f-gap');
  document.getElementById('f-roteiro').innerHTML=FICHA_ROTEIRO.map(function(e,i){
    var g=grupoFicha(e.grupo);
    var acab='';
    if(g.aplica_verniz||g.aplica_laminacao){
      acab='<div class="f-row" style="margin-top:6px"><span class="ap-hint">Acabamento:</span>'+
        (g.aplica_verniz?'<label class="f-chk"><input type="checkbox" '+(e.acab_verniz?'checked':'')+' onchange="FICHA_ROTEIRO['+i+'].acab_verniz=this.checked;renderFichaRoteiro()"> Verniz</label>':'')+
        (g.aplica_laminacao?'<label class="f-chk"><input type="checkbox" '+(e.acab_laminacao?'checked':'')+' onchange="FICHA_ROTEIRO['+i+'].acab_laminacao=this.checked;renderFichaRoteiro()"> Laminação</label>':'')+'</div>';
    }
    // estimativa por etapa (como no protótipo): setup, desperdício, velocidade, passo
    var modo=g.modo||'fixo', nAc=nAcabFicha(e,g), estLine;
    if(modo==='validacao'){ estLine='<div class="ap-est ap-hint">Validação — sem setup/tempo/metragem.</div>'; }
    else {
      var setupE=(modo==='por_cor'?((g.setup_min_cor||0)*cores):(g.setup_min||0))+nAc*(g.acab_min||0);
      var despE=(modo==='por_cor'?((g.desp_m_cor||0)*cores):(modo==='unidade'?(g.desp_un||0):(g.desperdicio_m||0)))+nAc*(g.acab_desp||0);
      var dunit=modo==='unidade'?'batidas':'m';
      var velE=g.velocidade||0, velunit=modo==='unidade'?'batidas/h':'m/h';
      var imgLine='';
      if(modo==='unidade'){ var carrN=Math.max(1,parseInt(e.carreiras)||1), repN=Math.max(1,parseInt(e.repeticoes)||1); imgLine='<span>imagens: <b>'+(carrN*repN)+'</b> ('+carrN+' carreira(s) × '+repN+' repetição(ões))</span>'; }
      estLine='<div class="ap-est"><span>setup est.: <b>'+fmtMin(setupE)+'</b></span>'+
        '<span>desperdício setup: <b>'+apFmt(despE)+' '+dunit+'</b></span>'+
        '<span>velocidade: <b>'+apFmt(velE)+' '+velunit+'</b></span>'+imgLine+
        (modo==='unidade'?'':'<span>passo: <b>'+apFmt(passo)+' mm</b></span>')+'</div>';
    }
    return '<div class="f-et"><div class="f-row"><b>'+(i+1)+'. '+apEsc(g.display||e.grupo)+'</b>'+
      '<span class="ap-chip">'+apEsc(AP_LABEL_MODO[g.modo]||g.modo||'fixo')+'</span>'+
      '<span class="ap-hint">Carreiras</span><input class="ap-input" type="number" min="1" style="width:70px" value="'+apEsc(e.carreiras||1)+'" onchange="FICHA_ROTEIRO['+i+'].carreiras=parseInt(this.value)||1;renderFichaRoteiro()">'+
      (modo==='unidade'?('<span class="ap-hint">Repetições</span><input class="ap-input" type="number" min="1" style="width:70px" value="'+apEsc(e.repeticoes||1)+'" onchange="FICHA_ROTEIRO['+i+'].repeticoes=parseInt(this.value)||1;renderFichaRoteiro()">'):'')+
      (window._mpTipoReady&&modo!=='validacao'?('<span class="ap-hint" title="Sub-máquina usada só na estruturação de custo; a produção/painel continua pelo grupo">Máq. custo</span><select class="ap-sel" style="max-width:160px" onchange="FICHA_ROTEIRO['+i+'].maquina_custo=this.value||null">'+fichaSubCustoOptions(e.grupo,e.maquina_custo)+'</select>'):'')+
      '<button class="ap-btn-sec" onclick="fichaMoveEtapa('+i+',-1)">↑</button><button class="ap-btn-sec" onclick="fichaMoveEtapa('+i+',1)">↓</button>'+
      '<button class="ap-btn-sec" onclick="FICHA_ROTEIRO.splice('+i+',1);renderFichaRoteiro()">remover</button></div>'+acab+estLine+'</div>';
  }).join('')||'<div class="ap-hint">Sem etapas. Adicione os grupos de máquina do roteiro.</div>';
}
function fichaAddEtapa(){
  var grupo=fval('f-netapa'); if(!grupo)return;
  FICHA_ROTEIRO.push({grupo:grupo,carreiras:1,repeticoes:1,acab_verniz:false,acab_laminacao:false,maquina_custo:null}); renderFichaRoteiro();
}
function fichaSubCustoOptions(grupo,sel){
  var opts='<option value="">(média do grupo)</option>';
  (MAQUINAS_SUB_DB||[]).filter(function(s){return s.grupo===grupo;}).forEach(function(s){ opts+='<option value="'+apEsc(s.nome)+'"'+(String(s.nome)===String(sel)?' selected':'')+'>'+apEsc(s.nome)+'</option>'; });
  return opts;
}
function fichaMoveEtapa(i,d){var j=i+d;if(j<0||j>=FICHA_ROTEIRO.length)return;var t=FICHA_ROTEIRO[i];FICHA_ROTEIRO[i]=FICHA_ROTEIRO[j];FICHA_ROTEIRO[j]=t;renderFichaRoteiro();}

// --- Estimativa (mesma formula do prototipo) ---
function fatorConvFicha(conv,um){
  if(!um)return 1; var U=(''+um).toUpperCase().trim();
  var r=(conv||[]).filter(function(c){return (c.um||'').toUpperCase().trim()===U;})[0];
  if(r)return Number(r.fator)||0;
  if(U==='UN'||U==='UNID'||U==='ETIQUETA'||U==='ET'||U==='PC')return 1;
  if(U==='MI'||U==='MILHEIRO'||U==='MIL')return 1000;
  return 1;
}
function nAcabFicha(e,g){return ((e.acab_verniz&&g.aplica_verniz)?1:0)+((e.acab_laminacao&&g.aplica_laminacao)?1:0);}
function estimarEtapa(prod,o,g,e,conv){
  var modo=g.modo||'fixo', cores=Number(prod&&prod.cores)||0, nAc=nAcabFicha(e,g);
  if(modo==='validacao')return {setup:0,prodMin:0,qtd:0,unit:'',desp:0,despProd:0,vel:0};
  var tot=(Number(o.qtd)||0)*fatorConvFicha(conv,o.um);
  var setup,desp,qtd,unit;
  if(modo==='por_cor'){ setup=(Number(g.setup_min_cor)||0)*cores; desp=(Number(g.desp_m_cor)||0)*cores; }
  else if(modo==='unidade'){ setup=Number(g.setup_min)||0; desp=Number(g.desp_un)||0; }
  else { setup=Number(g.setup_min)||0; desp=Number(g.desperdicio_m)||0; }
  setup+=nAc*(Number(g.acab_min)||0); desp+=nAc*(Number(g.acab_desp)||0);
  if(modo==='unidade'){ var carrU=Math.max(1,Number(e.carreiras)||1), repU=Math.max(1,Number(e.repeticoes)||1); var img=carrU*repU; qtd=img>0?(tot/img):tot; unit='un'; }
  else { var passo=(Number(prod.alt_etiqueta)||0)+(Number(prod.gap_etiqueta)||0); var carr=Math.max(1,Number(e.carreiras)||1); qtd=(tot/carr)*passo/1000; unit='m'; }
  var vel=Number(g.velocidade)||0;
  return {setup:setup,desp:desp,qtd:qtd,unit:unit,vel:vel,prodMin:vel>0?(qtd/vel*60):0,despProd:qtd*(Number(g.desp_prod_pct)||0)/100};
}
async function materializarProduto(pa){
  var prod=(await supabaseClient.from('produtos').select('*').eq('codigo_pa',pa).maybeSingle()).data||{};
  var etapas=(await supabaseClient.from('produto_etapas').select('*').eq('produto_codigo',pa).order('ordem')).data||[];
  var conv=(await supabaseClient.from('produto_conversoes').select('*').eq('produto_codigo',pa)).data||[];
  var grupos=(await supabaseClient.from('maquinas_grupos').select('*')).data||[]; var gmap={}; grupos.forEach(function(g){gmap[g.nome]=g;});
  var mpErros=[];
  if(!etapas.length)return {n:0,mpErros:mpErros};
  var ords=(await supabaseClient.from('ordens').select('*').eq('produto_codigo',pa)).data||[];
  var n=0;
  for(var i=0;i<ords.length;i++){
    var o=ords[i];
    if(o.roteiro_custom)continue;              // OS com roteiro proprio: nao sobrescreve
    var ja=(await supabaseClient.from('ordem_operacoes').select('id,status').eq('ordem_id',o.id)).data||[];
    if(ja.length){
      var todasAguardando=ja.every(function(x){return x.status==='aguardando';});
      if(!todasAguardando)continue;              // OS ja iniciada: preserva o historico
      await supabaseClient.from('ordem_operacoes').delete().eq('ordem_id',o.id); // recria com estimado atual
    }
    var ests=etapas.map(function(e){ var g=gmap[e.grupo]||{}; return {e:e,g:g,est:estimarEtapa(prod,o,g,e,conv)}; });
    var rows=ests.map(function(it,i){
      // CASCATA (quanto rodar): producao liquida / (1 - desp% da propria e das proximas
      // etapas) + acerto(setup) das proximas etapas. Assim a 1a etapa ja roda o extra que
      // as seguintes vao desperdicar (nao falta material). Informativo ao operador e base
      // do KPI de desperdicio (apontado x o que deveria rodar). Em metros (ou un).
      var pct=0, setupNext=0;
      for(var k=i;k<ests.length;k++){ pct+=(Number(ests[k].g.desp_prod_pct)||0)/100; }
      for(var k2=i+1;k2<ests.length;k2++){ if(ests[k2].est.unit===it.est.unit) setupNext+=(Number(ests[k2].est.desp)||0); }
      var denom=Math.max(0.05, 1-pct);
      var qtdRodar=(Number(it.est.qtd)||0)/denom + setupNext;
      var vel=Number(it.est.vel)||0;
      return {ordem_id:o.id,etapa_idx:it.e.ordem,grupo:it.e.grupo,carreiras:it.e.carreiras||1,repeticoes:it.e.repeticoes||1,
        acab_verniz:!!it.e.acab_verniz,acab_laminacao:!!it.e.acab_laminacao,
        unidade_est:it.est.unit,qtd_est:it.est.qtd,qtd_rodar_est:qtdRodar,
        setup_est_min:it.est.setup,prod_est_min:(vel>0?(qtdRodar/vel*60):0),
        desp_setup_est:it.est.desp,desp_prod_est:it.est.despProd,vel_est:vel};
    });
    var ins=await supabaseClient.from('ordem_operacoes').insert(rows);
    if(ins.error)throw ins.error; n++;
    // SNAPSHOT de materia-prima na OS (congela ao definir; nao sobrescreve o que ja tem).
    // Usa o valor ATUAL do cadastro; largura efetiva = larg_substrato do produto.
    // try/catch: degrada se o 21_ (colunas mp_* em ordens) ainda nao foi aplicado.
    if((o.mp_id==null)&&prod.materia_prima_id!=null){
      var _mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(prod.materia_prima_id);})[0];
      // guard (o.mp_id==null) preservado: congela, NAO sobrescreve snapshot existente.
      // Gravacao via RPC transacional (tecnicos em ordens + financeiro na sidecar).
      // Em lote: falha de 1 OS NAO aborta as demais, mas e COLETADA em mpErros e
      // comunicada ao chamador (sem degradacao silenciosa, item 3). rpc() nao lanca.
      if(_mp){ var rr=await supabaseClient.rpc('set_ordem_mp',{p_ordem_id:o.id,p_mp_id:_mp.id,p_mp_nome:_mp.nome,p_mp_largura:(prod.larg_substrato!=null?prod.larg_substrato:_mp.largura_mm),p_mp_valor_m2:_mp.valor_m2,p_mp_icms_pct:_mp.icms_pct,p_mp_ipi_pct:_mp.ipi_pct,p_mp_fornecedor:(_mp.fornecedor||null)}); if(rr&&rr.error){ mpErros.push(o.pedido+'-'+o.item+': '+(rr.error.message||rr.error)); } }
    }
  }
  return {n:n,mpErros:mpErros};
}
// Materializa as OS que ja tem ficha mas ainda nao tem ordem_operacoes (ex.: pedido
// novo chegou por upload DEPOIS da ficha ja estar cadastrada). Sem isso o item fica
// preso em "Em carteira" mesmo tendo ficha. Roda apos o sincronizar_ordens do upload.
async function materializarPendentes(){
  try{
    var aOrd=await lerTabelaCompleta('ordens','id,produto_codigo',['id']);
    var aOps=await lerTabelaCompleta('ordem_operacoes','ordem_id',['ordem_id']);
    var aEt=await lerTabelaCompleta('produto_etapas','produto_codigo',['produto_codigo']);
    if(aOrd.error||aOps.error||aEt.error)return {prods:0,mat:0,mpErros:[]};
    var comOps={}; (aOps.data||[]).forEach(function(o){comOps[o.ordem_id]=true;});
    var temFicha={}; (aEt.data||[]).forEach(function(e){temFicha[e.produto_codigo]=true;});
    var pend={};
    (aOrd.data||[]).forEach(function(o){
      var c=o.produto_codigo;
      if(c&&temFicha[c]&&!comOps[o.id]&&!/^(PR|SE)/i.test(c))pend[c]=true;
    });
    var pas=Object.keys(pend), mat=0, mpErros=[];
    for(var i=0;i<pas.length;i++){ try{ var mr=await materializarProduto(pas[i]); mat+=(mr&&mr.n)||0; if(mr&&mr.mpErros&&mr.mpErros.length)mpErros=mpErros.concat(mr.mpErros); }catch(e){ console.warn('materializarPendentes',pas[i],e); } }
    return {prods:pas.length,mat:mat,mpErros:mpErros};
  }catch(e){ console.warn('materializarPendentes',e); return {prods:0,mat:0,mpErros:[]}; }
}
// Opcoes do select de materia-prima na ficha (so ativas + a atual, mesmo inativa).
function fichaMPOptions(sel){
  var cur=(sel!=null?String(sel):'');
  var opts='<option value="">— sem matéria-prima —</option>';
  (MATERIAS_PRIMAS||[]).forEach(function(mp){
    var isCur=String(mp.id)===cur;
    if(mp.tipo && mp.tipo!=='substrato' && !isCur)return;   // só substratos (e o selecionado atual, p/ não perder)
    if(mp.ativo===false && !isCur)return;
    opts+='<option value="'+apEsc(mp.id)+'"'+(isCur?' selected':'')+'>'+apEsc(mp.nome)+(mp.fornecedor?(' · '+apEsc(mp.fornecedor)):'')+(mp.ativo===false?' (inativo)':'')+'</option>';
  });
  return opts;
}
// Ao escolher uma MP: puxa a largura padrao dela (editavel) e, se o texto de
// substrato estiver vazio, preenche com o nome da MP. Largura fica no PRODUTO.
function fichaMPChange(){
  var sel=document.getElementById('f-mp'); if(!sel)return;
  var mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(sel.value);})[0];
  if(!mp)return;
  if(mp.largura_mm!=null){ var l=document.getElementById('f-lsub'); if(l)l.value=mp.largura_mm; }
}
function fichaRibbonOptions(sel){
  var opts='<option value="">— sem ribbon —</option>';
  (MATERIAS_PRIMAS||[]).filter(function(m){return m.tipo==='ribbon'&&m.ativo!==false;}).forEach(function(m){
    opts+='<option value="'+m.id+'"'+(String(m.id)===String(sel)?' selected':'')+'>'+apEsc(m.nome+(m.fornecedor?(' · '+m.fornecedor):''))+'</option>';
  });
  return opts;
}
// ---- Acabamentos aplicados ao produto (produto_acabamentos) ----
async function carregarFichaAcab(pa){
  if(!window._mpTipoReady)return [];
  if(window._acabClicheReady===undefined){ try{ var pr=await supabaseClient.from('produto_acabamentos').select('cliche_carreiras').limit(1); window._acabClicheReady=!(pr&&pr.error); }catch(e){ window._acabClicheReady=false; } }
  var r=await supabaseClient.from('produto_acabamentos').select('*').eq('produto_codigo',pa).order('ordem');
  if(!r||r.error)return [];
  return (r.data||[]).map(function(a){return {materia_prima_id:a.materia_prima_id,ocupacao:a.ocupacao,fita_larg_mm:a.fita_larg_mm,fita_alt_mm:a.fita_alt_mm,valor_zinco:a.valor_zinco,
    cliche_carreiras:a.cliche_carreiras,cliche_repeticoes:a.cliche_repeticoes,cliche_espaco:a.cliche_espaco,cliche_esqueleto:a.cliche_esqueleto};});
}
function fichaAcabOptions(){ return (MATERIAS_PRIMAS||[]).filter(function(m){return ['verniz','laminacao','stamping'].indexOf(m.tipo)>=0 && m.ativo!==false;}); }
function fichaAcabAddOptions(){ return fichaAcabOptions().map(function(m){return '<option value="'+m.id+'">'+apEsc((MPTIPO_LABEL[m.tipo]||m.tipo)+': '+m.nome+(m.fornecedor?(' · '+m.fornecedor):''))+'</option>';}).join(''); }
function renderFichaAcab(){
  var cont=document.getElementById('f-acab'); if(!cont)return;
  if(!FICHA_ACAB.length){ cont.innerHTML='<div class="ap-hint">Nenhum acabamento aplicado.</div>'; return; }
  cont.innerHTML=FICHA_ACAB.map(function(a,i){
    var mp=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(a.materia_prima_id);})[0]||{};
    var tipo=mp.tipo||'';
    var nome='<b style="min-width:170px">'+apEsc(mp.nome||'(MP removida)')+(mp.fornecedor?(' · '+apEsc(mp.fornecedor)):'')+'</b><span class="ap-chip">'+apEsc(MPTIPO_LABEL[tipo]||tipo)+(mp.gera_cliche?' · clichê':'')+(mp.gera_zinco?' · zinco':'')+'</span>';
    var params='';
    if(tipo==='verniz'&&mp.gera_cliche){ params+='<span class="ap-hint">Ocupação (%)</span><input class="ap-input" type="number" step="0.01" style="width:90px" value="'+apEsc(a.ocupacao!=null?a.ocupacao:0)+'" onchange="FICHA_ACAB['+i+'].ocupacao=parseFloat(this.value)||0">'; }
    if(tipo==='stamping'){
      params+='<span class="ap-hint">Fita L×A (mm)</span><input class="ap-input" type="number" step="0.01" style="width:66px" value="'+apEsc(a.fita_larg_mm!=null?a.fita_larg_mm:'')+'" onchange="FICHA_ACAB['+i+'].fita_larg_mm=parseFloat(this.value)||0"> × <input class="ap-input" type="number" step="0.01" style="width:66px" value="'+apEsc(a.fita_alt_mm!=null?a.fita_alt_mm:'')+'" onchange="FICHA_ACAB['+i+'].fita_alt_mm=parseFloat(this.value)||0">';
      if(mp.gera_zinco){ params+='<span class="ap-hint">Zinco (R$)</span><input class="ap-input" type="number" step="0.01" style="width:90px" value="'+apEsc(a.valor_zinco!=null?a.valor_zinco:0)+'" onchange="FICHA_ACAB['+i+'].valor_zinco=parseFloat(this.value)||0">'; }
    }
    // Layout do CLICHÊ deste acabamento (stamping/verniz localizado). Vazio = usa a geometria do produto.
    var cliche='';
    if(mp.gera_cliche && window._acabClicheReady){
      cliche='<div style="flex-basis:100%;height:0"></div><span class="ap-hint">Clichê deste acabamento — carr</span>'+
        '<input class="ap-input" type="number" min="1" placeholder="produto" style="width:62px" value="'+apEsc(a.cliche_carreiras!=null?a.cliche_carreiras:'')+'" onchange="FICHA_ACAB['+i+'].cliche_carreiras=this.value===\'\'?null:(parseInt(this.value)||null)">'+
        '<span class="ap-hint">rep</span><input class="ap-input" type="number" min="1" placeholder="produto" style="width:62px" value="'+apEsc(a.cliche_repeticoes!=null?a.cliche_repeticoes:'')+'" onchange="FICHA_ACAB['+i+'].cliche_repeticoes=this.value===\'\'?null:(parseInt(this.value)||null)">'+
        '<span class="ap-hint">espaço (mm)</span><input class="ap-input" type="number" step="0.01" placeholder="produto" style="width:76px" value="'+apEsc(a.cliche_espaco!=null?a.cliche_espaco:'')+'" onchange="FICHA_ACAB['+i+'].cliche_espaco=this.value===\'\'?null:(parseFloat(this.value)||0)">'+
        '<span class="ap-hint">esqueleto (mm)</span><input class="ap-input" type="number" step="0.01" placeholder="produto" style="width:76px" value="'+apEsc(a.cliche_esqueleto!=null?a.cliche_esqueleto:'')+'" onchange="FICHA_ACAB['+i+'].cliche_esqueleto=this.value===\'\'?null:(parseFloat(this.value)||0)">';
    }
    return '<div class="f-row" style="margin-bottom:6px;flex-wrap:wrap;gap:8px;align-items:center">'+nome+params+cliche+'<button class="ap-btn-sec" onclick="FICHA_ACAB.splice('+i+',1);renderFichaAcab()">remover</button></div>';
  }).join('');
}
function fichaAddAcab(){
  var sel=document.getElementById('f-nacab'); if(!sel||!sel.value)return;
  var id=Number(sel.value);
  if(FICHA_ACAB.some(function(a){return String(a.materia_prima_id)===String(id);})){ alert('Esse acabamento já foi adicionado.'); return; }
  FICHA_ACAB.push({materia_prima_id:id,ocupacao:0,fita_larg_mm:null,fita_alt_mm:null,valor_zinco:0,cliche_carreiras:null,cliche_repeticoes:null,cliche_espaco:null,cliche_esqueleto:null});
  sel.value=''; renderFichaAcab();
}
// ===================== MOTOR DE CUSTO =====================
var CUSTO_PARAMS=null, CUSTO_HORA_SUB={};
async function carregarCustoHoraSub(){
  try{ var r=await supabaseClient.from('maquinas_sub_custo').select('sub_id,custo_hora');
    CUSTO_HORA_SUB={}; if(r&&!r.error){ (r.data||[]).forEach(function(x){ CUSTO_HORA_SUB[String(x.sub_id)]=Number(x.custo_hora)||0; }); return true; }
    return false; }catch(e){ CUSTO_HORA_SUB={}; return false; }
}
async function atualizarCustoHoraSub(id,val){
  var c=parseFloat(val)||0;
  try{ var r=await supabaseClient.from('maquinas_sub_custo').upsert({sub_id:id,custo_hora:c,atualizado_em:new Date().toISOString()}); if(r.error)throw r.error; CUSTO_HORA_SUB[String(id)]=c; }
  catch(e){ alert('Não foi possível salvar o R$/h.\n'+(e.message||e)); }
}
async function ensureCustoData(force){
  if(window._custoReady && !force) return true;
  try{
    var p=await supabaseClient.from('custo_parametros').select('*').eq('id',1).maybeSingle();
    if(p&&p.error){ window._custoReady=false; return false; }
    CUSTO_PARAMS=(p&&p.data)||{preco_cliche_cm2:0.17,tinta_gramatura:0,tinta_preco_kg:0};
    await carregarCustoHoraSub();
    window._custoReady=true; return true;
  }catch(e){ window._custoReady=false; return false; }
}
function custoGmap(){ var m={}; (MAQUINAS_GRUPOS_DB||[]).forEach(function(g){m[g.nome]=g;}); return m; }
// R$/h do grupo = media das subs com custo_hora>0 (estimativa; o real por OS usaria a sub que rodou)
function custoHoraGrupo(grupoNome){
  var subs=(MAQUINAS_SUB_DB||[]).filter(function(s){return s.grupo===grupoNome;});
  var vals=subs.map(function(s){return Number(CUSTO_HORA_SUB[String(s.id)])||0;}).filter(function(v){return v>0;});
  if(!vals.length)return 0;
  return vals.reduce(function(a,v){return a+v;},0)/vals.length;
}
// sub-maquina de CUSTO escolhida na ficha (e.maquina_custo); null = usa a media do grupo.
function custoSubDaEtapa(e){
  if(e&&e.maquina_custo){ var s=(MAQUINAS_SUB_DB||[]).filter(function(x){return x.grupo===e.grupo&&x.nome===e.maquina_custo;})[0]; if(s)return s; }
  return null;
}
// R$/cm2 do cliche: da MP tipo 'cliche' (valor_m2); fallback ao parametro global.
function custoClichePreco(){
  var mc=(MATERIAS_PRIMAS||[]).filter(function(m){return m.tipo==='cliche'&&m.ativo!==false;})[0];
  return mc?(Number(mc.valor_m2)||0):(Number((CUSTO_PARAMS||{}).preco_cliche_cm2)||0);
}
// Cascata "quanto rodar" por etapa — ESPELHA materializarProduto (nao mexe na producao).
function custoEsts(prod,etapas,conv,qtd,um){
  var gmap=custoGmap();
  var ests=(etapas||[]).map(function(e){ var g=gmap[e.grupo]||{}; return {e:e,g:g,est:estimarEtapa(prod,{qtd:qtd,um:um},g,e,conv)}; });
  for(var i=0;i<ests.length;i++){
    var pct=0,setupNext=0;
    for(var k=i;k<ests.length;k++){ pct+=(Number(ests[k].g.desp_prod_pct)||0)/100; }
    for(var k2=i+1;k2<ests.length;k2++){ if(ests[k2].est.unit===ests[i].est.unit) setupNext+=(Number(ests[k2].est.desp)||0); }
    ests[i].qtdRodar=(Number(ests[i].est.qtd)||0)/Math.max(0.05,1-pct)+setupNext;
  }
  return ests;
}
function custoTintaFlexo(prod,m2){
  // SO a MP de tinta flexo (tipo tinta, sem sub). Sem MP -> 0 (nao usa mais valor global antigo).
  var ft=(MATERIAS_PRIMAS||[]).filter(function(m){return m.tipo==='tinta'&&!m.sub_id&&m.ativo!==false;})[0];
  if(!ft)return 0;
  var gram=Number(ft.gramatura)||0, pkg=Number(ft.preco_kg)||0; // gram em g/m2
  return m2*(gram/1000)*((Number(prod.ocupacao_tinta)||0)/100)*pkg; // NAO multiplica por nº de cores
}
function custoTintaDigital(prod,m2,subIdPref){
  var subId=subIdPref;
  if(!subId){ var digSubs=(MAQUINAS_SUB_DB||[]).filter(function(s){return /digital/i.test(s.grupo||'');}); if(!digSubs.length)return 0; subId=digSubs[0].id; }
  function tintaDe(branca){ return (MATERIAS_PRIMAS||[]).filter(function(m){return m.tipo==='tinta'&&String(m.sub_id)===String(subId)&&(!!m.tinta_branca)===branca&&m.ativo!==false;})[0]; }
  var base=tintaDe(false), br=prod.tinta_branca?tintaDe(true):null;
  return m2*((base?(Number(base.valor_m2)||0):0)+(br?(Number(br.valor_m2)||0):0));
}
// acabamento (MP) -> {tipo_calculo, ...} : laminacao->filme, stamping->stamping, verniz->verniz
function custoAcabsNorm(lista){
  return (lista||[]).map(function(pa){
    var mp=(MATERIAS_PRIMAS||[]).filter(function(x){return String(x.id)===String(pa.materia_prima_id);})[0]; if(!mp)return null;
    var tc=(mp.tipo==='laminacao')?'filme':(mp.tipo==='stamping')?'stamping':'verniz';
    return {nome:mp.nome,tipo_calculo:tc,valor_m2:mp.valor_m2,gramatura:mp.gramatura,preco_kg:mp.preco_kg,setup_m:mp.setup_m,icms_pct:mp.icms_pct,
      gera_cliche:mp.gera_cliche,gera_zinco:mp.gera_zinco,ocupacao:pa.ocupacao,fita_larg_mm:pa.fita_larg_mm,fita_alt_mm:pa.fita_alt_mm,valor_zinco:pa.valor_zinco,
      cliche_carreiras:pa.cliche_carreiras,cliche_repeticoes:pa.cliche_repeticoes,cliche_espaco:pa.cliche_espaco,cliche_esqueleto:pa.cliche_esqueleto};
  }).filter(Boolean);
}
function custoProduto(prod,etapas,conv,acabs,qtd,um){
  prod=prod||{}; acabs=acabs||[];
  var P=CUSTO_PARAMS||{preco_cliche_cm2:0.17,tinta_gramatura:0,tinta_preco_kg:0};
  var tot=(Number(qtd)||0)*fatorConvFicha(conv,um);           // etiquetas liquidas
  var alt=Number(prod.alt_etiqueta)||0, gap=Number(prod.gap_etiqueta)||0, passo=alt+gap;
  var cores=Number(prod.cores)||0, imp=prod.impressao||'flexo';
  var larS=Number(prod.larg_substrato)||0, larE=Number(prod.larg_etiqueta)||0;
  var ests=custoEsts(prod,etapas,conv,qtd,um);
  var impr=null, prm=null;
  for(var i=0;i<ests.length;i++){ var md=(ests[i].g.modo||'fixo'); if(md==='por_cor'&&!impr)impr=ests[i]; if(ests[i].est.unit==='m'&&!prm)prm=ests[i]; }
  var refCarr=Math.max(1,Number(prod.carreiras)||Number((impr||prm||{e:{}}).e.carreiras)||1);
  var refRep=Math.max(1,Number(prod.repeticoes)||Number((impr||prm||{e:{}}).e.repeticoes)||1);
  // metros rodados da 1a etapa em metros = producao c/ cascata (qtdRodar) + o SETUP da
  // propria etapa (qtdRodar ja traz o setup das SEGUINTES; falta o acerto dela mesma).
  var metrosRodar=prm?((Number(prm.qtdRodar)||0)+(Number(prm.est.desp)||0)):0;
  var m2=metrosRodar*(larS/1000);                             // area do substrato rodado (larg. do substrato)
  // ---- FIXOS ----
  var pCliche=custoClichePreco();
  function clicheGeo(carr,rep,esp,esq){ var lc=Math.max(0,Math.floor((larE*carr+esp*(carr-1)+esq)/10)+4); var ac=Math.max(0,Math.round(((alt+gap)*rep)/10)+4); return {lc:lc,ac:ac,area:lc*ac}; }
  var prodGeo=clicheGeo(refCarr,refRep,Number(prod.espaco_carreiras)||0,Number(prod.esqueleto_lateral)||0);
  var corCliche=(prod.chapado||imp!=='flexo')?0:cores;       // digital/sem NAO gera cliche de cor
  var linhas=[];
  var nCliche=0, cCliche=0;
  if(corCliche>0){ var ccCor=prodGeo.area*pCliche*corCliche; nCliche+=corCliche; cCliche+=ccCor; linhas.push({g:'fix',label:'Clichê de cor ('+corCliche+'× · '+apFmt(prodGeo.lc)+'×'+apFmt(prodGeo.ac)+' cm)',tipo:'F',unid:'un',qtd:corCliche,custo:prodGeo.area*pCliche,total:ccCor}); }
  // Cada acabamento que gera clichê (cold stamping / verniz localizado) usa a SUA PROPRIA
  // geometria (carreiras/repeticoes/espaco/esqueleto do acabamento); cai p/ a do produto se vazio.
  acabs.forEach(function(a){ if(!a.gera_cliche)return;
    var carr=Math.max(1,Number(a.cliche_carreiras)||refCarr);
    var rep=Math.max(1,Number(a.cliche_repeticoes)||refRep);
    var esp=(a.cliche_espaco!=null&&a.cliche_espaco!=='')?Number(a.cliche_espaco):(Number(prod.espaco_carreiras)||0);
    var esq=(a.cliche_esqueleto!=null&&a.cliche_esqueleto!=='')?Number(a.cliche_esqueleto):(Number(prod.esqueleto_lateral)||0);
    var gg=clicheGeo(carr,rep,esp,esq); var cc=gg.area*pCliche; nCliche+=1; cCliche+=cc;
    linhas.push({g:'fix',label:'Clichê · '+(a.nome||'acabamento')+' ('+apFmt(gg.lc)+'×'+apFmt(gg.ac)+' cm)',tipo:'F',unid:'un',qtd:1,custo:cc,total:cc});
  });
  var largCm=prodGeo.lc, altCm=prodGeo.ac, areaCliche=prodGeo.area;
  var cFaca=Number(prod.custo_faca)||0;
  var cZinco=acabs.reduce(function(s,a){return s+(a.gera_zinco?(Number(a.valor_zinco)||0):0);},0);
  var fixo=cCliche+cFaca+cZinco;
  if(cFaca>0)linhas.push({g:'fix',label:'Faca',tipo:'F',unid:'un',qtd:1,custo:cFaca,total:cFaca});
  if(cZinco>0)linhas.push({g:'fix',label:'Zinco (hot stamping)',tipo:'F',unid:'un',qtd:1,custo:cZinco,total:cZinco});
  // ---- VARIAVEIS ----
  var mp=(prod.materia_prima_id!=null)?(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(prod.materia_prima_id);})[0]:null;
  var vSub=0; if(mp){ vSub=m2*(Number(mp.valor_m2)||0); if(vSub>0)linhas.push({g:'mat',label:'Substrato · '+mp.nome,tipo:'V',unid:'m²',qtd:m2,custo:Number(mp.valor_m2)||0,total:vSub,icms:vSub*(Number(mp.icms_pct)||0)/100}); } // substrato = BRUTO; icms = credito
  var vHora=0;
  ests.forEach(function(it){
    var sub=custoSubDaEtapa(it.e), gObj=(MAQUINAS_GRUPOS_DB||[]).filter(function(g){return g.nome===it.e.grupo;})[0];
    var gLabel=(gObj&&gObj.display)||it.e.grupo, maqNome=sub?sub.nome:('média '+gLabel), uL=(it.est.unit==='un'?'un':'m');
    var rh=sub?(Number(CUSTO_HORA_SUB[String(sub.id)])||0):custoHoraGrupo(it.e.grupo); if(rh<=0)return;
    var hAc=(Number(it.est.setup)||0)/60, cAc=hAc*rh;   // ACERTO = tempo de setup (min -> h) x R$/h
    if(cAc>0){ vHora+=cAc; linhas.push({g:'fab',label:'Acerto · '+gLabel+' ('+maqNome+') · '+apFmt(Number(it.est.desp)||0)+' '+uL+' · '+fmtMin(Number(it.est.setup)||0),tipo:'F',unid:'h',qtd:hAc,custo:rh,total:cAc}); }
    var vel=sub?(Number(sub.velocidade)||Number(sub.velocidade_pagina)||0):(Number(it.est.vel)||0);
    if(vel>0){ var hPr=(Number(it.qtdRodar)||0)/vel, cPr=hPr*rh;   // EXECUCAO = metros rodar / velocidade
      vHora+=cPr; linhas.push({g:'fab',label:'Execução · '+gLabel+' ('+maqNome+') · '+apFmt(Number(it.qtdRodar)||0)+' '+uL+' · '+fmtMin(hPr*60)+' · '+apFmt(vel)+' '+uL+'/h',tipo:'V',unid:'h',qtd:hPr,custo:rh,total:cPr}); }
  });
  var digEt=null; for(var di=0;di<ests.length;di++){ if(/digital/i.test(ests[di].e.grupo||'')){ digEt=ests[di]; break; } }
  var digSubPref=null; if(digEt){ var dsub=custoSubDaEtapa(digEt.e); if(dsub)digSubPref=dsub.id; }
  var vTinta=(imp==='flexo')?custoTintaFlexo(prod,m2):(imp==='digital')?custoTintaDigital(prod,m2,digSubPref):0;
  if(vTinta>0){ var tmp=(imp==='digital')?(MATERIAS_PRIMAS||[]).filter(function(m){return m.tipo==='tinta'&&digSubPref!=null&&String(m.sub_id)===String(digSubPref)&&!m.tinta_branca&&m.ativo!==false;})[0]:(MATERIAS_PRIMAS||[]).filter(function(m){return m.tipo==='tinta'&&m.sub_id==null&&m.ativo!==false;})[0];
    linhas.push({g:'mat',label:(imp==='digital'?'Insumo digital':'Tinta flexo'),tipo:'V',unid:'m²',qtd:m2,custo:(m2>0?vTinta/m2:0),total:vTinta,icms:vTinta*(tmp?(Number(tmp.icms_pct)||0):0)/100}); }
  var vAcab=0;
  acabs.forEach(function(a){
    var c=0;
    var icmsA=0;
    if(a.tipo_calculo==='filme'){ c=m2*(Number(a.valor_m2)||0); icmsA=c*(Number(a.icms_pct)||0)/100; if(c>0)linhas.push({g:'mat',label:'Laminação · '+a.nome,tipo:'V',unid:'m²',qtd:m2,custo:Number(a.valor_m2)||0,total:c,icms:icmsA}); }
    else if(a.tipo_calculo==='verniz'){ var ocpV=((Number(a.ocupacao)||0)>0?Number(a.ocupacao):100); c=m2*((Number(a.gramatura)||0)/1000)*(ocpV/100)*(Number(a.preco_kg)||0); icmsA=c*(Number(a.icms_pct)||0)/100; if(c>0)linhas.push({g:'mat',label:'Verniz · '+a.nome,tipo:'V',unid:'m²',qtd:m2,custo:(m2>0?c/m2:0),total:c,icms:icmsA}); }
    else if(a.tipo_calculo==='stamping'){ var af=((Number(a.fita_larg_mm)||0)*(Number(a.fita_alt_mm)||0))/1e6; c=af*tot*(Number(a.valor_m2)||0); icmsA=c*(Number(a.icms_pct)||0)/100; if(c>0)linhas.push({g:'mat',label:'Stamping · '+a.nome,tipo:'V',unid:'et',qtd:tot,custo:(tot>0?c/tot:0),total:c,icms:icmsA}); }
    vAcab+=c;
  });
  var vRibbon=0, ribbon=(prod.ribbon_id!=null)?(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(prod.ribbon_id);})[0]:null;
  if(ribbon&&Number(ribbon.comprimento_m)>0){ var cr=Math.max(1,Number(prod.carreiras_ribbon)||1); var metrosRb=(tot/cr)*passo/1000; var rolos=Math.ceil(metrosRb/Number(ribbon.comprimento_m)); vRibbon=rolos*(Number(ribbon.valor_rolo)||0); if(vRibbon>0)linhas.push({g:'mat',label:'Ribbon · '+ribbon.nome+' ('+apFmt(metrosRb)+' m → '+rolos+' rolo(s))',tipo:'V',unid:'rolo',qtd:rolos,custo:Number(ribbon.valor_rolo)||0,total:vRibbon,icms:vRibbon*(Number(ribbon.icms_pct)||0)/100}); }
  var variavel=vSub+vHora+vTinta+vAcab+vRibbon, totalPedido=variavel+fixo;
  var liqMetros=prm?(Number(prm.est.qtd)||0):0, m2Liq=liqMetros*(larS/1000);
  var detalhes={liqMetros:liqMetros,metrosRodar:metrosRodar,m2Liq:m2Liq,m2:m2,perdaM:Math.max(0,metrosRodar-liqMetros),perdaPct:metrosRodar>0?((metrosRodar-liqMetros)/metrosRodar*100):0};
  return {etiquetas:tot,m2:m2,metrosRodar:metrosRodar,linhas:linhas,detalhes:detalhes,
    fixo:{cliche:cCliche,faca:cFaca,zinco:cZinco,total:fixo,nCliche:nCliche,areaCliche:areaCliche,largCm:largCm,altCm:altCm},
    variavel:{substrato:vSub,hora:vHora,tinta:vTinta,acabamentos:vAcab,ribbon:vRibbon,total:variavel},
    totalPedido:totalPedido, varUnit:tot>0?variavel/tot:0, unitComFixo:tot>0?totalPedido/tot:0};
}
function cBRL(v){ return 'R$ '+(Number(v)||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function custoResumoHtml(r,titulo){
  var tot=r.totalPedido||0;
  function pct(v){ return tot>0?apFmt(v/tot*100)+'%':'—'; }
  function sec(nome,g){
    var ls=(r.linhas||[]).filter(function(x){return x.g===g;}); if(!ls.length)return '';
    var sub=ls.reduce(function(a,x){return a+(x.total||0);},0);
    return '<tr class="cs-h"><td class="l" colspan="7">'+apEsc(nome)+'</td></tr>'+ls.map(function(x){
      return '<tr><td class="l">'+apEsc(x.label)+'</td><td>'+x.tipo+'</td><td>'+apEsc(x.unid)+'</td><td>'+apFmt(x.qtd)+'</td><td>'+cBRL(x.custo)+'</td><td>'+cBRL(x.total)+'</td><td>'+pct(x.total)+'</td></tr>';
    }).join('')+'<tr class="cs-s"><td class="l">Subtotal '+apEsc(nome)+'</td><td colspan="4"></td><td>'+cBRL(sub)+'</td><td>'+pct(sub)+'</td></tr>';
  }
  var icmsLs=(r.linhas||[]).filter(function(x){return x.g==='mat'&&(x.icms||0)>0;});
  var creditoICMS=icmsLs.reduce(function(a,x){return a+(x.icms||0);},0);
  function secICMS(){
    if(!icmsLs.length)return '';
    return '<tr class="cs-h"><td class="l" colspan="7">Deduções (crédito de ICMS)</td></tr>'+icmsLs.map(function(x){
      return '<tr><td class="l">Crédito ICMS · '+apEsc(x.label)+'</td><td></td><td></td><td></td><td></td><td>-'+cBRL(x.icms)+'</td><td></td></tr>';
    }).join('')+'<tr class="cs-s"><td class="l">Subtotal crédito ICMS</td><td colspan="4"></td><td>-'+cBRL(creditoICMS)+'</td><td></td></tr>';
  }
  var liq=(r.totalPedido||0)-creditoICMS;
  var d=r.detalhes||{};
  return '<style>.csT{width:100%;border-collapse:collapse;font-size:12px}.csT td,.csT th{padding:3px 7px;text-align:right;border-bottom:1px solid var(--border)}.csT td.l,.csT th.l{text-align:left}.csT .cs-h td{background:var(--bg,rgba(0,0,0,.04));font-weight:700;color:var(--text3);text-transform:uppercase;font-size:11px}.csT .cs-s td{font-weight:700}.csT .cs-t td{font-weight:800;border-top:2px solid var(--border)}</style>'+
    '<div class="f-sub">'+apEsc(titulo||'Custo')+'</div>'+
    '<div style="overflow-x:auto"><table class="csT">'+
    '<thead><tr><th class="l">Descrição</th><th>Tipo</th><th>Un.</th><th>Qtd</th><th>R$ unit.</th><th>Total</th><th>%</th></tr></thead><tbody>'+
    sec('Fabricação','fab')+sec('Materiais','mat')+secICMS()+sec('Fixos (1×/pedido)','fix')+
    '<tr class="cs-t"><td class="l">Custo total do pedido (bruto)</td><td colspan="4"></td><td>'+cBRL(r.totalPedido)+'</td><td>100%</td></tr>'+
    (creditoICMS>0?('<tr class="cs-t"><td class="l">Custo líquido (após crédito ICMS)</td><td colspan="4"></td><td>'+cBRL(liq)+'</td><td></td></tr>'):'')+
    '<tr class="cs-s"><td class="l">Unitário (c/ fixo diluído'+(creditoICMS>0?', líquido':'')+')</td><td colspan="4"></td><td>'+cBRL(tot>0?(liq/r.etiquetas):0)+'</td><td></td></tr>'+
    '<tr><td class="l">Variável por unidade</td><td colspan="4"></td><td>'+cBRL(r.varUnit)+'</td><td></td></tr>'+
    '</tbody></table></div>'+
    '<div class="ap-hint" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:16px">'+
      '<span>Etiquetas: <b>'+apFmt(r.etiquetas)+'</b></span>'+
      '<span>Metros líq./rodado: <b>'+apFmt(d.liqMetros)+'</b> / <b>'+apFmt(d.metrosRodar)+'</b></span>'+
      '<span>m² líq./rodado: <b>'+apFmt(d.m2Liq)+'</b> / <b>'+apFmt(d.m2)+'</b></span>'+
      '<span>Perda: <b>'+apFmt(d.perdaM)+' m</b> (<b>'+apFmt(d.perdaPct)+'%</b>)</span>'+
    '</div>';
}
function prodFromFicha(){
  function gv(id){ var e=document.getElementById(id); return e?e.value:''; }
  return { codigo_pa:FICHA_PA, descricao:fval('f-desc'),
    larg_substrato:fnum('f-lsub'), larg_etiqueta:fnum('f-let'), alt_etiqueta:fnum('f-aet'), gap_etiqueta:fnum('f-gap'),
    cores:fnum('f-cores'), impressao:(gv('f-imp')||'flexo'),
    carreiras:parseInt(fnum('f-carr'))||1, repeticoes:parseInt(fnum('f-rep'))||1,
    espaco_carreiras:fnum('f-espcarr'), esqueleto_lateral:fnum('f-esq'), chapado:!!(document.getElementById('f-chapado')||{}).checked,
    ocupacao_tinta:fnum('f-ocup'), custo_faca:fnum('f-faca'), tinta_branca:!!(document.getElementById('f-branca')||{}).checked,
    materia_prima_id:gv('f-mp')?Number(gv('f-mp')):null, ribbon_id:gv('f-ribbon')?Number(gv('f-ribbon')):null,
    carreiras_ribbon:parseInt(fnum('f-carrib'))||1 };
}
async function custoFichaPreview(){
  var box=document.getElementById('f-custo-prev'); if(box)box.innerHTML='<div class="ap-hint">Calculando…</div>';
  await ensureCustoData();
  var prod=prodFromFicha(), acabs=custoAcabsNorm(FICHA_ACAB);
  var r=custoProduto(prod,FICHA_ROTEIRO,FICHA_CONV,acabs,1000,'UN');
  if(box)box.innerHTML=custoResumoHtml(r,'Prévia de custo · 1.000 etiquetas')+'<div class="ap-hint" style="margin-top:4px">hora-máquina usa o R$/h por sub (aba Máquinas). Calcula sobre o estado atual do formulário.</div>';
}
// ---- Aba Custo: parametros globais + simulador ----
async function renderCusto(){
  var el=document.getElementById('custo-conteudo'); if(!el)return;
  if(!window._mpTipoReady){ el.innerHTML='<div class="ap-hint">Aplique o 31_custo_mp.sql e recarregue para liberar os custos.</div>'; return; }
  el.innerHTML=loadingHtml();
  await ensureCustoData(true);
  var pode=!!window._podeEditar, P=CUSTO_PARAMS||{}, ro=pode?'':' disabled';
  var card='background:var(--card);border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:12px';
  var grid='display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px';
  var lab='display:flex;flex-direction:column;font-size:12px;color:var(--text3);gap:3px';
  var inp='padding:7px 9px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:13px';
  SIM_PRODS=(await supabaseClient.from('produtos').select('codigo_pa,descricao').order('codigo_pa')).data||[];
  el.innerHTML=
    '<div class="ap-hint" style="margin-bottom:10px">Clichê, tinta, substrato, laminação, ribbon e acabamentos são cadastrados nas <b>Matérias-primas</b> (por tipo). O <b>R$/h por sub-máquina</b> fica em <b>Máquinas</b>; a <b>sub-máquina de custo</b> por etapa é definida na <b>ficha</b> do produto.</div>'+
    '<div style="'+card+'"><div style="font-weight:600;margin-bottom:8px">Simulador de custo e margem</div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'+
        '<input id="sim-pa" autocomplete="off" placeholder="digite o código ou a descrição" style="'+inp+';min-width:300px" oninput="simPaBusca()">'+
        '<input type="hidden" id="sim-pa-cod">'+
        '<input id="sim-qtd" style="'+inp+';width:110px" type="number" value="1000" onchange="custoSimular()"><select id="sim-um" style="'+inp+';width:90px" onchange="custoSimular()"><option>UN</option><option>MI</option></select>'+
        '<span id="sim-cli-wrap"></span>'+
        '<button class="btn-primary" onclick="custoSimular()">Calcular</button></div>'+
      '<div id="sim-pa-res" style="display:none;margin-top:6px;max-height:260px;overflow:auto;border:1px solid var(--border);border-radius:8px;background:var(--card);max-width:520px"></div>'+
      '<div class="ap-hint" style="margin-top:6px">Digite para buscar o produto; escolha um cliente para ver preço, impostos e margem (preços no botão <b>Clientes/Preços</b> da ficha).</div>'+
      '<div id="sim-res" style="margin-top:10px"></div></div>';
}
async function salvarCustoParam(campo,val){
  if(!window._podeEditar)return;
  var p={}; p[campo]=parseFloat(val)||0; p.atualizado_em=new Date().toISOString();
  try{ var r=await supabaseClient.from('custo_parametros').update(p).eq('id',1); if(r.error)throw r.error; if(CUSTO_PARAMS)CUSTO_PARAMS[campo]=p[campo]; }
  catch(e){ alert('Não foi possível salvar o parâmetro.\n'+(e.message||e)); }
}
// Simulador UNIFICADO de custo + margem (produto x cliente). Carrega os dados do produto
// (e os vinculos de preco) ao escolher o produto; recalcula custo ao mudar qtd/UM e a
// margem ao escolher o cliente. O painel e UM so: custo detalhado -> impostos -> margem.
var MARGEM={pa:'',prod:null,etapas:[],conv:[],acab:[],vinc:[]};
var SIM_PRODS=[];
function custoCliLabel(cod){ var nm=cliFantasiaPlain(cod); return cod+(nm?(' · '+nm):''); }
function simPaBuscaHide(){ var r=document.getElementById('sim-pa-res'); if(r)r.style.display='none'; }
function simPaBusca(){
  var inp=document.getElementById('sim-pa'), res=document.getElementById('sim-pa-res'), h=document.getElementById('sim-pa-cod'); if(!inp||!res)return;
  if(h)h.value='';
  var q=(inp.value||'').toLowerCase().trim();
  var lista=SIM_PRODS||[];
  if(q)lista=lista.filter(function(p){ return (''+(p.codigo_pa||'')).toLowerCase().indexOf(q)>=0 || (''+(p.descricao||'')).toLowerCase().indexOf(q)>=0; });
  lista=lista.slice(0,40);
  if(!q||!lista.length){ res.style.display='none'; res.innerHTML=''; return; }
  res.innerHTML=lista.map(function(p){ var lab=p.codigo_pa+' · '+(p.descricao||''); return '<div style="padding:6px 9px;cursor:pointer;border-bottom:1px solid var(--border);font-size:13px" onmousedown="simPaPick('+jsAttr(String(p.codigo_pa))+','+jsAttr(lab)+')">'+apEsc(lab)+'</div>'; }).join('');
  res.style.display='block';
}
function simPaPick(cod,lab){ var inp=document.getElementById('sim-pa'), h=document.getElementById('sim-pa-cod'), res=document.getElementById('sim-pa-res'); if(inp)inp.value=lab; if(h)h.value=cod; if(res){res.style.display='none';res.innerHTML='';} custoCarregarProduto(); }
async function custoCarregarProduto(){
  var cod=((document.getElementById('sim-pa-cod')||{}).value||'').trim();
  var raw=((document.getElementById('sim-pa')||{}).value)||''; var pa=cod||raw.split(' · ')[0].trim();
  var wrap=document.getElementById('sim-cli-wrap'), res=document.getElementById('sim-res');
  if(res)res.innerHTML='';
  if(!pa){ if(wrap)wrap.innerHTML=''; MARGEM={pa:'',prod:null,etapas:[],conv:[],acab:[],vinc:[]}; return; }
  if(wrap)wrap.innerHTML='<span class="ap-hint" style="align-self:center">carregando…</span>';
  try{
    await ensureCustoData(); await ensureImpostos();
    MARGEM.pa=pa;
    MARGEM.prod=(await supabaseClient.from('produtos').select('*').eq('codigo_pa',pa).maybeSingle()).data||{};
    MARGEM.etapas=(await supabaseClient.from('produto_etapas').select('*').eq('produto_codigo',pa).order('ordem')).data||[];
    MARGEM.conv=(await supabaseClient.from('produto_conversoes').select('*').eq('produto_codigo',pa)).data||[];
    MARGEM.acab=custoAcabsNorm(await carregarFichaAcab(pa));
    // UM do simulador = UN/MI + as conversões da ficha (ex.: ROLO, CX)
    var umsel=document.getElementById('sim-um');
    if(umsel){ var cur=umsel.value||'UN', us=['UN','MI']; (MARGEM.conv||[]).forEach(function(c){var u=(c.um||'').toUpperCase(); if(u&&us.indexOf(u)<0)us.push(u);}); if(us.indexOf(cur)<0)cur='UN'; umsel.innerHTML=us.map(function(u){return '<option'+(u===cur?' selected':'')+'>'+apEsc(u)+'</option>';}).join(''); }
    if(!(CLIENTES_FISCAL&&CLIENTES_FISCAL.length)){ var rc=await supabaseClient.from('clientes_fiscal').select('*').order('nome'); if(!rc.error)CLIENTES_FISCAL=rc.data||[]; }
    var rv=await supabaseClient.from('produto_preco_cliente').select('*').eq('produto_codigo',pa).order('id'); MARGEM.vinc=(rv&&!rv.error&&rv.data)||[];
    var inp='padding:7px 9px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:13px';
    if(MARGEM.vinc.length){
      wrap.innerHTML='<select id="sim-cli" style="'+inp+';min-width:240px" onchange="custoSimular()"><option value="">— só custo —</option>'+MARGEM.vinc.map(function(v,i){return '<option value="'+i+'">'+apEsc(custoCliLabel(v.cliente_codigo))+'</option>';}).join('')+'</select>';
    }else{ wrap.innerHTML='<span class="ap-hint" style="align-self:center">sem preço/cliente</span>'; }
    custoSimular();
  }catch(e){ if(wrap)wrap.innerHTML=''; if(res)res.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível carregar.\nAplique 31_ a 35_ e recarregue.\n'+apEsc(e.message||e)+'</div>'; }
}
async function custoSimular(){
  var cod=((document.getElementById('sim-pa-cod')||{}).value||'').trim();
  var raw=((document.getElementById('sim-pa')||{}).value)||''; var pa=cod||raw.split(' · ')[0].trim(); if(!pa){alert('Escolha um produto.');return;}
  if(pa!==MARGEM.pa){ await custoCarregarProduto(); return; }
  var qtd=parseFloat((document.getElementById('sim-qtd')||{}).value)||0, um=(document.getElementById('sim-um')||{}).value||'UN';
  var box=document.getElementById('sim-res'); if(!box)return;
  var r=custoProduto(MARGEM.prod,MARGEM.etapas,MARGEM.conv,MARGEM.acab,qtd,um);
  var html=custoResumoHtml(r,'Custo · '+apEsc(pa)+' · '+apFmt(qtd)+' '+apEsc(um));
  var ci=(document.getElementById('sim-cli')||{}).value;
  if(ci!=='' && ci!=null){ var v=MARGEM.vinc[parseInt(ci)]; if(v)html+=margemBlocoHtml(r,v,qtd,um); }
  box.innerHTML=html;
}
// Bloco de impostos + preco + margem (custo detalhado ja vem acima, via custoResumoHtml).
// Núcleo numérico da margem (reutilizado pelo simulador e pela aba Margem).
// "após os custos" = por dentro sobre o custo; "no final" (+ICMS UF +comissão) = sobre a receita.
function margemCalcNum(custoLiq,receita,comNota,comissaoPct,uf){
  var icmsUF=comNota?(Number((IMPOSTO_UF.filter(function(x){return x.uf===uf;})[0]||{}).icms_pct)||0):0;
  var taxasApos=comNota?IMPOSTO_TAXA.filter(function(t){return t.ativo!==false&&t.posicao==='apos';}):[];
  var taxasFinal=comNota?IMPOSTO_TAXA.filter(function(t){return t.ativo!==false&&t.posicao!=='apos';}):[];
  var apos=taxasApos.reduce(function(a,t){return a+(Number(t.aliquota)||0);},0);
  var finalPct=taxasFinal.reduce(function(a,t){return a+(Number(t.aliquota)||0);},0)+icmsUF+(Number(comissaoPct)||0);
  var ok=(1-apos/100)>0;
  var subtotal1=ok?custoLiq/(1-apos/100):custoLiq;
  var finalTotal=receita*(finalPct/100);
  var resultado=subtotal1+finalTotal;
  return {icmsUF:icmsUF,taxasApos:taxasApos,taxasFinal:taxasFinal,apos:apos,finalPct:finalPct,ok:ok,
    subtotal1:subtotal1,finalTotal:finalTotal,resultado:resultado,margem:receita-resultado,
    margemPct:receita>0?((receita-resultado)/receita*100):0};
}
// R$/h da máquina que REALMENTE rodou (sub de custo), senão média do grupo.
function custoRhDaMaquina(maqNome,grupo){
  if(maqNome){ var sub=(MAQUINAS_SUB_DB||[]).filter(function(s){return String(s.nome)===String(maqNome);})[0];
    if(sub){ var rh=Number((CUSTO_HORA_SUB||{})[String(sub.id)])||0; if(rh>0)return rh; } }
  return (typeof custoHoraGrupo==='function'?custoHoraGrupo(grupo):0)||0;
}
// CUSTO REAL por OS a partir do apontamento (linhas de v_operacao_kpi da OS). Retorna um
// objeto no MESMO formato de custoProduto (linhas/detalhes/totalPedido) p/ renderizar com o
// mesmo custoResumoHtml — mesmo nível de detalhe do estimado. Fabricação = tempo real × R$/h
// da sub que rodou (acerto/execução por máquina); materiais = linhas da ficha escaladas pelos
// metros reais; fixos (clichê/faca/zinco) = da ficha.
// Custo REAL de um item que rodou em LOTE (ver loteCustoReal). Clichê por carreiras do lote (cheio);
// setup/tempo/substrato/materiais/faca rateados por f_i. Substrato = teia do lote (não a ficha).
function custoRealOSLote(prod,etapas,conv,acabs,saldo,um,lote){
  var prodL=Object.assign({},prod,{carreiras:Math.max(1,Number(lote.carrItem)||1)});
  var rEst=custoProduto(prodL,etapas,conv,acabs,saldo,um);
  var fi=Number(lote.fi)||0, lider=lote.lider||{};
  var L=loteCustoReal(lider,fi,lote.largMm,lote.mpValor,lote.mpIcms);
  var rh=custoRhDaMaquina(lider.maquina,lider.grupo);
  var gmap={}; (MAQUINAS_GRUPOS_DB||[]).forEach(function(g){gmap[g.nome]=g;});
  var gLabel=(gmap[lider.grupo]&&gmap[lider.grupo].display)||lider.grupo||'', maqNome=lider.maquina||('média '+gLabel);
  var uL=(lider.unidade_est==='un'?'un':'m'), frac=loteFracLabel(fi);
  var fabLinhas=[], horaReal=0, temReal=false;
  if(rh>0){
    if(L.setupMin>0){ var hS=L.setupMin/60, cS=hS*rh; horaReal+=cS; temReal=true;
      fabLinhas.push({g:'fab',label:'Acerto · '+gLabel+' ('+maqNome+') · '+apFmt(L.setupMetros)+' '+uL+' · '+fmtMin(L.setupMin)+' · '+frac,tipo:'F',unid:'h',qtd:hS,custo:rh,total:cS}); }
    if(L.prodMin>0){ var hP=L.prodMin/60, cP=hP*rh, vel=(Number(lider.prod_real_min)>0)?(L.teiaProd/(Number(lider.prod_real_min)/60)):0; horaReal+=cP; temReal=true;
      fabLinhas.push({g:'fab',label:'Execução · '+gLabel+' ('+maqNome+') · '+apFmt(L.teiaProd)+' '+uL+' (teia) · '+fmtMin(L.prodMin)+' · '+apFmt(vel)+' '+uL+'/h · '+frac,tipo:'V',unid:'h',qtd:hP,custo:rh,total:cP}); }
  }
  var matLinhas=[];
  if(L.subTotal>0){ matLinhas.push({g:'mat',label:'Substrato (teia do lote)'+(lote.mpNome?(' · '+lote.mpNome):'')+' · '+frac,tipo:'V',unid:'m²',qtd:L.subM2,custo:Number(lote.mpValor)||0,total:L.subTotal,icms:L.subIcms}); }
  (rEst.linhas||[]).filter(function(x){return x.g==='mat'&&!/^Substrato/.test(x.label);}).forEach(function(x){
    matLinhas.push({g:'mat',label:x.label+' · '+frac,tipo:x.tipo,unid:x.unid,qtd:(x.qtd||0)*fi,custo:x.custo,total:(x.total||0)*fi,icms:(x.icms||0)*fi}); });
  var mesmoP=(lote.modo==='mesmo_produto');
  var fixoLinhas=[];
  (rEst.linhas||[]).filter(function(x){return x.g==='fix';}).forEach(function(x){
    // apropriação: clichê CHEIO por produto (clichês distintos). mesmo produto: 1 clichê só →
    // rateado por fi (Σ dos itens = 1 clichê), nas carreiras da ficha (carrItem = carreiras da ficha).
    if(/^Clichê/.test(x.label) && !mesmoP) fixoLinhas.push(x);
    else fixoLinhas.push({g:'fix',label:x.label+' · rateado '+frac,tipo:x.tipo,unid:x.unid,qtd:x.qtd,custo:x.custo,total:(x.total||0)*fi}); });
  var linhas=fabLinhas.concat(matLinhas).concat(fixoLinhas);
  var totalPedido=linhas.reduce(function(s,x){return s+(x.total||0);},0);
  var creditoICMS=linhas.reduce(function(s,x){return s+(x.icms||0);},0);
  var fixoTot=fixoLinhas.reduce(function(s,x){return s+(x.total||0);},0);
  var matReal=matLinhas.reduce(function(s,x){return s+(x.total||0);},0);
  var dEst=rEst.detalhes||{}, liqMetros=Number(dEst.liqMetros)||0, metrosReal=L.teiaProd;
  var et=rEst.etiquetas||0;
  var detalhes={liqMetros:liqMetros,metrosRodar:metrosReal,m2Liq:Number(dEst.m2Liq)||0,m2:L.subM2,
    perdaM:Math.max(0,metrosReal-liqMetros),perdaPct:metrosReal>0?((metrosReal-liqMetros)/metrosReal*100):0};
  return {disponivel:(temReal||L.subTotal>0),etiquetas:et,linhas:linhas,detalhes:detalhes,totalPedido:totalPedido,
    fixo:{total:fixoTot},variavel:{total:totalPedido-fixoTot},varUnit:et>0?((totalPedido-fixoTot)/et):0,
    unitComFixo:et>0?(totalPedido/et):0,creditoICMS:creditoICMS,liq:totalPedido-creditoICMS,
    horaReal:horaReal,matReal:matReal,metrosReal:metrosReal,metrosEst:Number(rEst.metrosRodar)||0,ratio:1,rEst:rEst,lote:true,modo:(mesmoP?'mesmo_produto':'apropriacao')};
}
function custoRealOS(prod,etapas,conv,acabs,opsKpi,saldo,um,lote){
  if(lote&&lote.lider){ return custoRealOSLote(prod,etapas,conv,acabs,saldo,um,lote); }
  var rEst=custoProduto(prod,etapas,conv,acabs,saldo,um);
  var fixoLinhas=(rEst.linhas||[]).filter(function(x){return x.g==='fix';});
  var matLinhasEst=(rEst.linhas||[]).filter(function(x){return x.g==='mat';});
  var metrosEst=Number(rEst.metrosRodar)||0;
  var gmap={}; (MAQUINAS_GRUPOS_DB||[]).forEach(function(g){gmap[g.nome]=g;});
  var temReal=false, horaReal=0, fabLinhas=[];
  (opsKpi||[]).forEach(function(o){
    var rh=custoRhDaMaquina(o.maquina,o.grupo); if(rh<=0)return;
    var gLabel=(gmap[o.grupo]&&gmap[o.grupo].display)||o.grupo||'', maqNome=o.maquina||('média '+gLabel);
    var uL=(o.unidade_est==='un'?'un':'m');
    var setMin=kNum(o.setup_real_min), prodMin=kNum(o.prod_real_min), qr=kNum(o.qtd_real), despS=kNum(o.desp_setup_real);
    if(setMin>0){ var h=setMin/60, c=h*rh; horaReal+=c; temReal=true;
      fabLinhas.push({g:'fab',label:'Acerto · '+gLabel+' ('+maqNome+') · '+apFmt(despS)+' '+uL+' · '+fmtMin(setMin),tipo:'F',unid:'h',qtd:h,custo:rh,total:c}); }
    if(prodMin>0){ var h2=prodMin/60, c2=h2*rh, vel=h2>0?(qr/h2):0; horaReal+=c2; temReal=true;
      fabLinhas.push({g:'fab',label:'Execução · '+gLabel+' ('+maqNome+') · '+apFmt(qr)+' '+uL+' · '+fmtMin(prodMin)+' · '+apFmt(vel)+' '+uL+'/h',tipo:'V',unid:'h',qtd:h2,custo:rh,total:c2}); }
  });
  var ref=(typeof kOsMetros==='function')?(kOsMetros(opsKpi||[])||null):null;
  var metrosReal=(ref&&ref.unidade_est==='m')?kNum(ref.qtd_real):0;
  if(metrosReal>0)temReal=true;
  var ratio=(metrosEst>0&&metrosReal>0)?(metrosReal/metrosEst):1;  // materiais escalam pelos metros reais
  var matLinhas=matLinhasEst.map(function(x){return {g:'mat',label:x.label,tipo:x.tipo,unid:x.unid,qtd:(x.qtd||0)*ratio,custo:x.custo,total:(x.total||0)*ratio,icms:(x.icms||0)*ratio};});
  var linhas=fabLinhas.concat(matLinhas).concat(fixoLinhas);
  var totalPedido=linhas.reduce(function(s,x){return s+(x.total||0);},0);
  var creditoICMS=linhas.reduce(function(s,x){return s+(x.icms||0);},0);
  var fixoTot=fixoLinhas.reduce(function(s,x){return s+(x.total||0);},0);
  var matReal=matLinhas.reduce(function(s,x){return s+(x.total||0);},0);
  var larS=Number(prod.larg_substrato)||0, dEst=rEst.detalhes||{};
  var liqMetros=Number(dEst.liqMetros)||0;
  var detalhes={liqMetros:liqMetros,metrosRodar:metrosReal,m2Liq:Number(dEst.m2Liq)||0,m2:metrosReal*(larS/1000),
    perdaM:Math.max(0,metrosReal-liqMetros),perdaPct:metrosReal>0?((metrosReal-liqMetros)/metrosReal*100):0};
  var et=rEst.etiquetas||0;
  return {disponivel:temReal,etiquetas:et,linhas:linhas,detalhes:detalhes,totalPedido:totalPedido,
    fixo:{total:fixoTot},variavel:{total:totalPedido-fixoTot},varUnit:et>0?((totalPedido-fixoTot)/et):0,
    unitComFixo:et>0?(totalPedido/et):0,creditoICMS:creditoICMS,liq:totalPedido-creditoICMS,
    horaReal:horaReal,matReal:matReal,metrosReal:metrosReal,metrosEst:metrosEst,ratio:ratio,rEst:rEst};
}
// Tabela "impostos + preço + margem" (reutilizada pelo simulador e pelo detalhamento da aba Margem).
function margemTabelaHtml(custoLiq,receita,comNota,comissao,uf,receitaLabel,fixo){
  var M=margemCalcNum(custoLiq,receita,comNota,comissao,uf);
  var row=function(lbl,val,strong){ return '<tr'+(strong?' style="font-weight:700"':'')+'><td class="l">'+lbl+'</td><td>'+val+'</td></tr>'; };
  var head='<style>.mgT{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}.mgT td{padding:4px 8px;border-bottom:1px solid var(--border);text-align:right}.mgT td.l{text-align:left}.mgT .h td{background:var(--bg,rgba(0,0,0,.04));font-weight:700;color:var(--text3);text-transform:uppercase;font-size:11px}</style>';
  if(!M.ok){ return head+'<div class="ap-hint" style="margin-top:12px">As alíquotas "após os custos" somam ≥ 100% ('+apFmt(M.apos)+'%). Revise os impostos — não dá para apurar "por dentro".</div>'; }
  var html=head+'<table class="mgT"><tbody>';
  html+=row('Custo líquido (base)', cBRL(custoLiq), true);
  if(!comNota)html+='<tr><td class="l" colspan="2" style="color:var(--text3);font-style:italic">Venda SEM nota — impostos zerados (comissão continua).</td></tr>';
  if(M.taxasApos.length){ html+='<tr class="h"><td class="l" colspan="2">Após os custos (por dentro, sobre o custo)</td></tr>';
    M.taxasApos.forEach(function(t){ html+=row(apEsc(t.nome)+' ('+apFmt(t.aliquota)+'%)', cBRL(M.subtotal1*(Number(t.aliquota)||0)/100)); }); }
  html+='<tr class="h"><td class="l" colspan="2">No final (sobre a receita da venda)</td></tr>';
  M.taxasFinal.forEach(function(t){ html+=row(apEsc(t.nome)+' ('+apFmt(t.aliquota)+'%)', cBRL(receita*(Number(t.aliquota)||0)/100)); });
  if(comNota)html+=row('ICMS '+apEsc(uf||'?')+' ('+apFmt(M.icmsUF)+'%)', cBRL(receita*M.icmsUF/100));
  html+=row('Comissão ('+apFmt(comissao)+'%)', cBRL(receita*(Number(comissao)||0)/100));
  html+=row('Resultado (custo + impostos)', cBRL(M.resultado), true);
  html+='<tr class="h"><td class="l" colspan="2">Preço e margem</td></tr>';
  html+=row('Receita'+(receitaLabel?(' ('+receitaLabel+')'):''), '<b>'+cBRL(receita)+'</b>');
  html+=row('<b>Margem</b>', '<b style="color:'+(M.margem>=0?'var(--accent)':'#c0392b')+'">'+cBRL(M.margem)+' · '+apFmt(M.margemPct)+'%</b>', false);
  if(Number(fixo)>0){ var Msf=margemCalcNum(custoLiq-Number(fixo),receita,comNota,comissao,uf);
    html+=row('<b>Margem sem fixos</b> (desconta clichê/faca/zinco = '+cBRL(fixo)+')', '<b style="color:'+(Msf.margem>=0?'var(--accent)':'#c0392b')+'">'+cBRL(Msf.margem)+' · '+apFmt(Msf.margemPct)+'%</b>', false); }
  html+='</tbody></table>';
  html+='<div class="ap-hint" style="margin-top:6px">PIS/COFINS ("após custos") incide por dentro sobre o custo; os impostos "no final" (ICMS, IRRF, frete, comissão) incidem sobre a receita da venda. IPI fica fora (repassado, não reduz margem). "Margem sem fixos" ignora clichê/faca/zinco — útil p/ item de repetição cujo ferramental já foi cobrado.</div>';
  return html;
}
function margemBlocoHtml(r,v,qtd,um){
  var et=r.etiquetas||0;
  var creditoICMS=(r.linhas||[]).reduce(function(a,x){return a+(x.icms||0);},0);
  var custoLiq=(r.totalPedido||0)-creditoICMS;
  var fatPreco=fatorConvFicha(MARGEM.conv,v.preco_um)||0;
  var unidPreco=fatPreco>0?(et/fatPreco):0;
  var receita=(Number(v.preco)||0)*unidPreco;
  var cli=(CLIENTES_FISCAL||[]).filter(function(x){return String(x.cliente_codigo)===String(v.cliente_codigo);})[0]||{};
  var lbl=cBRL(v.preco)+' / '+apEsc(v.preco_um)+' × '+apFmt(unidPreco)+' '+apEsc(v.preco_um);
  return '<div class="f-sub">Impostos e margem · '+apEsc(custoCliLabel(v.cliente_codigo))+'</div>'+
    margemTabelaHtml(custoLiq,receita,!!v.com_nota,Number(v.comissao_pct)||0,cli.uf||'',lbl,(r.fixo&&r.fixo.total)||0);
}
// ===================== ABA MARGEM (receita do pedido × custo = margem) =====================
// Receita = R$ Un. × saldo do pedido; custo ESTIMADO pela ficha; impostos (ICMS da UF +
// taxas da aba Impostos) + comissão DO PEDIDO; assume COM nota. Margem REAL (custo do
// apontamento) vem na próxima etapa. Agrega por mês (emissão), cliente ou vendedor.
var MR={items:[],loaded:false,skipped:0};
// ===================== DEMANDAS DE MP (substrato/laminação/ribbon a partir dos pedidos em aberto) =====================
// Lê SÓ atributos físicos via views de apoio (v_mp_fisico / v_produto_acab_fisico, ver 44_),
// liberadas a todos os papéis — NUNCA valor/ICMS/IPI/fornecedor. Não usa custoProduto (que
// depende de MATERIAS_PRIMAS, restrita a gestor/editor); a quantidade vem de custoEsts (MP-free).
var DEM={grupos:null,loaded:false,aberto:{},gruposAberto:{},filtroTipo:'',filtroMp:'',filtroLargura:'',filtroBusca:'',filtroEntrega:'',sort:{}};
// Itens já PRODUZIDOS (aguardando faturamento / finalizados): fora da demanda de MP.
// Sinal = o mesmo do painel: todas as etapas finalizadas por apontamento, ou finalizado manual (override).
function demItensFinalizados(){
  var fin={};
  try{ Object.keys(APONT_ESTADO||{}).forEach(function(k){ var e=APONT_ESTADO[k]; if(e&&e.temOps&&e.todasFinalizadas)fin[k]=1; }); }catch(e){}
  try{ Object.keys(OVERRIDES||{}).forEach(function(k){ var o=OVERRIDES[k]; if(o&&o.finalizado_em){ var p=String(k).split('|'); if(p.length>=2)fin[p[0]+'|'+p[1]]=1; } }); }catch(e){}
  return fin;
}
var MPFIS=null, PACFIS=null;
// Quantidade física por OS: M/L rodado (1ª etapa em metro, c/ cascata+setup) e M² (× larg. substrato da ficha).
function demQtd(prod,etapas,conv,saldo,um){
  var alt=Number(prod.alt_etiqueta)||0, gap=Number(prod.gap_etiqueta)||0, passo=alt+gap;
  var larS=Number(prod.larg_substrato)||0;
  var tot=(Number(saldo)||0)*fatorConvFicha(conv,um);
  var ests=custoEsts(prod,etapas,conv,saldo,um), prm=null;
  for(var i=0;i<ests.length;i++){ if(ests[i].est.unit==='m'){prm=ests[i];break;} }
  var metrosRodar=prm?((Number(prm.qtdRodar)||0)+(Number(prm.est.desp)||0)):0;
  return {etiquetas:tot,passo:passo,larg:larS,ml:metrosRodar,m2:metrosRodar*(larS/1000)};
}
// Agrega os pedidos em aberto em grupos de MP. PURA (qtyFn injetável p/ teste).
// qtyFn(prod,etapas,conv,saldo,um,a) -> {etiquetas,passo,larg,ml,m2,subMpId?}. subMpId permite
// que a OS troque o substrato/largura (config da OS); ausente => usa a ficha (materia_prima_id).
function demAgrega(pedidos,prodMap,etpMap,convMap,acabLinks,mpById,qtyFn){
  qtyFn=qtyFn||demQtd;
  var agg={};
  (pedidos||[]).forEach(function(r){
    var pa=produtoCodeBase(r.produto), key=r.pedido+'|'+r.item, a=agg[key];
    if(!a){ a=agg[key]={pedido:r.pedido,item:r.item,pa:pa,produto:r.produto||pa,descricao:r.produto_desc||'',um:r.um||'UN',saldo:0,cliente:r.cliente_nome_origem||'',entrega:null}; }
    a.saldo+=Number(r.saldo)||0;
    // parcelas podem ter datas distintas → fica a MENOR entrega (a que manda na necessidade). ISO 'YYYY-MM-DD' compara como texto.
    if(r.entrega && (!a.entrega || String(r.entrega)<a.entrega)) a.entrega=String(r.entrega);
  });
  var SUB={},LAM={},RIB={};
  function novoItem(a,extra){ var o={cliente:a.cliente,produto:a.produto,pa:a.pa,descricao:a.descricao,pedido:a.pedido,item:a.item,qtdPedido:a.saldo,um:a.um,entrega:a.entrega,ml:0,m2:0}; for(var k in extra)o[k]=extra[k]; return o; }
  function add(bucket,gk,hdr,item){ var g=bucket[gk]; if(!g){ g=bucket[gk]=hdr; g.itens=[]; g.totalML=0; g.totalM2=0; } g.itens.push(item); g.totalML+=item.ml||0; g.totalM2+=item.m2||0; }
  Object.keys(agg).forEach(function(k){
    var a=agg[k], prod=prodMap[a.pa]; if(!prod||!(Number(a.saldo)>0))return;
    var etapas=etpMap[a.pa]||[], conv=convMap[a.pa]||[], q=qtyFn(prod,etapas,conv,a.saldo,a.um,a);
    var subMpId=(q.subMpId!==undefined&&q.subMpId!==null)?q.subMpId:prod.materia_prima_id; // OS pode trocar o substrato
    var lw=Number(q.larg)||Number(prod.larg_substrato)||0; // largura resolvida (override da OS, se houver)
    // SUBSTRATO
    if(subMpId!=null&&q.ml>0){ var mpS=mpById[String(subMpId)]; if(mpS){ var w=lw||Number(mpS.largura_mm)||0; add(SUB,mpS.id+'|'+w,{mpId:mpS.id,nome:mpS.nome,largura:w,tipo:'substrato'},novoItem(a,{ml:q.ml,m2:q.m2})); } }
    // LAMINAÇÃO (produto_acabamentos -> MP tipo laminacao) — M/L e M² IGUAIS ao substrato (mesma teia)
    (acabLinks[a.pa]||[]).forEach(function(mpid){ var mpL=mpById[String(mpid)]; if(!mpL||mpL.tipo!=='laminacao'||!(q.ml>0))return; var w2=lw||Number(mpL.largura_mm)||0; add(LAM,mpL.id+'|'+w2,{mpId:mpL.id,nome:mpL.nome,largura:w2,tipo:'laminacao'},novoItem(a,{ml:q.ml,m2:q.m2})); });
    // RIBBON (produtos.ribbon_id) — M/L da fita; rolos arredondados PARA CIMA por pedido
    if(prod.ribbon_id!=null){ var mpR=mpById[String(prod.ribbon_id)]; if(mpR){ var cr=Math.max(1,Number(prod.carreiras_ribbon)||1), mRb=(q.etiquetas/cr)*q.passo/1000; if(mRb>0){ var g=RIB[mpR.id]; if(!g){ g=RIB[mpR.id]={mpId:mpR.id,nome:mpR.nome,largura:Number(mpR.largura_mm)||0,comprimento_m:Number(mpR.comprimento_m)||0,tipo:'ribbon',itens:[],totalML:0,totalM2:0}; } g.itens.push(novoItem(a,{ml:mRb})); g.totalML+=mRb; } } }
  });
  // Ribbon: rolos INTEIROS por pedido (ceil) e total = soma dos rolos por pedido (compra real).
  function fin(bucket,rib){ return Object.keys(bucket).map(function(k){return bucket[k];}).map(function(g){
      g.itens.sort(function(x,y){return (y.ml||0)-(x.ml||0);});
      if(rib){ var comp=Number(g.comprimento_m)||0; g.totalRolos=0; g.itens.forEach(function(it){ it.rolos=(comp>0)?Math.ceil((Number(it.ml)||0)/comp):0; g.totalRolos+=it.rolos; }); g.itens.sort(function(x,y){return (y.rolos||0)-(x.rolos||0);}); }
      return g;
    }).sort(function(x,y){ return rib?((y.totalRolos||0)-(x.totalRolos||0)):((y.totalML||0)-(x.totalML||0)); }); }
  return {substrato:fin(SUB,false),laminacao:fin(LAM,false),ribbon:fin(RIB,true)};
}
async function demCarregar(){
  if(MPFIS==null){ try{ var rm=await supabaseClient.from('v_mp_fisico').select('*'); if(rm.error){ MPFIS=[]; window._demReady=false; } else { MPFIS=rm.data||[]; window._demReady=true; } }catch(e){ MPFIS=[]; window._demReady=false; } }
  if(PACFIS==null){ try{ var rp=await supabaseClient.from('v_produto_acab_fisico').select('*'); PACFIS=rp.error?[]:(rp.data||[]); }catch(e){ PACFIS=[]; } }
  if(window._demReady===false){ DEM.grupos={substrato:[],laminacao:[],ribbon:[]}; DEM.loaded=true; return; }
  var mpById={}; (MPFIS||[]).forEach(function(m){mpById[String(m.id)]=m;});
  var acabLinks={}; (PACFIS||[]).forEach(function(x){ if(x.materia_prima_id!=null)(acabLinks[x.produto_codigo]=acabLinks[x.produto_codigo]||[]).push(x.materia_prima_id); });
  var prods=(await lerTabelaCompleta('produtos','*',['codigo_pa'])).data||[];
  var etps=(await lerTabelaCompleta('produto_etapas','*',['produto_codigo','ordem'])).data||[];
  var convs=(await lerTabelaCompleta('produto_conversoes','*',['produto_codigo'])).data||[];
  var prodMap={},etpMap={},convMap={};
  prods.forEach(function(p){prodMap[p.codigo_pa]=p;});
  etps.forEach(function(e){(etpMap[e.produto_codigo]=etpMap[e.produto_codigo]||[]).push(e);});
  convs.forEach(function(c){(convMap[c.produto_codigo]=convMap[c.produto_codigo]||[]).push(c);});
  Object.keys(etpMap).forEach(function(k){etpMap[k].sort(function(a,b){return (a.ordem||0)-(b.ordem||0);});});
  // OS materializadas (reflete "Configurações da OS": carreiras/roteiro/largura do substrato).
  // Degrada p/ a ficha quando o papel não lê ordens/ordem_operacoes ou a OS não foi materializada.
  var osByPI={};
  try{
    var ordens=(await lerTabelaCompleta('ordens','id,pedido,item,mp_id,mp_largura_mm',['pedido','item'])).data||[];
    var ops=(await lerTabelaCompleta('ordem_operacoes','ordem_id,qtd_rodar_est,desp_setup_est,unidade_est,etapa_idx',['ordem_id'])).data||[];
    var opsByOrd={}; ops.forEach(function(op){(opsByOrd[op.ordem_id]=opsByOrd[op.ordem_id]||[]).push(op);});
    ordens.forEach(function(o){ osByPI[o.pedido+'|'+o.item]={mpId:o.mp_id,mpLarg:o.mp_largura_mm,ops:opsByOrd[o.id]||[]}; });
  }catch(e){}
  // Resolvedor por OS: usa as OPS (1ª etapa em metro) quando houver; senão a ficha (demQtd).
  function resolver(prod,etapas,conv,saldo,um,a){
    var alt=Number(prod.alt_etiqueta)||0, gap=Number(prod.gap_etiqueta)||0, passo=alt+gap;
    var etiquetas=(Number(saldo)||0)*fatorConvFicha(conv,um);
    var info=osByPI[a.pedido+'|'+a.item];
    if(info&&info.ops&&info.ops.length){
      var ops=info.ops.slice().sort(function(x,y){return (x.etapa_idx||0)-(y.etapa_idx||0);}), prm=null;
      for(var i=0;i<ops.length;i++){ if((ops[i].unidade_est||'')==='m'){prm=ops[i];break;} }
      var ml=prm?((Number(prm.qtd_rodar_est)||0)+(Number(prm.desp_setup_est)||0)):0;
      var larg=Number(info.mpLarg)||Number(prod.larg_substrato)||0;
      return {etiquetas:etiquetas,passo:passo,larg:larg,ml:ml,m2:ml*(larg/1000),subMpId:(info.mpId!=null?info.mpId:prod.materia_prima_id)};
    }
    var q=demQtd(prod,etapas,conv,saldo,um);
    return {etiquetas:q.etiquetas,passo:q.passo,larg:q.larg,ml:q.ml,m2:q.m2,subMpId:prod.materia_prima_id};
  }
  var fin=demItensFinalizados();
  var pedidosAbertos=(RAW.pedidos||[]).filter(function(r){ return !fin[r.pedido+'|'+r.item]; });
  DEM.grupos=demAgrega(pedidosAbertos,prodMap,etpMap,convMap,acabLinks,mpById,resolver); DEM.loaded=true;
}
// Formatação pt-BR: 122.863,91 (sempre 2 casas); demInt p/ inteiros (rolos); demQ p/ qtd (sem ,00).
function demFmt(v){ return (Number(v)||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function demInt(v){ return (Number(v)||0).toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:0}); }
function demQ(v){ return demFmt(v).replace(/,00$/,''); }
function demTipoLabel(t){ return t==='substrato'?'Substrato':t==='laminacao'?'Laminação':t==='ribbon'?'Ribbon':t; }
// Expandir/recolher UMA MP (linha de detalhe).
function demToggle(key){ DEM.aberto[key]=!DEM.aberto[key]; var sub=document.getElementById('dem-sub-'+key), ar=document.getElementById('dem-ar-'+key); if(sub)sub.style.display=DEM.aberto[key]?'':'none'; if(ar)ar.textContent=DEM.aberto[key]?'▾':'▸'; }
// Ordenação por coluna (clique no cabeçalho). Default: maior necessidade primeiro.
function demSortDefault(modo){ return {col:(modo==='ribbon'?'rolos':'ml'),dir:'desc'}; }
function demSortCol(t,col){ var s=DEM.sort[t]; if(s&&s.col===col){ s.dir=(s.dir==='asc'?'desc':'asc'); } else { DEM.sort[t]={col:col,dir:(col==='nome'?'asc':'desc')}; } demPintar(); }
function demSortArrow(t,col,modo){ var s=DEM.sort[t]||demSortDefault(modo); if(s.col!==col)return ' <span class="dem-sar" style="opacity:.28">⇅</span>'; return ' <span class="dem-sar">'+(s.dir==='asc'?'▲':'▼')+'</span>'; }
function demVal(g,col){ return col==='largura'?(Number(g.largura)||0):col==='pedidos'?g.itens.length:col==='m2'?(g.totalM2||0):col==='rolos'?(g.totalRolos||0):(g.totalML||0); }
function demSortGrupos(grupos,modo,t){
  var s=DEM.sort[t]||demSortDefault(modo), dir=(s.dir==='asc'?1:-1), arr=(grupos||[]).slice();
  arr.sort(function(a,b){ var r=(s.col==='nome')?String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'):(demVal(a,s.col)-demVal(b,s.col)); return r*dir; });
  return arr;
}
// Expandir/recolher um GRUPO inteiro (substrato/laminação/ribbon). Default aberto.
function demBlocoAberto(t){ return DEM.gruposAberto[t]!==false; }
function demBlocoToggle(t){ DEM.gruposAberto[t]=(DEM.gruposAberto[t]===false); demPintar(); }
function demSetTipo(v){ DEM.filtroTipo=v||'';
  var g=DEM.grupos||{}, tipos=DEM.filtroTipo?[DEM.filtroTipo]:['substrato','laminacao','ribbon'], okMp=false, okLg=false;
  tipos.forEach(function(tt){(g[tt]||[]).forEach(function(x){ if(x.nome===DEM.filtroMp)okMp=true; if(Math.round(Number(x.largura)||0)===Math.round(Number(DEM.filtroLargura)||0))okLg=true; });});
  if(!okMp)DEM.filtroMp='';          // MP escolhida não existe no novo tipo → limpa
  if(DEM.filtroLargura!==''&&!okLg)DEM.filtroLargura=''; // largura idem
  demPintar();
}
function demSetMp(v){ DEM.filtroMp=v||''; demPintar(); }
function demSetLargura(v){ DEM.filtroLargura=(v===''||v==null)?'':v; demPintar(); }
function demSetBusca(v){ DEM.filtroBusca=v||''; demPintarBlocos(); } // só os blocos, p/ não perder o foco do input
function demSetEntrega(v){ DEM.filtroEntrega=v||''; demPintar(); }
// Filtro (reusado pela tela e pelo PDF): Tipo + Matéria-prima (nome exato) + Largura + Busca (substring do nome)
// + Entrega até (POR ITEM: mantém só os pedidos com entrega ≤ data; item sem data fica de fora enquanto ativo).
function demFiltrar(){
  var g=DEM.grupos||{substrato:[],laminacao:[],ribbon:[]}, mp=(DEM.filtroMp||'').toLowerCase();
  var lg=(DEM.filtroLargura===''||DEM.filtroLargura==null)?null:Math.round(Number(DEM.filtroLargura)||0);
  var bus=(DEM.filtroBusca||'').trim().toLowerCase();
  var ent=(DEM.filtroEntrega||''); // 'YYYY-MM-DD' ou ''
  // Recorta os itens de um grupo por entrega ≤ data e recalcula os totais (clona p/ NÃO mutar DEM.grupos).
  function porEntrega(x){
    if(!ent)return x;
    var itens=(x.itens||[]).filter(function(it){ return it.entrega && String(it.entrega)<=ent; });
    if(!itens.length)return null;
    var c={}; for(var k in x)c[k]=x[k];
    c.itens=itens;
    c.totalML=itens.reduce(function(a,it){return a+(Number(it.ml)||0);},0);
    c.totalM2=itens.reduce(function(a,it){return a+(Number(it.m2)||0);},0);
    if(x.totalRolos!==undefined)c.totalRolos=itens.reduce(function(a,it){return a+(Number(it.rolos)||0);},0);
    return c;
  }
  function f(list){ var out=[]; (list||[]).forEach(function(x){
    if(mp && String(x.nome||'').toLowerCase()!==mp)return;
    if(lg!=null && Math.round(Number(x.largura)||0)!==lg)return;
    if(bus && String(x.nome||'').toLowerCase().indexOf(bus)<0)return;
    var c=porEntrega(x); if(c)out.push(c);
  }); return out; }
  return {substrato:f(g.substrato),laminacao:f(g.laminacao),ribbon:f(g.ribbon)};
}
function demMpOptions(){
  var set={}, g=DEM.grupos||{}, t=DEM.filtroTipo, tipos=t?[t]:['substrato','laminacao','ribbon'];
  tipos.forEach(function(t){ (g[t]||[]).forEach(function(x){ if(x.nome)set[x.nome]=1; }); });
  var nomes=Object.keys(set).sort(function(a,b){return a.localeCompare(b,'pt-BR');});
  return '<option value="">Todas</option>'+nomes.map(function(n){return '<option value="'+apEsc(n)+'"'+(DEM.filtroMp===n?' selected':'')+'>'+apEsc(n)+'</option>';}).join('');
}
// Larguras disponíveis (respeita o Tipo escolhido), em mm.
function demLarguraOptions(){
  var set={}, g=DEM.grupos||{}, t=DEM.filtroTipo, tipos=t?[t]:['substrato','laminacao','ribbon'];
  tipos.forEach(function(t){ (g[t]||[]).forEach(function(x){ var w=Math.round(Number(x.largura)||0); if(w>0)set[w]=1; }); });
  var ws=Object.keys(set).map(Number).sort(function(a,b){return a-b;});
  return '<option value="">Todas</option>'+ws.map(function(w){return '<option value="'+w+'"'+(String(DEM.filtroLargura)===String(w)?' selected':'')+'>'+demQ(w)+' mm</option>';}).join('');
}
function demBarHtml(){
  function tOpt(v,l){ return '<option value="'+v+'"'+(DEM.filtroTipo===v?' selected':'')+'>'+apEsc(l)+'</option>'; }
  return '<div class="dem-bar">'+
    '<label>Tipo <select onchange="demSetTipo(this.value)">'+tOpt('','Todos')+tOpt('substrato','Substrato')+tOpt('laminacao','Laminação')+tOpt('ribbon','Ribbon')+'</select></label>'+
    '<label>Matéria-prima <select onchange="demSetMp(this.value)">'+demMpOptions()+'</select></label>'+
    '<label>Largura <select onchange="demSetLargura(this.value)">'+demLarguraOptions()+'</select></label>'+
    '<label>Entrega até <input type="date" value="'+apEsc(DEM.filtroEntrega||'')+'" onchange="demSetEntrega(this.value)"></label>'+
    '<label>Buscar <input type="text" value="'+apEsc(DEM.filtroBusca||'')+'" placeholder="ex.: inkjet" oninput="demSetBusca(this.value)"></label>'+
    '<button class="btn-sec" onclick="demRelatorioPDF(false)">Relatório PDF</button>'+
    '<button class="btn-sec" onclick="demRelatorioPDF(true)">Detalhado (PDF)</button>'+
  '</div>';
}
// Tabela de MPs de um grupo (com expandir por MP). modo: 'ml2' | 'ribbon'.
function demTabelaHtml(grupos,modo,t){
  if(!grupos||!grupos.length)return '<div class="ap-hint" style="margin:4px 0 2px">Nenhuma demanda para o filtro.</div>';
  var ncols=(modo==='ribbon')?4:5;
  grupos=demSortGrupos(grupos,modo,t);
  var rows=grupos.map(function(g){
    var key=apEsc(String(g.tipo)+'_'+String(g.mpId)+'_'+Math.round(Number(g.largura)||0));
    var totG=(modo==='ribbon')
      ? '<td class="num"><b>'+demInt(g.totalRolos)+'</b></td>'
      : '<td class="num"><b>'+demFmt(g.totalML)+'</b></td><td class="num">'+demFmt(g.totalM2)+'</td>';
    var cab='<tr class="dem-g" onclick="demToggle(\''+key+'\')"><td><span id="dem-ar-'+key+'" class="dem-ar">'+(DEM.aberto[key]?'▾':'▸')+'</span> <b>'+apEsc(g.nome||'(sem nome)')+'</b></td><td>'+(Number(g.largura)>0?demQ(g.largura)+' mm':'—')+'</td><td class="num">'+g.itens.length+'</td>'+totG+'</tr>';
    var comp=Number(g.comprimento_m)||0;
    var det=g.itens.map(function(it){
      var c=(modo==='ribbon')
        ? '<td class="num">'+demInt(it.rolos)+'</td>'
        : '<td class="num">'+demFmt(it.ml)+'</td><td class="num">'+demFmt(it.m2)+'</td>';
      return '<tr><td>'+apEsc(it.cliente||'—')+'</td><td>'+apEsc(demProdLabel(it))+'</td><td class="num">'+demQ(it.qtdPedido)+' '+apEsc(it.um||'')+'</td><td>'+apEsc(demEnt(it))+'</td>'+c+'</tr>';
    }).join('');
    var thDet=(modo==='ribbon')?'<th class="num">Rolos</th>':'<th class="num">M/L (m)</th><th class="num">M²</th>';
    var sr='<tr id="dem-sub-'+key+'" style="display:'+(DEM.aberto[key]?'':'none')+'"><td colspan="'+ncols+'" class="dem-subwrap"><table class="dem-sub"><thead><tr><th>Cliente</th><th>Produto</th><th class="num">Qtd pedido</th><th>Entrega</th>'+thDet+'</tr></thead><tbody>'+det+'</tbody></table></td></tr>';
    return cab+sr;
  }).join('');
  var cols=(modo==='ribbon')
    ? [{k:'nome',t:'Matéria-prima'},{k:'largura',t:'Largura'},{k:'pedidos',t:'Pedidos',num:true},{k:'rolos',t:'Rolos',num:true}]
    : [{k:'nome',t:'Matéria-prima'},{k:'largura',t:'Largura'},{k:'pedidos',t:'Pedidos',num:true},{k:'ml',t:'M/L total (m)',num:true},{k:'m2',t:'M² total',num:true}];
  var th=cols.map(function(c){ return '<th class="'+(c.num?'num ':'')+'dem-sortable" onclick="demSortCol(\''+t+'\',\''+c.k+'\')">'+apEsc(c.t)+demSortArrow(t,c.k,modo)+'</th>'; }).join('');
  return '<div class="table-wrap"><table><thead><tr>'+th+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
}
function demBlocoHtml(t,grupos,modo){
  var aberto=demBlocoAberto(t), resumo;
  if(modo==='ribbon'){ var tr=(grupos||[]).reduce(function(a,x){return a+(x.totalRolos||0);},0); resumo=(grupos||[]).length+' MP · '+demInt(tr)+' rolos'; }
  else { var tml=(grupos||[]).reduce(function(a,x){return a+(x.totalML||0);},0), tm2=(grupos||[]).reduce(function(a,x){return a+(x.totalM2||0);},0); resumo=(grupos||[]).length+' MP · '+demFmt(tml)+' m/l · '+demFmt(tm2)+' m²'; }
  var head='<div class="dem-bhead" onclick="demBlocoToggle(\''+t+'\')"><span class="dem-bar-ar">'+(aberto?'▾':'▸')+'</span><h3>'+apEsc(demTipoLabel(t))+'</h3><span class="dem-bresumo">'+apEsc(resumo)+'</span></div>';
  return '<div class="dem-bloco">'+head+(aberto?demTabelaHtml(grupos,modo,t):'')+'</div>';
}
function demBlocosHtml(g){
  var t=DEM.filtroTipo, out='';
  if(!t||t==='substrato') out+=demBlocoHtml('substrato',g.substrato,'ml2');
  if(!t||t==='laminacao') out+=demBlocoHtml('laminacao',g.laminacao,'ml2');
  if(!t||t==='ribbon') out+=demBlocoHtml('ribbon',g.ribbon,'ribbon');
  return out||'<div class="ap-hint">Sem demanda para o filtro.</div>';
}
// Repinta tudo (barra + blocos), p/ a lista de Matéria-prima refletir o filtro de Tipo.
function demPintar(){ var el=document.getElementById('demandas-conteudo'); if(!el)return; el.innerHTML=demBarHtml()+'<div id="dem-blocos">'+demBlocosHtml(demFiltrar())+'</div>'; }
// Repinta SÓ os blocos (sem recriar a barra), p/ a busca não perder o foco/cursor do input.
function demPintarBlocos(){ var el=document.getElementById('dem-blocos'); if(el)el.innerHTML=demBlocosHtml(demFiltrar()); }
// Rótulo do produto no detalhe: PA + descrição SEM o código repetido (produto_desc = "CÓDIGO - descrição").
function demProdLabel(it){ var d=String(it.descricao||'').split(' - ').slice(1).join(' - '); return (it.pa||'')+(d?' · '+d:''); }
// Data de entrega do item (menor entre as parcelas), já em dd/mm/aaaa; '—' quando não há.
function demEnt(it){ return it.entrega?fmtISOData(it.entrega):'—'; }
// det=false: relatório simples (totais por MP). det=true: detalhado (pedidos por MP, como na tela).
function demRelatorioPDF(det){
  if(!DEM.loaded){ alert('Abra a aba e aguarde carregar os dados.'); return; }
  var g=demFiltrar();
  var filtro='<div class="rpt-filtros"><span><b>Tipo:</b> '+apEsc(DEM.filtroTipo?demTipoLabel(DEM.filtroTipo):'Todos')+'</span><span><b>Matéria-prima:</b> '+apEsc(DEM.filtroMp||'Todas')+'</span><span><b>Largura:</b> '+apEsc(DEM.filtroLargura!==''?demQ(DEM.filtroLargura)+' mm':'Todas')+'</span>'+(DEM.filtroEntrega?'<span><b>Entrega até:</b> '+apEsc(fmtISOData(DEM.filtroEntrega))+'</span>':'')+((DEM.filtroBusca||'').trim()?'<span><b>Busca:</b> '+apEsc(DEM.filtroBusca.trim())+'</span>':'')+'</div>';
  function mpHdr(x){ return '<div style="font-weight:700;margin:11px 0 4px">'+apEsc(x.nome||'(sem nome)')+(Number(x.largura)>0?' · '+demQ(x.largura)+' mm':'')+'</div>'; }
  function secMl(tit,list){ if(!list.length)return '';
    if(!det){
      var rows=list.map(function(x){return [x.nome,(Number(x.largura)>0?demQ(x.largura)+' mm':'—'),demInt(x.itens.length),demFmt(x.totalML),demFmt(x.totalM2)];});
      rows.push(['TOTAL','','',demFmt(list.reduce(function(a,x){return a+(x.totalML||0);},0)),demFmt(list.reduce(function(a,x){return a+(x.totalM2||0);},0))]);
      return '<h2>'+apEsc(tit)+'</h2>'+pdfTabela([{t:'Matéria-prima',l:true},{t:'Largura'},{t:'Pedidos'},{t:'M/L total (m)'},{t:'M² total'}],rows);
    }
    var blocos=list.map(function(x){
      var rows=x.itens.map(function(it){return [it.cliente||'—',demProdLabel(it),demQ(it.qtdPedido)+' '+(it.um||''),demEnt(it),demFmt(it.ml),demFmt(it.m2)];});
      rows.push(['TOTAL','','','',demFmt(x.totalML),demFmt(x.totalM2)]);
      return mpHdr(x)+pdfTabela([{t:'Cliente',l:true},{t:'Produto',l:true},{t:'Qtd pedido'},{t:'Entrega'},{t:'M/L (m)'},{t:'M²'}],rows);
    }).join('');
    return '<h2>'+apEsc(tit)+'</h2>'+blocos;
  }
  function secRb(list){ if(!list.length)return '';
    if(!det){
      var rows=list.map(function(x){return [x.nome,(Number(x.largura)>0?demQ(x.largura)+' mm':'—'),demInt(x.itens.length),demInt(x.totalRolos)];});
      rows.push(['TOTAL','','',demInt(list.reduce(function(a,x){return a+(x.totalRolos||0);},0))]);
      return '<h2>Ribbon</h2>'+pdfTabela([{t:'Matéria-prima',l:true},{t:'Largura'},{t:'Pedidos'},{t:'Rolos'}],rows);
    }
    var blocos=list.map(function(x){
      var rows=x.itens.map(function(it){return [it.cliente||'—',demProdLabel(it),demQ(it.qtdPedido)+' '+(it.um||''),demEnt(it),demInt(it.rolos)];});
      rows.push(['TOTAL','','','',demInt(x.totalRolos)]);
      return mpHdr(x)+pdfTabela([{t:'Cliente',l:true},{t:'Produto',l:true},{t:'Qtd pedido'},{t:'Entrega'},{t:'Rolos'}],rows);
    }).join('');
    return '<h2>Ribbon</h2>'+blocos;
  }
  var t=DEM.filtroTipo, corpo=filtro;
  if(!t||t==='substrato')corpo+=secMl('Substrato',demSortGrupos(g.substrato,'ml2','substrato'));
  if(!t||t==='laminacao')corpo+=secMl('Laminação',demSortGrupos(g.laminacao,'ml2','laminacao'));
  if(!t||t==='ribbon')corpo+=secRb(demSortGrupos(g.ribbon,'ribbon','ribbon'));
  if(!g.substrato.length&&!g.laminacao.length&&!g.ribbon.length)corpo+='<div style="font-size:11px;color:#999;padding:6px 0">Sem demanda para o filtro.</div>';
  pdfAbrir('Demandas de Matéria-prima'+(det?' — detalhado':''),'Necessidade a partir dos pedidos em aberto',corpo);
}
function renderDemandasMP(){
  var el=document.getElementById('demandas-conteudo'); if(!el)return;
  if(!perm('ver_demandas')){ el.innerHTML='<div class="ap-hint">Sem permissão.</div>'; return; }
  el.innerHTML=loadingHtml();
  demCarregar().then(function(){
    if(window._demReady===false){ el.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">A aba Demandas de MP precisa das views de apoio.\nAplique o 44_demandas_mp_views.sql no banco e recarregue.</div>'; return; }
    demPintar();
  }).catch(function(e){ el.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível montar as demandas.\n'+apEsc(e&&e.message||e)+'</div>'; });
}
function renderMargemReal(){
  var el=document.getElementById('margem-conteudo'); if(!el)return;
  if(!window._podeEditar){ el.innerHTML='<div class="ap-hint">Sem permissão.</div>'; return; }
  el.innerHTML=loadingHtml();
  mrCarregar().then(mrRenderUI).catch(function(e){ el.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível montar a margem.\nAplique 31_→37_ e recarregue.\n'+apEsc(e&&e.message||e)+'</div>'; });
}
function mrMesLabel(m){ if(!m||m==='—')return 'Sem emissão'; var p=String(m).split('-'); var n=['','jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez']; return (n[parseInt(p[1])]||p[1])+'/'+p[0]; }
function mrMeses(){ var s={}; MR.items.forEach(function(i){s[i.mesKey]=1;}); return Object.keys(s).sort().reverse(); }
function mrUfDiag(){
  var ufs={}; MR.items.forEach(function(i){ var k=i.uf||'(sem UF)'; ufs[k]=(ufs[k]||0)+1; });
  var ks=Object.keys(ufs).sort();
  if(!ks.length)return '';
  var parts=ks.map(function(u){
    if(u==='(sem UF)')return '<b style="color:#c0392b">'+ufs[u]+' sem UF</b>';
    var row=(IMPOSTO_UF||[]).filter(function(x){return x.uf===u;})[0];
    if(!row)return apEsc(u)+'=<span style="color:#c0392b">não cadastrada</span>';
    var p=Number(row.icms_pct)||0;
    return apEsc(u)+'='+apFmt(p)+'%'+(p>0&&p<1?' <span style="color:#c0392b">⚠ parece fração (use '+apFmt(p*100)+')</span>':'');
  });
  return 'ICMS por UF (itens × aba Impostos): '+parts.join(' · ')+'. '+( (IMPOSTO_UF||[]).length?'':'<b style="color:#c0392b">Nenhuma UF cadastrada na aba Impostos.</b>');
}
async function mrCarregar(){
  await ensureCustoData(); await ensureImpostos();
  if(!(CLIENTES_FISCAL&&CLIENTES_FISCAL.length)){ try{var rc=await supabaseClient.from('clientes_fiscal').select('*'); if(!rc.error)CLIENTES_FISCAL=rc.data||[];}catch(e){} }
  var cliMap={}; (CLIENTES_FISCAL||[]).forEach(function(c){cliMap[String(c.cliente_codigo)]=c;});
  var prods=(await lerTabelaCompleta('produtos','*',['codigo_pa'])).data||[];
  var etps=(await lerTabelaCompleta('produto_etapas','*',['produto_codigo','ordem'])).data||[];
  var convs=(await lerTabelaCompleta('produto_conversoes','*',['produto_codigo'])).data||[];
  var acbs=window._mpTipoReady?((await lerTabelaCompleta('produto_acabamentos','*',['produto_codigo','ordem'])).data||[]):[];
  var prodMap={},etpMap={},convMap={},acabMap={};
  prods.forEach(function(p){prodMap[p.codigo_pa]=p;});
  etps.forEach(function(e){(etpMap[e.produto_codigo]=etpMap[e.produto_codigo]||[]).push(e);});
  convs.forEach(function(c){(convMap[c.produto_codigo]=convMap[c.produto_codigo]||[]).push(c);});
  acbs.forEach(function(a){(acabMap[a.produto_codigo]=acabMap[a.produto_codigo]||[]).push(a);});
  Object.keys(etpMap).forEach(function(k){etpMap[k].sort(function(a,b){return (a.ordem||0)-(b.ordem||0);});});
  // preço/comissão/emissão em tabela própria (sensível, RLS gestor/editor) — não em pedidos_abertos
  var precos=(await lerTabelaCompleta('pedidos_precos','*',['pedido','item'])).data||[];
  var precoMap={}; precos.forEach(function(p){precoMap[p.pedido+'|'+p.item]=p;});
  // apontamento (custo REAL): linhas de v_operacao_kpi agrupadas por pedido+item
  var kpiByOs={}, krById={}; try{ var kr=(await lerTabelaCompleta('v_operacao_kpi','*',['pedido','item'])).data||[];
    kr.forEach(function(o){ var k=o.pedido+'|'+o.item; (kpiByOs[k]=kpiByOs[k]||[]).push(o); if(o.operacao_id!=null)krById[o.operacao_id]=o; }); }catch(e){}
  // LOTE: contexto de custo por OS (fração f_i, carreiras do lote, líder da passada e substrato da TEIA).
  // O custo real do item do lote é montado a partir do LÍDER (custoRealOSLote), rateado por carreiras.
  var loteCtxByKey={};
  try{ var LOF=window.LOTE_OF_OP||{}, LLD=window.LOTE_LIDER_OP||{}, LFR=window.LOTE_FRAC||{}, LCA=window.LOTE_CARR||{}, LIN=window.LOTE_INFO||{};
    var subIds={}; Object.keys(kpiByOs).forEach(function(k){ (kpiByOs[k]||[]).forEach(function(o){ var lid=LOF[o.operacao_id]; if(lid!=null&&LIN[lid]&&LIN[lid].subMpId!=null)subIds[LIN[lid].subMpId]=1; }); });
    var mpMap={}, sids=Object.keys(subIds);
    if(sids.length){ try{ var rm=await supabaseClient.from('materias_primas').select('id,nome,valor_m2,icms_pct').in('id',sids); (rm&&!rm.error&&rm.data||[]).forEach(function(m){mpMap[String(m.id)]=m;}); }catch(e){} }
    Object.keys(kpiByOs).forEach(function(k){
      var op=(kpiByOs[k]||[]).filter(function(o){return LOF[o.operacao_id]!=null;})[0]; if(!op)return;
      var lid=LOF[op.operacao_id], lider=krById[LLD[lid]]; if(!lider)return;
      var info=LIN[lid]||{}, mp=mpMap[String(info.subMpId)]||{};
      loteCtxByKey[k]={fi:Number(LFR[op.operacao_id])||0,carrItem:Number(LCA[op.operacao_id])||0,largMm:Number(info.largMm)||0,
        mpValor:Number(mp.valor_m2)||0,mpIcms:Number(mp.icms_pct)||0,mpNome:mp.nome||'',modo:info.modo||'apropriacao',lider:lider}; });
  }catch(e){}
  var agg={};
  (RAW.pedidos||[]).forEach(function(r){
    var pa=produtoCodeBase(r.produto), key=r.pedido+'|'+r.item, a=agg[key];
    if(!a){ a=agg[key]={pedido:r.pedido,item:r.item,pa:pa,descricao:r.produto_desc||'',um:r.um||'UN',saldo:0,cliente_codigo:r.cliente_codigo,cliente_nome_origem:r.cliente_nome_origem||''}; }
    a.saldo+=Number(r.saldo)||0;
  });
  function mrCliNomeLimpo(s){ return (''+(s||'')).replace(/^\s*\d+\s*-\s*/,'').trim(); }
  var items=[],skipped=0;
  Object.keys(agg).forEach(function(k){
    var a=agg[k], prod=prodMap[a.pa], pz=precoMap[k]||{};
    var preco_un=pz.preco_un, comissao_pct=pz.comissao_pct, emissao=pz.emissao;
    var temPreco=(Number(preco_un)>0&&Number(a.saldo)>0);
    if(!prod||!temPreco){ if(temPreco)skipped++; return; }
    var etapas=etpMap[a.pa]||[], conv=convMap[a.pa]||[], acab=custoAcabsNorm(acabMap[a.pa]||[]);
    // Quantidade em etiquetas pela CONVERSÃO DA FICHA (produto_conversoes), na UM do pedido.
    var r=custoProduto(prod,etapas,conv,acab,a.saldo,a.um);
    var creditoICMS=(r.linhas||[]).reduce(function(s,x){return s+(x.icms||0);},0);
    var custoLiq=(r.totalPedido||0)-creditoICMS;
    var receita=(Number(preco_un)||0)*(Number(a.saldo)||0);
    var cli=cliMap[String(a.cliente_codigo)]||{}, uf=(pz.uf||cli.uf||'');
    var M=margemCalcNum(custoLiq,receita,true,comissao_pct,uf);
    var fixo=(r.fixo&&r.fixo.total)||0;
    var Msf=margemCalcNum(custoLiq-fixo,receita,true,comissao_pct,uf);
    var nome=(cli.nome_reduzido||cli.nome||mrCliNomeLimpo(a.cliente_nome_origem)||a.cliente_codigo||'');
    var em=emissao?String(emissao).slice(0,10):'', mesKey=em?em.slice(0,7):'—';
    // custo/margem REAL (apontamento), quando houver
    var real=custoRealOS(prod,etapas,conv,acab,kpiByOs[k]||[],a.saldo,a.um,loteCtxByKey[k]||null);
    var mReal=null,mRealPct=null,resultadoReal=null,custoRealLiq=null;
    if(real.disponivel){ var MR2=margemCalcNum(real.liq,receita,true,comissao_pct,uf); mReal=MR2.margem; mRealPct=MR2.margemPct; resultadoReal=MR2.resultado; custoRealLiq=real.liq; }
    items.push({pedido:a.pedido,item:a.item,pa:a.pa,descricao:a.descricao||(prod.descricao||''),um:a.um,saldo:a.saldo,
      emissao:em,mesKey:mesKey,cliente_codigo:a.cliente_codigo,clienteNome:nome,vendedor:cli.vendedor||'—',uf:uf,
      preco_un:preco_un,comissao_pct:comissao_pct||0,receita:receita,resultadoEst:M.resultado,margemEst:M.margem,margemEstPct:M.margemPct,
      fixo:fixo,margemSemFixo:Msf.margem,margemSemFixoPct:Msf.margemPct,
      realDisp:real.disponivel,custoRealLiq:custoRealLiq,resultadoReal:resultadoReal,margemReal:mReal,margemRealPct:mRealPct,
      realHora:real.horaReal,realMat:real.matReal,realMetros:real.metrosReal});
  });
  MR={items:items,loaded:true,skipped:skipped,maps:{prodMap:prodMap,etpMap:etpMap,convMap:convMap,acabMap:acabMap,cliMap:cliMap},kpiByOs:kpiByOs,loteCtx:loteCtxByKey};
}
function fecharMrDet(){ var o=document.getElementById('modal-mrdet'); if(o)o.style.display='none'; }
function mrDetalhe(id){
  var it=(MR.items||[]).filter(function(x){return (x.pedido+'-'+x.item)===String(id);})[0]; if(!it)return;
  var mp=MR.maps||{}, prod=(mp.prodMap||{})[it.pa];
  if(!prod){ alert('Ficha do produto não encontrada.'); return; }
  var etapas=(mp.etpMap||{})[it.pa]||[], conv=(mp.convMap||{})[it.pa]||[], acab=custoAcabsNorm((mp.acabMap||{})[it.pa]||[]);
  var r=custoProduto(prod,etapas,conv,acab,it.saldo,it.um);
  // diagnóstico da conversão (UM do pedido × conversões da ficha)
  var fat=fatorConvFicha(conv,it.um), convTxt=(conv||[]).map(function(c){return apEsc(c.um)+'='+apFmt(c.fator);}).join(', ')||'nenhuma';
  var achou=(conv||[]).some(function(c){return (c.um||'').toUpperCase().trim()===(''+it.um).toUpperCase().trim();})||['UN','MI','MILHEIRO','UNID'].indexOf((''+it.um).toUpperCase().trim())>=0;
  var diag='<div class="ap-hint" style="margin-bottom:8px'+(achou?'':';color:#c0392b')+'">UM do pedido: <b>'+apEsc(it.um)+'</b> · saldo <b>'+apFmt(it.saldo)+'</b> → fator ficha <b>'+apFmt(fat)+'</b> ⇒ <b>'+apFmt((Number(it.saldo)||0)*fat)+'</b> etiquetas. Conversões da ficha: '+convTxt+(achou?'':' — <b>UM do pedido não encontrada na ficha</b> (cadastre a conversão com esse mesmo nome).')+'</div>';
  var custoLiq=(r.totalPedido||0)-(r.linhas||[]).reduce(function(s,x){return s+(x.icms||0);},0);
  var lbl=cBRL(it.preco_un)+' / '+apEsc(it.um)+' × '+apFmt(it.saldo)+' '+apEsc(it.um);
  // custo/margem REAL (apontamento) desta OS
  var rk=(MR.kpiByOs||{})[it.pedido+'|'+it.item]||[], loteCtx=(MR.loteCtx||{})[it.pedido+'|'+it.item]||null;
  var real=custoRealOS(prod,etapas,conv,acab,rk,it.saldo,it.um,loteCtx);
  var realNota=real.lote?(real.modo==='mesmo_produto'?'Item em LOTE (mesmo produto): 1 corrida, 1 setup; clichê/faca contados 1× e tudo (setup, tempo, substrato da teia, materiais e fixos) rateado pela QUANTIDADE de cada pedido — a soma dos itens do lote = 1 passada.':'Item em LOTE: clichê por produto nas carreiras do lote; setup (tempo+metros), tempo de produção, substrato (da teia do lote) e faca rateados pela ocupação de carreiras — a soma dos itens do lote = 1 passada.'):('Fabricação pelo tempo real × R$/h da sub que rodou; materiais escalados pelos metros reais ('+apFmt(real.metrosReal)+' m vs '+apFmt(real.metrosEst)+' m estimado); fixos iguais à ficha.');
  var realHtml=real.disponivel?(
    '<div class="ap-hint" style="margin-bottom:6px">'+realNota+'</div>'+
    custoResumoHtml(real,'Custo real (apontamento) · '+apEsc(it.pa))+
    '<div class="f-sub" style="margin-top:12px">Impostos e margem (real)</div>'+
    margemTabelaHtml(real.liq,it.receita,true,it.comissao_pct,it.uf,lbl,(real.fixo&&real.fixo.total)||0)
  ):'<div class="ap-hint" style="margin-top:14px">Sem apontamento suficiente para o custo real desta OS.</div>';
  var o=document.getElementById('modal-mrdet');
  if(!o){ o=document.createElement('div'); o.id='modal-mrdet'; o.className='modal-overlay'; o.style.display='none';
    o.onclick=function(ev){ if(ev.target===o)fecharMrDet(); }; document.body.appendChild(o); }
  var head='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px">'+
    '<div><h3 style="margin:0;font-size:16px">Detalhamento · margem</h3>'+
    '<div style="font-size:12px;color:var(--text3)">'+apEsc(it.pa)+(it.descricao?(' · '+apEsc(it.descricao)):'')+' · OS '+apEsc(it.pedido+'-'+it.item)+' · '+apEsc(it.clienteNome)+(it.emissao?(' · emissão '+apEsc(it.emissao)):'')+'</div></div>'+
    '<button class="carr-x" onclick="fecharMrDet()">✕</button></div>';
  var toggle='<div style="display:inline-flex;border:1px solid var(--border);border-radius:8px;overflow:hidden;margin-bottom:10px">'+
    '<button id="mrdet-bt-est" onclick="mrDetModo(\'est\')" style="padding:6px 16px;border:0;background:var(--accent);color:#fff;cursor:pointer;font-size:13px;font-weight:600">Estimado</button>'+
    '<button id="mrdet-bt-real" onclick="mrDetModo(\'real\')" style="padding:6px 16px;border:0;background:var(--card);color:var(--text);cursor:pointer;font-size:13px;font-weight:600">Real</button>'+
  '</div>';
  var estHtml=diag+custoResumoHtml(r,'Custo · '+apEsc(it.pa)+' · '+apFmt(it.saldo)+' '+apEsc(it.um))+
    '<div class="f-sub" style="margin-top:12px">Impostos e margem (estimado pela ficha)</div>'+
    margemTabelaHtml(custoLiq,it.receita,true,it.comissao_pct,it.uf,lbl,(r.fixo&&r.fixo.total)||0);
  o.innerHTML='<div class="modal-box" style="max-width:min(1000px,96vw);width:100%;max-height:92vh;overflow:auto">'+head+toggle+
    '<div id="mrdet-est">'+estHtml+'</div>'+
    '<div id="mrdet-real" style="display:none">'+realHtml+'</div>'+
  '</div>';
  o.style.display='flex';
}
function mrDetModo(m){
  var e=document.getElementById('mrdet-est'), r=document.getElementById('mrdet-real');
  var be=document.getElementById('mrdet-bt-est'), br=document.getElementById('mrdet-bt-real'); if(!e||!r)return;
  var real=(m==='real');
  e.style.display=real?'none':'block'; r.style.display=real?'block':'none';
  if(be){ be.style.background=real?'var(--card)':'var(--accent)'; be.style.color=real?'var(--text)':'#fff'; }
  if(br){ br.style.background=real?'var(--accent)':'var(--card)'; br.style.color=real?'#fff':'var(--text)'; }
}
function mrRenderUI(){
  var el=document.getElementById('margem-conteudo'); if(!el)return;
  if(!MR.items.length){ el.innerHTML='<div class="ap-hint">Nenhum item com ficha + preço ainda. Suba a planilha de pedidos (com <b>R$ Un.</b>, <b>Comissão 1 (%)</b> e <b>Emissão</b>) e cadastre as fichas.'+(MR.skipped?(' <b>'+MR.skipped+'</b> item(ns) com preço mas sem ficha foram ignorados.'):'')+'</div>'; return; }
  var inp='padding:7px 9px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:13px';
  var meses=mrMeses();
  el.innerHTML='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">'+
    '<select id="mr-mes" style="'+inp+'" onchange="mrRender()"><option value="">Todos os meses</option>'+meses.map(function(m){return '<option value="'+apEsc(m)+'">'+apEsc(mrMesLabel(m))+'</option>';}).join('')+'</select>'+
    '<select id="mr-group" style="'+inp+'" onchange="mrRender()"><option value="mes">Agrupar por mês</option><option value="cliente">Agrupar por cliente</option><option value="vendedor">Agrupar por vendedor</option></select>'+
    '<input id="mr-busca" placeholder="buscar cliente/produto/vendedor/pedido" style="'+inp+';min-width:240px" oninput="mrRender()">'+
    (MR.skipped?('<span class="ap-hint">'+MR.skipped+' com preço sem ficha (ignorados)</span>'):'')+
  '</div>'+
    '<div id="mr-diag" class="ap-hint" style="margin-bottom:8px">'+mrUfDiag()+'</div>'+
    '<div id="mr-cards" style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px"></div>'+
    '<div id="mr-agg"></div>'+
    '<div id="mr-itens" style="margin-top:14px"></div>'+
    '<div class="ap-hint" style="margin-top:8px">Margem <b>ESTIMADA</b> = custo pela ficha. Margem <b>REAL</b> = custo pelo apontamento (tempo real × R$/h da sub que rodou + materiais pelos metros reais; fixos da ficha) — só aparece nas OS com apontamento. Receita = R$ Un. × saldo; impostos = ICMS da UF + taxas (aba Impostos) + comissão do pedido; assume COM nota. Abra <b>Detalhar</b> para ver estimado × real lado a lado.</div>';
  mrRender();
}
function mrRender(){
  var mes=(document.getElementById('mr-mes')||{}).value||'', grp=(document.getElementById('mr-group')||{}).value||'mes';
  var q=((document.getElementById('mr-busca')||{}).value||'').toLowerCase().trim();
  var lista=MR.items.filter(function(i){
    if(mes&&i.mesKey!==mes)return false;
    if(q&&![i.clienteNome,i.pa,i.descricao,i.vendedor,(i.pedido+'-'+i.item)].some(function(v){return (''+(v||'')).toLowerCase().indexOf(q)>=0;}))return false;
    return true;
  });
  var tR=0,tC=0,tM=0,tMsf=0,tMr=0,nReal=0; lista.forEach(function(i){tR+=i.receita;tC+=i.resultadoEst;tM+=i.margemEst;tMsf+=i.margemSemFixo; if(i.realDisp){tMr+=i.margemReal;nReal++;}});
  var mPct=tR>0?(tM/tR*100):0, mSfPct=tR>0?(tMsf/tR*100):0;
  var card=function(l,v,c){return '<div style="background:var(--card);border:1px solid var(--border);border-radius:10px;padding:10px 14px;min-width:140px"><div style="font-size:11px;color:var(--text3);text-transform:uppercase">'+l+'</div><div style="font-size:18px;font-weight:700'+(c?';color:'+c:'')+'">'+v+'</div></div>';};
  var cardsEl=document.getElementById('mr-cards'); if(cardsEl)cardsEl.innerHTML=card('Receita',cBRL(tR))+card('Margem estimada',cBRL(tM)+' · '+apFmt(mPct)+'%',tM>=0?'var(--accent)':'#c0392b')+card('Margem s/ fixos',cBRL(tMsf)+' · '+apFmt(mSfPct)+'%',tMsf>=0?'var(--accent)':'#c0392b')+card('Margem real ('+nReal+')',nReal?cBRL(tMr):'—',tMr>=0?'var(--accent)':'#c0392b')+card('Itens',String(lista.length));
  var keyf=grp==='cliente'?function(i){return i.clienteNome;}:grp==='vendedor'?function(i){return i.vendedor;}:function(i){return i.mesKey;};
  var labf=grp==='mes'?mrMesLabel:function(x){return x;};
  var g={}; lista.forEach(function(i){var k=keyf(i)||'—',a=g[k]||(g[k]={r:0,c:0,m:0,msf:0,mr:0,rr:0,n:0}); a.r+=i.receita;a.c+=i.resultadoEst;a.m+=i.margemEst;a.msf+=i.margemSemFixo;a.n++; if(i.realDisp){a.mr+=i.margemReal;a.rr+=i.receita;}});
  var gkeys=Object.keys(g).sort(function(a,b){return grp==='mes'?(a<b?1:-1):(g[b].m-g[a].m);});
  var sty='<style>.mrT{width:100%;border-collapse:collapse;font-size:13px}.mrT td,.mrT th{padding:5px 8px;border-bottom:1px solid var(--border);text-align:right;white-space:nowrap}.mrT td.l,.mrT th.l{text-align:left}.mrT th{color:var(--text3);font-size:11px;text-transform:uppercase}</style>';
  var aggEl=document.getElementById('mr-agg'); if(aggEl)aggEl.innerHTML=sty+'<div class="f-sub">'+(grp==='mes'?'Por mês':grp==='cliente'?'Por cliente':'Por vendedor')+'</div><div style="overflow-x:auto"><table class="mrT"><thead><tr><th class="l">'+(grp==='mes'?'Mês':grp==='cliente'?'Cliente':'Vendedor')+'</th><th>Itens</th><th>Receita</th><th>Margem est.</th><th>%</th><th>Margem s/ fixos</th><th>%</th><th>Margem real</th><th>%</th></tr></thead><tbody>'+
    gkeys.map(function(k){var a=g[k],p=a.r>0?(a.m/a.r*100):0,psf=a.r>0?(a.msf/a.r*100):0,pr=a.rr>0?(a.mr/a.rr*100):0;return '<tr><td class="l">'+apEsc(labf(k))+'</td><td>'+a.n+'</td><td>'+cBRL(a.r)+'</td><td style="color:'+(a.m>=0?'var(--accent)':'#c0392b')+'">'+cBRL(a.m)+'</td><td>'+apFmt(p)+'%</td><td style="color:'+(a.msf>=0?'var(--accent)':'#c0392b')+'">'+cBRL(a.msf)+'</td><td>'+apFmt(psf)+'%</td><td style="color:'+(a.mr>=0?'var(--accent)':'#c0392b')+'">'+(a.rr>0?cBRL(a.mr):'—')+'</td><td>'+(a.rr>0?apFmt(pr)+'%':'—')+'</td></tr>';}).join('')+'</tbody></table></div>';
  var li=lista.slice().sort(function(a,b){return a.margemEstPct-b.margemEstPct;});
  var rows=li.slice(0,400).map(function(i){return '<tr><td class="l">'+apEsc(i.emissao||'—')+'</td><td class="l">'+apEsc(i.pedido+'-'+i.item)+'</td><td class="l">'+apEsc(i.clienteNome)+'</td><td class="l">'+apEsc(i.pa)+'</td><td class="l" style="max-width:240px;overflow:hidden;text-overflow:ellipsis" title="'+apEsc(i.descricao||'')+'">'+apEsc(i.descricao||'—')+'</td><td>'+apFmt(i.saldo)+' '+apEsc(i.um)+'</td><td>'+cBRL(i.receita)+'</td><td style="color:'+(i.margemEst>=0?'var(--accent)':'#c0392b')+'">'+cBRL(i.margemEst)+'</td><td>'+apFmt(i.margemEstPct)+'%</td><td style="color:'+(i.margemSemFixo>=0?'var(--accent)':'#c0392b')+'">'+cBRL(i.margemSemFixo)+'</td><td>'+apFmt(i.margemSemFixoPct)+'%</td><td style="color:'+(i.realDisp&&i.margemReal>=0?'var(--accent)':(i.realDisp?'#c0392b':'var(--text3)'))+'">'+(i.realDisp?cBRL(i.margemReal):'—')+'</td><td>'+(i.realDisp?apFmt(i.margemRealPct)+'%':'—')+'</td><td class="l"><button class="btn-sec" onclick="mrDetalhe('+jsAttr(i.pedido+'-'+i.item)+')">Detalhar</button></td></tr>';}).join('');
  var itEl=document.getElementById('mr-itens'); if(itEl)itEl.innerHTML=sty+'<div class="f-sub">Itens (piores margens primeiro)</div><div style="overflow-x:auto"><table class="mrT"><thead><tr><th class="l">Emissão</th><th class="l">OS</th><th class="l">Cliente</th><th class="l">PA</th><th class="l">Descrição</th><th>Saldo</th><th>Receita</th><th>Margem est.</th><th>%</th><th>Margem s/ fixos</th><th>%</th><th>Margem real</th><th>%</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(li.length>400?('<div class="ap-hint">Mostrando 400 de '+li.length+'.</div>'):'');
}
// ===================== ABA IMPOSTOS (impostos/taxas configuraveis + ICMS por UF) =====================
var IMPOSTO_UF=[], IMPOSTO_TAXA=[];
async function ensureImpostos(){
  try{
    var t=await supabaseClient.from('imposto_taxa').select('*').order('ordem').order('nome');
    var u=await supabaseClient.from('imposto_uf').select('*').order('uf');
    if((t&&t.error)||(u&&u.error))return false;
    IMPOSTO_TAXA=(t&&t.data)||[]; IMPOSTO_UF=(u&&u.data)||[]; return true;
  }catch(e){ return false; }
}
async function renderImpostos(){
  var el=document.getElementById('impostos-conteudo'); if(!el)return;
  var pode=!!window._podeEditar; el.innerHTML=loadingHtml();
  if(!(await ensureImpostos())){ el.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível carregar os impostos.\nAplique o 32_margem.sql + 33_margem_impostos.sql e recarregue.</div>'; return; }
  var card='background:var(--card);border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:12px';
  var inp='padding:7px 9px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:13px', ro=pode?'':' disabled';
  var taxRows=IMPOSTO_TAXA.map(function(t){
    return '<tr><td class="l" style="padding:4px 8px"><input value="'+apEsc(t.nome||'')+'" style="'+inp+';min-width:170px"'+ro+' onchange="itSalvar('+t.id+',\'nome\',this.value)"></td>'+
      '<td style="padding:4px 8px"><input type="number" step="0.01" value="'+apEsc(t.aliquota!=null?t.aliquota:0)+'" style="'+inp+';width:100px"'+ro+' onchange="itSalvar('+t.id+',\'aliquota\',this.value)"></td>'+
      '<td style="padding:4px 8px"><select style="'+inp+';width:140px"'+ro+' onchange="itSalvar('+t.id+',\'posicao\',this.value)"><option value="apos"'+(t.posicao==='apos'?' selected':'')+'>Após os custos</option><option value="final"'+(t.posicao!=='apos'?' selected':'')+'>No final</option></select></td>'+
      '<td class="l" style="padding:4px 8px">'+(pode?('<button class="btn-sec" onclick="itRemover('+t.id+')">✕</button>'):'')+'</td></tr>';
  }).join('');
  var ufRows=IMPOSTO_UF.map(function(x){
    return '<tr><td class="l" style="font-weight:600;padding:4px 8px">'+apEsc(x.uf||'')+'</td>'+
      '<td style="padding:4px 8px"><input type="number" step="0.01" value="'+apEsc(x.icms_pct!=null?x.icms_pct:0)+'" style="'+inp+';width:100px"'+ro+' onchange="impSalvarIcms('+jsAttr(x.uf)+',this.value)"></td>'+
      '<td class="l" style="padding:4px 8px">'+(pode?('<button class="btn-sec" onclick="impRemoverUF('+jsAttr(x.uf)+')">✕</button>'):'')+'</td></tr>';
  }).join('');
  el.innerHTML=
    '<div style="'+card+'"><div style="font-weight:600;margin-bottom:8px">Impostos e taxas <span class="ap-hint" style="font-weight:400">"por dentro"; a posição define a ordem do cálculo</span></div>'+
      '<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:13px"><thead><tr style="color:var(--text3);font-size:11px;text-transform:uppercase"><th class="l" style="text-align:left;padding:4px 8px">Nome</th><th class="l" style="text-align:left;padding:4px 8px">Alíquota (%)</th><th class="l" style="text-align:left;padding:4px 8px">Posição</th><th></th></tr></thead><tbody>'+(taxRows||'<tr><td class="l" colspan="4" style="padding:6px;color:var(--text3)">Nenhum imposto/taxa. Ex.: PIS/COFINS (após custos), IRRF (no final).</td></tr>')+'</tbody></table></div>'+
      (pode?('<div style="display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap"><input id="it-nome" placeholder="Nome (ex.: PIS/COFINS)" style="'+inp+';min-width:180px"><input id="it-aliq" type="number" step="0.01" placeholder="Alíquota %" style="'+inp+';width:120px"><select id="it-pos" style="'+inp+';width:150px"><option value="apos">Após os custos</option><option value="final">No final</option></select><button class="btn-primary" onclick="itAdd()">+ Adicionar</button></div>'):'')+
      '<div class="ap-hint" style="margin-top:6px">Margem = preço − [ custo ÷ (1−Σ "após custos") ÷ (1−Σ "no final" + ICMS da UF + comissão do cliente) ]. IPI fica fora (repassado); "sem nota" zera os impostos (a comissão continua).</div></div>'+
    '<div style="'+card+'"><div style="font-weight:600;margin-bottom:8px">ICMS por UF de destino <span class="ap-hint" style="font-weight:400">saindo de SP · entra "no final"</span></div>'+
      '<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:13px"><thead><tr style="color:var(--text3);font-size:11px;text-transform:uppercase"><th class="l" style="text-align:left;padding:4px 8px">UF</th><th class="l" style="text-align:left;padding:4px 8px">ICMS (%)</th><th></th></tr></thead><tbody>'+(ufRows||'<tr><td class="l" colspan="3" style="padding:6px;color:var(--text3)">Nenhuma UF cadastrada.</td></tr>')+'</tbody></table></div>'+
      (pode?('<div style="display:flex;gap:8px;margin-top:10px;align-items:center"><input id="imp-nova-uf" placeholder="UF" maxlength="2" style="'+inp+';width:70px;text-transform:uppercase"><input id="imp-nova-icms" type="number" step="0.01" placeholder="ICMS %" style="'+inp+';width:110px"><button class="btn-primary" onclick="impAddUF()">+ Adicionar UF</button></div>'):'')+
    '</div>';
}
async function itSalvar(id,campo,val){ if(!window._podeEditar)return;
  var p={atualizado_em:new Date().toISOString()};
  p[campo]=(campo==='aliquota')?(parseFloat(val)||0):((campo==='nome')?String(val).trim():val);
  try{ var r=await supabaseClient.from('imposto_taxa').update(p).eq('id',id); if(r.error)throw r.error; var x=IMPOSTO_TAXA.filter(function(y){return y.id===id;})[0]; if(x)x[campo]=p[campo]; }
  catch(e){ alert('Não foi possível salvar.\n'+(e.message||e)); } }
async function itAdd(){ if(!window._podeEditar)return;
  var nome=((document.getElementById('it-nome')||{}).value||'').trim(), al=parseFloat((document.getElementById('it-aliq')||{}).value)||0, pos=((document.getElementById('it-pos')||{}).value)||'final';
  if(!nome){ alert('Informe o nome do imposto/taxa.'); return; }
  try{ var r=await supabaseClient.from('imposto_taxa').insert({nome:nome,aliquota:al,posicao:pos}); if(r.error)throw r.error; renderImpostos(); }
  catch(e){ alert('Não foi possível adicionar.\n'+(e.message||e)); } }
async function itRemover(id){ if(!window._podeEditar)return; if(!confirm('Remover este imposto/taxa?'))return;
  try{ var r=await supabaseClient.from('imposto_taxa').delete().eq('id',id); if(r.error)throw r.error; renderImpostos(); }
  catch(e){ alert('Não foi possível remover.\n'+(e.message||e)); } }
async function impSalvarIcms(uf,val){ if(!window._podeEditar)return;
  try{ var r=await supabaseClient.from('imposto_uf').update({icms_pct:parseFloat(val)||0,atualizado_em:new Date().toISOString()}).eq('uf',uf); if(r.error)throw r.error; var x=IMPOSTO_UF.filter(function(y){return y.uf===uf;})[0]; if(x)x.icms_pct=parseFloat(val)||0; }
  catch(e){ alert('Não foi possível salvar o ICMS.\n'+(e.message||e)); } }
async function impAddUF(){ if(!window._podeEditar)return;
  var uf=((document.getElementById('imp-nova-uf')||{}).value||'').trim().toUpperCase(), icms=parseFloat((document.getElementById('imp-nova-icms')||{}).value)||0;
  if(uf.length!==2){ alert('Informe a UF (2 letras).'); return; }
  try{ var r=await supabaseClient.from('imposto_uf').upsert({uf:uf,icms_pct:icms,atualizado_em:new Date().toISOString()}); if(r.error)throw r.error; renderImpostos(); }
  catch(e){ alert('Não foi possível adicionar.\n'+(e.message||e)); } }
async function impRemoverUF(uf){ if(!window._podeEditar)return; if(!confirm('Remover a UF '+uf+'?'))return;
  try{ var r=await supabaseClient.from('imposto_uf').delete().eq('uf',uf); if(r.error)throw r.error; renderImpostos(); }
  catch(e){ alert('Não foi possível remover.\n'+(e.message||e)); } }
// ===================== ABA CLIENTES (base fiscal: UF + vendedor) =====================
var CLIENTES_FISCAL=[];
var UF_POR_NOME={'ACRE':'AC','ALAGOAS':'AL','AMAZONAS':'AM','AMAPA':'AP','BAHIA':'BA','CEARA':'CE','DISTRITO FEDERAL':'DF','ESPIRITO SANTO':'ES','GOIAS':'GO','MARANHAO':'MA','MATO GROSSO':'MT','MATO GROSSO DO SUL':'MS','MINAS GERAIS':'MG','PARA':'PA','PARAIBA':'PB','PARANA':'PR','PERNAMBUCO':'PE','PIAUI':'PI','RIO DE JANEIRO':'RJ','RIO GRANDE DO NORTE':'RN','RIO GRANDE DO SUL':'RS','RONDONIA':'RO','RORAIMA':'RR','SANTA CATARINA':'SC','SAO PAULO':'SP','SERGIPE':'SE','TOCANTINS':'TO','EXTERIOR':'EX'};
function ufDeEstado(nome){
  if(nome==null)return '';
  var s=String(nome).trim().toUpperCase();
  if(s.normalize)s=s.normalize('NFD').replace(/[̀-ͯ]/g,'');
  if(UF_POR_NOME[s])return UF_POR_NOME[s];
  return (s.length===2 && /^[A-Z]{2}$/.test(s))?s:'';
}
async function renderClientes(){
  var el=document.getElementById('clientes-conteudo'); if(!el)return;
  el.innerHTML=loadingHtml();
  try{ var r=await supabaseClient.from('clientes_fiscal').select('*').order('nome'); if(r.error)throw r.error; CLIENTES_FISCAL=r.data||[]; renderClientesLista(); }
  catch(e){ el.innerHTML='<div class="ap-hint" style="white-space:pre-wrap">Não foi possível carregar os clientes.\nAplique o 32_margem.sql + 33_margem_impostos.sql e recarregue.\n'+apEsc(e.message||e)+'</div>'; }
}
function renderClientesLista(){
  var el=document.getElementById('clientes-conteudo'); if(!el)return;
  var q=((document.getElementById('cli-busca')||{}).value||'').toLowerCase().trim();
  var lista=(CLIENTES_FISCAL||[]).filter(function(c){ if(!q)return true; return [c.cliente_codigo,c.nome,c.nome_reduzido,c.familia,c.cnpj,c.uf,c.vendedor].some(function(v){return (''+(v||'')).toLowerCase().indexOf(q)>=0;}); });
  var head='<div style="font-size:13px;color:var(--text3);margin-bottom:8px"><b style="color:var(--text);font-size:15px">'+CLIENTES_FISCAL.length+'</b> cliente(s)'+(q?(' · '+lista.length+' no filtro'):'')+'</div>';
  if(!CLIENTES_FISCAL.length){ el.innerHTML=head+'<div class="ap-hint">Nenhum cliente. Use "Importar Excel".</div>'; return; }
  var rows=lista.slice(0,500).map(function(c,i){
    return '<tr><td>'+apEsc(c.cliente_codigo||'')+'</td><td>'+apEsc(c.nome||'')+'</td><td>'+apEsc(c.nome_reduzido||'')+'</td><td>'+apEsc(c.familia||'')+'</td><td>'+apEsc(c.cnpj||'')+'</td><td>'+apEsc(c.uf||'')+'</td><td>'+apEsc(c.vendedor||'')+'</td>'+
      '<td style="text-align:right;white-space:nowrap"><button class="btn-sec" title="Ver itens deste cliente" onclick="cliToggle('+i+','+jsAttr(c.cliente_codigo||'')+')"><span id="cliarw-'+i+'">▸</span></button></td></tr>'+
      '<tr id="clidet-'+i+'" style="display:none"><td colspan="8" style="background:var(--bg3);padding:8px 12px"><div class="cli-det-body"></div></td></tr>';
  }).join('');
  el.innerHTML='<style>#clientes-conteudo td,#clientes-conteudo th{border-bottom:1px solid var(--border);text-align:left;padding:4px 8px;font-size:13px}#clientes-conteudo th{color:var(--text3);font-size:11px;text-transform:uppercase}#clientes-conteudo .cli-det-body table{width:100%;border-collapse:collapse}#clientes-conteudo .cli-det-body th{font-size:10px}</style>'+
    head+'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Código</th><th>Razão social</th><th>Nome reduzido</th><th>Família</th><th>CNPJ</th><th>UF</th><th>Vendedor</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    (lista.length>500?('<div class="ap-hint" style="margin-top:6px">Mostrando 500 de '+lista.length+'. Refine a busca.</div>'):'');
}
// Expande a linha do cliente e carrega (lazy) os PRODUTOS vinculados a ele (produto_preco_cliente),
// que e o "vinculo" feito em Fichas -> Clientes/Precos. Fonte coerente com o codigo de clientes_fiscal
// (as ordens usam o codigo do ERP com zeros a esquerda, ex. 000078, por isso nao casam direto).
function cliPreco(v){ if(v==null||v==='')return '—'; var n=Number(v); if(isNaN(n))return '—'; return 'R$ '+n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:4}); }
async function cliToggle(i,cod){
  var det=document.getElementById('clidet-'+i), arw=document.getElementById('cliarw-'+i);
  if(!det)return;
  if(det.style.display!=='none'){ det.style.display='none'; if(arw)arw.textContent='▸'; return; }
  det.style.display=''; if(arw)arw.textContent='▾';
  var body=det.querySelector('.cli-det-body');
  if(!body||body.getAttribute('data-loaded'))return;
  body.innerHTML=loadingHtml('Carregando itens…');
  try{
    var r=await supabaseClient.from('produto_preco_cliente').select('produto_codigo,preco,preco_um,com_nota,comissao_pct').eq('cliente_codigo',cod).order('produto_codigo');
    if(r.error)throw r.error;
    var its=r.data||[];
    body.setAttribute('data-loaded','1');
    if(!its.length){ body.innerHTML='<div class="ap-hint">Nenhum produto vinculado a este cliente. Vincule em Fichas → Clientes/Preços.</div>'; return; }
    var descMap={};
    try{ var rp=await supabaseClient.from('produtos').select('codigo_pa,descricao').in('codigo_pa',its.map(function(x){return x.produto_codigo;})); (rp.data||[]).forEach(function(p){descMap[p.codigo_pa]=p.descricao||'';}); }catch(e){}
    var linhas=its.map(function(o){
      return '<tr><td style="font-weight:600">'+apEsc(o.produto_codigo||'')+'</td><td>'+apEsc(descMap[o.produto_codigo]||'')+'</td><td style="text-align:center;white-space:nowrap">'+cliPreco(o.preco)+' / '+apEsc(o.preco_um||'MI')+'</td><td style="text-align:center">'+(o.com_nota?'Com nota':'Sem nota')+'</td><td style="text-align:center">'+(o.comissao_pct!=null?(fichaDim(o.comissao_pct)+'%'):'—')+'</td></tr>';
    }).join('');
    body.innerHTML='<div style="font-size:11px;color:var(--text3);margin-bottom:4px">'+its.length+' produto(s) vinculado(s)</div>'+
      '<table><thead><tr><th>Produto</th><th>Descrição</th><th style="text-align:center">Preço</th><th style="text-align:center">Nota</th><th style="text-align:center">Comissão</th></tr></thead><tbody>'+linhas+'</tbody></table>';
  }catch(e){ body.innerHTML='<div class="ap-hint">Erro ao carregar os itens: '+apEsc(e.message||e)+'</div>'; }
}
function importarClientes(input){
  if(!input.files||!input.files[0])return;
  if(!window.XLSX){alert('Biblioteca de Excel não carregou.');return;}
  if(!window._podeEditar){alert('Sem permissão.');return;}
  var reader=new FileReader();
  reader.onload=function(ev){ (async function(){
    try{
      var wb=XLSX.read(new Uint8Array(ev.target.result),{type:'array'});
      var rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});
      mostrarProgresso('Importando clientes…',0);
      // colunas: 0 Codigo,1 Razao Social,2 Nome Reduzido,3 Familia,4 CNPJ,5 Vendedor,6 Estado,7 ICMS | 9 ESTADO(ref),10 ICMS(ref)
      var cli=[], vistos={}, ufMap={};
      for(var i=1;i<rows.length;i++){ var r=rows[i]||[];
        var cod=(''+(r[0]==null?'':r[0])).trim();
        if(cod && !vistos[cod]){ vistos[cod]=1;
          cli.push({cliente_codigo:cod,nome:(''+(r[1]||'')).trim()||null,nome_reduzido:(''+(r[2]||'')).trim()||null,familia:(''+(r[3]||'')).trim()||null,cnpj:(''+(r[4]||'')).trim()||null,vendedor:(''+(r[5]||'')).trim()||null,uf:ufDeEstado(r[6])||null,atualizado_em:new Date().toISOString()}); }
        var euf=ufDeEstado(r[9]); if(euf){ var ic=Number(r[10])||0; ufMap[euf]=ic*(ic<=1?100:1); }
      }
      var ufList=Object.keys(ufMap).map(function(u){return {uf:u,icms_pct:ufMap[u],atualizado_em:new Date().toISOString()};});
      if(ufList.length){ var iu=await supabaseClient.from('imposto_uf').upsert(ufList); if(iu.error)throw iu.error; }
      var ok=0;
      for(var k=0;k<cli.length;k+=200){ var lote=cli.slice(k,k+200); mostrarProgresso('Clientes '+k+' de '+cli.length+'…',k/Math.max(1,cli.length)*100); var r2=await supabaseClient.from('clientes_fiscal').upsert(lote); if(r2.error)throw r2.error; ok+=lote.length; }
      input.value=''; fecharProgresso();
      alert(ok+' cliente(s) e '+ufList.length+' UF(s) de ICMS importados.');
      renderClientes();
    }catch(e){ fecharProgresso(); alert('Erro ao importar.\n'+(e.message||e)); input.value=''; }
  })(); };
  reader.readAsArrayBuffer(input.files[0]);
}
function fichaCustoHtml(p){
  p=p||{};
  return '<div class="f-sub">Custos do produto <span class="ap-hint" style="font-weight:400">campos do cálculo de custo</span></div>'+
    '<div class="f-grid">'+
      '<label class="f-fld">Faca (R$) <span class="ap-hint" style="font-weight:400">fixo por pedido</span><input id="f-faca" type="number" step="0.01" value="'+apEsc(p.custo_faca!=null?p.custo_faca:0)+'"></label>'+
      '<label class="f-fld">Ocupação de tinta (%)<input id="f-ocup" type="number" step="0.01" value="'+apEsc(p.ocupacao_tinta!=null?p.ocupacao_tinta:0)+'"></label>'+
      '<label class="f-fld">Espaço entre carreiras (mm)<input id="f-espcarr" type="number" step="0.01" value="'+apEsc(p.espaco_carreiras!=null?p.espaco_carreiras:0)+'"></label>'+
      '<label class="f-fld">Esqueleto lateral (mm)<input id="f-esq" type="number" step="0.01" value="'+apEsc(p.esqueleto_lateral!=null?p.esqueleto_lateral:0)+'"></label>'+
      '<label class="f-fld">Ribbon<select id="f-ribbon">'+fichaRibbonOptions(p.ribbon_id)+'</select></label>'+
      '<label class="f-fld">Carreiras de ribbon<input id="f-carrib" type="number" min="1" value="'+apEsc(p.carreiras_ribbon!=null?p.carreiras_ribbon:1)+'"></label>'+
      '<label class="f-fld f-chk" style="flex-direction:row;align-items:center;gap:6px"><input id="f-chapado" type="checkbox" '+(p.chapado?'checked':'')+'> Chapado (sem clichê de cor)</label>'+
    '</div>';
}
async function salvarFicha(){
  try{
    var pa=FICHA_PA||((fval('f-pa')||'').trim().toUpperCase());
    if(!pa){ alert('Informe o código (PA) do produto.'); return; }
    FICHA_PA=pa;
    var mpSel=document.getElementById('f-mp'), mpId=(mpSel&&mpSel.value)?Number(mpSel.value):null;
    // substrato (texto) deixou de ser campo editavel: deriva do nome da MP selecionada
    var _mpObj=(MATERIAS_PRIMAS||[]).filter(function(m){return String(m.id)===String(mpId);})[0];
    var prod={codigo_pa:pa,descricao:fval('f-desc').trim(),substrato:(_mpObj?_mpObj.nome:''),
      larg_substrato:fnum('f-lsub'),larg_etiqueta:fnum('f-let'),alt_etiqueta:fnum('f-aet'),
      gap_etiqueta:fnum('f-gap'),cores:fnum('f-cores'),atualizado_em:new Date().toISOString()};
    // so envia materia_prima_id quando o 20_ ja foi aplicado (senao a coluna nao existe)
    if(window._mpReady)prod.materia_prima_id=mpId;
    // etiquetas por rolo (45_) — gate p/ nao quebrar o save antes da migration
    if(window._roloReady){ var _er=document.getElementById('f-erolo'); prod.etiquetas_por_rolo=(_er&&_er.value!=='')?(parseInt(_er.value)||0):null; }
    // campos de custo (ficha unica) — so com o 31_ aplicado (_mpTipoReady)
    if(window._mpTipoReady){
      prod.impressao=((document.getElementById('f-imp')||{}).value)||'flexo';
      prod.carreiras=parseInt(fnum('f-carr'))||1;
      prod.repeticoes=parseInt(fnum('f-rep'))||1;
      prod.custo_faca=fnum('f-faca')||0;
      prod.ocupacao_tinta=fnum('f-ocup')||0;
      prod.espaco_carreiras=fnum('f-espcarr')||0;
      prod.esqueleto_lateral=fnum('f-esq')||0;
      var _rib=document.getElementById('f-ribbon'); prod.ribbon_id=(_rib&&_rib.value)?Number(_rib.value):null;
      prod.carreiras_ribbon=parseInt(fnum('f-carrib'))||1;
      prod.chapado=!!(document.getElementById('f-chapado')||{}).checked;
      prod.tinta_branca=!!(document.getElementById('f-branca')||{}).checked;
    }
    var up=await supabaseClient.from('produtos').upsert(prod); if(up.error)throw up.error;
    await supabaseClient.from('produto_conversoes').delete().eq('produto_codigo',pa);
    if(FICHA_CONV.length){ var ic=await supabaseClient.from('produto_conversoes').insert(FICHA_CONV.filter(function(c){return c.um;}).map(function(c){return {produto_codigo:pa,um:c.um,fator:c.fator};})); if(ic.error)throw ic.error; }
    await supabaseClient.from('produto_etapas').delete().eq('produto_codigo',pa);
    if(FICHA_ROTEIRO.length){ var ie=await supabaseClient.from('produto_etapas').insert(FICHA_ROTEIRO.map(function(e,i){var row={produto_codigo:pa,ordem:i+1,grupo:e.grupo,carreiras:e.carreiras||1,repeticoes:e.repeticoes||1,acab_verniz:!!e.acab_verniz,acab_laminacao:!!e.acab_laminacao}; if(window._mpTipoReady)row.maquina_custo=e.maquina_custo||null; return row;})); if(ie.error)throw ie.error; }
    // acabamentos aplicados (custo) — tabela propria, NAO lida pela producao/painel
    if(window._mpTipoReady){
      await supabaseClient.from('produto_acabamentos').delete().eq('produto_codigo',pa);
      var _ac=FICHA_ACAB.filter(function(a){return a.materia_prima_id;});
      if(_ac.length){ var iac=await supabaseClient.from('produto_acabamentos').insert(_ac.map(function(a,idx){var o={produto_codigo:pa,materia_prima_id:a.materia_prima_id,ocupacao:a.ocupacao||0,fita_larg_mm:a.fita_larg_mm,fita_alt_mm:a.fita_alt_mm,valor_zinco:a.valor_zinco||0,ordem:idx+1}; if(window._acabClicheReady){o.cliche_carreiras=a.cliche_carreiras!=null?a.cliche_carreiras:null;o.cliche_repeticoes=a.cliche_repeticoes!=null?a.cliche_repeticoes:null;o.cliche_espaco=a.cliche_espaco!=null?a.cliche_espaco:null;o.cliche_esqueleto=a.cliche_esqueleto!=null?a.cliche_esqueleto:null;} return o;})); if(iac.error)throw iac.error; }
    }
    var mr=await materializarProduto(pa); var n=(mr&&mr.n)||0;
    fecharFicha();
    if(mr&&mr.mpErros&&mr.mpErros.length){
      alert('Ficha salva e operações materializadas em '+n+' OS.\n\nATENÇÃO (gravação parcial): o CUSTO da matéria-prima NÃO foi gravado em '+mr.mpErros.length+' OS:\n'+mr.mpErros.slice(0,10).join('\n')+(mr.mpErros.length>10?'\n…':'')+'\n\nReabra a configuração dessas OS e salve novamente para registrar o custo.');
    } else {
      alert('Ficha salva. Operações materializadas em '+n+' OS.');
    }
    if(AP_KEY){ var r=ITENS.find(function(x){return x.key===AP_KEY;}); if(r)apCarregar(r); }
    var fv=document.getElementById('fichas-view');
    if(fv&&fv.style.display!=='none')renderFichas();
  }catch(e){ alert('Não foi possível salvar a ficha.\n'+(e.message||e)); }
}

// ===================== ABA FICHAS TÉCNICAS (lista/base de produtos) =====================
var FICHAS_LISTA=[], FICHAS_SEMFICHA=[];
async function renderFichas(){
  var el=document.getElementById('fichas-conteudo'); if(!el)return;
  el.innerHTML=loadingHtml();
  try{
    var prods=(await supabaseClient.from('produtos').select('codigo_pa,descricao,cores,materia_prima_id,substrato,larg_etiqueta,alt_etiqueta,gap_etiqueta').order('codigo_pa')).data||[];
    var etapas=(await supabaseClient.from('produto_etapas').select('produto_codigo,grupo,ordem').order('ordem')).data||[];
    var ords=(await supabaseClient.from('ordens').select('produto_codigo')).data||[];
    var rot={}; etapas.forEach(function(e){(rot[e.produto_codigo]=rot[e.produto_codigo]||[]).push(e.grupo);});
    var mpMap={}; (MATERIAS_PRIMAS||[]).forEach(function(m){ mpMap[m.id]=m.nome+(m.fornecedor?(' · '+m.fornecedor):''); });
    FICHAS_LISTA=prods.map(function(p){return {codigo:p.codigo_pa,descricao:p.descricao||'',cores:p.cores||0,roteiro:rot[p.codigo_pa]||[],materia:(p.materia_prima_id!=null?(mpMap[p.materia_prima_id]||p.substrato||'(MP inativa)'):(p.substrato||'')),larg:p.larg_etiqueta||0,alt:p.alt_etiqueta||0,gap:p.gap_etiqueta||0};});
    var tem={}; prods.forEach(function(p){tem[p.codigo_pa]=true;});
    var seen={}; FICHAS_SEMFICHA=[];
    // PR (revenda) e SE (serviço) nao sao fichas de produto: ficam de fora.
    (ords||[]).forEach(function(o){ var c=o.produto_codigo; if(c&&!tem[c]&&!seen[c]&&!/^(PR|SE)/i.test(c)){seen[c]=true;FICHAS_SEMFICHA.push(c);} });
    renderFichasLista();
  }catch(e){ el.innerHTML='<div style="color:var(--text3);padding:14px">Erro ao carregar as fichas. O schema 13_ foi aplicado?<br>'+apEsc(e.message||e)+'</div>'; }
}
function toggleSemFicha(){ window._semFichaAberto=!window._semFichaAberto; renderFichasLista(); }
// formata uma dimensao em mm (sem zeros/pontos desnecessarios): 90, 112,5
function fichaDim(n){ n=Number(n)||0; return (Math.round(n*100)/100).toString().replace('.',','); }
function renderFichasLista(){
  var el=document.getElementById('fichas-conteudo'); if(!el)return;
  var q=(document.getElementById('fichas-busca').value||'').toLowerCase().trim();
  var lista=FICHAS_LISTA.filter(function(f){ return !q||f.codigo.toLowerCase().indexOf(q)>=0||(f.descricao||'').toLowerCase().indexOf(q)>=0||(f.materia||'').toLowerCase().indexOf(q)>=0; });
  var html='';
  if(FICHAS_SEMFICHA.length && window._podeEditar){
    var ab=!!window._semFichaAberto;
    html+='<div class="semficha-card'+(ab?' aberto':'')+'">'+
      '<div class="semficha-h" onclick="toggleSemFicha()"><i class="ti ti-chevron-'+(ab?'down':'right')+'"></i><b>Produtos em OS sem ficha</b><span class="semficha-n">'+FICHAS_SEMFICHA.length+'</span></div>'+
      (ab?('<div class="semficha-body">'+FICHAS_SEMFICHA.map(function(c){return '<button class="btn-sec" onclick="abrirFicha(\''+apEsc(c)+'\')">Cadastrar '+apEsc(c)+'</button>';}).join('')+'</div>'):'')+
    '</div>';
  }
  var totalCad=FICHAS_LISTA.length;
  html+='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:13px;color:var(--text3)"><i class="ti ti-package" style="color:var(--accent);font-size:18px"></i><span><b style="color:var(--text);font-size:15px">'+totalCad+'</b> produto'+(totalCad!==1?'s':'')+' cadastrado'+(totalCad!==1?'s':'')+(q?(' · '+lista.length+' no filtro'):'')+'</span></div>';
  if(!lista.length){ html+='<div style="color:var(--text3);padding:14px">Nenhuma ficha cadastrada ainda.</div>'; el.innerHTML=html; return; }
  html+='<div class="table-wrap"><table><thead><tr><th>Código</th><th>Descrição</th><th>Matéria-prima</th><th>Formato (L×A)</th><th>Cores</th><th>Roteiro</th><th></th></tr></thead><tbody>'+
    lista.map(function(f){
      var rotTxt=f.roteiro.map(function(g){return '<span class="ap-chip">'+apEsc(dispNome(g)||g)+'</span>';}).join(' ')||'<span style="color:var(--text3)">sem roteiro</span>';
      var matTxt=f.materia?apEsc(f.materia):'<span style="color:var(--text3)">—</span>';
      var fmtTxt=(f.larg>0&&f.alt>0)?(fichaDim(f.larg)+' × '+fichaDim(f.alt)+' mm'):'<span style="color:var(--text3)">—</span>';
      return '<tr><td style="font-weight:700">'+apEsc(f.codigo)+'</td><td>'+apEsc(f.descricao)+'</td><td>'+matTxt+'</td><td style="white-space:nowrap">'+fmtTxt+'</td><td>'+f.cores+'</td><td>'+rotTxt+'</td>'+
        '<td style="white-space:nowrap">'+(window._podeEditar
          ? '<button class="btn-sec" onclick="abrirFicha('+jsAttr(f.codigo)+')">Editar</button> <button class="btn-sec" title="Criar nova ficha a partir desta" onclick="espelharFicha('+jsAttr(f.codigo)+')">Espelhar</button> <button class="btn-sec" title="Clientes, preços e comissão deste produto" onclick="abrirPrecosCliente('+jsAttr(f.codigo)+')">Clientes/Preços</button>'
          : '<button class="btn-sec" title="Ver ficha (somente leitura)" onclick="verFichaItem('+jsAttr(f.codigo)+',\'\',\'\')">Ver</button>')+'</td></tr>';
    }).join('')+'</tbody></table></div>';
  el.innerHTML=html;
}

// --- Importação de fichas por Excel ---
function fColunas(r,names){
  var keys=Object.keys(r),n,k;
  for(n=0;n<names.length;n++){var w=names[n].toLowerCase();for(k=0;k<keys.length;k++){if(keys[k].toLowerCase().trim()===w)return r[keys[k]];}}
  for(n=0;n<names.length;n++){var w2=names[n].toLowerCase();for(k=0;k<keys.length;k++){if(keys[k].toLowerCase().indexOf(w2)>=0)return r[keys[k]];}}
  return '';
}
function fNum(v){var n=parseFloat(v);return isNaN(n)?0:n;}
function fCodigo(s){var m=(''+s).match(/([A-Za-z]{2}[0-9]{3,})/);return m?m[1].toUpperCase():'';}
function fParseConv(s){return (''+s).split(/[;\n]/).map(function(p){var kv=p.split(':');return (kv.length>=2&&kv[0].trim())?{um:kv[0].trim().toUpperCase(),fator:parseFloat(kv[1])||0}:null;}).filter(Boolean);}
function fParseRoteiro(s,normGrupo){
  return (''+s).split(/[;\n]/).map(function(p){
    var parts=p.split(':'); if(!parts[0]||!parts[0].trim())return null;
    var g=normGrupo(parts[0]); if(!g)return {__erro:parts[0].trim()};
    var carr=parts.length>1?(parseInt(parts[1],10)||1):1;
    var rest=parts.slice(2).join('').toUpperCase();
    var repM=rest.match(/\d+/); var rep=repM?(parseInt(repM[0],10)||1):1;
    return {grupo:g,carreiras:carr,repeticoes:rep,acab_verniz:rest.indexOf('V')>=0,acab_laminacao:rest.indexOf('L')>=0};
  }).filter(Boolean);
}
function baixarModeloFichas(){
  if(!window.XLSX){alert('Biblioteca de Excel não carregou.');return;}
  var data=[
    ['Código','Descrição','Substrato','Larg. substrato','Larg. etiqueta','Alt. etiqueta','Gap','Cores','Conversões','Roteiro'],
    ['PA000000000442','RÓTULO CMYK','COUCHÊ',165,90,60,3,4,'MI:1000;ROLO:1000','FLEXO 350:3:V;TROQUELADORAS:1;REVISORAS:1'],
    ['PA000000001459','ETIQUETA EXEMPLO','COUCHÊ',112,50,30,2,2,'MI:1000','FLEXO 250:2;BATIDA:2:2']
  ];
  var ws=XLSX.utils.aoa_to_sheet(data), wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'Fichas');
  XLSX.writeFile(wb,'modelo_fichas.xlsx');
}
function mostrarProgresso(msg,pct){
  var o=document.getElementById('pcp-prog');
  if(!o){ o=document.createElement('div'); o.id='pcp-prog';
    o.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(10,18,32,.55);display:flex;align-items:center;justify-content:center';
    o.innerHTML='<div style="background:var(--card);border:1px solid var(--border);border-radius:14px;padding:22px 26px;min-width:290px;max-width:90vw;box-shadow:0 10px 40px rgba(0,0,0,.3);text-align:center">'+
      '<div style="width:34px;height:34px;border:3px solid var(--border);border-top-color:var(--accent);border-radius:50%;margin:0 auto 12px;animation:pcpspin .8s linear infinite"></div>'+
      '<div id="pcp-prog-msg" style="font-size:14px;color:var(--text);font-weight:600"></div>'+
      '<div style="height:8px;background:var(--border);border-radius:6px;margin-top:12px;overflow:hidden"><div id="pcp-prog-bar" style="height:100%;width:0;background:var(--accent);transition:width .25s"></div></div>'+
    '</div>';
    document.body.appendChild(o);
  }
  o.style.display='flex';
  var m=document.getElementById('pcp-prog-msg'); if(m)m.textContent=msg||'Processando…';
  var b=document.getElementById('pcp-prog-bar'); if(b&&pct!=null)b.style.width=Math.max(0,Math.min(100,pct))+'%';
}
function fecharProgresso(){ var o=document.getElementById('pcp-prog'); if(o)o.style.display='none'; }
// Spinner inline reutilizável p/ o estado "carregando" das abas/modais (sem travar o fluxo).
function loadingHtml(msg){ return '<div class="pcp-loading"><span class="pcp-spin"></span><span>'+apEsc(msg||'Carregando…')+'</span></div>'; }
async function exportarFichas(){
  if(!window.XLSX){alert('Biblioteca de Excel não carregou.');return;}
  try{
    mostrarProgresso('Preparando backup…',10);
    var prods=(await supabaseClient.from('produtos').select('*').order('codigo_pa')).data||[];
    var convs=(await supabaseClient.from('produto_conversoes').select('*')).data||[];
    var etapas=(await supabaseClient.from('produto_etapas').select('*').order('ordem')).data||[];
    var acabs=[]; try{ acabs=(await supabaseClient.from('produto_acabamentos').select('*')).data||[]; }catch(e){ acabs=[]; }
    mostrarProgresso('Montando planilha…',60);
    var cmap={}, emap={}, amap={};
    convs.forEach(function(c){(cmap[c.produto_codigo]=cmap[c.produto_codigo]||[]).push(c);});
    etapas.forEach(function(e){(emap[e.produto_codigo]=emap[e.produto_codigo]||[]).push(e);});
    acabs.forEach(function(a){(amap[a.produto_codigo]=amap[a.produto_codigo]||[]).push(a);});
    // mapa id->MP (nome/fornecedor/tipo) para o detalhamento legivel
    var mpFull={}; (MATERIAS_PRIMAS||[]).forEach(function(m){ mpFull[m.id]={nome:m.nome||('MP '+m.id),fornecedor:m.fornecedor||'',tipo:m.tipo||''}; });
    var data=[['Código','Descrição','Substrato','Larg. substrato','Larg. etiqueta','Alt. etiqueta','Gap','Cores','Conversões','Roteiro']];
    prods.forEach(function(p){
      var cv=(cmap[p.codigo_pa]||[]).map(function(c){return (c.um||'')+':'+(c.fator||0);}).join(';');
      var rt=(emap[p.codigo_pa]||[]).sort(function(a,b){return (a.ordem||0)-(b.ordem||0);}).map(function(e){
        var fl=(e.acab_verniz?'V':'')+(e.acab_laminacao?'L':'');
        var tail=fl?(':'+fl):(((e.repeticoes||1)>1)?(':'+e.repeticoes):'');
        return e.grupo+':'+(e.carreiras||1)+tail;
      }).join(';');
      data.push([p.codigo_pa,p.descricao||'',p.substrato||'',p.larg_substrato||'',p.larg_etiqueta||'',p.alt_etiqueta||'',p.gap_etiqueta||'',p.cores||'',cv,rt]);
    });
    var ws=XLSX.utils.aoa_to_sheet(data), wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,ws,'Fichas');
    // 2a aba: detalhamento legivel (nao reimportavel; so para leitura/conferencia)
    var impLabel={sem:'Sem impressão',digital:'Digital',flexo:'Flexo'};
    var det=[['Código','Descrição','Material','Fornecedor','Larg. substrato (mm)','Formato L×A (mm)','Gap (mm)','Passo (mm)','Cores','Impressão','Acabamentos','Roteiro','Conversões']];
    prods.forEach(function(p){
      var mp=(p.materia_prima_id!=null?mpFull[p.materia_prima_id]:null);
      var matNome=mp?mp.nome:(p.substrato||'');
      var matForn=mp?mp.fornecedor:'';
      var larg=Number(p.larg_etiqueta)||0, alt=Number(p.alt_etiqueta)||0, gap=Number(p.gap_etiqueta)||0;
      var fmt=(larg>0&&alt>0)?(fichaDim(larg)+' × '+fichaDim(alt)):'';
      var passo=(alt+gap)>0?fichaDim(alt+gap):'';
      var acabTxt=(amap[p.codigo_pa]||[]).sort(function(a,b){return (a.ordem||0)-(b.ordem||0);}).map(function(a){
        var m=mpFull[a.materia_prima_id]; if(!m)return 'MP '+a.materia_prima_id;
        return m.nome+(m.tipo?(' ('+m.tipo+')'):'')+(m.fornecedor?(' · '+m.fornecedor):'');
      }).join('; ');
      var rotTxt=(emap[p.codigo_pa]||[]).sort(function(a,b){return (a.ordem||0)-(b.ordem||0);}).map(function(e){
        var fl=[]; if(e.acab_verniz)fl.push('verniz'); if(e.acab_laminacao)fl.push('laminação');
        var rep=(e.repeticoes||1)>1?(' ×'+e.repeticoes+' rep'):'';
        return (dispNome(e.grupo)||e.grupo)+' ×'+(e.carreiras||1)+' carr'+rep+(fl.length?(' ('+fl.join('+')+')'):'');
      }).join(' → ');
      var cvTxt=(cmap[p.codigo_pa]||[]).map(function(c){return (c.um||'')+'='+(c.fator||0);}).join('; ');
      det.push([p.codigo_pa,p.descricao||'',matNome,matForn,larg||'',fmt,gap||'',passo,p.cores||'',(impLabel[p.impressao]||p.impressao||''),acabTxt,rotTxt,cvTxt]);
    });
    var wsd=XLSX.utils.aoa_to_sheet(det);
    XLSX.utils.book_append_sheet(wb,wsd,'Detalhado');
    var hoje=new Date().toISOString().slice(0,10);
    XLSX.writeFile(wb,'backup_fichas_'+hoje+'.xlsx');
    fecharProgresso();
  }catch(e){ fecharProgresso(); alert('Não foi possível gerar o backup.\n'+(e.message||e)); }
}
function importarFichas(input){
  if(!input.files||!input.files[0])return;
  if(!window.XLSX){alert('Biblioteca de Excel não carregou.');return;}
  var reader=new FileReader();
  reader.onload=function(ev){
    (async function(){
      try{
        var wb=XLSX.read(new Uint8Array(ev.target.result),{type:'array'});
        var rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});
        if(!rows.length){alert('Planilha vazia.');return;}
        mostrarProgresso('Importando fichas…',0);
        var grps=(await supabaseClient.from('maquinas_grupos').select('nome,display')).data||[];
        function normGrupo(s){ s=(''+s).trim(); var g=grps.filter(function(x){return x.nome.toLowerCase()===s.toLowerCase()||(x.display||'').toLowerCase()===s.toLowerCase();})[0]; return g?g.nome:null; }
        var ok=0, erros=[];
        for(var i=0;i<rows.length;i++){
          var r=rows[i];
          var cod=fCodigo(fColunas(r,['Código','Codigo','Código (PA)','Produto']));
          mostrarProgresso('Importando ficha '+(i+1)+' de '+rows.length+(cod?(' · '+cod):'')+'…',((i+1)/rows.length)*100);
          if(!cod)continue;
          var prod={codigo_pa:cod, descricao:(''+fColunas(r,['Descrição','Descricao'])).trim(), substrato:(''+fColunas(r,['Substrato'])).trim(),
            larg_substrato:fNum(fColunas(r,['Larg. substrato','Largura substrato','Larg substrato'])),
            larg_etiqueta:fNum(fColunas(r,['Larg. etiqueta','Largura etiqueta'])),
            alt_etiqueta:fNum(fColunas(r,['Alt. etiqueta','Altura etiqueta'])),
            gap_etiqueta:fNum(fColunas(r,['Gap'])), cores:fNum(fColunas(r,['Cores'])), atualizado_em:new Date().toISOString()};
          var up=await supabaseClient.from('produtos').upsert(prod);
          if(up.error){erros.push(cod+': '+up.error.message);continue;}
          await supabaseClient.from('produto_conversoes').delete().eq('produto_codigo',cod);
          var conv=fParseConv(fColunas(r,['Conversões','Conversoes']));
          if(conv.length){var ic=await supabaseClient.from('produto_conversoes').insert(conv.map(function(c){return {produto_codigo:cod,um:c.um,fator:c.fator};})); if(ic.error)erros.push(cod+' conv: '+ic.error.message);}
          await supabaseClient.from('produto_etapas').delete().eq('produto_codigo',cod);
          var rot=fParseRoteiro(fColunas(r,['Roteiro']),normGrupo);
          var rotErr=rot.filter(function(e){return e.__erro;});
          if(rotErr.length)erros.push(cod+' grupo desconhecido: '+rotErr.map(function(e){return e.__erro;}).join(', '));
          var rotOk=rot.filter(function(e){return !e.__erro;});
          if(rotOk.length){var ie=await supabaseClient.from('produto_etapas').insert(rotOk.map(function(e,idx){return {produto_codigo:cod,ordem:idx+1,grupo:e.grupo,carreiras:e.carreiras||1,repeticoes:e.repeticoes||1,acab_verniz:!!e.acab_verniz,acab_laminacao:!!e.acab_laminacao};})); if(ie.error)erros.push(cod+' roteiro: '+ie.error.message);}
          try{ var mr=await materializarProduto(cod); if(mr&&mr.mpErros&&mr.mpErros.length)erros.push(cod+' custo MP nao gravado em '+mr.mpErros.length+' OS'); }catch(e){erros.push(cod+' materializar: '+(e.message||e));}
          ok++;
        }
        input.value='';
        fecharProgresso();
        alert(ok+' ficha(s) importada(s).'+(erros.length?('\n\nAvisos:\n'+erros.slice(0,15).join('\n')):''));
        renderFichas();
      }catch(e){ fecharProgresso(); alert('Erro ao importar o Excel: '+(e.message||e)); input.value=''; }
    })();
  };
  reader.readAsArrayBuffer(input.files[0]);
}
