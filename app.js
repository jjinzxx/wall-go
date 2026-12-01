/* 벽바둑 2 — 화면, 방 만들기, 초대 링크 연결. engine.js 다음에 불러옵니다. */
/* ---------- 앱 (GitHub Pages용: 방장 브라우저가 방을 열고 초대 링크로 직접 연결) ---------- */
(function(){
var COLORS=['var(--p0)','var(--p1)','var(--p2)'],CNAME=['빨강','파랑','초록'],AI_NICK=['AI 알파','AI 베타'];
var ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',PREFIX='wallgo2-room-';
var S={me:{id:null,nick:''},rooms:new Map(),roomId:null,ui:{sel:null,pend:null,brk:false,ptype:null},form:{mode:2,limit:90}};
var net=freshNet(),mounted='',els={},gcache={s:null,v:null};
function freshNet(){return {role:null,peer:null,conns:[],conn:null,status:'idle',offset:0,tries:0,quit:false};}

function h(tag,attrs){var e=document.createElement(tag),k;
  if(attrs)for(k in attrs){var v=attrs[k];if(v==null||v===false)continue;
    if(k==='class')e.className=v;else if(k==='text')e.textContent=v;
    else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v);}
  for(var i=2;i<arguments.length;i++){var kid=arguments[i];if(Array.isArray(kid)){kid.forEach(function(x){if(x)e.append(x);});}
    else if(kid!=null&&kid!==false)e.append(kid.nodeType?kid:document.createTextNode(String(kid)));}
  return e;}
function $(id){return document.getElementById(id);}
var toastT=0;function toast(msg){var t=$('toast');t.textContent=msg;t.style.display='block';clearTimeout(toastT);toastT=setTimeout(function(){t.style.display='none';},3600);}
function rid(){return Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);}
function newCode(){var s='';for(var i=0;i<6;i++)s+=ALPHA[Math.floor(Math.random()*ALPHA.length)];return s;}
function stGet(st,k){try{return window[st].getItem(k);}catch(e){return null;}}
function stSet(st,k,v){try{window[st].setItem(k,v);}catch(e){}}
function cleanNick(s){return String(s||'').replace(/\s+/g,' ').trim().slice(0,8);}
function setHash(code){try{history.replaceState(null,'',location.pathname+location.search+(code?'#'+code:''));}catch(e){}}
function inviteUrl(code){return location.href.split('#')[0]+'#'+code;}
function hostNow(){return Date.now()-net.offset;}
function send(conn,msg){try{if(conn&&conn.open)conn.send(msg);}catch(e){}}

/* ----- 방 상태: 방장이 원본을 갖고, 바뀔 때마다 모두에게 통째로 보낸다 ----- */
function applyLocal(kind,id,data){
  if(kind==='delete')S.rooms.delete(id);
  else if(kind==='set')S.rooms.set(id,Object.assign({},data,{id:id}));
  else{var o=S.rooms.get(id);if(o)S.rooms.set(id,Object.assign({},o,data));}
}
function write(kind,id,data){applyLocal(kind,id,data);render();if(net.role==='host')broadcast();}
function broadcast(){var room=cur();net.conns.forEach(function(c){send(c,room?{type:'state',room:room,now:Date.now()}:{type:'closed'});});}

function cur(){return S.roomId?S.rooms.get(S.roomId)||null:null;}
function G(room){if(!room||typeof room.g!=='string')return null;
  if(gcache.s!==room.g){try{gcache.v=JSON.parse(room.g);}catch(e){gcache.v=null;}gcache.s=room.g;}return gcache.v;}
function players(room){return Array.isArray(room.players)?room.players:[];}
function myIdx(room){var ps=players(room);for(var i=0;i<ps.length;i++)if(ps[i].id===S.me.id&&!ps[i].ai)return i;return -1;}
function pname(p){return p?(p.ai&&String(p.id).indexOf('ai:')!==0?p.nick+' (AI 대행)':p.nick):'?';}
function resetUi(){S.ui={sel:null,pend:null,brk:false,ptype:null};}
function isMyTurn(room,g){var p=players(room)[g.turn];return !!p&&p.id===S.me.id&&!p.ai&&g.phase!=='end';}
function me(){return {id:S.me.id,nick:S.me.nick,ai:false};}

/* ----- 닉네임 ----- */
function setNick(n,save){
  S.me.nick=n;$('me-nick').textContent=n;
  if(!save)return;
  stSet('localStorage','wallgo2-nick',n);
  var room=cur();if(!room)return;
  if(net.role==='guest')send(net.conn,{type:'nick',nick:n});
  else if(myIdx(room)>=0)write('update',room.id,{players:players(room).map(function(p){return p.id===S.me.id?Object.assign({},p,{nick:n}):p;})});
}

