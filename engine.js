/* 벽바둑 2 — 규칙 엔진과 AI. 화면(DOM)은 건드리지 않습니다. */
/* ---------- 규칙 엔진 (DOM을 쓰지 않는 순수 함수) ---------- */
var N=7, TURN_MS=90000, DR=[-1,0,1,0], DC=[0,1,0,-1];
function clone(g){return JSON.parse(JSON.stringify(g));}
function newGame(n,now,limit){
  if(limit==null)limit=TURN_MS;
  var g={n:n,limit:limit,canBreak:n===3,pieces:[],hw:[],vw:[],phase:'place',queue:[],qi:0,turn:0,breakUsed:[],left:[],deadline:limit?now+limit:0,seq:0,last:null,result:null};
  for(var i=0;i<N*(N-1);i++){g.hw.push(0);g.vw.push(0);}
  for(var p=0;p<n;p++){g.breakUsed.push(false);g.left.push(n===2?{s:2,c:0}:{s:1,c:1});}
  if(n===2){
    g.pieces.push({p:0,t:'c',r:1,c:1},{p:0,t:'c',r:5,c:5},{p:1,t:'c',r:1,c:5},{p:1,t:'c',r:5,c:1});
    g.queue=[0,1,1,0];
  }else g.queue=[0,1,2,2,1,0];
  g.turn=g.queue[0];
  return g;
}
function wallRef(r,c,d){
  if(d===0) return r===0?null:{t:'h',i:(r-1)*N+c};
  if(d===2) return r===N-1?null:{t:'h',i:r*N+c};
  if(d===3) return c===0?null:{t:'v',i:r*(N-1)+c-1};
  return c===N-1?null:{t:'v',i:r*(N-1)+c};
}
function wallVal(g,w){return (w.t==='h'?g.hw:g.vw)[w.i];}
function setWall(g,w,v){(w.t==='h'?g.hw:g.vw)[w.i]=v;}
function occ(g,r,c,skip){for(var i=0;i<g.pieces.length;i++){var p=g.pieces[i];if(i!==skip&&p.r===r&&p.c===c)return true;}return false;}
function freeSides(g,r,c){var out=[];for(var d=0;d<4;d++){var w=wallRef(r,c,d);if(w&&!wallVal(g,w))out.push(w);}return out;}
function stepTo(g,r,c,d){var w=wallRef(r,c,d);if(!w)return null;return {r:r+DR[d],c:c+DC[d],w:wallVal(g,w)?w:null};}
/* 한 말이 갈 수 있는 칸. brk가 있으면 그 벽을 부숴야 갈 수 있는 칸 */
function pieceMoves(g,pi){
  var pc=g.pieces[pi],best={};
  function add(r,c,walls){if(walls.length>1)return;var k=r*N+c;if(!best[k]||walls.length<best[k].walls.length)best[k]={r:r,c:c,walls:walls};}
  for(var d=0;d<4;d++){
    var a=stepTo(g,pc.r,pc.c,d);if(!a||occ(g,a.r,a.c,pi))continue;
    var w1=a.w?[a.w]:[];add(a.r,a.c,w1);
    var dirs=pc.t==='s'?[d]:[(d+1)%4,(d+3)%4];
    for(var j=0;j<dirs.length;j++){
      var b=stepTo(g,a.r,a.c,dirs[j]);if(!b||occ(g,b.r,b.c,pi))continue;
      add(b.r,b.c,b.w?w1.concat([b.w]):w1);
    }
  }
  var out=[];
  for(var k in best){var v=best[k],brk=v.walls[0]||null;
    if(brk&&(!g.canBreak||g.breakUsed[pc.p]))continue;
    if(!brk&&freeSides(g,v.r,v.c).length===0)continue;
    out.push({pi:pi,r:v.r,c:v.c,brk:brk});}
  return out;
}
function turnOptions(g,p){
  var out=[],i;
  for(i=0;i<g.pieces.length;i++)if(g.pieces[i].p===p)out=out.concat(pieceMoves(g,i));
  if(out.length)return out;
  for(i=0;i<g.pieces.length;i++){var pc=g.pieces[i];
    if(pc.p===p&&freeSides(g,pc.r,pc.c).length)out.push({pi:i,r:pc.r,c:pc.c,brk:null,stay:true});}
  return out;
}
function scoreGame(g){
  var comp=[],list=[],i;for(i=0;i<N*N;i++)comp.push(-1);
  for(i=0;i<N*N;i++){if(comp[i]>=0)continue;var id=list.length,q=[i],size=0;comp[i]=id;
    while(q.length){var x=q.pop();size++;var r=Math.floor(x/N),c=x%N;
      for(var d=0;d<4;d++){var w=wallRef(r,c,d);if(!w||wallVal(g,w))continue;var y=(r+DR[d])*N+c+DC[d];if(comp[y]<0){comp[y]=id;q.push(y);}}}
    list.push({size:size,owners:[]});}
  g.pieces.forEach(function(pc){var o=list[comp[pc.r*N+pc.c]].owners;if(o.indexOf(pc.p)<0)o.push(pc.p);});
  var scores=[],largest=[],sep=true,p;for(p=0;p<g.n;p++){scores.push(0);largest.push(0);}
  list.forEach(function(rg){if(rg.owners.length>1)sep=false;else if(rg.owners.length===1){var o=rg.owners[0];scores[o]+=rg.size;if(rg.size>largest[o])largest[o]=rg.size;}});
  var owner=comp.map(function(id){return list[id].owners.length===1?list[id].owners[0]:-1;});
  var top=0;for(p=1;p<g.n;p++)if(scores[p]>scores[top]||(scores[p]===scores[top]&&largest[p]>largest[top]))top=p;
  var winners=[];for(p=0;p<g.n;p++)if(scores[p]===scores[top]&&largest[p]===largest[top])winners.push(p);
  return {sep:sep,scores:scores,largest:largest,owner:owner,winners:winners};
}
function finishTurn(s,now){
  s.seq++;s.deadline=s.limit?now+s.limit:0;
  var res=scoreGame(s),next=-1;
  if(!res.sep)for(var k=1;k<=s.n;k++){var q=(s.turn+k)%s.n;if(turnOptions(s,q).length){next=q;break;}}
  if(next<0){s.phase='end';s.result={scores:res.scores,largest:res.largest,owner:res.owner,winners:res.winners};}
  else s.turn=next;
  return s;
}
function applyTurn(g,o,wall,now){
  var s=clone(g),pc=s.pieces[o.pi],from={r:pc.r,c:pc.c};
  if(o.brk){setWall(s,o.brk,0);s.breakUsed[pc.p]=true;}
  pc.r=o.r;pc.c=o.c;setWall(s,wall,pc.p+1);
  s.last={pi:o.pi,from:from,wall:wall,brk:o.brk||null,p:pc.p};
  return finishTurn(s,now);
}
function applyPlace(g,a,now){
  var s=clone(g),p=s.turn;
  s.pieces.push({p:p,t:a.t,r:a.r,c:a.c});s.left[p][a.t]--;s.qi++;
  s.last={pi:s.pieces.length-1,p:p,place:true};
  s.seq++;s.deadline=s.limit?now+s.limit:0;
  if(s.qi>=s.queue.length){s.phase='move';s.turn=0;}else s.turn=s.queue[s.qi];
  return s;
}
function placeTypes(g,p){var t=[];if(g.left[p].s>0)t.push('s');if(g.left[p].c>0)t.push('c');return t;}
function validPlace(g,a){return g.phase==='place'&&a.r>=0&&a.r<N&&a.c>=0&&a.c<N&&!occ(g,a.r,a.c,-1)&&g.left[g.turn][a.t]>0;}

