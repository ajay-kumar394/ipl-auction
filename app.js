// ============================================================
// SQUADBID — IPL AUCTION SYSTEM
// Cross-tab sync · 7s timer · Pause · Sound FX · Skip · Unsold
// All money in LAKHS (₹100 Cr = 10000, ₹2 Cr = 200, ₹20L = 20)
// ============================================================

const BID_INCREMENT = 20, INITIAL_PURSE = 10000, TIMER_MS = 7000;

const FRANCHISES = [
  { name: 'Mumbai Indians', short: 'MI', color: '#005DA0', text: '#fff' },
  { name: 'Chennai Super Kings', short: 'CSK', color: '#F9CD05', text: '#000' },
  { name: 'Royal Challengers Bengaluru', short: 'RCB', color: '#D4202C', text: '#fff' },
  { name: 'Kolkata Knight Riders', short: 'KKR', color: '#3A225D', text: '#fff' },
  { name: 'Delhi Capitals', short: 'DC', color: '#17479E', text: '#fff' },
  { name: 'Rajasthan Royals', short: 'RR', color: '#E84480', text: '#fff' },
  { name: 'Punjab Kings', short: 'PBKS', color: '#ED1C24', text: '#fff' },
  { name: 'Sunrisers Hyderabad', short: 'SRH', color: '#F7631B', text: '#fff' },
];

const ROLE_LABELS = { BAT: '🏏 Batsman', BOWL: '🎯 Bowler', AR: '⚡ All-Rounder', WK: '🧤 Wicketkeeper' };
const SET_LABELS = {
  marquee: '⭐ Marquee',
  cappedIndianBat: '🇮🇳 Capped Indian Batsmen',
  cappedIndianBowl: '🇮🇳 Capped Indian Bowlers',
  cappedIndianAR: '🇮🇳 Capped Indian All-Rounders',
  cappedOverseasBat: '✈️ Capped Overseas Batsmen',
  cappedOverseasBowl: '✈️ Capped Overseas Bowlers',
  cappedOverseasAR: '✈️ Capped Overseas All-Rounders',
  uncappedIndianBat: '🇮🇳 Uncapped Indian Batsmen',
  uncappedIndianBowl: '🇮🇳 Uncapped Indian Bowlers',
  uncappedIndianAR: '🇮🇳 Uncapped Indian All-Rounders',
  uncappedOverseasBat: '✈️ Uncapped Overseas Batsmen',
  uncappedOverseasBowl: '✈️ Uncapped Overseas Bowlers',
  uncappedOverseasAR: '✈️ Uncapped Overseas All-Rounders'
};

// ---- STORAGE ----
function getRoom(code) { try { return JSON.parse(localStorage.getItem('sb_' + code)); } catch { return null; } }
function saveRoom(room) { localStorage.setItem('sb_' + room.roomCode, JSON.stringify(room)); try { channel.postMessage({ t: 'u', c: room.roomCode }); } catch { } }
function myId() { return sessionStorage.getItem('sb_pid'); }
function myRoomCode() { return sessionStorage.getItem('sb_rc'); }
function setIdentity(id, code) { sessionStorage.setItem('sb_pid', id); sessionStorage.setItem('sb_rc', code); }
function clearIdentity() { sessionStorage.removeItem('sb_pid'); sessionStorage.removeItem('sb_rc'); }
function me() { const r = getRoom(myRoomCode()); return r?.players.find(p => p.id === myId()); }
function amHost() { const r = getRoom(myRoomCode()); return r?.hostId === myId(); }

const channel = new BroadcastChannel('squadbid');
channel.onmessage = (e) => { if (e.data.c === myRoomCode()) render(); };
window.addEventListener('storage', (e) => { if (e.key === 'sb_' + myRoomCode()) render(); });

let ui = { page: 'landing', modal: null, soldOverlay: null, toast: null, inviteCode: '', squadSheet: null, remainingPanel: false };

// ---- SOUND SYSTEM (Web Audio API) ----
let audioCtx = null;
let soundEnabled = localStorage.getItem('sb_sound') !== 'off';
let lastBeepSec = -1;

function initAudio() { if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } }

function playTone(freq, dur, type, vol) {
  if (!soundEnabled || !audioCtx) return;
  try {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.connect(g); g.connect(audioCtx.destination);
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.25, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.start(audioCtx.currentTime); o.stop(audioCtx.currentTime + dur);
  } catch { }
}

function playTimerBeep(sec) {
  // Escalating urgency beeps at 3, 2, 1
  if (sec === 3) playTone(600, 0.12, 'square', 0.2);
  else if (sec === 2) playTone(800, 0.12, 'square', 0.25);
  else if (sec === 1) playTone(1000, 0.15, 'square', 0.3);
}

function playSoldSound() {
  // Gavel hit + ascending celebration fanfare
  playTone(150, 0.12, 'square', 0.4);
  setTimeout(() => playTone(350, 0.1, 'sine', 0.3), 120);
  setTimeout(() => playTone(523, 0.12, 'sine', 0.3), 240);
  setTimeout(() => playTone(659, 0.12, 'sine', 0.25), 360);
  setTimeout(() => playTone(784, 0.3, 'sine', 0.3), 470);
  setTimeout(() => playTone(1047, 0.4, 'triangle', 0.2), 600);
}

function playBidSound() {
  // Quick ascending ding
  playTone(523, 0.06, 'sine', 0.15);
  setTimeout(() => playTone(659, 0.08, 'sine', 0.2), 60);
}

function playUnsoldSound() {
  // Descending sad tone
  playTone(400, 0.15, 'sawtooth', 0.15);
  setTimeout(() => playTone(300, 0.15, 'sawtooth', 0.12), 150);
  setTimeout(() => playTone(200, 0.25, 'sawtooth', 0.1), 300);
}

function playSkipSound() {
  playTone(500, 0.08, 'triangle', 0.15);
  setTimeout(() => playTone(400, 0.1, 'triangle', 0.12), 80);
}

