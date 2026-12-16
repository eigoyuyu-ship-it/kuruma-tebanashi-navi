// サービス台帳の「条件の確認状況」を判定する共通ロジック。
// 比較ページ（src/pages/tebanashi-saki-hikaku/index.astro）の掲載規則と
// 同じ基準を使うこと（片方だけ変えると表と各社ページで判定が食い違う）。
//
// 規則：条件6項目（連絡の数／申込経路／減額条件／キャンセル／入金の起算日／
// 還付金の受取人）のうち5項目以上を確認できた会社だけを「確認済み」とする。
// 「還付金の受取人」は、重量税・自賠責の還付の受取人を公式に確認する列で、
// 原則は「記載なし」になる（「記載なし」自体が確認結果なので、未確認を
// 表す「確認中」とは区別する）。例外としてカーネクストは、重量税・自賠責の
// 車検残り分を買取金額に含める扱いが公式に確認できたため、その内容を書く。

const refundRecipientBySlug = {
  carnext: '買取金額に含まれる（重量税・自賠責の車検残り分は、別途の返金ではなく買取金額に含めて支払われる。自動車税は抹消登録なら税事務所から本人へ直接還付、名義変更なら同社が相当額を支払う）',
  haishall: '記載なし（還付金の金額はLPで訴求しているが、受取人の明記はなし）',
};

export function refundRecipientFor(service) {
  return refundRecipientBySlug[service.slug] ?? '記載なし';
}

const isFilled = (v) => !String(v).startsWith('確認中');

// 条件6項目のうち確認できた項目数。
export function confirmedCount(service) {
  return [
    service.contacts,
    service.route,
    service.reduction,
    service.cancel,
    service.payment,
    refundRecipientFor(service),
  ].filter(isFilled).length;
}

// メイン表の条件（6項目中5項目以上）を満たすか。
export function isConfirmedService(service) {
  return confirmedCount(service) >= 5;
}
