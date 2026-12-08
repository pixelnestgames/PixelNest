// Cloudflare Worker (free plan, no card). Holds the AI key server-side; the browser never sees it.
// Setup: dash.cloudflare.com > Workers > Create > paste this file.
//   Secret  GEMINI_API_KEY  = free key from https://aistudio.google.com/apikey   (free tier has rate limits)
//   Var     ALLOWED_ORIGIN  = https://pixelnestgames.github.io
//   Var     FIREBASE_PROJECT_ID = projectId from your PixelNest Firebase config
//   Var     MODEL (optional)= a current Gemini model name
// Then in grandmaster-lab.html set window.GM_TUTOR_URL to the worker URL.
const J=(o,s,h)=>new Response(JSON.stringify(o),{status:s||200,headers:{'Content-Type':'application/json',...h}});
const b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const part=s=>JSON.parse(new TextDecoder().decode(b64(s)));
// Firebase ID token check: RS256 signature against Google's public keys, plus claims
async function verify(tok,pid){try{const[h,p,s]=tok.split('.'),H=part(h),P=part(p),now=Date.now()/1000;
 if(!pid||H.alg!='RS256'||P.aud!=pid||P.iss!='https://securetoken.google.com/'+pid||!P.sub||!(P.exp>now)||!(P.iat<=now+60))return null;
 const{keys}=await(await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',{cf:{cacheTtl:3600,cacheEverything:true}})).json();
 const jwk=keys.find(k=>k.kid==H.kid);if(!jwk)return null;
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64(s),new TextEncoder().encode(h+'.'+p))?P:null}catch{return null}}
export default{async fetch(req,env){const o=env.ALLOWED_ORIGIN,cors={'Access-Control-Allow-Origin':o,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'POST, OPTIONS',Vary:'Origin'};
 if(req.method=='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!='POST'||req.headers.get('Origin')!=o)return J({error:'forbidden'},403,cors);
 if(!await verify((req.headers.get('Authorization')||'').replace(/^Bearer /,''),env.FIREBASE_PROJECT_ID))return J({error:'sign in required'},401,cors);
 let b;try{b=await req.json()}catch{return J({error:'bad json'},400,cors)}
 const lang=String(b.langName||b.lang||'English').slice(0,30),lv=+b.level||1;let sys,user;
 if(b.mode=='translate'){const t=(Array.isArray(b.text)?b.text:[]).slice(0,4).map(x=>String(x).slice(0,600));
  sys=`Translate chess lesson text into ${lang}. Keep square names like e4 and piece letters unchanged. Return ONLY a JSON array of strings, same length and order.`;user=JSON.stringify(t)}
 else{sys=`You are a friendly professional chess coach for a level ${lv}/4 student. Answer in ${lang}, in at most 4 short sentences. Give hints before full answers. Never invent moves: use only the position (FEN) given.`;
  user=`Lesson: ${String(b.lesson||'').slice(0,80)}\nPosition FEN: ${String(b.fen||'').slice(0,100)}\nStudent: ${String(b.q||'').slice(0,500)}`}
 const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env.MODEL||'gemini-3.8-flash'}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify({systemInstruction:{parts:[{text:sys}]},contents:[{role:'user',parts:[{text:user}]}],generationConfig:{maxOutputTokens:2048,temperature:.4}})});
 if(!r.ok)return J({error:'AI service error '+r.status},502,cors);
 const txt=((await r.json()).candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
 if(b.mode=='translate'){try{return J({text:JSON.parse(txt.replace(/^```json|```$/g,'').trim())},200,cors)}catch{return J({error:'bad translation'},502,cors)}}
 return J({answer:txt},200,cors)}};
