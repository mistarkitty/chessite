(() => {
  if (window.__chessiteEngineExtension) return;
  window.__chessiteEngineExtension = true;
  const defaults = {enabled:true,arrows:true,eval:true,autoplay:false,depth:16};
  let settings={...defaults}, worker=null, lastFen="", bestMove="", score="—", searching=false, board=null, overlay=null, evalBox=null, debounce=0, autoplayFen="";
  const files="abcdefgh";
  function getBoard(){return document.querySelector("#board");}
  function readPosition(){
    board=getBoard();
    if(!board)return null;

    // Online games expose the exact position directly.
    const suppliedFen=board.dataset.fen;
    if(suppliedFen && /^[prnbqkPRNBQK1-8]+(?:\/[prnbqkPRNBQK1-8]+){7} [wb] /.test(suppliedFen)) return suppliedFen;

    // Online board layout: 64 .sq cells indexed by row/column.
    const onlineCells=[...board.querySelectorAll(".sq[data-row][data-col]")];
    if(onlineCells.length===64){
      const matrix=Array.from({length:8},()=>Array(8).fill(null));
      for(const sq of onlineCells){
        const r=Number(sq.dataset.row),col=Number(sq.dataset.col);
        if(!Number.isInteger(r)||!Number.isInteger(col)||r<0||r>7||col<0||col>7)return null;
        const img=sq.querySelector("img.piece");
        if(!img)continue;
        const alt=(img.alt||"").trim().toLowerCase();
        const name=alt.split(/\s+/).pop();
        const type=({pawn:"p",knight:"n",bishop:"b",rook:"r",queen:"q",king:"k",p:"p",n:"n",b:"b",r:"r",q:"q",k:"k"})[name];
        if(!type)return null;
        matrix[r][col]=alt.startsWith("white")?type.toUpperCase():type;
      }
      const turnText=(document.querySelector("#whiteTurn")?.textContent||"").toUpperCase();
      const blackText=(document.querySelector("#blackTurn")?.textContent||"").toUpperCase();
      const turn=blackText.includes("TO MOVE")||blackText.includes("YOUR TURN")?"b":"w";
      const ranks=matrix.map(row=>{let out="",empty=0;for(const p of row){if(!p){empty++;continue;}if(empty){out+=empty;empty=0;}out+=p;}if(empty)out+=empty;return out;});
      return ranks.join("/")+" "+turn+" - - 0 1";
    }

    // Offline board layout: .square[data-square] with SVG piece URLs.
    const squares=[...board.querySelectorAll(".square[data-square]")];
    if(squares.length!==64)return null;
    const placement=[];
    for(let rank=8;rank>=1;rank--){
      let row="",empty=0;
      for(const file of files){
        const square=board.querySelector('.square[data-square="'+file+rank+'"]');
        const piece=square?.querySelector("img.piece:not(.premove-piece)");
        if(!piece){empty++;continue;}
        const src=piece.getAttribute("src")||"";
        const match=src.match(/\/([wb])([KQRBNP])\.svg(?:[?#]|$)/i);
        if(!match)return null;
        if(empty){row+=empty;empty=0;}
        const letter=match[2].toLowerCase();
        row+=match[1].toLowerCase()==="w"?letter.toUpperCase():letter;
      }
      if(empty)row+=empty;
      placement.push(row);
    }

    const whiteTurn=(document.querySelector("#whiteTurn")?.textContent||"").trim().toUpperCase();
    const blackTurn=(document.querySelector("#blackTurn")?.textContent||"").trim().toUpperCase();
    let turn;
    if(whiteTurn.includes("TO MOVE")||whiteTurn.includes("YOUR TURN"))turn="w";
    else if(blackTurn.includes("TO MOVE")||blackTurn.includes("YOUR TURN"))turn="b";
    else{
      const status=document.querySelector("#gameStatus")?.textContent||"";
      const match=status.match(/^(White|Black) to move/i);
      if(!match)return null;
      turn=match[1].toLowerCase()==="white"?"w":"b";
    }

    const pieceAt=sq=>board.querySelector('.square[data-square="'+sq+'"] img.piece:not(.premove-piece)')?.getAttribute("src")||"";
    const isPiece=(sq,color,type)=>new RegExp("/"+color+type+"\\.svg(?:[?#]|$)","i").test(pieceAt(sq));
    let castling="";
    if(isPiece("e1","w","K")){if(isPiece("h1","w","R"))castling+="K";if(isPiece("a1","w","R"))castling+="Q";}
    if(isPiece("e8","b","K")){if(isPiece("h8","b","R"))castling+="k";if(isPiece("a8","b","R"))castling+="q";}
    if(!castling)castling="-";

    let ep="-";
    const lastSquares=[...board.querySelectorAll(".square.last[data-square]")];
    if(lastSquares.length===2){
      const from=lastSquares.find(s=>!s.querySelector("img.piece"))?.dataset.square;
      const to=lastSquares.find(s=>s.dataset.square!==from)?.dataset.square;
      if(from&&to&&from[0]===to[0]&&Math.abs(Number(from[1])-Number(to[1]))===2)
        ep=from[0]+((Number(from[1])+Number(to[1]))/2);
    }
    return placement.join("/")+" "+turn+" "+castling+" "+ep+" 0 1";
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
  let engineFrame=null, engineReady=false;
  function startEngine(){
    if(engineFrame)return;
    try{
      engineFrame=document.createElement("iframe");
      engineFrame.src=chrome.runtime.getURL("engine-host.html");
      engineFrame.setAttribute("aria-hidden","true");
      engineFrame.style.cssText="position:fixed;width:1px;height:1px;left:-10px;top:-10px;opacity:0;pointer-events:none;border:0";
      window.addEventListener("message",event=>{
        if(event.source!==engineFrame.contentWindow)return;
        const message=event.data;
        if(message?.type==="chessite-engine-host-ready"){
          engineReady=true;
          engineFrame.contentWindow.postMessage({type:"chessite-engine-command",command:"uci"},"*");
          engineFrame.contentWindow.postMessage({type:"chessite-engine-command",command:"isready"},"*");
          if(lastFen) sendSearch(lastFen);
        }else if(message?.type==="chessite-engine-output"){
          const line=String(message.line||"");
          if(line.startsWith("info ")){
            const cp=line.match(/\\bscore cp (-?\\d+)/),mate=line.match(/\\bscore mate (-?\\d+)/);
            if(cp)score=(Number(cp[1])/100).toFixed(2);
            if(mate)score="M"+mate[1];
          }
          if(line.startsWith("bestmove ")){
            bestMove=line.split(/\\s+/)[1];searching=false;draw();
            if(settings.autoplay&&bestMove&&bestMove!=="(none)"&&autoplayFen===lastFen)playMove(bestMove);
          }
        }else if(message?.type==="chessite-engine-error"){
          score="Engine error: "+String(message.error||"worker failed");searching=false;draw();
        }
      });
      document.documentElement.appendChild(engineFrame);
    }catch(error){score="Engine unavailable: "+error.message;searching=false;draw();}
  }
  function sendSearch(fen){
    if(!engineFrame||!engineReady)return;
    engineFrame.contentWindow.postMessage({type:"chessite-engine-command",command:"stop"},"*");
    engineFrame.contentWindow.postMessage({type:"chessite-engine-command",command:"position fen "+fen},"*");
    engineFrame.contentWindow.postMessage({type:"chessite-engine-command",command:"go depth "+Math.max(8,Math.min(22,Number(settings.depth)||14))},"*");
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
    sendSearch(fen);
  }
  function schedule(){clearTimeout(debounce);debounce=setTimeout(analyze,40);}
  chrome.storage.sync.get(defaults,s=>{settings={...defaults,...s};schedule();});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area!=="sync")return;for(const [k,v] of Object.entries(changes))settings[k]=v.newValue;schedule();draw();});
  // Poll only the chess position. A document-wide MutationObserver caused a
  // feedback loop: drawing the overlay mutated #board, which triggered another
  // draw, repeatedly rebuilding SVG nodes and freezing the page.
  window.addEventListener("resize",draw);
  window.addEventListener("scroll",draw,true);
  const poll=setInterval(()=>{
    const currentBoard=getBoard();
    if(currentBoard!==board){
      board=currentBoard;
      overlay=null;
      evalBox=null;
      lastFen="";
      bestMove="";
      if(board) schedule();
      return;
    }
    if(!board || !board.isConnected) return;
    const fen=readPosition();
    if(fen && fen!==lastFen) schedule();
  },50);
})();