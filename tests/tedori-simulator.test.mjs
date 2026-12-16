// 手取り内訳シミュレーター（src/pages/tools/tedori-simulator/index.astro の
// inline script）の境界テスト。
// DOMスタブでスクリプトをそのまま実行し、出力テキストを検証する。
// 特に「残り月数が契約期間を超える入力で、還付額が納付額（保険料）を
// 超えて表示される」誤表示（Dot監査の公開停止項目）の再発防止が目的。
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const src = readFileSync(
  new URL('../src/pages/tools/tedori-simulator/index.astro', import.meta.url),
  'utf8',
);
const m = src.match(/<script is:inline>([\s\S]*?)<\/script>/);
assert.ok(m, 'inline script が見つからない');
const code = m[1];

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

function makeWorld() {
  const state = {
    disposal: 'scrap', kei: 'futsuu', firstreg: 'post', recycle: 'yes',
    displacement: '2', weightband: '3', weightrate: '4100', scrapmonth: '10',
    shakenperiod: '24', shakenrest: '8', jibaicontract: '24', jibairest: '8',
  };
  const outputs = {};
  for (const id of ['out-tax', 'out-tax-note', 'out-weight', 'out-weight-note',
    'out-fixed-total', 'out-jibai', 'out-jibai-note', 'out-recycle-note']) {
    outputs[id] = { textContent: '' };
  }
  function selectStub(name, values) {
    return {
      get value() { return state[name]; },
      set value(v) { state[name] = String(v); },
      options: values.map((v) => ({ value: String(v), disabled: false })),
    };
  }
  const selects = {
    displacement: selectStub('displacement', range(0, 9)),
    weightband: selectStub('weightband', range(1, 7)),
    weightrate: selectStub('weightrate', [4100, 2500, 5700, 6300]),
    scrapmonth: selectStub('scrapmonth', [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]),
    shakenperiod: selectStub('shakenperiod', [24, 36]),
    shakenrest: selectStub('shakenrest', range(0, 36)),
    jibaicontract: selectStub('jibaicontract', [24, 25, 36, 37]),
    jibairest: selectStub('jibairest', range(0, 36)),
  };
  let clickHandler = null;
  let changeHandler = null;
  const form = {
    querySelector(sel) {
      const name = /\[name="(\w+)"\]/.exec(sel)[1];
      if (selects[name]) return selects[name];
      return { get value() { return state[name]; } };
    },
    addEventListener(type, fn) { if (type === 'change') changeHandler = fn; },
  };
  const byId = {
    'sim-form': form,
    'sim-calc': { addEventListener(type, fn) { if (type === 'click') clickHandler = fn; } },
    'sim-result': { scrollIntoView() {} },
    'futsuu-inputs': { style: {} },
    ...selects,
    ...outputs,
  };
  const documentStub = { getElementById: (id) => byId[id] ?? null };
  new Function('document', 'window', code)(documentStub, {});
  return {
    state, outputs, selects,
    click: () => clickHandler(),
    change: () => changeHandler(),
  };
}

const yenVal = (t) => {
  const mm = /^([\d,]+)円/.exec(t);
  return mm ? Number(mm[1].replace(/,/g, '')) : null;
};

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('ok -', name);
}

// 既定入力（普通車・解体・車検24か月残り8か月・自賠責24か月残り8か月）
// 重量税：納付額 4,100×3単位×2年=24,600円、還付 24,600×8/24=8,200円
// 自動車税：年税額36,000円、課税21,000円、還付15,000円（build_report_2 の検証値と一致）
test('既定入力の計算が従来の検証値と一致する', () => {
  const w = makeWorld();
  w.click();
  assert.equal(w.outputs['out-weight'].textContent, '8,200円');
  assert.equal(w.outputs['out-tax'].textContent, '15,000円');
  assert.equal(w.outputs['out-fixed-total'].textContent, '23,200円');
  assert.equal(w.outputs['out-jibai'].textContent, '5,883円');
});

test('残り0か月では還付・返戻は0円', () => {
  const w = makeWorld();
  w.state.shakenrest = '0';
  w.state.jibairest = '0';
  w.click();
  assert.equal(w.outputs['out-weight'].textContent, '0円');
  assert.equal(w.outputs['out-jibai'].textContent, '0円');
});

test('残り1か月では納付額を超えない', () => {
  const w = makeWorld();
  w.state.shakenrest = '1';
  w.state.jibairest = '1';
  w.click();
  assert.equal(w.outputs['out-weight'].textContent, '1,025円');
  assert.ok(yenVal(w.outputs['out-jibai'].textContent) <= 17650);
});

test('満期（残り＝期間）では還付は納付額と同額まで（超過しない）', () => {
  const w = makeWorld();
  w.state.shakenrest = '24';
  w.state.jibairest = '24';
  w.click();
  assert.equal(w.outputs['out-weight'].textContent, '24,600円');
  assert.equal(w.outputs['out-jibai'].textContent, '17,650円');
});

test('満期超過（車検24か月で残り36か月）は金額を出さない', () => {
  const w = makeWorld();
  w.state.shakenrest = '36'; // change を経由しない不正値（ガードの検証）
  w.click();
  assert.equal(w.outputs['out-weight'].textContent, '−');
  assert.equal(w.outputs['out-fixed-total'].textContent, '−');
  assert.match(w.outputs['out-weight-note'].textContent, /超えているため、金額を計算できません/);
  // 自動車税は独立に計算できるので表示される
  assert.equal(w.outputs['out-tax'].textContent, '15,000円');
});

