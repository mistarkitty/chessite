(() => {
  let engine;
  try {
    const workerUrl = chrome.runtime.getURL("engine/stockfish-19-lite-single.js");
    engine = new Worker(workerUrl);
    engine.onmessage = event => parent.postMessage({type:"chessite-engine-output",line:event.data},"*");
    engine.onerror = event => {
      const details = [event.message || "Unknown worker error", event.filename || "", event.lineno ? "line " + event.lineno : "", event.colno ? "column " + event.colno : ""].filter(Boolean).join(" · ");
      parent.postMessage({type:"chessite-engine-error",error:"Stockfish worker failed: " + details},"*");
      event.preventDefault?.();
    };
    engine.onmessageerror = event => parent.postMessage({type:"chessite-engine-error",error:"Stockfish worker message decode failed: "+event.type},"*");
    window.addEventListener("message",event => {
      if(event.source!==parent || event.data?.type!=="chessite-engine-command") return;
      if(engine) engine.postMessage(event.data.command);
    });
    parent.postMessage({type:"chessite-engine-host-ready"},"*");
  } catch(error) {
    parent.postMessage({type:"chessite-engine-error",error:error?.stack || error?.message || String(error)},"*");
  }
})();