function playPauseSound() { playTone(440, 0.15, 'sine', 0.15); }
function playResumeSound() { playTone(440, 0.08, 'sine', 0.12); setTimeout(() => playTone(660, 0.12, 'sine', 0.15), 80); }

function toggleSound() {
  initAudio();
  soundEnabled = !soundEnabled;
  localStorage.setItem('sb_sound', soundEnabled ? 'on' : 'off');
  if (soundEnabled) playTone(523, 0.1, 'sine', 0.2);
  render();
}

// ---- UTILS ----
function genId() { return 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7); }
function genRoom() { return String(Math.floor(100000 + Math.random() * 900000)); }
function fmt(lakhs) { const cr = lakhs / 100; return cr >= 1 ? `₹${cr.toFixed(2)} Cr` : `₹${lakhs} L`; }
function getF(name) { return FRANCHISES.find(f => f.name === name) || FRANCHISES[0]; }
function pn(idx) { return AUCTION_ORDER[idx]?.name || ''; }
function cp(idx) { return AUCTION_ORDER[idx] || null; }
function getPlayerInfo(name) { return players.find(p => p.name === name) || { name, role: 'BAT', isForeign: false, basePrice: 200 }; }
function ts() { return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }

function getPage() {
  const rc = myRoomCode(), pid = myId();
  if (!rc || !pid) return ui.page;
  const room = getRoom(rc);
  if (!room || !room.players.find(p => p.id === pid)) { clearIdentity(); ui.page = 'landing'; return 'landing'; }
  if (room.status === 'waiting') return 'waiting';
  if (room.status === 'auctioning') return 'auction';
  if (room.status === 'ended') return 'ended';
  return ui.page;
}

function canBid() {
  const room = getRoom(myRoomCode()), pid = myId();
  if (!room || room.auctionStatus !== 'bidding' || room.paused) return false;
  const p = room.players.find(x => x.id === pid);
  if (!p || room.passes.includes(pid) || room.lastBidderId === pid) return false;
  const nextBid = room.currentBid + BID_INCREMENT;
  return room.purses[p.franchise] >= nextBid;
}
function canPass() {
  const room = getRoom(myRoomCode()), pid = myId();
  if (!room || room.auctionStatus !== 'bidding' || room.paused) return false;
  return !room.passes.includes(pid) && room.lastBidderId !== pid;
}

// ---- TIMER ----
let timerInterval = null;
function ensureTimer() { if (!timerInterval) timerInterval = setInterval(timerTick, 100); }
function stopTimer() { if (timerInterval) { clearInterval(timerInterval); timerInterval = null; } lastBeepSec = -1; }

function getRemaining(room) {
  if (!room || !room.timerStart) return TIMER_MS;
  if (room.paused) return room.pausedRemaining || TIMER_MS;
  return Math.max(0, TIMER_MS - (Date.now() - room.timerStart));
}

function timerTick() {
  if (getPage() !== 'auction') { stopTimer(); return; }
  const room = getRoom(myRoomCode());
  if (!room || room.auctionStatus !== 'bidding') { lastBeepSec = -1; return; }
  if (room.paused) { lastBeepSec = -1; return; } // Paused — freeze timer
  const remaining = getRemaining(room);
  const pct = remaining / TIMER_MS * 100;
  const secs = Math.ceil(remaining / 1000);
  // Update DOM directly
  const fill = document.getElementById('timer-fill');
  const text = document.getElementById('timer-text');
  if (fill) { fill.style.width = pct + '%'; fill.style.background = secs <= 2 ? '#dc2626' : secs <= 4 ? '#ea580c' : '#16a34a'; }
  if (text) { text.textContent = secs + 's'; text.style.color = secs <= 2 ? '#dc2626' : secs <= 4 ? '#ea580c' : '#16a34a'; }
  // Sound at 3, 2, 1
  if (secs <= 3 && secs > 0 && secs !== lastBeepSec) { lastBeepSec = secs; playTimerBeep(secs); }
  if (secs > 3) lastBeepSec = -1;
  // Expiry
  if (remaining <= 0) {
    lastBeepSec = -1;
    const fresh = getRoom(myRoomCode());
    if (!fresh || fresh.auctionStatus !== 'bidding' || fresh.paused) return;
    if (fresh.lastBidderId) executeSold('auto');
    else doUnsold('timer expired');
  }
}

// ---- ACTIONS ----
function createRoom() {
  const name = document.getElementById('c-name')?.value?.trim(), franchise = document.getElementById('c-franchise')?.value;
  if (!name || !franchise) return; initAudio();
  const id = genId(), roomCode = genRoom();
  saveRoom({
    roomCode, hostId: id, status: 'waiting', players: [{ id, name, franchise, isHost: true }],
    purses: { [franchise]: INITIAL_PURSE }, poolIndex: -1, currentBid: AUCTION_ORDER[0].basePrice, lastBidderId: null,
    auctionStatus: 'idle', passes: [], soldPlayers: [], unsoldPlayers: [], eventLog: [], timerStart: 0, paused: false, pausedRemaining: 0
  });
  setIdentity(id, roomCode); ui.page = 'waiting'; render();
}

function joinRoom() {
  const code = document.getElementById('j-code')?.value?.trim(), name = document.getElementById('j-name')?.value?.trim(), franchise = document.getElementById('j-franchise')?.value;
  if (!code || !name || !franchise) return; initAudio();
  const room = getRoom(code);
  if (!room) { showToast('Room not found!'); return; }
  if (room.status !== 'waiting') { showToast('Auction already started!'); return; }
  if (room.players.some(p => p.franchise === franchise)) { showToast('Franchise already taken!'); return; }
  const id = genId();
  room.players.push({ id, name, franchise, isHost: false }); room.purses[franchise] = INITIAL_PURSE;
  saveRoom(room); setIdentity(id, code); ui.page = 'waiting'; render();
}