test('満期超過（自賠責24か月契約で残り36か月）は金額を出さない', () => {
  const w = makeWorld();
  w.state.jibairest = '36';
  w.click();
  assert.equal(w.outputs['out-jibai'].textContent, '−');
  assert.match(w.outputs['out-jibai-note'].textContent, /超えているため、金額を計算できません/);
});

test('期間を変えると残り月数の選択肢が期間以下に制限され、値はクランプされる', () => {
  const w = makeWorld();
  w.state.shakenperiod = '36';
  w.state.shakenrest = '36';
  w.change();
  assert.equal(w.outputs['out-weight'].textContent, '36,900円'); // 納付額 4,100×3×3年 と同額
  w.state.shakenperiod = '24';
  w.change(); // 期間を短くすると残り36は24へ戻り、25以上の選択肢が無効化される
  assert.equal(w.state.shakenrest, '24');
  assert.ok(w.selects.shakenrest.options.every((o) => (Number(o.value) > 24) === o.disabled));
  assert.equal(w.outputs['out-weight'].textContent, '24,600円');
});

test('自賠責の契約期間を変えると残り月数がクランプされる', () => {
  const w = makeWorld();
  w.state.jibaicontract = '37';
  w.state.jibairest = '36';
  w.change();
  assert.equal(w.outputs['out-jibai'].textContent, '23,536円'); // floor(24,190×36/37)
  w.state.jibaicontract = '24';
  w.change();
  assert.equal(w.state.jibairest, '24');
  assert.equal(w.outputs['out-jibai'].textContent, '17,650円');
});

test('軽自動車の満期でも納付額・保険料を超えない', () => {
  const w = makeWorld();
  w.state.kei = 'kei';
  w.state.shakenperiod = '36';
  w.state.shakenrest = '36';
  w.state.jibaicontract = '37';
  w.state.jibairest = '37';
  w.click();
  assert.equal(w.outputs['out-weight'].textContent, '9,900円'); // 3,300円×3年
  assert.equal(w.outputs['out-jibai'].textContent, '24,010円');
  assert.equal(w.outputs['out-tax'].textContent, '0円');
});

test('業者に任せる：解体と輸出・再販（名義変更のみ）で表示が分かれ、名義変更側に税還付の金額が出ない', () => {
  const w = makeWorld();
  w.state.disposal = 'agent';
  w.click();
  assert.equal(w.outputs['out-tax'].textContent,
    '解体の場合：15,000円／輸出・再販（名義変更のみ）の場合：還付は発生しません');
  assert.equal(w.outputs['out-weight'].textContent,
    '解体の場合：8,200円／輸出・再販（名義変更のみ）の場合：還付は発生しません');
  assert.equal(w.outputs['out-fixed-total'].textContent,
    '解体の場合：23,200円／輸出・再販（名義変更のみ）の場合：還付は発生しません');
  assert.equal(w.outputs['out-jibai'].textContent,
    '解体の場合：5,883円／輸出・再販（名義変更のみ）の場合：返戻金は発生しません');
  for (const id of ['out-tax', 'out-weight', 'out-fixed-total', 'out-jibai']) {
    const resale = w.outputs[id].textContent.split('輸出・再販（名義変更のみ）の場合：')[1];
    assert.ok(resale && !/[\d,]+円/.test(resale), `${id} の名義変更側に金額が出ている`);
  }
});

test('業者に任せる＋満期超過でも金額を出さない', () => {
  const w = makeWorld();
  w.state.disposal = 'agent';
  w.state.shakenrest = '36';
  w.click();
  assert.equal(w.outputs['out-weight'].textContent, '−');
  assert.equal(w.outputs['out-fixed-total'].textContent, '−');
});

test('売却（名義変更）では全て0円', () => {
  const w = makeWorld();
  w.state.disposal = 'sell';
  w.click();
  assert.equal(w.outputs['out-tax'].textContent, '0円');
  assert.equal(w.outputs['out-weight'].textContent, '0円');
  assert.equal(w.outputs['out-jibai'].textContent, '0円');
});

test('一時抹消では重量税の還付は0円で理由が表示される', () => {
  const w = makeWorld();
  w.state.disposal = 'temp';
  w.click();
  assert.equal(w.outputs['out-weight'].textContent, '0円');
  assert.match(w.outputs['out-weight-note'].textContent, /一時抹消では重量税の還付は受けられません/);
});

test('全有効範囲のスイープ：還付は納付額以下、返戻は保険料以下', () => {
  const paidByPeriod = { 24: 24600, 36: 36900 };
  const premiumByContract = { 24: 17650, 25: 18160, 36: 23690, 37: 24190 };
  for (const period of [24, 36]) {
    for (let rest = 0; rest <= period; rest++) {
      const w = makeWorld();
      w.state.shakenperiod = String(period);
      w.state.shakenrest = String(rest);
      w.click();
      const v = yenVal(w.outputs['out-weight'].textContent);
      assert.ok(v !== null && v <= paidByPeriod[period], `period=${period} rest=${rest} weight=${v}`);
    }
  }
  for (const contract of [24, 25, 36, 37]) {
    for (let rest = 0; rest <= contract; rest++) {
      const w = makeWorld();
      w.state.jibaicontract = String(contract);
      w.state.jibairest = String(rest);
      w.click();
      const v = yenVal(w.outputs['out-jibai'].textContent);
      assert.ok(v !== null && v <= premiumByContract[contract], `contract=${contract} rest=${rest} jibai=${v}`);
    }
  }
});

console.log(`\n${passed} tests passed`);
