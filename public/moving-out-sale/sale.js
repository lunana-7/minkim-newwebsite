(async () => {
  const key='moving-out-sale:wishlist:v1', pendingKey='moving-out-sale:pending:v1';
  const $=id=>document.getElementById(id), dialog=$('request-dialog'), form=$('sale-form');
  const items=await fetch('/moving-out-sale/catalog.json').then(r=>{if(!r.ok)throw Error();return r.json()}).catch(()=>null);
  if(!items){$('wish-count').textContent='목록을 불러오지 못했습니다. 새로고침해주세요.';return;}
  const catalog=new Map(items.map(x=>[x.id,x]));let selected=new Set(), busy=false;
  try{selected=new Set(JSON.parse(localStorage.getItem(key)||'[]').filter(id=>catalog.has(id)))}catch{}
  const save=()=>{try{localStorage.setItem(key,JSON.stringify([...selected]));localStorage.removeItem(pendingKey)}catch{}};
  function render(){
    $('wish-count').textContent=`찜한 상품 ${selected.size}개`;
    document.querySelectorAll('[data-wish]').forEach(b=>{const on=selected.has(b.dataset.wish);b.setAttribute('aria-pressed',String(on));b.textContent=on?'♥ 찜 완료':'♡ 찜하기'});
    $('selected-items').replaceChildren();
    if(!selected.size){const p=document.createElement('p');p.textContent='아직 찜한 상품이 없습니다. 상품의 ♡ 찜하기 버튼을 눌러주세요.';$('selected-items').append(p)}
    for(const id of selected){const item=catalog.get(id),row=document.createElement('div'),text=document.createElement('span'),price=document.createElement('small'),button=document.createElement('button');row.className='selected-row';text.textContent=item.title;price.textContent=item.price;text.append(price);button.type='button';button.textContent='삭제';button.setAttribute('aria-label',item.title+' 찜 취소');button.disabled=busy;button.onclick=()=>{selected.delete(id);save();render()};row.append(text,button);$('selected-items').append(row)}
    $('submit-request').disabled=!selected.size||busy;
  }
  document.querySelectorAll('[data-wish]').forEach(b=>b.onclick=()=>{if(busy)return;selected.has(b.dataset.wish)?selected.delete(b.dataset.wish):selected.add(b.dataset.wish);save();render()});
  $('open-request').onclick=()=>{render();dialog.showModal()};$('close-request').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  form.onsubmit=async e=>{
    e.preventDefault();if(busy||!selected.size||!form.reportValidity())return;
    busy=true;render();$('request-message').textContent='신청을 저장하고 있습니다…';$('request-message').className='';$('success-contact').hidden=true;
    const data=new FormData(form);const payload={name:data.get('name'),website:data.get('website'),items:[...selected]};
    // Reuse the same request ID when retrying identical submissions after a network failure.
    const signature=JSON.stringify(payload);let requestId=crypto.randomUUID();
    try{const pending=JSON.parse(localStorage.getItem(pendingKey)||'null');if(pending?.signature===signature)requestId=pending.requestId;localStorage.setItem(pendingKey,JSON.stringify({signature,requestId}))}catch{}
    try{
      const response=await fetch('/api/moving-sale/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,requestId})});
      const result=await response.json();if(!response.ok)throw Error(result.error||'신청을 저장하지 못했습니다.');
      selected.clear();save();form.reset();$('request-message').className='success';$('request-message').textContent=`신청이 접수되었습니다! 접수번호: ${result.id.slice(0,8)}\n아직 예약이 확정되지 않았습니다. 아래 카카오톡으로 이름과 상품을 알려주셔야 확정됩니다. 픽업: 12월 13일 (일) 오후 3–4시 (CST).`;
    $('success-contact').hidden=false;
    }catch(error){$('request-message').className='error';$('request-message').textContent=error.message+' 내용을 유지했으니 다시 시도해주세요.'}
    finally{busy=false;render()}
  };
  render();
})();
