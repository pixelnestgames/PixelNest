'use strict';
/* Chess engine: copied unchanged from chess.html (lines for N/K/D/R, init, att, gen, make, inChk, legal, insuf, SAN) so server and client agree. */
const crypto=require('crypto'),FL='abcdefgh';
const N=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]],K=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]],D=[[-1,-1],[-1,1],[1,-1],[1,1]],R=[[-1,0],[1,0],[0,-1],[0,1]];
const V={P:100,N:320,B:330,R:500,Q:900,K:0};
function init(){const b=[];for(const ch of'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')if(ch!='/'){if(+ch)for(let i=0;i<+ch;i++)b.push('');else b.push((ch<'a'?'w':'b')+ch.toUpperCase())}return{b,t:'w',c:{K:1,Q:1,k:1,q:1},ep:-1,h:0,n:1}}
function att(b,s,by){const r=s>>3,c=s&7,at=(x,y)=>x>=0&&x<8&&y>=0&&y<8?b[x*8+y]:null;
 for(const dc of[-1,1])if(at(r+(by=='w'?1:-1),c+dc)==by+'P')return 1;
 for(const[a,d]of N)if(at(r+a,c+d)==by+'N')return 1;
 for(const[a,d]of K)if(at(r+a,c+d)==by+'K')return 1;
 for(const[ds,ts]of[[D,'BQ'],[R,'RQ']])for(const[a,d]of ds){let x=r+a,y=c+d,p;while((p=at(x,y))==='')x+=a,y+=d;if(p&&p[0]==by&&ts.includes(p[1]))return 1}
 return 0}
function gen(s){const{b,t}=s,o=t=='w'?'b':'w',m=[],up=t=='w'?-1:1;
 for(let i=0;i<64;i++){const p=b[i];if(!p||p[0]!=t)continue;const r=i>>3,c=i&7,k=p[1],add=(to,x={})=>m.push({f:i,t:to,...x});
  if(k=='P'){const r1=r+up;if(r1<0||r1>7)continue;
   const pm=(to,x={})=>{if(r1==0||r1==7)for(const q of'QRBN')add(to,{pr:q,...x});else add(to,x)};
   if(!b[r1*8+c]){pm(r1*8+c);if(r==(t=='w'?6:1)&&!b[(r+2*up)*8+c])add((r+2*up)*8+c,{dp:1})}
   for(const dc of[-1,1]){const cc=c+dc;if(cc<0||cc>7)continue;const to=r1*8+cc;if(b[to]&&b[to][0]==o)pm(to);else if(to==s.ep)add(to,{ep:1})}}
  else if(k=='N'||k=='K'){for(const[a,d]of k=='N'?N:K){const x=r+a,y=c+d;if(x<0||x>7||y<0||y>7)continue;const q=b[x*8+y];if(!q||q[0]==o)add(x*8+y)}
   if(k=='K'&&i==(t=='w'?60:4)&&!att(b,i,o)){
    if(s.c[t=='w'?'K':'k']&&!b[i+1]&&!b[i+2]&&b[i+3]==t+'R'&&!att(b,i+1,o))add(i+2,{cs:1});
    if(s.c[t=='w'?'Q':'q']&&!b[i-1]&&!b[i-2]&&!b[i-3]&&b[i-4]==t+'R'&&!att(b,i-1,o))add(i-2,{cs:-1})}}
  else for(const[a,d]of k=='B'?D:k=='R'?R:[...D,...R]){let x=r+a,y=c+d;while(x>=0&&x<8&&y>=0&&y<8){const q=b[x*8+y];if(!q)add(x*8+y);else{if(q[0]==o)add(x*8+y);break}x+=a;y+=d}}}
 return m}
function make(s,m){const b=s.b.slice(),p=b[m.f],t=s.t,c={...s.c};let cap=b[m.t];
 b[m.t]=m.pr?t+m.pr:p;b[m.f]='';
 if(m.ep){const q=m.t+(t=='w'?8:-8);cap=b[q];b[q]=''}
 if(m.cs){const rf=m.cs>0?m.t+1:m.t-2,rt=m.cs>0?m.t-1:m.t+1;b[rt]=b[rf];b[rf]=''}
 if(p[1]=='K'){if(t=='w')c.K=c.Q=0;else c.k=c.q=0}
 for(const[q,k]of[[63,'K'],[56,'Q'],[7,'k'],[0,'q']])if(m.f==q||m.t==q)c[k]=0;
 return{b,t:t=='w'?'b':'w',c,ep:m.dp?(m.f+m.t)/2:-1,h:p[1]=='P'||cap?0:s.h+1,n:s.n+(t=='b')}}