/* ---------- AI ---------- */
function territory(g){
  var dist=[],p,i;
  for(p=0;p<g.n;p++){var d=[];for(i=0;i<N*N;i++)d.push(99);var q=[];
    g.pieces.forEach(function(pc){if(pc.p===p){d[pc.r*N+pc.c]=0;q.push(pc.r*N+pc.c);}});
    for(var h=0;h<q.length;h++){var x=q[h],r=Math.floor(x/N),c=x%N;
      for(var k=0;k<4;k++){var w=wallRef(r,c,k);if(!w||wallVal(g,w))continue;var y=(r+DR[k])*N+c+DC[k];if(d[y]>d[x]+1){d[y]=d[x]+1;q.push(y);}}}
    dist.push(d);}
  var cnt=[];for(p=0;p<g.n;p++)cnt.push(0);
  for(i=0;i<N*N;i++){var m=99,who=-1,tie=false;
    for(p=0;p<g.n;p++){if(dist[p][i]<m){m=dist[p][i];who=p;tie=false;}else if(dist[p][i]===m)tie=true;}
    if(m<99&&!tie)cnt[who]++;}
  return cnt;
}
function lead(arr,p){var o=-1e9;for(var i=0;i<arr.length;i++)if(i!==p&&arr[i]>o)o=arr[i];return arr[p]-o;}
function evalState(g,p){
  if(g.phase==='end')return lead(g.result.scores,p)*100+lead(g.result.largest,p);
  return lead(territory(g),p);
}
function listActions(g,p){
  var out=[];turnOptions(g,p).forEach(function(o){var t=g;if(o.brk){t=clone(g);setWall(t,o.brk,0);}
    freeSides(t,o.r,o.c).forEach(function(w){out.push({o:o,w:w});});});
  return out;
}
function aiTurn(g,p){
  var scored=listActions(g,p).map(function(a){var s=applyTurn(g,a.o,a.w,0);
    return {a:a,s:s,v:evalState(s,p)-(a.o.brk?2.5:0)+Math.random()*0.3};}).sort(function(x,y){return y.v-x.v;});
  var best=scored[0],bv=-1e9;
  scored.slice(0,8).forEach(function(c){var v=c.v;
    if(c.s.phase!=='end'&&c.s.turn!==p){var q=c.s.turn,bq=-1e9,mine=null;
      listActions(c.s,q).forEach(function(b){var s2=applyTurn(c.s,b.o,b.w,0),vq=evalState(s2,q)-(b.o.brk?2.5:0);
        if(vq>bq){bq=vq;mine=evalState(s2,p);}});
      if(mine!==null)v=mine-(c.a.o.brk?2.5:0)+Math.random()*0.2;}
    if(v>bv){bv=v;best=c;}});
  return best.a;
}
function aiPlace(g,p){
  var types=placeTypes(g,p),t=types[Math.floor(Math.random()*types.length)],best=null,bv=-1e9;
  for(var r=0;r<N;r++)for(var c=0;c<N;c++){if(occ(g,r,c,-1))continue;
    var s=clone(g);s.pieces.push({p:p,t:t,r:r,c:c});
    var v=lead(territory(s),p)-0.15*(Math.abs(r-3)+Math.abs(c-3))+Math.random()*0.8;
    if(v>bv){bv=v;best={t:t,r:r,c:c};}}
  return best;
}
function randomTurn(g,p){
  var acts=listActions(g,p),plain=acts.filter(function(a){return !a.o.brk;});
  if(plain.length)acts=plain;return acts[Math.floor(Math.random()*acts.length)];
}
function randomPlace(g,p){
  var cells=[];for(var r=0;r<N;r++)for(var c=0;c<N;c++)if(!occ(g,r,c,-1))cells.push([r,c]);
  var x=cells[Math.floor(Math.random()*cells.length)];return {t:placeTypes(g,p)[0],r:x[0],c:x[1]};
}
if(typeof module!=='undefined')module.exports={newGame:newGame,applyTurn:applyTurn,applyPlace:applyPlace,aiTurn:aiTurn,aiPlace:aiPlace,randomTurn:randomTurn,randomPlace:randomPlace,turnOptions:turnOptions,scoreGame:scoreGame,pieceMoves:pieceMoves,setWall:setWall,wallRef:wallRef};
