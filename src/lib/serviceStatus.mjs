// サービス台帳の「条件の確認状況」を判定する共通ロジック。
// 比較ページ（src/pages/tebanashi-saki-hikaku/index.astro）、各社ページ
// （src/pages/services/[slug].astro の noindex）、サイトマップ
// （astro.config.mjs の除外判定）は、すべてこのモジュールの判定を使う。
// 片方だけ変えると表・台帳・サイトマップで判定が食い違うため、
// 掲載規則を変えるときはここだけを変えること。
//
// 項目の状態は4区分（services.json の itemStatus に項目単位で保持し、
// 根拠URLと確認日も項目ごとに持つ）：
// - confirmed      一次資料（公式LP・利用規約・公式案内）で条件を確認した
// - no-description 調べたが、公式に記載がなかった
// - unresearched   未調査・資料未取得（台帳の値が「確認中」の項目）
// - na             対象外
// 「公式に記載なし」は確認結果の一つだが、条件を確認できたわけではない
// ため、確認済みの数には数えない（旧方式の「記載なし＝確認済み」を廃止）。
//
// メイン表（比較表の本体）・個別ページのインデックス・サイトマップ収録の
// 条件は共通で：条件6項目のうち5項目以上が confirmed で、かつ
// キャンセル条件（期間と費用）が confirmed であること。
// キャンセル条件が未確認の会社は、項目数が足りても本体には載せない。

export const ITEM_KEYS = [
  'contacts',
  'route',
  'reduction',
  'cancel',
  'payment',
  'refundRecipient',
];

export const STATUS_LABELS = {
  confirmed: '一次確認済み',
  'no-description': '公式に記載なし',
  unresearched: '未調査',
  na: '対象外',
};

// 項目の状態レコード（{ status, sourceUrl, checkedDate }）を返す。
// itemStatus が無い項目は未調査として扱う（既定で確認済みにしない）。
export function itemStatusOf(service, key) {
  return service.itemStatus?.[key] ?? { status: 'unresearched' };
}

export function itemState(service, key) {
  return itemStatusOf(service, key).status;
}

// 状態ごとの項目数 { confirmed, noDescription, unresearched, na }。
export function statusCounts(service) {
  const counts = { confirmed: 0, noDescription: 0, unresearched: 0, na: 0 };
  for (const key of ITEM_KEYS) {
    const st = itemState(service, key);
    if (st === 'confirmed') counts.confirmed += 1;
    else if (st === 'no-description') counts.noDescription += 1;
    else if (st === 'na') counts.na += 1;
    else counts.unresearched += 1;
  }
  return counts;
}

// 一次確認できた項目数（「公式に記載なし」は含めない）。
export function confirmedCount(service) {
  return statusCounts(service).confirmed;
}

// 比較表の「還付金（重量税・自賠責）の受取人」列の表示文。
// 台帳（services.json）の refundRecipient を正本とする。
export function refundRecipientFor(service) {
  return service.refundRecipient ?? '記載なし';
}

// 本体掲載・インデックス・サイトマップ収録の共通条件。
export function isConfirmedService(service) {
  return (
    confirmedCount(service) >= 5 && itemState(service, 'cancel') === 'confirmed'
  );
}
