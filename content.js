(() => {
  if (window.__chessiteEngineExtension) return;
  window.__chessiteEngineExtension = true;
  const defaults = {enabled:true,arrows:true,eval:true,autoplay:false,depth:16};
  let settings={...defaults}, worker=null, lastFen="", bestMove="", score="—", searching=false, board=null, overlay=null, evalBox=null, debounce=0, autoplayFen="";
  const files="abcdefgh";
  function getBoard(){return document.querySelector("#board");}
  function readPosition(){
    board=getBoard(); if(!board) return null;
    const squares=[...board.querySelectorAll(".square[data-square]")];
    if(squares.length!==64) return null;
    const ranks=[];
    for(let rank=8;rank>=1;rank--){
      let row="",empty=0;
      for(const file of files){
        const sq=board.querySelector('.square[data-square="'+file+rank+'"]');
        const img=sq?.querySelector("img.piece");
        if(!img){empty++;continue;}
        if(empty){row+=empty;empty=0;}
        const alt=(img.alt||"").toLowerCase();
        const type=({pawn:"p",knight:"n",bishop:"b",rook:"r",queen:"q",king:"k"})[alt.split(" ").pop()];
        if(!type)return null;
        row+=alt.startsWith("white")?type.toUpperCase():type;
      }
      if(empty)row+=empty;
      ranks.push(row);
    }
    const lastTo=board.querySelector(".square.last img.piece");
    const lastColor=lastTo?.alt?.startsWith("White")?"w":lastTo?.alt?.startsWith("Black")?"b":null;
    const turn=lastColor?(lastColor==="w"?"b":"w"):"w";
    return ranks.join("/")+" "+turn+" - - 0 1";
  }
  function ensureOverlay(){
    if(!board)return;
    if(getComputedStyle(board).position==="static")board.style.position="relative";
    if(!overlay){overlay=document.createElementNS("http://www.w3.org/2000/svg","svg");overlay.setAttribute("viewBox","0 0 8 8");overlay.classList.add("chessite-engine-arrows");overlay.style.cssText="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:30;overflow:visible";board.appendChild(overlay);}
    if(!evalBox){evalBox=document.createElement("div");evalBox.className="chessite-engine-eval";evalBox.style.cssText="position:absolute;top:6px;left:6px;z-index:31;background:#151a22e8;color:#fff;padding:5px 8px;border-radius:4px;font:12px system-ui;pointer-events:none";board.appendChild(evalBox);}
  }
  function squarePoint(sq){const f=files.indexOf(sq[0]),r=Number(sq[1]);const flipped=!!document.querySelector("#board .square[data-square='a1']")?.classList.contains("flipped");return {x:f+.5,y:8-r+.5};}
  function draw(){
    board=getBoard();if(!board)return;
    ensureOverlay();overlay.replaceChildren();
    if(settings.enabled&&settings.arrows&&bestMove&&/^[a-h][1-8][a-h][1-8]/.test(bestMove)){
      const a=squarePoint(bestMove.slice(0,2)),b=squarePoint(bestMove.slice(2,4));
      const defs=document.createElementNS("http://www.w3.org/2000/svg","defs"),marker=document.createElementNS("http://www.w3.org/2000/svg","marker");
      marker.setAttribute("id","chessite-engine-head");marker.setAttribute("markerWidth","5");marker.setAttribute("markerHeight","5");marker.setAttribute("refX","4");marker.setAttribute("refY","2.5");marker.setAttribute("orient","auto");marker.setAttribute("markerUnits","strokeWidth");
      const head=document.createElementNS("http://www.w3.org/2000/svg","path");head.setAttribute("d","M0 0 L5 2.5 L0 5 Z");head.setAttribute("fill","#ffd34e");marker.appendChild(head);defs.appendChild(marker);overlay.appendChild(defs);
      const line=document.createElementNS("http://www.w3.org/2000/svg","line");line.setAttribute("x1",a.x);line.setAttribute("y1",a.y);line.setAttribute("x2",b.x);line.setAttribute("y2",b.y);line.setAttribute("stroke","#ffd34e");line.setAttribute("stroke-width",".16");line.setAttribute("stroke-linecap","round");line.setAttribute("marker-end","url(#chessite-engine-head)");overlay.appendChild(line);
    }
    evalBox.textContent=settings.eval?"Eval: "+score+(searching?" · thinking":""):"";evalBox.style.display=settings.enabled&&settings.eval?"block":"none";overlay.style.display=settings.enabled&&settings.arrows?"block":"none";
  }
  function startEngine(){
    if(worker)return;
    try{worker=new Worker(chrome.runtime.getURL("engine/stockfish-19-lite-single.js"));worker.onmessage=e=>{const line=typeof e.data==="string"?e.data:"";if(line.startsWith("info ")){const cp=line.match(/\bscore cp (-?\d+)/),mate=line.match(/\bscore mate (-?\d+)/);if(cp)score=(Number(cp[1])/100).toFixed(2);if(mate)score="M"+mate[1];}if(line.startsWith("bestmove ")){bestMove=line.split(/\s+/)[1];searching=false;draw();if(settings.autoplay&&bestMove&&bestMove!=="(none)"&&autoplayFen===lastFen)playMove(bestMove);}};worker.onerror=()=>{score="Engine error";searching=false;draw();};worker.postMessage("uci");worker.postMessage("isready");}catch(e){score="Engine unavailable";draw();}
  }
  function playMove(uci){
    if(!settings.autoplay||!board||!uci||uci==="(none)")return;
    const from=board.querySelector('.square[data-square="'+uci.slice(0,2)+'"]'),to=board.querySelector('.square[data-square="'+uci.slice(2,4)+'"]');
    if(!from||!to)return;
    autoplayFen=lastFen;
    from.click();setTimeout(()=>{to.click();setTimeout(()=>{const promo=document.querySelector("#promotionChoices button, .promotion button");if(promo)promo.click();},100);},80);
  }
  function analyze(){
    if(!settings.enabled)return;
    const fen=readPosition();if(!fen||fen===lastFen)return;
    lastFen=fen;bestMove="";searching=true;autoplayFen=fen;startEngine();draw();
    worker?.postMessage("stop");worker?.postMessage("position fen "+fen);worker?.postMessage("go depth "+Math.max(8,Math.min(22,Number(settings.depth)||16)));
  }
  function schedule(){clearTimeout(debounce);debounce=setTimeout(analyze,180);}
  chrome.storage.sync.get(defaults,s=>{settings={...defaults,...s};schedule();});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area!=="sync")return;for(const [k,v] of Object.entries(changes))settings[k]=v.newValue;schedule();draw();});
  let boardObserver=null;
  function attachBoardObserver(nextBoard){
    if(boardObserver)boardObserver.disconnect();
    board=nextBoard;overlay=null;evalBox=null;
    if(!board)return;
    boardObserver=new MutationObserver(records=>{
      const relevant=records.some(record=>{
        const target=record.target;
        if(target instanceof Element && target.closest(".chessite-engine-arrows,.chessite-engine-eval"))return false;
        if(record.addedNodes.length && [...record.addedNodes].every(node=>node instanceof Element && (node.classList.contains("chessite-engine-arrows")||node.classList.contains("chessite-engine-eval"))))return false;
        return true;
      });
      if(relevant){schedule();draw();}
    });
    boardObserver.observe(board,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
    schedule();
  }
  const rootObserver=new MutationObserver(()=>{
    const nextBoard=getBoard();
    if(nextBoard!==board)attachBoardObserver(nextBoard);
  });
  rootObserver.observe(document.documentElement,{childList:true,subtree:true});
  if(getBoard())attachBoardObserver(getBoard());
  window.addEventListener("resize",draw);window.addEventListener("scroll",draw,true);
})();