const opp=t=>t=='w'?'b':'w',inChk=s=>att(s.b,s.b.indexOf(s.t+'K'),opp(s.t));
const legal=s=>gen(s).filter(m=>{const n=make(s,m);return!att(n.b,n.b.indexOf(s.t+'K'),n.t)});
const insuf=b=>{const x=b.filter(p=>p&&p[1]!='K');return!x.length||(x.length==1&&'BN'.includes(x[0][1]))};
function SAN(s,m){if(m.cs)return m.cs>0?'O-O':'O-O-O';const p=s.b[m.f][1],f=FL[m.t&7]+(8-(m.t>>3)),cap=s.b[m.t]||m.ep;
 if(p=='P')return(cap?FL[m.f&7]+'x':'')+f+(m.pr?'='+m.pr:'');
 const amb=legal(s).some(x=>x.t==m.t&&x.f!=m.f&&s.b[x.f]==s.b[m.f]);return p+(amb?FL[m.f&7]:'')+(cap?'x':'')+f}

/* ---------- Room logic (pure functions: no Firebase, unit-testable) ---------- */
const TCS=[[60,0],[180,2],[300,0],[600,0]];
const tcOk=(b,i)=>TCS.some(t=>t[0]===b&&t[1]===i);
const skey=s=>crypto.createHash('sha1').update(s.b.join(',')+s.t+[s.c.K,s.c.Q,s.c.k,s.c.q].join('')+s.ep).digest('hex').slice(0,12);
function fresh(tc){const s=init();return{b:s.b,t:'w',c:s.c,ep:s.ep,h:0,n:1,keys:[skey(s)],mv:[],wt:tc[0]*1000,bt:tc[0]*1000,inc:tc[1],tcs:tc.join('+'),lt:0,dl:null}}
function newRoom(uid,name,tc,x){return{...fresh(tc),status:'waiting',players:[uid],cr:uid,cn:name,open:false,want:'r',ts:Date.now(),...x}}
function join(r,uid,name,now){const pref=r.want==='r'?(Math.random()<.5?'w':'b'):r.want,o=pref==='w'?'b':'w';
 return{status:'active',open:false,players:[r.cr,uid],['p'+pref]:r.cr,['p'+o]:uid,['n'+pref]:r.cn,['n'+o]:name,lt:now,dl:now+60000}}
function rematch(r,now){const x=fresh([r.wt0||r.base||+r.tcs.split('+')[0],r.inc]);return{...x,status:'active',open:false,players:r.players,pw:r.pb,pb:r.pw,nw:r.nb,nb:r.nw,cr:r.cr,cn:r.cn,ts:now,lt:now,dl:now+60000}}
const done=(r,res,why,now)=>({status:'done',res,why,ended:now,dl:null});
function applyMove(r,d,uid,now){
 if(r.status!=='active')throw'This game is over';
 const side=r.t,oth=side==='w'?'b':'w';if(r['p'+side]!==uid)throw'It is not your turn';
 const f=d.f,t=d.t,pr=d.pr||null;
 if(!Number.isInteger(f)||!Number.isInteger(t)||f<0||f>63||t<0||t>63||(pr!==null&&!'QRBN'.includes(pr)))throw'Bad move';
 let tl=r[side+'t'];const clocked=r.mv.length>=2;if(clocked)tl-=now-r.lt;
 if(tl<=0)return{...done(r,oth,'timeout',now),[side+'t']:0};
 const s={b:r.b,t:r.t,c:r.c,ep:r.ep,h:r.h,n:r.n},m=legal(s).find(x=>x.f===f&&x.t===t&&(x.pr||null)===pr);
 if(!m)throw'Illegal move';
 const san=SAN(s,m),ns=make(s,m),ms=legal(ns),chk=inChk(ns),keys=[...r.keys,skey(ns)];
 let res=null,why=null;
 if(!ms.length){res=chk?side:'d';why=chk?'checkmate':'stalemate'}
 else if(ns.h>=100){res='d';why='50-move rule'}
 else if(keys.filter(k=>k===keys[keys.length-1]).length>=3){res='d';why='repetition'}
 else if(insuf(ns.b)){res='d';why='insufficient material'}
 const e={f,t,s:san+(!ms.length&&chk?'#':chk?'+':'')};if(m.pr)e.pr=m.pr;if(m.cs)e.cs=m.cs;
 const p={b:ns.b,t:ns.t,c:ns.c,ep:ns.ep,h:ns.h,n:ns.n,keys,mv:[...r.mv,e],lt:now,[side+'t']:tl+(clocked?r.inc*1000:0)};
 const mvN=r.mv.length+1;p.dl=mvN<2?now+60000:now+p[oth+'t'];
 return res?{...p,...done(r,res,why,now)}:p}
function flag(r,now){if(r.status!=='active')return null;
 if(r.mv.length<2)return now>r.dl?{status:'aborted',res:'x',why:'no first move',ended:now,dl:null}:null;
 return r[r.t+'t']-(now-r.lt)<=0?{...done(r,r.t==='w'?'b':'w','timeout',now),[r.t+'t']:0}:null}
function resign(r,uid,now){if(r.status!=='active'||!r.players.includes(uid))throw'No active game';
 return r.mv.length<2?{status:'aborted',res:'x',why:'aborted',ended:now,dl:null}:done(r,r.pw===uid?'b':'w','resignation',now)}
module.exports={tcOk,newRoom,join,rematch,applyMove,flag,resign};