function startAuction() {
  const room = getRoom(myRoomCode()); if (!room || room.players.length < 2) return;
  const firstPlayer = AUCTION_ORDER[0];
  room.status = 'auctioning'; room.poolIndex = 0; room.currentBid = firstPlayer.basePrice; room.lastBidderId = null;
  room.auctionStatus = 'bidding'; room.passes = []; room.unsoldPlayers = []; room.paused = false; room.pausedRemaining = 0;
  room.timerStart = Date.now();
  room.eventLog = [{ msg: `${firstPlayer.name} is up — Base ${fmt(firstPlayer.basePrice)}`, type: 'bid', time: ts() }, { msg: 'Auction started!', type: 'sold', time: ts() }];
  saveRoom(room); render();
}

function placeBid() {
  if (!canBid()) return; initAudio();
  const room = getRoom(myRoomCode()), pid = myId();
  room.currentBid += BID_INCREMENT; room.lastBidderId = pid; room.timerStart = Date.now(); // RESET
  const p = room.players.find(x => x.id === pid);
  room.eventLog.unshift({ msg: `${getF(p.franchise).short} bid ${fmt(room.currentBid)}`, type: 'bid', time: ts() });
  saveRoom(room); playBidSound(); lastBeepSec = -1; render(); setTimeout(() => checkAutoSold(), 300);
}

function passAction() {
  if (!canPass()) return;
  const room = getRoom(myRoomCode()), pid = myId(); room.passes.push(pid);
  const p = room.players.find(x => x.id === pid);
  room.eventLog.unshift({ msg: `${getF(p.franchise).short} passed`, type: 'pass', time: ts() });
  saveRoom(room); render(); setTimeout(() => checkAutoSold(), 300);
}

function checkAutoSold() {
  const room = getRoom(myRoomCode()); if (!room || room.auctionStatus !== 'bidding' || room.paused) return;
  const all = room.players;
  if (all.every(p => room.passes.includes(p.id)) && !room.lastBidderId) { doUnsold('all passed'); return; }
  if (!room.lastBidderId) return;
  const challengers = all.filter(p => p.id !== room.lastBidderId && !room.passes.includes(p.id) && room.purses[p.franchise] >= room.currentBid + BID_INCREMENT);
  if (challengers.length === 0) executeSold('auto');
}

function executeSold(soldBy) {
  const room = getRoom(myRoomCode()); if (!room || room.auctionStatus === 'sold') return;
  const winner = room.players.find(p => p.id === room.lastBidderId), name = pn(room.poolIndex);
  room.soldPlayers.push({ playerName: name, soldPrice: room.currentBid, winnerId: winner.id, winnerFranchise: winner.franchise, soldBy });
  room.purses[winner.franchise] -= room.currentBid; room.auctionStatus = 'sold'; room.paused = false;
  room.eventLog.unshift({ msg: `${name} SOLD to ${getF(winner.franchise).short} for ${fmt(room.currentBid)} [${soldBy}]`, type: 'sold', time: ts() });
  saveRoom(room); playSoldSound();
  ui.soldOverlay = { player: name, franchise: winner.franchise, price: room.currentBid, unsold: false };
  render(); setTimeout(() => { ui.soldOverlay = null; nextPlayer(); }, 2800);
}

function doUnsold(reason) {
  const room = getRoom(myRoomCode()); if (!room || room.auctionStatus !== 'bidding') return;
  room.auctionStatus = 'sold'; const name = pn(room.poolIndex); room.paused = false;
  if (!room.unsoldPlayers) room.unsoldPlayers = [];
  room.unsoldPlayers.push(name);
  room.eventLog.unshift({ msg: `${name} UNSOLD (${reason})`, type: 'pass', time: ts() });
  saveRoom(room); playUnsoldSound(); ui.soldOverlay = { player: name, unsold: true };
  render(); setTimeout(() => { ui.soldOverlay = null; nextPlayer(); }, 2000);
}

function skipPlayer() {
  const room = getRoom(myRoomCode()); if (!room || room.auctionStatus !== 'bidding') return;
  const name = pn(room.poolIndex); if (!room.unsoldPlayers) room.unsoldPlayers = [];
  room.unsoldPlayers.push(name); room.auctionStatus = 'sold'; room.paused = false;
  room.eventLog.unshift({ msg: `${name} SKIPPED by host`, type: 'pass', time: ts() });
  saveRoom(room); playSkipSound(); render(); setTimeout(() => nextPlayer(), 600);
}

function pauseAuction() {
  const room = getRoom(myRoomCode()); if (!room || room.auctionStatus !== 'bidding') return;
  room.pausedRemaining = getRemaining(room);
  room.paused = true;
  room.eventLog.unshift({ msg: 'Auction PAUSED by host', type: 'pass', time: ts() });
  saveRoom(room); playPauseSound(); lastBeepSec = -1; render();
}

function resumeAuction() {
  const room = getRoom(myRoomCode()); if (!room || !room.paused) return;
  room.timerStart = Date.now() - (TIMER_MS - (room.pausedRemaining || TIMER_MS));
  room.paused = false; room.pausedRemaining = 0;
  room.eventLog.unshift({ msg: 'Auction RESUMED', type: 'bid', time: ts() });
  saveRoom(room); playResumeSound(); render();
}

function manualSold() {
  const room = getRoom(myRoomCode());
  if (!room?.lastBidderId) { ui.modal = { icon: '⚠️', title: 'Cannot Sell', msg: 'No bids placed yet.', onConfirm: null }; render(); return; }
  const w = room.players.find(p => p.id === room.lastBidderId);
  ui.modal = {
    icon: '🔨', title: 'Confirm Manual Sold', msg: `Sell ${pn(room.poolIndex)} to ${w.name} (${getF(w.franchise).short}) for ${fmt(room.currentBid)}?`,
    onConfirm: () => { ui.modal = null; executeSold('manual'); }
  }; render();
}

