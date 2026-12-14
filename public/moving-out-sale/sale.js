(async () => {
  const en = document.documentElement.lang === 'en';
  const t = en ? {
    count: n => `${n} saved item${n === 1 ? '' : 's'}`,
    apply: 'Saved items · Request', done: 'Request received · DM @minkxyz on Instagram',
    save: '♡ Save', saved: '♥ Saved', remove: 'Remove', removeLabel: 'Remove saved item: ',
    empty: 'No saved items yet. Select “♡ Save” on any item to add it here.',
    sending: 'Submitting request…', submit: '2. Submit request →',
    loading: 'Could not load items. Please refresh the page.',
    receipt: id => `Request number: ${id.slice(0, 8)}`,
    contactMessage: r => `Hello! I submitted a purchase request.\nName: ${r.name}\nItems: ${r.titles.join(', ')}\nRequest number: ${r.id.slice(0, 8)}\nPlease confirm my pickup for Sunday, December 13, 3–4 PM (CST).`,
    copied: 'Copied. Open Instagram below and paste the message to send it.',
    selected: 'The message is selected. Copy it, then paste it into Instagram.',
    saving: 'Saving your request…', error: 'Could not save your request. Your information is still here. Please try again.',
    confirmed: 'Request received', contact: 'Your pickup is not confirmed yet. DM @minkxyz on Instagram to confirm.',
    reserved: 'Reservation complete', sold: 'Sold', available: 'Still available', availabilityError: 'Could not check reservation status. Please try again.',
    releasedNotice: 'A reserved item was removed from your saved list.',
    step: '3. Submit your name and selected items through KakaoTalk to confirm your reservation.'
  } : {
    count: n => `찜한 상품 ${n}개`, apply: '찜 목록 · 신청하기', done: '접수 완료 · 카카오톡 연락하기',
    save: '♡ 찜하기', saved: '♥ 찜 완료', remove: '삭제', removeLabel: '찜 취소: ',
    empty: '아직 찜한 상품이 없습니다. 상품의 ♡ 찜하기 버튼을 눌러주세요.',
    sending: '신청을 접수하고 있습니다…', submit: '2. 구매 관심 신청 접수하기 →',
    loading: '목록을 불러오지 못했습니다. 새로고침해주세요.',
    receipt: id => `접수번호: ${id.slice(0, 8)}`,
    contactMessage: r => `안녕하세요! 구매 관심 신청했습니다.\n이름: ${r.name}\n희망 상품: ${r.titles.join(', ')}\n접수번호: ${r.id.slice(0, 8)}\n12월 13일 (일) 오후 3–4시 픽업 및 예약 확정 부탁드립니다.`,
    copied: '복사했습니다. 아래 카카오톡을 열고 붙여넣어 보내주세요.',
    selected: '위 메시지를 선택했습니다. 복사한 뒤 카카오톡에 붙여넣어주세요.',
    saving: '신청을 저장하고 있습니다…', error: '신청을 저장하지 못했습니다. 내용을 유지했으니 다시 시도해주세요.',
    confirmed: '신청 접수 완료', contact: '아직 예약이 확정되지 않았습니다. 카카오톡으로 연락해 예약을 확정해주세요.',
    reserved: '예약 완료', sold: '판매 완료', available: '재고 있음', availabilityError: '예약 상태를 확인할 수 없습니다. 잠시 후 다시 시도해주세요.',
    releasedNotice: '예약된 상품을 찜 목록에서 제외했습니다.',
    step: '3. 카카오톡으로 이름과 찜한 상품을 보내 예약을 확정해주세요.'
  };
  const key = 'moving-out-sale:wishlist:v1', pendingKey = 'moving-out-sale:pending:v1';
  const receiptKey = 'moving-out-sale:receipt:v1', nameKey = 'moving-out-sale:name:v1';
  const $ = id => document.getElementById(id), dialog = $('request-dialog'), form = $('sale-form');
  const catalogUrl = en ? '/moving-out-sale/catalog-en.json' : '/moving-out-sale/catalog.json';
  const items = await fetch(catalogUrl).then(r => { if (!r.ok) throw Error(); return r.json(); }).catch(() => null);
  if (!items) { $('wish-count').textContent = t.loading; return; }
  const catalog = new Map(items.map(x => [x.id, x])); let selected = new Set(), busy = false, receipt = null;
  let reservedIds = new Set(), soldIds = new Set(), availableIds = new Set(), availabilityReady = false, availabilityNotice = '';
  try { selected = new Set(JSON.parse(localStorage.getItem(key) || '[]').filter(id => catalog.has(id))); } catch {}
  try { const saved = JSON.parse(sessionStorage.getItem(receiptKey) || 'null'); if (saved && typeof saved.id === 'string' && typeof saved.name === 'string' && Array.isArray(saved.titles)) receipt = saved; } catch {}
  const nameInput = form.elements.namedItem('name');
  function restoreName() { try { const saved = localStorage.getItem(nameKey); if (saved !== null) nameInput.value = saved.slice(0, 80); else if (receipt?.name) nameInput.value = receipt.name.slice(0, 80); } catch {} }
  function rememberName() { try { localStorage.setItem(nameKey, nameInput.value.slice(0, 80)); } catch {} }
  restoreName(); nameInput.addEventListener('input', rememberName); nameInput.addEventListener('change', rememberName);
  const save = () => { try { localStorage.setItem(key, JSON.stringify([...selected])); localStorage.removeItem(pendingKey); } catch {} };
  async function refreshAvailability() {
    try {
      const response = await fetch('/api/moving-sale/availability', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.reserved)) throw Error(data.error || t.availabilityError);
      const nextReserved = new Set(data.reserved.filter(id => catalog.has(id)));
      const removed = [...selected].filter(id => nextReserved.has(id));
      if (removed.length) {
        selected = new Set([...selected].filter(id => !nextReserved.has(id)));
        try { localStorage.setItem(key, JSON.stringify([...selected])); } catch {}
        availabilityNotice = t.releasedNotice;
      } else availabilityNotice = '';
      availableIds = new Set((data.available || []).filter(id => catalog.has(id)));
      soldIds = new Set((data.sold || []).filter(id => nextReserved.has(id)));
      reservedIds = nextReserved; availabilityReady = true; render();
    } catch {
      availabilityReady = false; availabilityNotice = t.availabilityError; render();
    }
  }
  function showStage(done) {
    $('request-entry').hidden = done; $('request-success').hidden = !done;
    for (const [id, active, complete] of [['step-details', !done, done], ['step-submit', false, done], ['step-contact', done, false]]) {
      const el = $(id); el.classList.toggle('current', active); el.classList.toggle('complete', complete);
      if (active) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
    }
    if (done && receipt) { $('receipt-number').textContent = t.receipt(receipt.id); $('kakao-message').value = t.contactMessage(receipt); }
  }
  function render() {
    $('wish-count').textContent = availabilityNotice || t.count(selected.size);
    $('open-request').textContent = !selected.size && receipt ? t.done : t.apply;
    document.querySelectorAll('[data-wish]').forEach(b => {
      const id = b.dataset.wish, on = selected.has(id), reserved = reservedIds.has(id);
      b.setAttribute('aria-pressed', String(on)); b.disabled = busy || !availabilityReady || reserved; b.classList.toggle('is-reserved', reserved);
      const statusLabel = soldIds.has(id) ? t.sold : t.reserved;
      b.textContent = reserved ? statusLabel : on ? t.saved : t.save;
      const article = b.closest('article'), heading = article?.querySelector('h2');
      if (heading) {
        let badge = heading.nextElementSibling;
        if (!badge?.classList.contains('reserved-badge')) { badge = document.createElement('span'); badge.className = 'reserved-badge'; heading.after(badge); }
        badge.textContent = reserved ? statusLabel : t.available;
        badge.classList.toggle('available-badge', !reserved && availableIds.has(id));
        badge.hidden = !reserved && !availableIds.has(id);
      }
    });
    $('selected-items').replaceChildren();
    if (!selected.size) { const p = document.createElement('p'); p.textContent = t.empty; $('selected-items').append(p); }
    for (const id of selected) {
      const item = catalog.get(id), row = document.createElement('div'), text = document.createElement('span'), price = document.createElement('small'), button = document.createElement('button');
      row.className = 'selected-row'; text.textContent = item.title; price.textContent = item.price;
      if (item.previousPrice) { const before = Number(item.previousPrice.match(/\$(\d+(?:\.\d+)?)/)?.[1]), now = Number(item.price.match(/\$(\d+(?:\.\d+)?)/)?.[1]); if (before > now) { const previous = document.createElement('del'); previous.className = 'previous-price'; previous.textContent = item.previousPrice; previous.setAttribute('aria-label', en ? 'Original price' : '원가'); price.prepend(previous, document.createTextNode(' → ')); } }
      text.append(price); button.type = 'button'; button.textContent = t.remove; button.setAttribute('aria-label', t.removeLabel + item.title); button.disabled = busy;
      button.onclick = () => { selected.delete(id); save(); render(); }; row.append(text, button); $('selected-items').append(row);
    }
    $('submit-request').disabled = !selected.size || busy || !availabilityReady; $('submit-request').textContent = busy ? t.sending : t.submit;
  }
  document.querySelectorAll('[data-wish]').forEach(b => b.onclick = () => { if (busy || !availabilityReady || reservedIds.has(b.dataset.wish)) return; selected.has(b.dataset.wish) ? selected.delete(b.dataset.wish) : selected.add(b.dataset.wish); save(); render(); });
  function open() { render(); showStage(!selected.size && !!receipt); dialog.showModal(); }
  $('open-request').onclick = open; $('close-request').onclick = () => { if (!busy) dialog.close(); }; dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  $('new-request').onclick = () => dialog.close();
  $('copy-message').onclick = async () => { try { await navigator.clipboard.writeText($('kakao-message').value); $('copy-status').textContent = t.copied; } catch { $('kakao-message').focus(); $('kakao-message').select(); $('copy-status').textContent = t.selected; } };
  form.onsubmit = async e => {
    e.preventDefault(); if (busy || !selected.size || !form.reportValidity()) return;
    busy = true; render(); $('request-message').textContent = t.saving; $('request-message').className = ''; rememberName();
    const data = new FormData(form), payload = { name: data.get('name'), website: data.get('website'), items: [...selected] }, signature = JSON.stringify(payload); let requestId = crypto.randomUUID();
    try { const pending = JSON.parse(localStorage.getItem(pendingKey) || 'null'); if (pending?.signature === signature) requestId = pending.requestId; localStorage.setItem(pendingKey, JSON.stringify({ signature, requestId })); } catch {}
    try {
      const response = await fetch('/api/moving-sale/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, requestId }) });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409 && Array.isArray(result.reserved)) {
          for (const id of result.reserved) { reservedIds.add(id); selected.delete(id); }
          try { localStorage.setItem(key, JSON.stringify([...selected])); } catch {}
          availabilityReady = true; availabilityNotice = t.releasedNotice; render();
        }
        throw Error(result.error || t.error);
      }
      receipt = { id: result.id, name: String(payload.name).trim(), titles: payload.items.map(id => catalog.get(id).title) };
      try { sessionStorage.setItem(receiptKey, JSON.stringify(receipt)); } catch {}
      selected.clear(); save(); form.reset(); restoreName(); $('request-message').textContent = ''; $('copy-status').textContent = ''; showStage(true); $('success-heading').focus(); dialog.scrollTop = 0;
    } catch (error) { $('request-message').className = 'error'; $('request-message').textContent = (en ? t.error : `${error.message} 내용을 유지했으니 다시 시도해주세요.`); }
    finally { busy = false; render(); }
  };
  await refreshAvailability();
  window.setInterval(() => { if (!document.hidden) refreshAvailability(); }, 60000);
  window.addEventListener('focus', refreshAvailability);
})();
