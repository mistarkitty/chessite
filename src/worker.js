import { Chess } from "chess.js";

const encoder = new TextEncoder();
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
});
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const randomToken = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const hash = async value => b64(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
const passwordHash = async (password, salt) => {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const normalized=salt.replace(/-/g,"+").replace(/_/g,"/");
  const padded=normalized+"=".repeat((4-normalized.length%4)%4);
  const saltBytes=Uint8Array.from(atob(padded),c=>c.charCodeAt(0));
  return b64(await crypto.subtle.deriveBits({name:"PBKDF2",salt:saltBytes,iterations:310000,hash:"SHA-256"},key,256));
};
const cookie = request => (request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("chessite_session="))?.slice(17) || null;
const validUsername = s => typeof s==="string" && /^[A-Za-z0-9_]{3,20}$/.test(s);
const validPassword = s => typeof s==="string" && s.length>=10 && s.length<=128;
const timeControls = new Set(["1+0","1+1","3+0","3+2","5+0","5+3","10+0","10+5","15+10"]);

async function currentUser(request, env) {
  const token=cookie(request); if(!token) return null;
  const row=await env.DB.prepare("SELECT u.id,u.username,u.rating,u.wins,u.losses,u.draws FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(await hash(token),Date.now()).first();
  return row||null;
}
async function issueSession(user, env) {
  const token=randomToken(), now=Date.now();
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)").bind(await hash(token),user.id,now+30*86400000,now).run();
  return { "set-cookie": `chessite_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000` };
}
async function api(request, env, url) {
  const path=url.pathname, method=request.method;
  if(path==="/api/auth/register" && method==="POST") {
    const body=await request.json().catch(()=>({}));
    if(!validUsername(body.username)) return json({error:"Username must be 3-20 characters: letters, numbers, underscores."},400);
    if(!validPassword(body.password)) return json({error:"Password must be 10-128 characters."},400);
    const salt=randomToken().slice(0,32), digest=await passwordHash(body.password,salt), id=crypto.randomUUID(), now=Date.now();
    try { await env.DB.prepare("INSERT INTO users(id,username,password_salt,password_hash,created_at) VALUES(?,?,?,?,?)").bind(id,body.username,salt,digest,now).run(); }
    catch { return json({error:"That username is already taken."},409); }
    const user={id,username:body.username,rating:1000,wins:0,losses:0,draws:0};
    return json({user},201,await issueSession(user,env));
  }
  if(path==="/api/auth/login" && method==="POST") {
    const body=await request.json().catch(()=>({}));
    if(typeof body.username!=="string" || typeof body.password!=="string") return json({error:"Enter your username and password."},400);
    const row=await env.DB.prepare("SELECT id,username,password_salt,password_hash,rating,wins,losses,draws FROM users WHERE username=? COLLATE NOCASE").bind(body.username).first();
    if(!row || await passwordHash(body.password,row.password_salt)!==row.password_hash) return json({error:"Incorrect username or password."},401);
    const user={id:row.id,username:row.username,rating:row.rating,wins:row.wins,losses:row.losses,draws:row.draws};
    return json({user},200,await issueSession(user,env));
  }
  if(path==="/api/auth/logout" && method==="POST") {
    const token=cookie(request); if(token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await hash(token)).run();
    return json({ok:true},200,{"set-cookie":"chessite_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0"});
  }
  if(path==="/api/auth/me" && method==="GET") {
    const user=await currentUser(request,env); return user?json({user}):json({user:null},401);
  }
  if(path.startsWith("/api/queue/")) {
    const user=await currentUser(request,env); if(!user) return json({error:"Sign in first."},401);
    const action=path.split("/").pop();
    if(action==="join" && method==="POST") {
      const body=await request.json().catch(()=>({}));
      if(!timeControls.has(body.timeControl)) return json({error:"Choose a supported time control."},400);
      const stub=env.MATCHMAKING.get(env.MATCHMAKING.idFromName(body.timeControl));
      return stub.fetch("https://queue/join",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:user.id,username:user.username,rating:user.rating,timeControl:body.timeControl})});
    }
    if(action==="status" && method==="GET") {
      const tc=url.searchParams.get("timeControl"); if(!timeControls.has(tc)) return json({error:"Invalid time control."},400);
      const stub=env.MATCHMAKING.get(env.MATCHMAKING.idFromName(tc));
      return stub.fetch("https://queue/status?id="+encodeURIComponent(user.id));
    }
    if(action==="leave" && method==="POST") {
      const body=await request.json().catch(()=>({}));
      if(!timeControls.has(body.timeControl)) return json({error:"Invalid time control."},400);
      const stub=env.MATCHMAKING.get(env.MATCHMAKING.idFromName(body.timeControl));
      return stub.fetch("https://queue/leave",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:user.id})});
    }
  }
  if(path==="/api/leaderboard" && method==="GET") {
    const rows=await env.DB.prepare("SELECT username,rating,wins,losses,draws FROM users ORDER BY rating DESC, wins DESC LIMIT 100").all();
    return json({players:rows.results||[]});
  }
  return json({error:"Not found."},404);
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(!url.pathname.startsWith("/api/")) return new Response("Chessite API",{status:200});
    if(request.method==="OPTIONS") return new Response(null,{status:204,headers:{"access-control-allow-origin":url.origin,"access-control-allow-credentials":"true","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type"}});
    try { return await api(request,env,url); } catch(error) { console.error(error); return json({error:"Server error."},500); }
  }
};