function nextPlayer() {
  const room = getRoom(myRoomCode()); if (!room) return;
  room.poolIndex++;
  if (room.poolIndex >= AUCTION_ORDER.length) { room.status = 'ended'; saveRoom(room); stopTimer(); render(); return; }
  const np = AUCTION_ORDER[room.poolIndex];
  room.currentBid = np.basePrice; room.lastBidderId = null; room.auctionStatus = 'bidding'; room.passes = [];
  room.timerStart = Date.now(); room.paused = false; room.pausedRemaining = 0;
  room.eventLog.unshift({ msg: `${np.name} is up — Base ${fmt(np.basePrice)}`, type: 'bid', time: ts() });
  saveRoom(room); lastBeepSec = -1; render();
}

function leaveRoom() {
  const p = me(); ui.modal = {
    icon: '🚪', title: 'Leave Room?', msg: `${p.name}, are you sure?`,
    onConfirm: () => { ui.modal = null; const room = getRoom(myRoomCode()); room.players = room.players.filter(x => x.id !== myId()); room.passes.push(myId()); saveRoom(room); clearIdentity(); ui.page = 'landing'; stopTimer(); render(); setTimeout(() => checkAutoSold(), 300); }
  }; render();
}

function endSession() {
  ui.modal = {
    icon: '⏹️', title: 'End Auction?', msg: 'This will end the auction for everyone.',
    onConfirm: () => { ui.modal = null; const room = getRoom(myRoomCode()); room.status = 'ended'; saveRoom(room); stopTimer(); render(); }
  }; render();
}

function shareInvite() { const code = myRoomCode(), url = location.origin + location.pathname + '?room=' + code; if (navigator.share) navigator.share({ title: 'Join SquadBid!', text: `Room: ${code}`, url }); else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => showToast('Invite link copied!')); }
function copyCode() { navigator.clipboard.writeText(myRoomCode()).then(() => showToast('Room code copied!')); }
function hideModal() { ui.modal = null; render(); }
function confirmModal() { if (ui.modal?.onConfirm) ui.modal.onConfirm(); }
function showToast(msg) { ui.toast = msg; render(); setTimeout(() => { ui.toast = null; render(); }, 2500); }
function goHome() { clearIdentity(); stopTimer(); ui.page = 'landing'; render(); }
function showSquadSheet(franchise) { ui.squadSheet = franchise; render(); }
function hideSquadSheet() { ui.squadSheet = null; render(); }
function showRemaining() { ui.remainingPanel = true; render(); }
function hideRemaining() { ui.remainingPanel = false; render(); }

// ---- RENDER ----
function render() {
  const page = getPage(), app = document.getElementById('app');
  if (page === 'landing') app.innerHTML = renderLanding();
  else if (page === 'create') app.innerHTML = renderCreate();
  else if (page === 'join') app.innerHTML = renderJoin();
  else if (page === 'waiting') app.innerHTML = renderWaiting();
  else if (page === 'auction') { app.innerHTML = renderAuction(); ensureTimer(); }
  else if (page === 'ended') { app.innerHTML = renderEnded(); stopTimer(); }
  if (ui.modal) app.innerHTML += renderModal();
  if (ui.soldOverlay) app.innerHTML += renderSoldOverlay();
  if (ui.squadSheet) app.innerHTML += renderSquadSheet();
  if (ui.remainingPanel) app.innerHTML += renderRemainingPanel();
  if (ui.toast) app.innerHTML += `<div class="toast">${ui.toast}</div>`;
}

function soundBtn() {
  return `<button class="btn-sound" onclick="toggleSound()" title="${soundEnabled ? 'Mute' : 'Unmute'}">${soundEnabled ? '🔊' : '🔇'}</button>`;
}

function renderLanding() {
  return `<div class="landing"><div class="landing-hero">
      <div class="brand">🏏 Squad<span>Bid</span></div><p class="brand-sub">IPL-Style Auction Simulator</p></div>
    <div class="landing-grid">
      <div class="card landing-card" onclick="ui.page='create';render()">
        <div class="landing-card-icon">🏠</div><div class="landing-card-title">Create Room</div>
        <p class="landing-card-desc">Start a new auction room and invite players to join</p>
        <div class="btn btn-blue btn-block" style="margin-top:16px">Create Room →</div></div>
      <div class="card landing-card" onclick="ui.page='join';render()">
        <div class="landing-card-icon">🚪</div><div class="landing-card-title">Join Room</div>
        <p class="landing-card-desc">Enter a 6-digit room code to join an existing auction</p>
        <div class="btn btn-ghost btn-block" style="margin-top:16px">Join Room →</div></div>
    </div></div>`;
}

function renderCreate() {
  const opts = FRANCHISES.map(f => `<option value="${f.name}">${f.name} (${f.short})</option>`).join('');
  return `<div class="header"><div class="header-title">🏏 Squad<span>Bid</span></div>
      <button class="btn btn-ghost btn-sm" onclick="ui.page='landing';render()">← Back</button></div>
    <div class="form-container card"><div class="card-title">🏠 Create a New Room</div>
      <div class="form-group"><label class="form-label">Your Name</label><input class="form-input" id="c-name" placeholder="Enter your name..." maxlength="20"/></div>
      <div class="form-group"><label class="form-label">Your Franchise</label><select class="form-select" id="c-franchise"><option value="">Select franchise...</option>${opts}</select></div>
      <button class="btn btn-blue btn-lg btn-block" onclick="createRoom()">🚀 Create Room</button></div>`;
}