/* ----- 방장 쪽 연결 ----- */
function createRoom(){
  var name=String(els.rname.value||'').replace(/\s+/g,' ').trim().slice(0,12)||S.me.nick+'의 방',code=newCode();
  net=freshNet();net.role='host';S.rooms.clear();S.roomId=code;resetUi();
  S.rooms.set(code,{id:code,name:name,mode:S.form.mode,limit:S.form.limit*1000,status:'waiting',hostId:S.me.id,players:[me()],g:null,gseq:0,gid:''});
  setHash(code);openHost(code);render();
}
function openHost(code){
  if(typeof Peer==='undefined'){net.status='error';return;}
  net.status='opening';
  var peer=net.peer=new Peer(PREFIX+code);
  peer.on('open',function(){if(net.peer===peer){net.status='ready';render();}});
  peer.on('error',function(e){if(net.peer!==peer)return;
    if(net.status==='opening'||(e&&(e.type==='unavailable-id'||e.type==='server-error'||e.type==='network'))){net.status='error';render();}});
  peer.on('disconnected',function(){if(net.peer===peer&&!peer.destroyed){try{peer.reconnect();}catch(e){}}});
  peer.on('connection',function(conn){
    if(net.peer!==peer)return;
    net.conns.push(conn);
    conn.on('data',function(m){try{hostMsg(conn,m);}catch(e){}});
    conn.on('close',function(){hostDrop(conn);});
    conn.on('error',function(){hostDrop(conn);});
  });
}
function hostDrop(conn){
  var i=net.conns.indexOf(conn);if(i>=0)net.conns.splice(i,1);
  var pid=conn.pid;conn.pid=null;if(!pid||net.role!=='host')return;
  if(net.conns.some(function(c){return c.pid===pid;}))return;
  var room=cur();if(!room)return;
  var ps=players(room);if(!ps.some(function(p){return p.id===pid&&!p.ai;}))return;
  write('update',room.id,{players:room.status==='waiting'?ps.filter(function(p){return p.id!==pid;})
    :ps.map(function(p){return p.id===pid?Object.assign({},p,{ai:true}):p;})});
}
function hostMsg(conn,m){
  var room=cur();if(!room||!m||typeof m!=='object')return;
  var ps=players(room);
  if(m.type==='join'){
    var pid=String(m.id||'').slice(0,40),nick=cleanNick(m.nick)||'손님';
    if(!pid||pid===S.me.id){send(conn,{type:'closed'});return;}
    net.conns.forEach(function(c){if(c!==conn&&c.pid===pid){c.pid=null;try{c.close();}catch(e){}}});
    conn.pid=pid;
    var i=ps.findIndex(function(p){return p.id===pid;});
    if(i>=0)ps=ps.map(function(p,k){return k===i?{id:pid,nick:nick,ai:false}:p;});
    else if(room.status==='waiting'&&ps.length<room.mode)ps=ps.concat([{id:pid,nick:nick,ai:false}]);
    write('update',room.id,{players:ps});return;
  }
  if(!conn.pid)return;
  if(m.type==='leave'){hostDrop(conn);try{conn.close();}catch(e){}return;}
  if(m.type==='nick'){var n=cleanNick(m.nick);if(n)write('update',room.id,{players:ps.map(function(p){return p.id===conn.pid?Object.assign({},p,{nick:n}):p;})});return;}
  var g=G(room);if(!g||room.status!=='playing'||g.phase==='end')return;
  var cp=ps[g.turn];if(!cp||cp.ai||cp.id!==conn.pid||m.seq!==g.seq){send(conn,{type:'state',room:room,now:Date.now()});return;}
  if(m.type==='place'&&g.phase==='place'&&m.a){
    var a={t:m.a.t==='c'?'c':'s',r:m.a.r|0,c:m.a.c|0};
    if(validPlace(g,a))commit(room,applyPlace(g,a,Date.now()));
  }else if(m.type==='turn'&&g.phase==='move'&&m.o&&m.w){
    var o=turnOptions(g,g.turn).filter(function(x){return x.pi===m.o.pi&&x.r===m.o.r&&x.c===m.o.c;})[0];if(!o)return;
    var v=g;if(o.brk){v=clone(g);setWall(v,o.brk,0);}
    var w=freeSides(v,o.r,o.c).filter(function(x){return x.t===m.w.t&&x.i===m.w.i;})[0];
    if(w)commit(room,applyTurn(g,o,w,Date.now()));
  }
}

