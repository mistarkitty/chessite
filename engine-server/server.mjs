import http from "node:http";
import { spawn } from "node:child_process";
import readline from "node:readline";

const PORT=Number(process.env.PORT||8080);
const TOKEN=process.env.ENGINE_API_TOKEN||"";
const BIN=process.env.STOCKFISH_BIN||"/usr/games/stockfish";
const THREADS=Math.max(1,Math.min(2,Number(process.env.STOCKFISH_THREADS||2)));
const HASH=Math.max(32,Math.min(1024,Number(process.env.STOCKFISH_HASH_MB||512)));
const MAX_BODY=16_384;

class UciEngine {
  constructor(){
    this.process=spawn(BIN,[],{stdio:["pipe","pipe","pipe"]});
    this.queue=Promise.resolve();
    this.ready=false;
    this.current=null;
    this.startup=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error("Stockfish startup timed out")),20000);
      this.startupResolve=()=>{clearTimeout(timer);this.ready=true;resolve()};
      this.startupReject=error=>{clearTimeout(timer);reject(error)};
    });
    const lines=readline.createInterface({input:this.process.stdout});
    lines.on("line",line=>this.onLine(line.trim()));
    this.process.on("error",error=>this.startupReject?.(error));
    this.process.on("exit",(code)=>{this.ready=false;this.current?.reject(new Error("Stockfish exited: "+code));this.startupReject?.(new Error("Stockfish exited: "+code))});
    this.process.stderr.on("data",()=>{});
    this.send("uci");
  }
  send(command){this.process.stdin.write(command+"\n")}
  onLine(line){
    if(line==="uciok"){this.send("setoption name Threads value "+THREADS);this.send("setoption name Hash value "+HASH);this.send("isready");return}
    if(line==="readyok"){this.startupResolve?.();this.current?.readyResolve?.();return}
    if(this.current&&line.startsWith("info ")){if(!/\\bmultipv\\s+\\d+/.test(line)||/\\bmultipv\\s+1\\b/.test(line))this.current.info=line;this.current.infos.push(line);return}
    if(this.current&&line.startsWith("bestmove ")){const job=this.current;this.current=null;job.resolve({best:line.split(/\s+/)[1],info:job.info,infos:job.infos});}
  }
  analyze({fen,depth,multi}){
    const task=this.queue.then(async()=>{
      await this.startup;
      return await new Promise((resolve,reject)=>{
        const job={info:"",infos:[],timedOut:false,resolve:value=>{clearTimeout(job.timer);if(job.timedOut)reject(new Error("Analysis timed out"));else resolve(value)},reject:error=>{clearTimeout(job.timer);reject(error)}};
        job.timer=setTimeout(()=>{if(this.current===job){job.timedOut=true;this.send("stop")}},80000);
        this.current=job;
        this.send("setoption name MultiPV value "+multi);
        this.send("position fen "+fen);
        this.send("go depth "+depth);
      });
    });
    this.queue=task.then(()=>undefined,()=>undefined);
    return task;
  }
}
const engine=new UciEngine();
const server=http.createServer(async(req,res)=>{
  const send=(status,data)=>{res.writeHead(status,{"content-type":"application/json","cache-control":"no-store"});res.end(JSON.stringify(data))};
  if(req.method==="GET"&&req.url==="/health"){return send(engine.ready?200:503,{ok:engine.ready,engine:"Stockfish",threads:THREADS,hashMb:HASH})}
  if(req.method!=="POST"||req.url!=="/analyze")return send(404,{error:"Not found"});
  if(!TOKEN||req.headers.authorization!=="Bearer "+TOKEN)return send(401,{error:"Unauthorized"});
  let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>MAX_BODY){send(413,{error:"Request too large"});req.destroy();return}}
  let body;try{body=JSON.parse(raw)}catch{return send(400,{error:"Invalid JSON"})}
  if(!body||typeof body.fen!=="string"||body.fen.length>200||!Number.isInteger(body.depth)||body.depth<1||body.depth>24||!Number.isInteger(body.multi)||body.multi<1||body.multi>16)return send(400,{error:"Invalid analysis request"});
  try{const result=await engine.analyze(body);return send(200,result)}catch(error){console.error(error);return send(503,{error:"Stockfish analysis failed"})}
});
server.listen(PORT,"0.0.0.0",()=>console.log("Chessite Stockfish API listening on "+PORT));