function renderJoin() {
  const code = ui.inviteCode || '';
  let opts = FRANCHISES.map(f => `<option value="${f.name}">${f.name} (${f.short})</option>`).join('');
  if (code) { const room = getRoom(code); if (room) { const taken = room.players.map(p => p.franchise); opts = FRANCHISES.filter(f => !taken.includes(f.name)).map(f => `<option value="${f.name}">${f.name} (${f.short})</option>`).join(''); } }
  return `<div class="header"><div class="header-title">🏏 Squad<span>Bid</span></div>
      <button class="btn btn-ghost btn-sm" onclick="ui.page='landing';ui.inviteCode='';render()">← Back</button></div>
    <div class="form-container card"><div class="card-title">🚪 Join a Room</div>
      <div class="form-group"><label class="form-label">Room Code</label><input class="form-input" id="j-code" placeholder="Enter 6-digit code" maxlength="6" value="${code}" oninput="ui.inviteCode=this.value;document.getElementById('j-franchise-wrap').innerHTML=getFranchiseOpts(this.value)"/></div>
      <div class="form-group"><label class="form-label">Your Name</label><input class="form-input" id="j-name" placeholder="Enter your name..." maxlength="20"/></div>
      <div class="form-group"><label class="form-label">Your Franchise</label><div id="j-franchise-wrap"><select class="form-select" id="j-franchise"><option value="">Select franchise...</option>${opts}</select></div></div>
      <button class="btn btn-blue btn-lg btn-block" onclick="joinRoom()">🎯 Join Room</button></div>`;
}

function renderWaiting() {
  const room = getRoom(myRoomCode()); if (!room) return renderLanding();
  const isH = amHost(), url = location.origin + location.pathname + '?room=' + room.roomCode;
  return `<div class="header"><div class="header-title">🏏 Squad<span>Bid</span></div><div style="display:flex;gap:8px;align-items:center"><div class="room-code">ROOM ${room.roomCode}</div></div></div>
    <div class="waiting-grid">
      <div class="card"><div class="card-title">📤 Invite Players</div>
        <div class="invite-box"><div class="invite-code">${room.roomCode}</div>
          <button class="btn btn-ghost btn-sm" onclick="copyCode()">📋 Copy</button>
          <button class="btn btn-blue btn-sm" onclick="shareInvite()">📤 Share</button></div>
        <div class="invite-link"><span class="form-label">Invite Link</span><div class="invite-url">${url}</div></div></div>
      <div class="card"><div class="card-title">👥 Players (${room.players.length})</div>
        ${room.players.map(p => {
    const f = getF(p.franchise), isMe = p.id === myId();
    return `<div class="player-item ${isMe ? 'player-item-me' : ''}"><div class="player-item-info"><span class="badge" style="background:${f.color};color:${f.text}">${f.short}</span>
            <span class="player-item-name">${p.name} ${isMe ? '(You)' : ''}</span>${p.isHost ? '<span class="host-tag">HOST</span>' : ''}</div></div>`;
  }).join('')}
        ${room.players.length < 2 ? '<div class="empty">Waiting for more players...</div>' : ''}</div></div>
    <div class="lobby-actions">
      ${isH ? `<button class="btn btn-green btn-lg" onclick="startAuction()" ${room.players.length < 2 ? 'disabled' : ''}>🚀 Start Auction ${room.players.length < 2 ? '(Need more)' : ''}</button>` :
      '<div class="host-notice">⏳ Waiting for host to start...</div>'}
      <button class="btn btn-ghost" onclick="leaveRoom()">🚪 Leave Room</button></div>`;
}

