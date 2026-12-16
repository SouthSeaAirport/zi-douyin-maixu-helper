(() => {
  "use strict";
  const layerSelector = 'dialog,[role="dialog"],[aria-modal="true"],form,[data-e2e="checkout-panel"],[data-e2e="order-result"],.iEpMMH2v,[class*="content-transition-"]';
  const controls = 'button,input[type="submit"],[role="button"],[data-e2e="order-submit"],.iHAKgO8B';
  const action = /^(?:支付|立即支付|确认支付|提交订单|确认下单|立即下单)(?:[¥￥][\d,.]+)?$/;
  const stateNames = new Map([
    ["订单已提交，待付款","pending"], ["订单已提交,待付款","pending"], ["待付款","pending"],
    ["待支付","pending"], ["支付成功","paid"], ["付款成功","paid"], ["交易成功","paid"],
    ["支付已完成","paid"], ["买家已付款","paid"], ["已付款","paid"], ["待发货","paid"],
    ["等待商家发货","paid"], ["交易关闭","closed"], ["订单已关闭","closed"]
  ]);
  const stockNotice='[role="alert"],[role="status"],[data-e2e="toast"],[class*="toast" i]';
  const soldMessage=/^(?:很遗憾[，,]?)?(?:(?:该|此)?商品)?(?:已被抢光|已抢光|已售罄|已售完|库存不足|库存不够)(?:了)?[！!。]?(?:请重新选择.*)?$/;
  const ignoreNotice='#maixu-queue-panel,[data-e2e="live-promotion-list"],[role="log"],[data-e2e*="chat"],[data-e2e*="comment"]';
  const clean = text => String(text || "").replace(/\s+/g,"").trim();
  const clock = () => performance.timeOrigin + performance.now();
  function visible(el) {
    return el.isConnected && !!el.getClientRects().length &&
      el.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
      !el.closest('[hidden],[inert],[aria-hidden="true"]');
  }
  function usable(el) {
    return visible(el) && !el.matches(":disabled") && !el.closest('[inert],[hidden],[aria-hidden="true"],[aria-disabled="true"]') &&
      el.ownerDocument.defaultView.getComputedStyle(el).pointerEvents !== "none";
  }
  function hasAction(el) {
    return action.test(clean(el.getAttribute("aria-label"))) || action.test(clean(el.tagName==="INPUT" ? el.value : el.textContent));
  }
  // The live web checkout uses a clickable div with a text node and a nested currency span.
  function submitButton(layer, excluded) {
    for(const el of layer.querySelectorAll(controls)) if(!excluded?.has(el) && hasAction(el) && usable(el)) return el;
    const walker=layer.ownerDocument.createTreeWalker(layer,NodeFilter.SHOW_TEXT);
    for(let node=walker.nextNode();node;node=walker.nextNode()){
      if(!action.test(clean(node.nodeValue)) || node.parentElement.closest(controls))continue;
      for(let el=node.parentElement;el && el!==layer;el=el.parentElement){
        if(excluded?.has(el) || !hasAction(el))break;
        if(el.ownerDocument.defaultView.getComputedStyle(el).cursor==="pointer" && usable(el))return el;
      }
    }
    return null;
  }
  function matchesItem(layer, expected) {
    const target=clean(expected);
    const titles=[...layer.querySelectorAll('[data-e2e="order-product-title"]')].filter(visible);
    if(titles.length)return titles.length===1&&clean(titles[0].innerText)===target;
    return layer.innerText.split(/\n/).some(line=>clean(line)===target);
  }
  function totalFen(layer, button) {
    const caption=clean(button.innerText||button.value||button.getAttribute("aria-label"));
    const amount=caption.match(/[¥￥](\d+(?:\.\d{1,2})?)$/);
    if(!amount&&/[¥￥]/.test(caption))return null;
    let total=amount?Math.round(Number(amount[1])*100):null;
    for(const field of layer.querySelectorAll('[data-e2e="order-pay-amount"],[data-e2e="order-total"]')){
      if(!visible(field))continue;
      const displayed=clean(field.innerText).match(/^(?:实付|应付|合计|总计)?[:：]?[¥￥]?(\d+(?:\.\d{1,2})?)$/);
      if(!displayed)return null;
      const value=Math.round(Number(displayed[1])*100);
      if(total!==null&&value!==total)return null;
      total=value;
    }
    return Number.isSafeInteger(total)&&total>0?total:null;
  }
  function singleUnit(layer) {
    let found=false;
    for(const el of layer.querySelectorAll('input[type="number"],[role="spinbutton"],[data-e2e="order-quantity"]')){
      if(!visible(el))continue;
      const value=el.value??el.getAttribute("aria-valuenow")??el.innerText;
      const match=clean(value).match(/^(?:购买数量|商品数量)?[:：]?[xX×]?(\d+)件?$/);
      if(!match)return null;
      if(Number(match[1])!==1)return false;
      found=true;
    }
    const text=layer.innerText.match(/(?:购买数量|商品数量)\s*[:：]?\s*(\d+)(?![\d.])/);
    return text?Number(text[1])===1:found||null;
  }
  function receipt(layer, expected) {
    if(!matchesItem(layer,expected))return null;
    const walker=layer.ownerDocument.createTreeWalker(layer,NodeFilter.SHOW_TEXT);
    let state=null;
    for(let node=walker.nextNode();node;node=walker.nextNode()){
      const el=node.parentElement;
      if(!visible(el))continue;
      const candidate=stateNames.get(clean(node.nodeValue))||stateNames.get(clean(el.innerText))||
        stateNames.get(clean(el.parentElement?.innerText));
      if(candidate){state=candidate;break;}
    }
    if(!state)return null;
    const text=clean(layer.innerText);
    const field=selector=>layer.querySelector(selector)?.innerText.trim()||"";
    const totalText=field('[data-e2e="order-total"],[data-e2e="order-pay-amount"]');
    const sum=clean(totalText).match(/[¥￥]?(\d+(?:\.\d{1,2})?)/) ||
      text.match(/(?:订单已提交[，,]待付款|实付金额|应付金额|支付金额|订单金额|订单总额|实付款|实付)[:：]?[¥￥](\d+(?:\.\d{1,2})?)/);
    const quantityText=field('[data-e2e="order-quantity"]')||text.match(/(?:购买数量|商品数量)[:：]?(\d+)件?/)?.[1]||"";
    return {state,title:field('[data-e2e="order-product-title"]') || (text.includes(clean(expected))?expected:""),
      amount:sum?.[1]||"",quantity:quantityText,spec:field('[data-e2e="order-sku"]')};
  }
  function follow(entry, report, release) {
    const room=globalThis.MaixuWatch.roomId(), observers=new Map(), events=new AbortController();
    const existing=new WeakSet();
    let coveredLayer=null;
    let stopped=false, sent=false, released=false, lastReceipt="", clickedAt=null, receivedAt=null, expiredTimer;
    function unlock(){if(!released){released=true;release();}}
    function stop(message){
      if(stopped)return;
      stopped=true;clearTimeout(expiredTimer);events.abort();
      for(const observer of observers.values())observer.disconnect();
      observers.clear();
      if(message)report({state:"stopped",clickedAt,receivedAt},message);
      unlock();
    }
    function inspect(layer){
      if(stopped || !visible(layer))return;
      if((!sent && document.hidden) || globalThis.MaixuWatch.roomId()!==room){stop(sent?"":"本轮已停止。");return;}
      if(layer.closest(ignoreNotice))return;
      for(let p=layer;p;p=p.parentElement)if(existing.has(p))return;
      if(sent){
        if(!lastReceipt && soldMessage.test(clean(layer.innerText))){
          report({state:"sold",clickedAt,receivedAt,observedAt:clock()},"提交时商品已抢光或库存不足，本轮已停止。");
          stop();
          return;
        }
        const result=receipt(layer,entry.title);
        if(!result)return;
        const signature=JSON.stringify(result);
        if(signature===lastReceipt)return;
        lastReceipt=signature;
        report({...result,clickedAt,receivedAt,observedAt:clock()});
        unlock();
        if(result.state!=="pending"){stop();return;}
        clearTimeout(expiredTimer);
        expiredTimer=setTimeout(()=>stop(),30*60*1000);
        return;
      }
      if(!layer.matches(layerSelector)||!matchesItem(layer,entry.title))return;
      const orderForm=layer.matches('[data-e2e="checkout-panel"]') ||
        (layer.innerText.includes("购买数量") && layer.innerText.includes("订单运费"));
      if(!orderForm)return;
      const button=submitButton(layer);
      if(!button)return;
      for(let p=button;p&&p!==layer;p=p.parentElement){
        if(existing.has(p)||p.matches('dialog,[role="dialog"],[aria-modal="true"],[data-e2e="checkout-panel"]'))return;
      }
      const rect=button.getBoundingClientRect();
      const hit=button.ownerDocument.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
      if(hit!==button&&!button.contains(hit)){
        coveredLayer=layer;
        return;
      }
      coveredLayer=null;
      if(entry.cap){
        const one=singleUnit(layer);
        if(one===null){
          report({state:"waiting"},"等待页面显示新款购买数量。");
          return;
        }
        if(!one){
          stop("请确认新款购买数量为 1 件，本轮已停止。");
          return;
        }
        const amount=totalFen(layer,button);
        if(!amount){
          report({state:"waiting"},"等待页面显示新款含邮总额。");
          return;
        }
        if(amount>entry.cap){stop("新款含邮金额超过上限，已在结算页停止。");return;}
      }
      // Consume the one click before dispatch, including synchronous re-render or an exception.
      sent=true;
      button.addEventListener("click",()=>{receivedAt=clock();},{capture:true,once:true});
      clickedAt=clock();
      try{button.click();}catch{report({state:"unknown",clickedAt,receivedAt},"已尝试点击结算按钮，请在订单页查看结果。");stop();return;}
      report({state:"sent",clickedAt,receivedAt},"已点 1 次结算按钮，等待订单结果。");
    }
    function collect(el, layers){
      if(!el || el.closest(ignoreNotice))return;
      // Some stock failures use a transient text-only element outside the dialog.
      if(sent&&!lastReceipt&&el.textContent.length<=48&&/^商品/.test(clean(el.textContent))&&soldMessage.test(clean(el.textContent))){
        layers.add(el);
      }
      const selector=sent?layerSelector+","+stockNotice:layerSelector;
      for(let parent=el.closest(selector);parent;parent=parent.parentElement?.closest(selector)){
        layers.add(parent);
      }
      for(const layer of el.querySelectorAll(selector))layers.add(layer);
      if(el.matches("iframe")||el.querySelector("iframe"))bindFrames();
    }
    function bind(doc){
      if(stopped || observers.has(doc) || !doc.documentElement)return;
      const observer=new MutationObserver(records=>{
        const layers=new Set();
        for(const record of records){
          if(coveredLayer&&!sent&&(record.removedNodes.length||record.type==="attributes"))layers.add(coveredLayer);
          if(record.type==="childList"){
            for(const n of record.addedNodes)collect(n.nodeType===1?n:n.parentElement,layers);
          }else collect(record.target.nodeType===1?record.target:record.target.parentElement,layers);
        }
        for(const layer of layers)inspect(layer);
      });
      observers.set(doc,observer);
      observer.observe(doc.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,
        attributeFilter:["class","style","hidden","open","inert","disabled","aria-hidden","aria-disabled","aria-label","aria-valuenow","value","role","data-e2e"]});
      doc.addEventListener("load",e=>{
        if(e.target?.tagName!=="IFRAME")return;
        bindFrames();
      },{capture:true,signal:events.signal});
      function afterTransition(event){
        if(sent||stopped)return;
        const layers=new Set();
        collect(event.target,layers);
        if(coveredLayer)layers.add(coveredLayer);
        for(const layer of layers)inspect(layer);
      }
      for(const event of ["transitionend","animationend"]){
        doc.addEventListener(event,afterTransition,{capture:true,signal:events.signal});
      }
      doc.addEventListener("click",e=>{
        if(!sent && e.isTrusted && e.target.closest?.('[data-e2e="shop-buyBtn"]'))stop("已切换商品，本轮已停止。");
      },{capture:true,signal:events.signal});
    }
    function bindFrames(){
      for(const doc of globalThis.MaixuWatch.documents()){
        if(observers.has(doc))continue;
        bind(doc);
        // A newly loaded, same-origin checkout frame can already contain its entire UI.
        for(const layer of doc.querySelectorAll(layerSelector))inspect(layer);
      }
    }
    for(const doc of new Set([document,entry.doc,...globalThis.MaixuWatch.documents()])){
      bind(doc);
      // A previous form can become visible or replace its button during a later render.
      for(const layer of doc.querySelectorAll(layerSelector)){
        if(layer.matches('[data-e2e="checkout-panel"],[data-e2e="order-result"]')||
          [...layer.querySelectorAll(controls)].some(hasAction)||submitButton(layer))existing.add(layer);
      }
    }
    document.addEventListener("visibilitychange",()=>{if(!sent && document.hidden)stop("已切到后台，本轮已停止。");},{signal:events.signal});
    window.addEventListener("pagehide",()=>stop(),{signal:events.signal});
    window.addEventListener("popstate",()=>{if(globalThis.MaixuWatch.roomId()!==room)stop("已切换直播间，本轮已停止。");},{signal:events.signal});
    // A missing checkout (for example a phone-only QR) must not arm a future, unrelated purchase.
    expiredTimer=setTimeout(()=>stop(lastReceipt?"":sent?"已点过结算按钮，请在抖音订单页查看结果。":"本次商品未显示网页结算按钮，本轮已结束。"),120000);
    return stop;
  }
  globalThis.MaixuCheckout={follow,submitButton,layerSelector};
})();
