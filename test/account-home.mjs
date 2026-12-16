// 서로 다른 저장소를 가진 두 브라우저 주소에서 가짜 계정 저장 서버를 공유한다.
import { ONLINE_TIMEOUT_MS } from '../src/online.js';
import assert from 'node:assert/strict';
import { menuClick } from './helpers/menu.mjs';

export default async function accountHomeTour(first, { logs }) {
  let active = null, archives = [];
  let denyBackup = false;
  let beforeBackup;
  function pauseBackup(page) {
    let release;
    const entered = page.waitForRequest(request =>
      request.url().endsWith('/account-test-server') && JSON.parse(request.postData()).method === 'keep',
    {timeout:12000});
    const wait = new Promise(resolve => { release = resolve; });
    beforeBackup = async () => { beforeBackup = null; await wait; };
    return { entered, release };
  }
  const accountMock = `
    // 브라우저와 시험 서버 사이의 왕복도 실제 계정 집과 같은 제한을 적용한다.
    export const ONLINE_TIMEOUT_MS = ${ONLINE_TIMEOUT_MS};
    export const isOnlineConfigured = () => true;
    export const getOnlineService = async () => ({uid:'player1234'});
    const user = {uid:'player1234',providerData:[{providerId:'google.com'}]};
    const auth = {currentUser:localStorage.getItem('test:account') ? user : null};
    const authSdk = {
      GoogleAuthProvider:class { setCustomParameters(){} },
      async signInWithPopup(){ auth.currentUser=user; localStorage.setItem('test:account','1'); }
    };
    const request = async (method, data) => {
      const response = await fetch('/account-test-server', {method:'POST',body:JSON.stringify({method,...data})});
      const result = await response.json();
      if (result.error) throw Object.assign(new Error(result.error),{code:result.code});
      return result;
    };
    const home = {
      async read(){
        const t = performance.now();
        try { return (await request('read')).active; }
        finally { console.log('[계정 집] 읽기 응답(ms)', Math.round(performance.now()-t)); }
      },
      async save(snapshot, revision){await request('save',{snapshot,revision});},
      async keepDeviceHouse(snapshot){await request('keep',{snapshot});},
      async list(){return {copies:(await request('list')).archives,next:null};}
    };
    export async function getOnlineConnection(){return {auth,authSdk,db:home,api:{}};}
  `;
  const context = first.context();
  await context.route('**/src/online.js', route => route.fulfill({body:accountMock,contentType:'text/javascript'}));
  await context.route('**/src/account-home.js', async route => {
    const {readFile} = await import('node:fs/promises');
    const url = new URL('../src/account-home.js', import.meta.url);
    const source = await readFile(url,'utf8');
    const body = source.slice(0,source.indexOf('function activeHouse')) +
      'export const createAccountHome = ({db}) => db;';
    await route.fulfill({body,contentType:'text/javascript'});
  });
  await context.route('**/account-test-server', async route => {
    const req = JSON.parse(route.request().postData());
    let result = {};
    if (req.method === 'read') result = {active};
    if (req.method === 'list') result = {archives:[...archives].reverse()};
    if (req.method === 'save') {
      if ((active?.revision ?? 0) !== req.revision) {
        result = {error:'다른 브라우저에서 계정 집이 먼저 바뀌었습니다.',code:'house-conflict'};
      } else {
        if (active) archives.push({snapshot:active.snapshot,source:'account'});
        active = {snapshot:req.snapshot,revision:req.revision+1};
      }
    }
    if (req.method === 'keep') {
      await beforeBackup?.();
      if (denyBackup) result = {error:'계정에 보관하지 못했습니다.'};
      else archives.push({snapshot:req.snapshot,source:'device'});
    }
    await route.fulfill({json:result});
  });
  const say = (message, expression) => {
    logs.push((expression?'통과  ':'실패  ')+message);
    assert.ok(expression, message);
  };
  const ready = page => page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 }); // 탭 둘이 함께 그리면 새 그림의 시작이 CI 에서 30초를 넘긴다(2026-12-16)
  const roof = page => page.evaluate(() => window.__game.store.state.house.roof);
  const edit = (page,value) => page.evaluate(roof => {
    const result = window.__game.store.dispatch({type:'setExterior',slot:'roof',value:roof});
    if (!result.ok) throw new Error(result.reason);
  },value);
  const open = async page => {
    await menuClick(page,'#account-home-action');
    const login = page.locator('#account-home-login');
    await page.locator('#account-home-login:visible, #account-home-controls:visible').first().waitFor();
    if (await login.isVisible()) await login.tap();
    // 2026-12-16 CI 에서 한 번 30초를 넘겼다(같은 코드가 앞뒤 실행에서는 통과). 다음에 또 넘기면 무엇을 기다리다 멈췄는지 남긴다
    await page.locator('#account-home-controls').waitFor({state:'visible'}).catch(async error => {
      const seen = await page.evaluate(() => { const b = document.getElementById('account-home-login'); return { 안내: document.getElementById('account-home-status')?.textContent, 로그인단추: b ? { 숨김: b.hidden, 꺼짐: b.disabled } : null, 로그인됨: localStorage.getItem('test:account') }; }).catch(() => null);
      console.log('[진단] 계정 집 창이 열리지 않음 ' + JSON.stringify(seen));
      throw error;
    });
  };
  const click = (page,id) => page.locator('#account-home-'+id).tap();
  const message = (page,part) => page.waitForFunction(text => document.getElementById('account-home-status').textContent.includes(text),part);
  const confirm = page => click(page,'confirm');
  const hideTab = page => page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });

  await first.reload(); await ready(first);
  const original = await roof(first);
  await edit(first,'slate');
  await open(first);
  say('구글 연결 후 비공개 계정 집 저장 창을 연다',await first.locator('#account-home-cloud').textContent().then(t=>t.includes('아직 저장한 집이 없습니다')));
  await click(first,'save'); await confirm(first);
  await message(first,'구글 계정에 집을 저장했습니다');
  say('현재 집을 선택해 최초 저장',JSON.parse(active.snapshot).state.house.roof==='slate');

  const second = await context.newPage();
  second.on('pageerror', error => logs.push('[pageerror] ' + error.message));
  const secondUrl = new URL(first.url());
  secondUrl.hostname = '127.0.0.1';
  await second.goto(secondUrl.href); await ready(second);
  say('두 번째 주소의 브라우저 집은 처음에는 독립적',await roof(second)===original);
  await open(second);
  const browserLabel=()=>second.locator('#account-home-local').textContent();
  const labelBefore=await browserLabel();
  await hideTab(second);
  await click(second,'refresh');
  await second.locator('#account-home-save').waitFor({state:'visible'});
  say('편집 없는 자동 저장 뒤에도 두 집을 겉모습으로 구분',
    await browserLabel()===labelBefore&&labelBefore.includes('지붕 적갈색')&&
    (await second.locator('#account-home-cloud').textContent()).includes('지붕 청회색'));
  denyBackup = true;
  await click(second,'load'); await confirm(second);
  await message(second,'계정에 보관하지 못했습니다');
  say('보관 실패 뒤 디바이스 집을 유지',await roof(second)===original);
  denyBackup = false;
  await click(second,'load');
  const paused = pauseBackup(second);
  try {
    await Promise.all([paused.entered, confirm(second)]);
    const savedAt = await second.evaluate(() => JSON.parse(localStorage.getItem('house-lab-web:save')).savedAt);
    await second.waitForFunction(time => Date.now() > Date.parse(time), savedAt);
    await hideTab(second);
    assert.notEqual(await second.evaluate(() => JSON.parse(localStorage.getItem('house-lab-web:save')).savedAt), savedAt);
  } finally { paused.release(); }
  await second.locator('#account-home-layer').waitFor({state:'hidden'});
  await ready(second);
  say('원본 보관 중 탭을 숨겨도 불러오고 기존 배치를 보관',
    await roof(second)==='slate'&&archives.some(r=>r.source==='device'&&JSON.parse(r.snapshot).state.house.roof===original));
  await open(second);
  await click(second,'archive');
  const row = second.locator('#account-home-copies button').filter({hasText:'브라우저 집'}).first();
  await row.tap(); await confirm(second);
  await second.locator('#account-home-layer').waitFor({state:'hidden'});
  await ready(second);
  say('보관함에서 선택한 집 복구',await roof(second)===original);
  await open(second);
  await click(second,'save'); await confirm(second);
  await message(second,'구글 계정에 집을 저장했습니다');
  say('대체된 계정 집도 보관함에 유지',archives.some(r=>r.source==='account'&&JSON.parse(r.snapshot).state.house.roof==='slate'));

  const base = active;
  await click(second,'close');
  await click(first,'close');
  await edit(first,original);
  await open(first);
  await edit(first,'slate');
  await click(first,'refresh');
  await first.waitForFunction(()=>!document.getElementById('account-home-save').disabled);
  await click(first,'save');
  active = {...base,revision:base.revision+1};
  await confirm(first);
  await message(first,'다른 브라우저에서 계정 집이 먼저 바뀌었습니다');
  say('오래 열린 브라우저에서 더 새 계정 판을 덮지 않는다',
    active.revision===base.revision+1&&active.snapshot===base.snapshot&&await roof(first)==='slate');

  const sibling = second;
  await sibling.goto(new URL('src/save.js', first.url()).href);
  await click(first,'load');
  const changed = pauseBackup(first);
  try {
    await Promise.all([changed.entered, confirm(first)]);
    const written = await sibling.evaluate(async () => {
      const { createSaver } = await import('./save.js');
      const { createStore } = await import('./state.js');
      const saver = createSaver(localStorage);
      const stored = saver.load();
      const house = createStore(stored.state);
      if (!house.dispatch({type:'setExterior',slot:'roof',value:'moss'}).ok) return false;
      return saver.save(house.state, {place:stored.place,pos:stored.pos});
    });
    assert.equal(written, true);
  } finally { changed.release(); }
  await message(first,'집이 바뀌어 불러오기를 멈췄습니다');
  say('보관 중 같은 브라우저의 다른 탭이 배치를 저장하면 덮지 않는다',
    await first.evaluate(() => JSON.parse(localStorage.getItem('house-lab-web:save')).state.house.roof==='moss'));
  await second.close();

  await first.reload(); await ready(first);
  const previousAccount = active;
  const localSnapshot = await first.evaluate(() => localStorage.getItem('house-lab-web:save'));
  active = {snapshot:localSnapshot,revision:previousAccount.revision+1};
  await open(first);
  await click(first,'save'); await confirm(first);
  await message(first,'계정에 같은 집이 저장되어 있습니다');
  say('계정 판과 배치가 모두 같으면 서버에 다시 쓰지 않는다', active.revision===previousAccount.revision+1);

  await click(first,'save');
  active = {...previousAccount,revision:active.revision+1};
  const changedAccount = active;
  await confirm(first);
  await message(first,'다른 브라우저에서 계정 집이 먼저 바뀌었습니다');
  say('계정에 다른 집이 저장되면 같은 집이라고 안내하거나 덮어쓰지 않는다', active===changedAccount&&await roof(first)==='moss');

  await click(first,'load');
  const pausedLoad = pauseBackup(first);
  try {
    await Promise.all([pausedLoad.entered,confirm(first)]);
    active = {snapshot:localSnapshot,revision:changedAccount.revision+1};
  } finally { pausedLoad.release(); }
  await message(first,'계정 집이 먼저 바뀌었습니다. 불러올 집을 다시 확인해 주세요');
  say('원본 보관 중 계정 집이 바뀌면 브라우저 배치를 유지한다',
    await roof(first)==='moss'&&active.revision===changedAccount.revision+1&&
    archives.some(copy=>copy.source==='device'&&JSON.parse(copy.snapshot).state.house.roof==='moss'));
}