function renderAuction() {
  const room = getRoom(myRoomCode()); if (!room) return renderLanding();
  const cpData = AUCTION_ORDER[room.poolIndex];
  const bidder = room.lastBidderId ? room.players.find(p => p.id === room.lastBidderId) : null;
  const bidderF = bidder ? getF(bidder.franchise) : null;
  const p = me(), pF = p ? getF(p.franchise) : null;
  const isH = amHost(), isSold = room.auctionStatus === 'sold', isPaused = !!room.paused;
  const remaining = getRemaining(room);
  const timerPct = remaining / TIMER_MS * 100;
  const timerSecs = Math.ceil(remaining / 1000);
  const timerColor = timerSecs <= 2 ? '#dc2626' : timerSecs <= 4 ? '#ea580c' : '#16a34a';
  const currentSetName = getSetName(cpData);

  return `
    <div class="header"><div class="header-title">🏏 Squad<span>Bid</span> LIVE</div>
      <div style="display:flex;gap:10px;align-items:center">${soundBtn()}<button class="btn-remaining" onclick="showRemaining()" title="Remaining Players">📋</button><div class="room-code">ROOM ${room.roomCode}</div><div class="room-code">${room.poolIndex + 1} / ${AUCTION_ORDER.length}</div></div></div>
    ${p ? `<div class="my-info-bar"><span>Playing as <strong>${p.name}</strong></span>
      <span class="badge" style="background:${pF.color};color:${pF.text}">${pF.short}</span>
      ${isH ? '<span class="host-tag">HOST</span>' : ''}
      <span class="my-purse">Purse: <strong>${fmt(room.purses[p.franchise])}</strong></span></div>` : ''}
    ${isPaused ? '<div class="pause-banner">⏸️ AUCTION PAUSED — Waiting for host to resume</div>' : ''}
    <div class="auction-grid">
      <div class="auction-left">
        <div class="card player-card ${isSold ? 'sold-state' : ''} ${isPaused ? 'paused-state' : ''}">
          <div class="pc-status ${isSold ? 'sold' : isPaused ? 'paused' : 'bidding'}"><span class="pc-dot"></span> ${isSold ? 'SOLD' : isPaused ? 'PAUSED' : 'LIVE BIDDING'}${currentSetName ? ` · ${currentSetName}` : ''}</div>
          <div class="pc-name">${cpData.name}</div>
          <div class="pc-role"><span class="role-chip">${ROLE_LABELS[cpData.role]}</span>${cpData.isForeign ? '<span class="foreign-chip">✈️ Overseas</span>' : '<span class="local-chip">🇮🇳 IND</span>'}</div>
          <div class="pc-base">Base Price: ${fmt(cpData.basePrice)}</div>
          ${!isSold ? `<div class="timer-container ${isPaused ? 'timer-paused' : ''}">
            <div class="timer-header"><span class="timer-label">⏱️ Time ${isPaused ? '(paused)' : ''}</span><span id="timer-text" class="timer-text" style="color:${isPaused ? 'var(--text-muted)' : timerColor}">${timerSecs}s</span></div>
            <div class="timer-bar"><div id="timer-fill" class="timer-fill" style="width:${timerPct}%;background:${isPaused ? '#94a3b8' : timerColor}"></div></div></div>` : ''}
          <div class="pc-bid-label">Current Bid</div>
          <div class="pc-bid">${fmt(room.currentBid)}</div>
          ${bidder ? `<div class="pc-bidder">Highest Bidder: <span class="badge" style="background:${bidderF.color};color:${bidderF.text}">${bidderF.short}</span> <span class="pc-bidder-name">${bidder.name}</span></div>` :
      '<div class="pc-bidder" style="color:var(--text-muted)">No bids yet</div>'}
        </div>
        <div class="action-bar">
          <button class="btn btn-green btn-action" onclick="placeBid()" ${canBid() ? '' : 'disabled'}>💰 Bid ${fmt(room.currentBid + BID_INCREMENT)}</button>

          <button class="btn btn-ghost btn-action" onclick="passAction()" ${canPass() ? '' : 'disabled'}>✋ ${room.passes.includes(myId()) ? 'Passed' : 'Pass'}</button>
        </div>
        ${isH ? `<div class="action-bar">
          ${isPaused ? `<button class="btn btn-green btn-action" onclick="resumeAuction()">▶️ Resume</button>` :
        `<button class="btn btn-ghost btn-action" onclick="pauseAuction()" ${isSold ? 'disabled' : ''}>⏸️ Pause</button>`}
          <button class="btn btn-blue btn-action" onclick="skipPlayer()" ${isSold || isPaused ? 'disabled' : ''}>⏭️ Skip</button>
        </div><div class="action-bar">
          <button class="btn btn-blue btn-action" onclick="manualSold()" ${isSold || isPaused ? 'disabled' : ''}>🔨 Sold</button>
          <button class="btn btn-red btn-action" onclick="endSession()">⏹️ End</button>
        </div>` : `<div class="action-bar"><button class="btn btn-ghost btn-action" onclick="leaveRoom()">🚪 Leave</button></div>`}
        ${p ? `<div style="margin-top:4px;font-size:12px;color:var(--text-muted);text-align:center">
          ${isPaused ? '⏸️ Auction is paused' : room.passes.includes(myId()) ? '❌ You have passed' : room.lastBidderId === myId() ? '✅ You are the highest bidder' :
        room.purses[p.franchise] < room.currentBid + BID_INCREMENT ? '⚠️ Insufficient purse' : ''}</div>` : ''}
        <div class="card"><div class="card-title">🏷️ Active Bidders</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${room.players.map(x => {
          const f = getF(x.franchise), passed = room.passes.includes(x.id), broke = room.purses[x.franchise] < room.currentBid + BID_INCREMENT;
          return `<span class="bidder-chip ${passed ? 'passed' : broke ? 'cant-afford' : ''}"><span style="width:8px;height:8px;border-radius:50%;background:${f.color}"></span>
                ${f.short} — ${x.name} ${x.id === myId() ? '(You)' : ''} ${passed ? '(Passed)' : broke ? '(Low)' : ''}</span>`;
        }).join('')}</div></div>
        <div class="card"><div class="card-title">📜 Event Log</div><div class="event-log">
          ${room.eventLog.length === 0 ? '<div class="empty">No events</div>' :
      room.eventLog.slice(0, 25).map(e => `<div class="event-item"><span class="event-time">${e.time}</span><span class="event-${e.type}">${e.msg}</span></div>`).join('')}</div></div>
      </div>
      <div class="auction-right">
        <div class="card"><div class="card-title">🏦 Team Purses <span style="font-size:10px;color:var(--text-muted);font-weight:400;text-transform:none;letter-spacing:0">(click for squad)</span></div>
          ${room.players.map(x => {
        const f = getF(x.franchise), pct = (room.purses[x.franchise] / INITIAL_PURSE) * 100, isMe = x.id === myId(), count = room.soldPlayers.filter(sp => sp.winnerFranchise === x.franchise).length;
        return `<div class="purse-item ${isMe ? 'purse-me' : ''}" onclick="showSquadSheet('${x.franchise}')" style="cursor:pointer">
              <div class="purse-color" style="background:${f.color}"></div><div class="purse-info">
                <div class="purse-name purse-name-link">${f.short} — ${x.name} ${isMe ? '(You)' : ''} ${x.isHost ? '👑' : ''} <span style="font-size:10px;color:var(--text-muted)">(${count})</span></div>
                <div class="purse-amount">${fmt(room.purses[x.franchise])}</div>
                <div class="purse-bar-bg"><div class="purse-bar" style="width:${pct}%;background:${f.color}"></div></div></div></div>`;
      }).join('')}</div>
        <div class="card"><div class="card-title">🏆 Sold (${room.soldPlayers.length})</div>
          ${room.soldPlayers.length === 0 ? '<div class="empty">No players sold yet</div>' :
      room.soldPlayers.slice(-6).reverse().map(sp => {
        const f = getF(sp.winnerFranchise), info = getPlayerInfo(sp.playerName);
        return `<div class="sold-item"><div><span class="sold-player-name">${sp.playerName}</span>${info.isForeign ? ' ✈️' : ''}</div>
                <div class="sold-detail"><span class="badge" style="background:${f.color};color:${f.text};font-size:10px">${f.short}</span>
                  <span class="sold-price">${fmt(sp.soldPrice)}</span></div></div>`;
      }).join('')}</div>
        <div class="card"><div class="card-title">📝 Unsold / Skipped (${(room.unsoldPlayers || []).length})</div>
          ${!(room.unsoldPlayers || []).length ? '<div class="empty">None yet</div>' :
      (room.unsoldPlayers || []).map(name => {
        const info = getPlayerInfo(name);
        return `<div class="unsold-item"><span>${name}</span><span class="unsold-meta">${ROLE_LABELS[info.role]} ${info.isForeign ? '✈️' : ''}</span></div>`;
      }).join('')}</div>
      </div></div>`;
}

