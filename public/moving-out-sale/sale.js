(async () => {
  const key='moving-out-sale:wishlist:v1', pendingKey='moving-out-sale:pending:v1',receiptKey='moving-out-sale:receipt:v1',nameKey='moving-out-sale:name:v1';
  const $=id=>document.getElementById(id), dialog=$('request-dialog'), form=$('sale-form');
  const items=await fetch('/moving-out-sale/catalog.json').then(r=>{if(!r.ok)throw Error();return r.json()}).catch(()=>null);
  if(!items){$('wish-count').textContent='목록을 불러오지 못했습니다. 새로고침해주세요.';return;}
  const catalog=new Map(items.map(x=>[x.id,x]));let selected=new Set(), busy=false,receipt=null;
  try{selected=new Set(JSON.parse(localStorage.getItem(key)||'[]').filter(id=>catalog.has(id)))}catch{}
  try{const saved=JSON.parse(sessionStorage.getItem(receiptKey)||'null');if(saved&&typeof saved.id==='string'&&typeof saved.name==='string'&&Array.isArray(saved.titles))receipt=saved}catch{}
  const nameInput=form.elements.namedItem('name');
  function restoreName(){try{const saved=localStorage.getItem(nameKey);if(saved!==null)nameInput.value=saved.slice(0,80);else if(receipt?.name)nameInput.value=receipt.name.slice(0,80)}catch{}}
  function rememberName(){try{localStorage.setItem(nameKey,nameInput.value.slice(0,80))}catch{}}
  restoreName();
  nameInput.addEventListener('input',rememberName);
  nameInput.addEventListener('change',rememberName);
  const save=()=>{try{localStorage.setItem(key,JSON.stringify([...selected]));localStorage.removeItem(pendingKey)}catch{}};
  function showStage(done){
    $('request-entry').hidden=done;$('request-success').hidden=!done;
    for(const [id,active,complete] of [['step-details',!done,done],['step-submit',false,done],['step-contact',done,false]]){const el=$(id);el.classList.toggle('current',active);el.classList.toggle('complete',complete);if(active)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current')}
    if(done&&receipt){$('receipt-number').textContent=`접수번호: ${receipt.id.slice(0,8)}`;$('kakao-message').value=`안녕하세요! 구매 관심 신청했습니다.\n이름: ${receipt.name}\n희망 상품: ${receipt.titles.join(', ')}\n접수번호: ${receipt.id.slice(0,8)}\n12월 13일 (일) 오후 3–4시 픽업 및 예약 확정 부탁드립니다.`}
  }
  function render(){
    $('wish-count').textContent=`찜한 상품 ${selected.size}개`;
    $('open-request').textContent=!selected.size&&receipt?'접수 완료 · 카카오톡 연락하기':'찜 목록 · 신청하기';
    document.querySelectorAll('[data-wish]').forEach(b=>{const on=selected.has(b.dataset.wish);b.setAttribute('aria-pressed',String(on));b.textContent=on?'♥ 찜 완료':'♡ 찜하기'});
    $('selected-items').replaceChildren();
    if(!selected.size){const p=document.createElement('p');p.textContent='아직 찜한 상품이 없습니다. 상품의 ♡ 찜하기 버튼을 눌러주세요.';$('selected-items').append(p)}
    for(const id of selected){const item=catalog.get(id),row=document.createElement('div'),text=document.createElement('span'),price=document.createElement('small'),button=document.createElement('button');row.className='selected-row';text.textContent=item.title;price.textContent=item.price;if(item.previousPrice){const before=Number(item.previousPrice.match(/\$(\d+(?:\.\d+)?)/)?.[1]),now=Number(item.price.match(/\$(\d+(?:\.\d+)?)/)?.[1]);if(before>now){const previous=document.createElement('del');previous.className='previous-price';previous.textContent=item.previousPrice;previous.setAttribute('aria-label','이전 판매가');price.prepend(previous,document.createTextNode(' → '))}}text.append(price);button.type='button';button.textContent='삭제';button.setAttribute('aria-label',item.title+' 찜 취소');button.disabled=busy;button.onclick=()=>{selected.delete(id);save();render()};row.append(text,button);$('selected-items').append(row)}
    $('submit-request').disabled=!selected.size||busy;$('submit-request').textContent=busy?'신청을 접수하고 있습니다…':'2. 구매 관심 신청 접수하기 →';
  }
  document.querySelectorAll('[data-wish]').forEach(b=>b.onclick=()=>{if(busy)return;selected.has(b.dataset.wish)?selected.delete(b.dataset.wish):selected.add(b.dataset.wish);save();render()});
  function open(){render();showStage(!selected.size&&!!receipt);dialog.showModal()}
  $('open-request').onclick=open;
  $('close-request').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  $('new-request').onclick=()=>{dialog.close()};
  $('copy-message').onclick=async()=>{try{await navigator.clipboard.writeText($('kakao-message').value);$('copy-status').textContent='복사했습니다. 아래 카카오톡을 열고 붙여넣어 보내주세요.'}catch{$('kakao-message').focus();$('kakao-message').select();$('copy-status').textContent='위 메시지를 선택했습니다. 복사한 뒤 카카오톡에 붙여넣어주세요.'}};
  form.onsubmit=async e=>{
    e.preventDefault();if(busy||!selected.size||!form.reportValidity())return;
    busy=true;render();$('request-message').textContent='신청을 저장하고 있습니다…';$('request-message').className='';
    rememberName();
    const data=new FormData(form);const payload={name:data.get('name'),website:data.get('website'),items:[...selected]};
    const signature=JSON.stringify(payload);let requestId=crypto.randomUUID();
    try{const pending=JSON.parse(localStorage.getItem(pendingKey)||'null');if(pending?.signature===signature)requestId=pending.requestId;localStorage.setItem(pendingKey,JSON.stringify({signature,requestId}))}catch{}
    try{
      const response=await fetch('/api/moving-sale/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,requestId})});
      const result=await response.json();if(!response.ok)throw Error(result.error||'신청을 저장하지 못했습니다.');
      receipt={id:result.id,name:String(payload.name).trim(),titles:payload.items.map(id=>catalog.get(id).title)};
      try{sessionStorage.setItem(receiptKey,JSON.stringify(receipt))}catch{}
      selected.clear();save();form.reset();restoreName();$('request-message').textContent='';$('copy-status').textContent='';showStage(true);$('success-heading').focus();dialog.scrollTop=0;
    }catch(error){$('request-message').className='error';$('request-message').textContent=error.message+' 내용을 유지했으니 다시 시도해주세요.'}
    finally{busy=false;render()}
  };
  render();
})();
