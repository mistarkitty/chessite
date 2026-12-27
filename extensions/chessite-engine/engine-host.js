(() => {
  let engine;
  try {
    engine = new Worker(chrome.runtime.getURL("engine/stockfish-19-lite-single.js"));
    engine.onmessage = event => parent.postMessage({type:"chessite-engine-output",line:event.data},"*");
    engine.onerror = event => parent.postMessage({type:"chessite-engine-error",error:event.message || "Stockfish worker failed to load"},"*");
    parent.postMessage({type:"chessite-engine-host-ready"},"*");
    window.addEventListener("message",event => {
      if(event.source!==parent || event.data?.type!=="chessite-engine-command") return;
      if(engine) engine.postMessage(event.data.command);
    });
  } catch(error) {
    parent.postMessage({type:"chessite-engine-error",error:error.message},"*");
  }
})();