function renderEnded() {
  const room = getRoom(myRoomCode());
  return `<div class="header"><div class="header-title">🏏 Squad<span>Bid</span></div><div class="room-code">ROOM ${room?.roomCode || ''}</div></div>
    <div class="ended-center"><div class="ended-title">🏆 Auction Complete!</div><div class="ended-sub">${room?.soldPlayers.length || 0} sold · ${(room?.unsoldPlayers || []).length} unsold</div></div>
    <div class="card" style="margin-bottom:20px"><div class="card-title">📋 Sold Players</div>
      ${!room?.soldPlayers.length ? '<div class="empty">No players sold</div>' : `
        <table class="results-table"><thead><tr><th>Player</th><th>Role</th><th>Franchise</th><th>Price</th></tr></thead>
        <tbody>${room.soldPlayers.map(sp => {
    const f = getF(sp.winnerFranchise), info = getPlayerInfo(sp.playerName);
    return `<tr><td>${sp.playerName} ${info.isForeign ? '✈️' : ''}</td><td>${ROLE_LABELS[info.role]}</td>
            <td><span class="badge" style="background:${f.color};color:${f.text}">${f.short}</span></td>
            <td style="color:var(--blue-600);font-weight:700">${fmt(sp.soldPrice)}</td></tr>`;
  }).join('')}</tbody></table>`}</div>
    ${(room?.unsoldPlayers || []).length ? `<div class="card" style="margin-bottom:20px"><div class="card-title">📝 Unsold / Skipped</div>
      ${room.unsoldPlayers.map(name => {
    const info = getPlayerInfo(name);
    return `<div class="unsold-item"><span>${name}</span><span class="unsold-meta">${ROLE_LABELS[info.role]} ${info.isForeign ? '✈️' : ''}</span></div>`;
  }).join('')}</div>` : ''}
    <div class="card" style="margin-bottom:20px"><div class="card-title">🏦 Final Squads <span style="font-size:10px;color:var(--text-muted);font-weight:400;text-transform:none;letter-spacing:0">(click for details)</span></div>
      ${room?.players.map(x => {
    const f = getF(x.franchise), count = room.soldPlayers.filter(sp => sp.winnerFranchise === x.franchise).length, spent = INITIAL_PURSE - (room.purses[x.franchise] || 0);
    return `<div class="purse-item" onclick="showSquadSheet('${x.franchise}')" style="cursor:pointer"><div class="purse-color" style="background:${f.color}"></div>
          <div class="purse-info"><div class="purse-name purse-name-link">${f.short} — ${x.name} ${x.isHost ? '👑' : ''} (${count} players)</div>
            <div class="purse-amount">Remaining: ${fmt(room.purses[x.franchise])} · Spent: ${fmt(spent)}</div></div></div>`;
  }).join('')}</div>
    <div style="text-align:center"><button class="btn btn-blue btn-lg" onclick="goHome()">🏠 Back to Home</button></div>`;
}

function renderModal() {
  return `<div class="modal-overlay" onclick="hideModal()"><div class="modal-box" onclick="event.stopPropagation()">
    <div class="modal-icon">${ui.modal.icon}</div><div class="modal-title">${ui.modal.title}</div>
    <div class="modal-msg">${ui.modal.msg}</div><div class="modal-actions"><button class="btn btn-ghost" onclick="hideModal()">Cancel</button>
      ${ui.modal.onConfirm ? '<button class="btn btn-blue" onclick="confirmModal()">Confirm</button>' : ''}</div></div></div>`;
}

function renderSoldOverlay() {
  if (ui.soldOverlay.unsold) return `<div class="sold-overlay"><div class="sold-overlay-inner">
    <div class="sold-overlay-gavel">😔</div><div class="sold-overlay-label unsold-overlay-label">UNSOLD</div>
    <div class="sold-overlay-player">${ui.soldOverlay.player}</div></div></div>`;
  const f = getF(ui.soldOverlay.franchise);
  return `<div class="sold-overlay"><div class="sold-overlay-inner">
    <div class="sold-overlay-gavel">🔨</div><div class="sold-overlay-label">SOLD!</div>
    <div class="sold-overlay-player">${ui.soldOverlay.player}</div>
    <div class="sold-overlay-detail">to <span class="badge" style="background:${f.color};color:${f.text};font-size:14px;padding:4px 12px">${f.short}</span>
      for <span class="sold-overlay-price">${fmt(ui.soldOverlay.price)}</span></div></div></div>`;
}