/* ----- 손님 쪽 연결 ----- */
function joinRoom(raw){
  var code=String(raw||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(code.length!==6){toast('초대 링크가 올바르지 않습니다.');return;}
  if(typeof Peer==='undefined'){toast('온라인 연결 모듈을 불러오지 못했습니다. 네트워크를 확인해 주세요.');return;}
  net=freshNet();net.role='guest';net.status='opening';S.rooms.clear();S.roomId=code;resetUi();setHash(code);render();
  var peer=net.peer=new Peer();
  peer.on('open',function(){if(net.peer===peer)connectHost();});
  peer.on('error',function(e){if(net.peer!==peer)return;
    if(cur()){guestLost();return;}
    exitLobby(e&&e.type==='peer-unavailable'?'방을 찾을 수 없습니다. 방장이 방을 열어 두었는지 확인해 주세요.':'연결하지 못했습니다. 네트워크를 확인해 주세요.');});
  peer.on('disconnected',function(){if(net.peer===peer&&!peer.destroyed){try{peer.reconnect();}catch(e){}}});
  setTimeout(function(){if(net.peer===peer&&!cur())exitLobby('방에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');},15000);
}
function connectHost(){
  if(net.role!=='guest'||!net.peer||net.peer.destroyed)return;
  var peer=net.peer,conn=net.conn=peer.connect(PREFIX+S.roomId,{reliable:true});
  conn.on('open',function(){send(conn,{type:'join',id:S.me.id,nick:S.me.nick});});
  conn.on('data',function(m){if(net.conn===conn)guestMsg(m);});
  conn.on('close',function(){if(net.conn===conn)guestLost();});
  conn.on('error',function(){if(net.conn===conn)guestLost();});
}
function guestMsg(m){
  if(!m||typeof m!=='object')return;
  if(m.type==='closed'){exitLobby('방이 닫혔습니다.');return;}
  if(m.type==='state'&&m.room&&typeof m.room==='object'){
    net.offset=Date.now()-(+m.now||Date.now());net.status='ready';net.tries=0;
    var before=cur(),bg=before&&G(before);
    S.rooms.set(S.roomId,Object.assign({},m.room,{id:S.roomId}));
    var g=G(cur());if(!bg||!g||bg.seq!==g.seq||before.gid!==m.room.gid)resetUi();
    render();
  }
}
var lostT=0;
function guestLost(){
  if(net.quit||net.role!=='guest')return;
  clearTimeout(lostT);
  if(net.tries++<5){toast('연결이 끊겨 다시 연결하는 중입니다.');lostT=setTimeout(connectHost,1200*net.tries);}
  else exitLobby('방장과 연결이 끊겼습니다.');
}
function teardown(){var old=net;old.quit=true;net=freshNet();clearTimeout(lostT);
  setTimeout(function(){try{if(old.peer)old.peer.destroy();}catch(e){}},250);}
function exitLobby(msg){teardown();S.rooms.clear();S.roomId=null;resetUi();setHash('');if(msg)toast(msg);render();}
function leaveRoom(){
  if(net.role==='host'){S.rooms.clear();broadcast();}
  else send(net.conn,{type:'leave'});
  exitLobby('');
}

/* ----- 방장 전용 동작 ----- */
function startGame(){
  var room=cur();if(!room||net.role!=='host')return;
  var ps=players(room).filter(function(p){return !p.ai;}).slice(0,room.mode),k=0;
  while(ps.length<room.mode){ps.push({id:'ai:'+k,nick:AI_NICK[k],ai:true});k++;}
  for(var i=ps.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=ps[i];ps[i]=ps[j];ps[j]=t;}
  resetUi();
  write('update',room.id,{players:ps,status:'playing',g:JSON.stringify(newGame(room.mode,Date.now(),room.limit)),gseq:0,gid:rid()});
}
function rematch(){
  var room=cur();if(!room||net.role!=='host')return;resetUi();
  var here=net.conns.map(function(c){return c.pid;});
  write('update',room.id,{status:'waiting',g:null,gseq:0,gid:'',players:players(room).filter(function(p){return p.id===S.me.id||here.indexOf(p.id)>=0;}).map(function(p){return Object.assign({},p,{ai:false});})});
}
function commit(room,ng){
  var patch={g:JSON.stringify(ng),gseq:ng.seq,status:ng.phase==='end'?'done':'playing'};
  if(net.role==='host')write('update',room.id,patch);else{applyLocal('update',room.id,patch);render();}
}

/* ----- 차례 진행: AI와 시간 초과는 방장 브라우저가 처리 ----- */
var seenKey='',seenAt=0,busyKey='';
function tick(){
  var room=cur();updateTimer(room);
  if(net.role!=='host'||!room||room.status!=='playing')return;
  var g=G(room);if(!g||g.phase==='end')return;
  var key=room.gid+':'+g.seq,now=Date.now();
  if(key!==seenKey){seenKey=key;seenAt=now;}
  var cp=players(room)[g.turn];if(!cp)return;
  if(cp.ai){if(now-seenAt>900)act(room,g,key,true);}
  else if(g.deadline&&now>g.deadline+(cp.id===S.me.id?0:1500)){
    if(cp.id===S.me.id){resetUi();toast('시간 초과로 무작위 진행되었습니다.');}
    act(room,g,key,false);}
}
function act(room,g,key,smart){
  if(busyKey===key)return;busyKey=key;
  var p=g.turn,now=Date.now(),ng;
  try{
    if(g.phase==='place')ng=applyPlace(g,smart?aiPlace(g,p):randomPlace(g,p),now);
    else{var a=smart?aiTurn(g,p):randomTurn(g,p);ng=applyTurn(g,a.o,a.w,now);}
  }catch(e){return;}
  commit(room,ng);
}
function updateTimer(room){
  var bar=$('tbar'),num=$('tnum');if(!bar||!num)return;
  var g=room&&G(room);if(!g||g.phase==='end'){bar.style.width='0%';num.textContent='';return;}
  if(!g.deadline){bar.style.width='0%';bar.parentNode.classList.remove('low');num.textContent='시간 제한 없음';return;}
  var left=Math.max(0,Math.min(g.limit,g.deadline-hostNow()));
  bar.style.width=left/g.limit*100+'%';bar.parentNode.classList.toggle('low',left<15000);
  num.textContent=Math.ceil(left/1000)+'초';
}

/* ----- 판 조작 ----- */
function viewState(g){
  var pd=S.ui.pend;if(!pd)return g;
  var v=clone(g);if(pd.brk)setWall(v,pd.brk,0);v.pieces[pd.pi].r=pd.r;v.pieces[pd.pi].c=pd.c;return v;
}
function selMoves(g){
  if(S.ui.sel==null)return [];
  return pieceMoves(g,S.ui.sel).filter(function(m){return S.ui.brk?!!m.brk:!m.brk;});
}
function onCell(r,c){
  var room=cur(),g=room&&G(room);if(!g||!isMyTurn(room,g))return;
  var p=g.turn;
  if(g.phase==='place'){
    var types=placeTypes(g,p),t=types.indexOf(S.ui.ptype)>=0?S.ui.ptype:types[0],a={t:t,r:r,c:c};
    if(!validPlace(g,a))return;
    if(net.role==='guest')send(net.conn,{type:'place',a:a,seq:g.seq});
    resetUi();commit(room,applyPlace(g,a,hostNow()));
    return;
  }
  var pi=g.pieces.findIndex(function(x){return x.r===r&&x.c===c;});
  if(S.ui.pend&&!(pi>=0&&g.pieces[pi].p===p))return;
  if(pi>=0&&g.pieces[pi].p===p){
    var opts=turnOptions(g,p),stay=opts.length&&opts[0].stay;
    S.ui.pend=null;S.ui.sel=pi;
    if(stay){var o=opts.filter(function(x){return x.pi===pi;})[0];if(o)S.ui.pend=o;else S.ui.sel=null;}
    else if(!S.ui.brk&&!opts.some(function(x){return !x.brk;})){S.ui.brk=true;toast('벽을 부숴야만 움직일 수 있어 벽 부수기를 켰습니다.');}
    render();return;
  }
  var m=selMoves(g).filter(function(x){return x.r===r&&x.c===c;})[0];
  if(m){S.ui.pend=m;render();}
}
function onWall(t,i){
  var room=cur(),g=room&&G(room);if(!g||!isMyTurn(room,g)||!S.ui.pend)return;
  var pd=S.ui.pend,v=viewState(g);
  if(!freeSides(v,pd.r,pd.c).some(function(w){return w.t===t&&w.i===i;}))return;
  if(net.role==='guest')send(net.conn,{type:'turn',o:{pi:pd.pi,r:pd.r,c:pd.c},w:{t:t,i:i},seq:g.seq});
  resetUi();commit(room,applyTurn(g,pd,{t:t,i:i},hostNow()));
}

/* ----- 판 그리기 (숫자만 들어가는 SVG) ----- */
var O=14,CS=100;
function wallLine(w){
  if(w.t==='h'){var r=Math.floor(w.i/N),c=w.i%N;return [O+c*CS+10,O+(r+1)*CS,O+(c+1)*CS-10,O+(r+1)*CS];}
  var r2=Math.floor(w.i/(N-1)),c2=w.i%(N-1);return [O+(c2+1)*CS,O+r2*CS+10,O+(c2+1)*CS,O+(r2+1)*CS-10];
}
var HEX=[['#e2604a','#c33a25','#8f2414'],['#4f86dc','#2a5fb8','#173f85'],['#3fb48c','#1d8a66','#0f5c43']];
function slat(w){
  var L=wallLine(w);
  return w.t==='h'?[L[0]-2,L[1]-7,84,14]:[L[0]-7,L[1]-2,14,84];
}
function boardSVG(room,g){
  var v=viewState(g),mine=isMyTurn(room,g),p=g.turn,s='',r,c,i,R;
  var W=O*2+CS*N;
  s+='<defs>'
    +'<linearGradient id="fr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b4423"/><stop offset="1" stop-color="#4a2d15"/></linearGradient>'
    +'<linearGradient id="tl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9c98f"/><stop offset="1" stop-color="#d6ad6c"/></linearGradient>'
    +'<pattern id="gr" width="180" height="46" patternUnits="userSpaceOnUse"><path d="M0 9 Q45 4 90 10 T180 8 M0 24 Q60 30 120 22 T180 25 M0 39 Q40 35 95 40 T180 37" fill="none" stroke="#7a5320" stroke-opacity=".16" stroke-width="1.2"/></pattern>'
    +'<filter id="sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#1c0f03" flood-opacity=".55"/></filter>'
    +'<filter id="sw" x="-20%" y="-60%" width="140%" height="240%"><feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-color="#1c0f03" flood-opacity=".6"/></filter>';
  for(i=0;i<3;i++)s+='<linearGradient id="g'+i+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+HEX[i][0]+'"/><stop offset=".55" stop-color="'+HEX[i][1]+'"/><stop offset="1" stop-color="'+HEX[i][2]+'"/></linearGradient>';
  s+='</defs>';
  s+='<rect width="'+W+'" height="'+W+'" fill="url(#fr)"/><rect x="'+(O-4)+'" y="'+(O-4)+'" width="'+(CS*N+8)+'" height="'+(CS*N+8)+'" fill="#2e1a09"/>';
  var own=g.phase==='end'&&g.result?g.result.owner:null;
  for(r=0;r<N;r++)for(c=0;c<N;c++){
    var x=O+c*CS,y=O+r*CS,can=mine&&g.phase==='place'&&!occ(g,r,c,-1);
    s+='<rect x="'+(x+5)+'" y="'+(y+5)+'" width="90" height="90" fill="url(#tl)"/><rect x="'+(x+5)+'" y="'+(y+5)+'" width="90" height="90" fill="url(#gr)"/>'
      +'<path d="M'+(x+5.5)+' '+(y+94)+'V'+(y+5.5)+'H'+(x+94)+'" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.5"/>'
      +'<path d="M'+(x+94.5)+' '+(y+6)+'V'+(y+94.5)+'H'+(x+6)+'" fill="none" stroke="#3a2208" stroke-opacity=".4" stroke-width="1.5"/>';
    if(own&&own[r*N+c]>=0)s+='<rect x="'+(x+5)+'" y="'+(y+5)+'" width="90" height="90" fill="'+HEX[own[r*N+c]][1]+'" opacity=".42"/>';
    if(can)s+='<circle class="spot" cx="'+(x+50)+'" cy="'+(y+50)+'" r="7"/>';
    s+='<rect class="cell'+(can?' can':'')+'" data-k="cell" data-r="'+r+'" data-c="'+c+'" x="'+x+'" y="'+y+'" width="'+CS+'" height="'+CS+'"'+(can?' tabindex="0" role="button" aria-label="'+(r+1)+'행 '+(c+1)+'열에 놓기"':'')+'/>';
  }
  if(g.last&&g.last.from&&!S.ui.pend)s+='<rect class="from" x="'+(O+g.last.from.c*CS+24)+'" y="'+(O+g.last.from.r*CS+24)+'" width="52" height="52"/>';
  ['h','v'].forEach(function(t){var arr=t==='h'?v.hw:v.vw;
    for(var k=0;k<arr.length;k++){if(!arr[k])continue;R=slat({t:t,i:k});
      var fresh=g.last&&g.last.wall&&g.last.wall.t===t&&g.last.wall.i===k&&!S.ui.pend;
      s+='<rect class="wall'+(fresh?' fresh':'')+'" filter="url(#sw)" fill="url(#g'+((arr[k]-1)%3)+')" x="'+R[0]+'" y="'+R[1]+'" width="'+R[2]+'" height="'+R[3]+'"/>';}});
  if(S.ui.pend&&S.ui.pend.brk){R=slat(S.ui.pend.brk);s+='<rect class="broken" x="'+R[0]+'" y="'+R[1]+'" width="'+R[2]+'" height="'+R[3]+'"/>';}
  v.pieces.forEach(function(pc,idx){
    var x=O+pc.c*CS,y=O+pc.r*CS,can=mine&&g.phase==='move'&&pc.p===p,sel=S.ui.sel===idx;
    var a=' class="piece'+(can?' can':'')+(sel?' sel':'')+'" filter="url(#sh)" data-k="cell" data-r="'+g.pieces[idx].r+'" data-c="'+g.pieces[idx].c+'" fill="url(#g'+(pc.p%3)+')"'+(can?' tabindex="0" role="button" aria-label="'+(pc.t==='s'?'사각 말':'원형 말')+' 선택"':'');
    if(pc.t==='s')s+='<rect'+a+' x="'+(x+24)+'" y="'+(y+24)+'" width="52" height="52" rx="3"/><rect class="shine" x="'+(x+31)+'" y="'+(y+31)+'" width="38" height="38" rx="1"/>';
    else s+='<circle'+a+' cx="'+(x+50)+'" cy="'+(y+50)+'" r="28"/><circle class="shine" cx="'+(x+50)+'" cy="'+(y+50)+'" r="20"/>';
  });
  if(mine&&g.phase==='move'&&!S.ui.pend)selMoves(g).forEach(function(m){
    s+='<g class="dest'+(m.brk?' brk':'')+'" data-k="cell" data-r="'+m.r+'" data-c="'+m.c+'" tabindex="0" role="button" aria-label="'+(m.r+1)+'행 '+(m.c+1)+'열로 이동"><rect x="'+(O+m.c*CS+6)+'" y="'+(O+m.r*CS+6)+'" width="88" height="88" fill="transparent"/><circle cx="'+(O+m.c*CS+50)+'" cy="'+(O+m.r*CS+50)+'" r="15"/></g>';});
  if(mine&&S.ui.pend)freeSides(v,S.ui.pend.r,S.ui.pend.c).forEach(function(w){
    R=slat(w);var hz=w.t==='h';
    s+='<g class="slot" data-k="slot" data-t="'+w.t+'" data-i="'+w.i+'" tabindex="0" role="button" aria-label="벽 세우기"><rect class="hit" x="'+(hz?R[0]+12:R[0]-19)+'" y="'+(hz?R[1]-19:R[1]+12)+'" width="'+(hz?60:52)+'" height="'+(hz?52:60)+'"/><rect class="ghost" x="'+R[0]+'" y="'+R[1]+'" width="'+R[2]+'" height="'+R[3]+'"/></g>';});
  return s;
}
function boardEvent(e){
  if(e.type==='keydown'){if(e.key!=='Enter'&&e.key!==' ')return;e.preventDefault();}
  var t=e.target.closest('[data-k]');if(!t)return;
  if(t.getAttribute('data-k')==='slot')onWall(t.getAttribute('data-t'),+t.getAttribute('data-i'));
  else onCell(+t.getAttribute('data-r'),+t.getAttribute('data-c'));
}

/* ----- 화면 ----- */
function viewKind(){var room=cur();if(!room)return S.roomId?'join':'lobby';return room.status==='waiting'?'room':'game';}
function render(){
  var kind=viewKind(),app=$('app');
  if(kind!==mounted){mounted=kind;app.textContent='';els={};
    if(kind==='lobby')mountLobby(app);else if(kind==='game')mountGame(app);else els.box=app.appendChild(h('div'));}
  try{if(kind==='lobby')updateLobby();else if(kind==='room')updateRoom();else if(kind==='game')updateGame();else updateJoin();}catch(e){}
}
function mountLobby(app){
  els.rname=h('input',{type:'text',id:'room-name',maxlength:'12',placeholder:'예: 벽바둑 1:1 초보만',autocomplete:'off'});
  els.m2=h('button',{type:'button',onclick:function(){S.form.mode=2;updateLobby();}},h('strong',{text:'2인전'}),h('span',{text:'사각 2 · 원형 2'}));
  els.m3=h('button',{type:'button',onclick:function(){S.form.mode=3;updateLobby();}},h('strong',{text:'3인전'}),h('span',{text:'사각 1 · 원형 1 · 벽 부수기'}));
  els.lim={};[[60,'60초'],[90,'90초'],[0,'무제한']].forEach(function(x){els.lim[x[0]]=h('button',{type:'button',onclick:function(){S.form.limit=x[0];updateLobby();}},h('strong',{text:x[1]}));});
  var form=h('form',{onsubmit:function(e){e.preventDefault();createRoom();}},
    h('div',{class:'field'},h('label',{for:'room-name',text:'방 이름'}),els.rname),
    h('div',{class:'field'},h('span',{class:'lab',text:'대국 방식'}),h('div',{class:'seg'},els.m2,els.m3)),
    h('div',{class:'field'},h('span',{class:'lab',text:'턴당 제한 시간'}),h('div',{class:'seg seg3'},els.lim[60],els.lim[90],els.lim[0])),
    h('button',{class:'btn primary',type:'submit',text:'방 만들기'}),
    h('p',{class:'hint',text:'혼자 시작하면 빈 자리에 AI가 앉습니다. 초대 링크로 친구가 들어온 뒤 시작하면 함께 둡니다.'}));
  var rules=h('div',{class:'rules'},h('ul',null,
    h('li',{text:'7×7 판에서 벽을 세워 내 말이 차지한 영역을 가장 넓게 만드는 사람이 이깁니다.'}),
    h('li',{text:'2인전: 원형 말 2개는 대각선 지정 칸에 놓인 채 시작하고, 사각 말 2개를 1→2→2→1 순서로 놓습니다.'}),
    h('li',{text:'3인전: 사각 말 1개와 원형 말 1개를 순서대로 하나씩 놓고, 두 번째 말은 역순(3→2→1)으로 놓습니다.'}),
    h('li',{text:'사각 말은 상하좌우 한 방향으로 1~2칸 직진합니다.'}),
    h('li',{text:'원형 말은 상하좌우 1칸, 또는 1칸 간 뒤 좌우로 꺾어 1칸 더(ㄱ자) 움직입니다.'}),
    h('li',{text:'다른 말이 있는 칸은 지나가거나 멈출 수 없고, 벽은 넘을 수 없습니다.'}),
    h('li',{text:'벽 부수기는 3인전에만 있습니다. 한 판에 한 번, 이동 경로의 벽 하나를 부수고 지나갑니다.'}),
    h('li',{text:'이동한 말의 상하좌우 빈 면 한 곳에 반드시 벽을 세웁니다. 제한 시간(60초·90초·무제한 중 선택)이 지나면 무작위로 진행됩니다.'}),
    h('li',{text:'모든 플레이어의 말이 벽으로 완전히 갈라지면 끝납니다. 동률이면 가장 큰 단일 영역이 넓은 쪽이 이깁니다.'})));
  app.append(h('div',{class:'lobby'},
    h('aside',{class:'info'},h('h2',{text:'대국 안내'}),
      h('p',{text:'방은 방장의 브라우저에서 열립니다. 방장이 페이지를 닫으면 방도 닫히니, 대국이 끝날 때까지 방장은 화면을 열어 두세요.'})),
    h('section',{class:'card make'},h('h2',{text:'새 방'}),form),
    h('aside',{class:'info right'},h('h2',{text:'게임 규칙'}),rules)));
}
function updateLobby(){els.m2.setAttribute('aria-pressed',S.form.mode===2);els.m3.setAttribute('aria-pressed',S.form.mode===3);
  [60,90,0].forEach(function(k){els.lim[k].setAttribute('aria-pressed',S.form.limit===k);});}
function updateJoin(){
  var box=els.box;box.textContent='';
  box.append(h('section',{class:'card',style:'max-width:560px;margin:0 auto'},h('h2',{text:'방에 연결하는 중'}),
    h('p',{class:'hint',text:'방장의 브라우저와 직접 연결합니다. 몇 초 걸릴 수 있습니다.'}),
    h('div',{class:'row',style:'margin-top:14px'},h('button',{class:'btn ghost',type:'button',text:'취소',onclick:function(){exitLobby('');}}))));
}
function copyInvite(url,input){
  function ok(){toast('초대 링크를 복사했습니다.');}
  function manual(){try{input.focus();input.select();if(document.execCommand('copy'))ok();else toast('링크를 길게 눌러 복사해 주세요.');}catch(e){toast('링크를 길게 눌러 복사해 주세요.');}}
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(ok,manual);else manual();
}
function updateRoom(){
  var room=cur(),box=els.box;box.textContent='';if(!room)return;
  var ps=players(room),host=net.role==='host',seats=[],url=inviteUrl(room.id);
  for(var i=0;i<room.mode;i++){var p=ps[i];
    seats.push(p?h('div',{class:'seat'},h('span',{class:'dot',style:'background:'+COLORS[i]}),h('strong',{text:pname(p)}),
        p.id===S.me.id?h('span',{class:'chip',text:'나'}):null,p.id===room.hostId?h('span',{class:'chip',text:'방장'}):null)
      :h('div',{class:'seat vacant',text:'빈 자리 · 이대로 시작하면 AI가 앉습니다'}));}
  var link=h('input',{type:'text',id:'invite-link',readonly:true,value:url,'aria-label':'초대 링크'});
  var state=host?(net.status==='ready'?'초대 링크가 열려 있습니다. 친구에게 보내세요.':net.status==='error'?'온라인 연결에 실패해 초대는 할 수 없습니다. AI와는 바로 둘 수 있습니다.':'초대 링크를 준비하는 중입니다.'):'방장이 시작하기를 기다리는 중입니다.';
  var invite=h('div',{class:'invite'},h('div',{class:'lab',style:'margin-bottom:8px',text:'초대 링크'}),
    h('div',{class:'row'},link,
      h('button',{class:'btn sm',type:'button',text:'링크 복사',onclick:function(){copyInvite(url,link);}}),
      navigator.share?h('button',{class:'btn sm',type:'button',text:'공유',onclick:function(){navigator.share({title:'벽바둑 2',text:S.me.nick+'님이 벽바둑 2 대국에 초대했습니다.',url:url}).catch(function(){});}}):null),
    h('p',{class:'hint',text:state}));
  box.append(h('section',{class:'card',style:'max-width:560px;margin:0 auto'},
    h('h2',{text:String(room.name||'방')}),
    h('div',null,h('span',{class:'chip open',text:'대기 중'}),h('span',{class:'chip',text:room.mode+'인전'}),h('span',{class:'chip',text:room.limit?'턴당 '+room.limit/1000+'초':'시간 제한 없음'})),
    invite,
    h('div',{class:'seats'},seats),
    h('div',{class:'row'},
      host?h('button',{class:'btn primary',type:'button',text:ps.length<room.mode?'AI와 시작':'게임 시작',onclick:startGame}):null,
      h('button',{class:'btn ghost',type:'button',text:host?'방 닫기':'나가기',onclick:leaveRoom})),
    h('p',{class:'hint',text:'자리 순서는 시작할 때 무작위로 섞이고, 첫 번째 사람이 선입니다.'})));
}
function mountGame(app){
  var ns='http://www.w3.org/2000/svg';
  els.svg=document.createElementNS(ns,'svg');els.svg.setAttribute('class','board');
  els.svg.setAttribute('viewBox','0 0 '+(O*2+CS*N)+' '+(O*2+CS*N));els.svg.setAttribute('role','group');els.svg.setAttribute('aria-label','벽바둑 판');
  els.svg.addEventListener('click',boardEvent);els.svg.addEventListener('keydown',boardEvent);
  els.status=h('p',{class:'status'});els.ctl=h('div',{class:'row ctl'});
  els.side=h('div',{class:'side'});
  app.append(h('div',{class:'game'},
    h('div',{class:'boardbox'},
      h('div',{class:'guide'},h('div',{class:'head'},els.status,h('span',{class:'tnum',id:'tnum',style:'margin:0;flex:none'})),h('div',{class:'timer'},h('i',{id:'tbar'})),els.steps=h('div')),
      els.svg,els.ctl),
    els.side));
}
function updateGame(){
  var room=cur(),g=room&&G(room);if(!g)return;
  els.svg.innerHTML=boardSVG(room,g);
  var ps=players(room),mineI=myIdx(room),mine=isMyTurn(room,g),end=g.phase==='end',side=els.side,ctl=els.ctl;side.textContent='';ctl.textContent='';
  var status,steps=els.steps,who=pname(ps[g.turn]);steps.textContent='';steps.className='';
  if(end)status='대국 종료 · 색칠된 칸이 각자의 영역입니다';
  else if(g.phase==='place'){
    var pt=placeTypes(g,g.turn);if(pt.indexOf(S.ui.ptype)<0)S.ui.ptype=pt[0];
    status=mine?'빈 칸을 눌러 '+(S.ui.ptype==='s'?'■ 사각 말':'● 원형 말')+'을 놓으세요':who+'님이 말을 놓는 중입니다';
    steps.className='ord';steps.append('배치 순서');
    g.queue.forEach(function(q,k){steps.append(h('i',{class:k<g.qi?'done':k===g.qi?'now':'',style:'background:'+COLORS[q],title:pname(ps[q]),text:String(k+1)}));});
    steps.append('모두 놓으면 대국이 시작됩니다');
  }else{
    var at=mine?(S.ui.pend?2:S.ui.sel!=null?1:0):-1;
    if(!mine)status=who+'님이 두는 중입니다'+(mineI<0?' · 관전 중':'');
    else if(at===2)status='점선으로 표시된 면 중 한 곳을 눌러 벽을 세우세요';
    else if(at===1)status=!selMoves(g).length?'이 말은 지금 갈 곳이 없습니다. 다른 말을 고르세요':S.ui.brk?'벽을 부수고 지나갈 칸을 누르세요':'흰 점이 있는 칸 중 이동할 곳을 누르세요';
    else status='내 차례 · 움직일 말을 누르세요';
    steps.className='steps';
    ['말 고르기','이동','벽 세우기'].forEach(function(t,k){steps.append(h('div',{class:'step'+(k===at?' on':k<at?' done':'')},h('b',{text:String(k+1)}),t));});
  }
  els.status.textContent=status;
  if(mine&&g.phase==='place'){
    var types=placeTypes(g,g.turn);if(types.indexOf(S.ui.ptype)<0)S.ui.ptype=types[0];
    if(types.length>1)types.forEach(function(t){
      ctl.append(h('button',{class:'btn'+(S.ui.ptype===t?' primary':''),type:'button','aria-pressed':S.ui.ptype===t,text:t==='s'?'■ 사각 말 놓기':'● 원형 말 놓기',onclick:function(){S.ui.ptype=t;render();}}));});
    else ctl.append(h('span',{class:'hint',style:'margin:0',text:(types[0]==='s'?'■ 사각':'● 원형')+' 말을 놓을 차례입니다.'}));
  }
  if(mine&&g.phase==='move'){
    var used=g.breakUsed[g.turn];
    if(g.canBreak)ctl.append(h('button',{class:'btn'+(S.ui.brk?' on':''),type:'button',disabled:used||!!S.ui.pend,'aria-pressed':S.ui.brk,text:used?'벽 부수기 사용함':S.ui.brk?'벽 부수기 켜짐':'벽 부수기',onclick:function(){S.ui.brk=!S.ui.brk;render();}}));
    if(S.ui.pend||S.ui.sel!=null)ctl.append(h('button',{class:'btn ghost',type:'button',text:'다시 고르기',onclick:function(){S.ui.pend=null;S.ui.sel=null;render();}}));
  }
  if(end&&g.result){
    var w=g.result.winners||[],title=w.length===1?pname(ps[w[0]])+' 승리':'무승부';
    side.append(h('section',{class:'card result'},h('h2',{text:title}),
      h('p',{class:'hint',style:'margin:0 0 12px',text:'점수는 차지한 칸 수, 괄호는 가장 큰 단일 영역입니다.'}),
      h('div',{class:'row'},net.role==='host'?h('button',{class:'btn primary',type:'button',text:'한 판 더',onclick:rematch}):h('span',{class:'hint',style:'margin:0',text:'방장이 다음 판을 열 수 있습니다.'}),
        h('button',{class:'btn ghost',type:'button',text:net.role==='host'?'방 닫기':'나가기',onclick:leaveRoom}))));
  }
  var list=h('section',{class:'card'},h('h2',{text:'플레이어'}));
  ps.forEach(function(p,i){
    var info=CNAME[i]+(!g.canBreak?'':g.breakUsed[i]?' · 벽 부수기 사용함':' · 벽 부수기 1회 남음');
    list.append(h('div',{class:'pl'+(!end&&g.turn===i?' turn':''),style:'margin-bottom:8px'},
      h('span',{class:'dot',style:'background:'+COLORS[i]}),
      h('div',{class:'nm'},pname(p)+(p.id===S.me.id&&!p.ai?' (나)':''),h('small',{text:info})),
      end&&g.result?h('div',{class:'sc',text:g.result.scores[i]+' ('+g.result.largest[i]+')'}):null));
  });
  if(!end)list.append(h('button',{class:'btn sm ghost',type:'button',text:net.role==='host'?'방 닫기 (대국 종료)':mineI>=0?'나가기 (AI가 대신 둡니다)':'관전 그만하기',onclick:leaveRoom}));
  side.append(list);
  updateTimer(room);
}

/* ----- 시작 ----- */
$('nick-btn').addEventListener('click',function(){$('nick-input').value=S.me.nick;var d=$('nickdlg');if(d.showModal)d.showModal();else d.setAttribute('open','');$('nick-input').select();});
$('nick-cancel').addEventListener('click',function(){var d=$('nickdlg');if(d.close)d.close();else d.removeAttribute('open');});
$('nickform').addEventListener('submit',function(e){e.preventDefault();var n=cleanNick($('nick-input').value);
  if(!n){toast('닉네임을 한 글자 이상 입력해 주세요.');return;}setNick(n,true);var d=$('nickdlg');if(d.close)d.close();else d.removeAttribute('open');render();});
document.addEventListener('visibilitychange',function(){
  if(document.hidden||!net.peer)return;
  try{if(net.peer.disconnected&&!net.peer.destroyed)net.peer.reconnect();}catch(e){}
  if(net.role==='guest'&&net.conn&&!net.conn.open&&cur()){net.tries=0;guestLost();}
});
window.addEventListener('beforeunload',function(e){var room=cur();if(net.role==='host'&&room&&net.conns.length){e.preventDefault();e.returnValue='';}});

S.me.id=stGet('sessionStorage','wallgo2-id')||('u-'+rid());stSet('sessionStorage','wallgo2-id',S.me.id);
var NICK_A=['밤샘','대기','철수','지각','졸린','배고픈','칼퇴','야식','막차','열일','피곤한','신난'],NICK_B=['조명팀','붐맨','그립','막내','감독','촬감','조감독','미술팀','분장팀','스크립터','포커스','제작부'];
function crewNick(){return NICK_A[Math.floor(Math.random()*NICK_A.length)]+' '+NICK_B[Math.floor(Math.random()*NICK_B.length)];}
var savedNick=cleanNick(stGet('localStorage','wallgo2-nick'));
if(savedNick)setNick(savedNick,false);else setNick(crewNick(),true);
render();setInterval(tick,400);
var first=location.hash.replace('#','').toUpperCase();
if(/^[A-Z0-9]{6}$/.test(first))joinRoom(first);
})();