export class MatchmakingQueue {
  constructor(state,env){this.state=state;this.env=env;this.queue=[];this.ready=this.state.blockConcurrencyWhile(async()=>{this.queue=await this.state.storage.get("queue")||[];});}
  async fetch(request){
    await this.ready; const url=new URL(request.url);
    if(url.pathname==="/join"){
      const player=await request.json();
      this.queue=this.queue.filter(p=>p.id!==player.id);
      const opponent=this.queue.filter(p=>p.id!==player.id).sort((a,b)=>Math.abs(a.rating-player.rating)-Math.abs(b.rating-player.rating))[0];
      if(opponent){
        this.queue=this.queue.filter(p=>p.id!==opponent.id);
        const id=crypto.randomUUID(), now=Date.now();
        const white=Math.random()<.5?player:opponent, black=white===player?opponent:player;
        await this.env.DB.prepare("INSERT INTO matches(id,white_id,black_id,time_control,status,created_at) VALUES(?,?,?,?,?,?)").bind(id,white.id,black.id,player.timeControl,"matched",now).run();
        await this.state.storage.put("queue",this.queue);
        await this.state.storage.put("match:"+player.id,{id,opponent:opponent.username,opponentRating:opponent.rating,color:white.id===player.id?"white":"black",timeControl:player.timeControl});
        await this.state.storage.put("match:"+opponent.id,{id,opponent:player.username,opponentRating:player.rating,color:white.id===opponent.id?"white":"black",timeControl:player.timeControl});
        return json({status:"matched",match:await this.state.storage.get("match:"+player.id)});
      }
      this.queue.push({...player,joinedAt:Date.now()}); await this.state.storage.put("queue",this.queue);
      return json({status:"queued",position:this.queue.length});
    }
    if(url.pathname==="/status"){
      const id=url.searchParams.get("id"), match=await this.state.storage.get("match:"+id);
      if(match)return json({status:"matched",match});
      const item=this.queue.find(p=>p.id===id);
      return json({status:item?"queued":"idle",position:item?this.queue.indexOf(item)+1:0});
    }
    if(url.pathname==="/leave"){
      const {id}=await request.json(); this.queue=this.queue.filter(p=>p.id!==id); await this.state.storage.put("queue",this.queue); return json({status:"idle"});
    }
    return json({error:"Not found."},404);
  }
}