function renderSquadSheet() {
  const room = getRoom(myRoomCode()); if (!room) return '';
  const franchise = ui.squadSheet, f = getF(franchise);
  const owner = room.players.find(p => p.franchise === franchise);
  const squad = room.soldPlayers.filter(sp => sp.winnerFranchise === franchise);
  const purse = room.purses[franchise] || 0, spent = INITIAL_PURSE - purse;
  const catHtml = (title, emoji, items) => items.length === 0 ? '' : `<div class="squad-category"><div class="squad-cat-title">${emoji} ${title}</div>
    ${items.map(sp => {
    const info = getPlayerInfo(sp.playerName);
    return `<div class="squad-player"><span>${sp.playerName}</span><span class="squad-player-right">${info.isForeign ? '<span class="foreign-icon">✈️</span>' : ''}
        <span class="squad-player-price">${fmt(sp.soldPrice)}</span></span></div>`;
  }).join('')}</div>`;
  const bats = squad.filter(sp => getPlayerInfo(sp.playerName).role === 'BAT');
  const bowls = squad.filter(sp => getPlayerInfo(sp.playerName).role === 'BOWL');
  const ars = squad.filter(sp => getPlayerInfo(sp.playerName).role === 'AR');
  const wks = squad.filter(sp => getPlayerInfo(sp.playerName).role === 'WK');
  return `<div class="modal-overlay" onclick="hideSquadSheet()"><div class="squad-sheet" onclick="event.stopPropagation()">
    <div class="squad-header"><span class="badge" style="background:${f.color};color:${f.text};font-size:16px;padding:6px 16px">${f.short}</span>
      <div><div class="squad-team-name">${franchise}</div><div class="squad-owner">Owner: ${owner?.name || 'Unknown'} ${owner?.isHost ? '👑' : ''}</div></div>
      <button class="remove-btn" onclick="hideSquadSheet()" style="margin-left:auto;font-size:24px">✕</button></div>
    <div class="squad-stats"><div class="squad-stat"><div class="squad-stat-val">${squad.length}</div><div class="squad-stat-label">Players</div></div>
      <div class="squad-stat"><div class="squad-stat-val">${fmt(spent)}</div><div class="squad-stat-label">Spent</div></div>
      <div class="squad-stat"><div class="squad-stat-val">${fmt(purse)}</div><div class="squad-stat-label">Remaining</div></div></div>
    ${squad.length === 0 ? '<div class="empty" style="padding:30px">No players acquired yet</div>' : catHtml('Batsmen', '🏏', bats) + catHtml('Bowlers', '🎯', bowls) + catHtml('All-Rounders', '⚡', ars) + catHtml('Wicketkeepers', '🧤', wks)}
    <div style="text-align:center;margin-top:16px"><button class="btn btn-ghost" onclick="hideSquadSheet()">Close</button></div></div></div>`;
}

function getSetName(player) {
  if (!player) return '';
  const setKey = getSetKey(player);
  return SET_LABELS[setKey] || '';
}

function getSetKey(player) {
  if (!player || !player.set) return '';
  if (player.set === 'marquee') return 'marquee';
  const roleSuffix = (player.role === 'BAT' || player.role === 'WK') ? 'Bat' : player.role === 'BOWL' ? 'Bowl' : 'AR';
  return player.set + roleSuffix;
}

function renderRemainingPanel() {
  const room = getRoom(myRoomCode());
  const soldNames = room ? room.soldPlayers.map(sp => sp.playerName) : [];
  const unsoldNames = room ? (room.unsoldPlayers || []) : [];
  const done = [...soldNames, ...unsoldNames];
  const remaining = (set) => set.filter(p => !done.includes(p.name));
  const setHtml = (label, arr) => {
    const rem = remaining(arr);
    if (rem.length === 0) return `<div class="rem-set"><div class="rem-set-title">${label} <span class="rem-count">(0)</span></div><div class="empty" style="padding:8px;font-size:11px">All done</div></div>`;
    return `<div class="rem-set"><div class="rem-set-title">${label} <span class="rem-count">(${rem.length})</span></div>
      ${rem.map(p => `<div class="rem-player"><span>${p.name}</span><span class="rem-meta">${ROLE_LABELS[p.role]} ${p.isForeign ? '✈️' : ''} · ${fmt(p.basePrice)}</span></div>`).join('')}</div>`;
  };
  return `<div class="modal-overlay" onclick="hideRemaining()"><div class="remaining-sheet" onclick="event.stopPropagation()">
    <div class="rem-header"><span class="rem-title">📋 Remaining Players</span><button class="remove-btn" onclick="hideRemaining()" style="font-size:20px">✕</button></div>
    ${setHtml(SET_LABELS.marquee, auctionSets.marquee)}
    ${setHtml(SET_LABELS.cappedIndianBat, auctionSets.cappedIndianBat)}
    ${setHtml(SET_LABELS.cappedIndianBowl, auctionSets.cappedIndianBowl)}
    ${setHtml(SET_LABELS.cappedIndianAR, auctionSets.cappedIndianAR)}
    ${setHtml(SET_LABELS.cappedOverseasBat, auctionSets.cappedOverseasBat)}
    ${setHtml(SET_LABELS.cappedOverseasBowl, auctionSets.cappedOverseasBowl)}
    ${setHtml(SET_LABELS.cappedOverseasAR, auctionSets.cappedOverseasAR)}
    ${setHtml(SET_LABELS.uncappedIndianBat, auctionSets.uncappedIndianBat)}
    ${setHtml(SET_LABELS.uncappedIndianBowl, auctionSets.uncappedIndianBowl)}
    ${setHtml(SET_LABELS.uncappedIndianAR, auctionSets.uncappedIndianAR)}
    ${setHtml(SET_LABELS.uncappedOverseasBat, auctionSets.uncappedOverseasBat)}
    ${setHtml(SET_LABELS.uncappedOverseasBowl, auctionSets.uncappedOverseasBowl)}
    ${setHtml(SET_LABELS.uncappedOverseasAR, auctionSets.uncappedOverseasAR)}
    <div style="text-align:center;margin-top:12px"><button class="btn btn-ghost" onclick="hideRemaining()">Close</button></div>
  </div></div>`;
}

function getFranchiseOpts(code) {
  let available = FRANCHISES;
  if (code && code.length === 6) { const room = getRoom(code); if (room) { const taken = room.players.map(p => p.franchise); available = FRANCHISES.filter(f => !taken.includes(f.name)); } }
  return `<select class="form-select" id="j-franchise"><option value="">Select franchise...</option>${available.map(f => `<option value="${f.name}">${f.name} (${f.short})</option>`).join('')}</select>`;
}

document.addEventListener('DOMContentLoaded', () => {
  const inv = new URLSearchParams(location.search).get('room');
  if (inv) { ui.page = 'join'; ui.inviteCode = inv; }
  if (myRoomCode() && myId()) { const room = getRoom(myRoomCode()); if (!room || !room.players.find(p => p.id === myId())) clearIdentity(); }
  render();
});
