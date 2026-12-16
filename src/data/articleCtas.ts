// Per-article end-of-article CTA blocks (funnel design:
// ~/workspace/site_design_standard_20261215/first_box_kuruma/funnel_design.md).
// Rendered by ArticleLayout at the very end of every article so no article
// finishes without a next action. Button colours follow the site rule:
// green = internal navigation, blue = external (official site) action.
// Direct external affiliate buttons are only placed for services whose
// conditions are confirmed (currently carnext), per the listing rules.
export type ArticleCtaButton =
  | { kind: 'internal'; href: string; label: string; style: 'green' | 'green-outline' }
  | { kind: 'carnext-haisha'; label: string };

export interface ArticleCta {
  heading: string;
  lead: string;
  buttons: ArticleCtaButton[];
  subLink?: { href: string; label: string };
}

const HIKAKU = '/tebanashi-saki-hikaku/';

export const articleCtas: Record<string, ArticleCta> = {
  'carnext-satei-flow': {
    heading: '申込む前に、他の手放し方と比べる',
    lead: 'カーネクスト以外の会社も含めて、連絡が来る相手の数・キャンセル費用・入金の起算日を横に比べられます。',
    buttons: [
      { kind: 'internal', href: HIKAKU, label: '手放し方の比較を見る', style: 'green-outline' },
    ],
  },
  'haisha-tetsuzuki-flow': {
    heading: '手続きを業者に任せるなら、条件で選ぶ',
    lead: '引取から解体、抹消登録の代行までをまとめて任せられる会社があります。手続き代行の範囲や費用の扱いは会社ごとに異なるため、依頼前に条件を確認してください。',
    buttons: [
      { kind: 'carnext-haisha', label: 'カーネクストの公式サイトを見る' },
      { kind: 'internal', href: HIKAKU, label: '他の手放し方を比べる', style: 'green-outline' },
    ],
  },
  'ikkatsu-satei-shikumi': {
    heading: '申込む前に、連絡の数とキャンセル費用で比べる',
    lead: '一括査定と直接申込型では、連絡が来る相手の数も、契約後の減額やキャンセルの条件も違います。申込む前に、各社の条件を横に比べてください。',
    buttons: [
      { kind: 'internal', href: HIKAKU, label: '手放し方の比較を見る', style: 'green' },
    ],
    subLink: { href: '/services/', label: '各社の申込経路と条件は買取サービス台帳で確認する' },
  },
  'jidosha-zei-kanpu': {
    heading: '自分の車ではいくら戻るか、計算する',
    lead: '排気量や車検の残り月数を自分の車の数字に入れ替えると、還付・返戻の内訳がその場で計算できます。',
    buttons: [
      { kind: 'internal', href: '/tools/tedori-simulator/', label: '手取り内訳シミュレーターで還付額を計算する', style: 'green' },
    ],
    subLink: { href: HIKAKU, label: '還付金を誰が受け取るかは会社で違う。手放し方の比較で確認する' },
  },
  'meigi-henko-oya-kara-ko': {
    heading: '名義変更ではなく手放す場合は、条件で比べる',
    lead: '乗り続けるより手放したいと決めたら、車の引取から解体、抹消登録の代行までを任せられる会社を、条件で比べて選んでください。',
    buttons: [
      { kind: 'internal', href: HIKAKU, label: '手放し方の比較を見る', style: 'green' },
    ],
    subLink: { href: '/tedori-meyasu/', label: '手放した場合に戻る税金の計算例を見る' },
  },
  'menkyo-henno-shien': {
    heading: '返納とあわせて、車の手放し方を決める',
    lead: '返納後の手続きが滞らないよう、車そのものをどう手放すかも家族で決めておきましょう。任せ先の条件と、戻る税金の目安を確認できます。',
    buttons: [
      { kind: 'internal', href: HIKAKU, label: '車の手放し方の比較を見る', style: 'green' },
    ],
    subLink: { href: '/tedori-meyasu/', label: '手放したときに戻る税金の目安を見る' },
  },
  'satei-mae-shorui': {
    heading: '書類が揃ったら、申込先の条件を比べて選ぶ',
    lead: '査定額は申し込んでみないと分かりませんが、連絡が来る相手の数やキャンセル費用の条件は、申し込む前に各社の公式情報で比べられます。',
    buttons: [
      { kind: 'internal', href: HIKAKU, label: '手放し方の比較を見る', style: 'green' },
    ],
    subLink: { href: '/services/', label: '各社の申込経路と条件は買取サービス台帳で確認する' },
  },
  'sozoku-shita-kuruma': {
    heading: '名義変更が済んだら、手放し方を選ぶ',
    lead: '相続した車でも申込を進められるかどうかは、会社ごとに扱いが違います。各社の条件と、相続・故人名義の扱いを確認してから選んでください。',
    buttons: [
      { kind: 'internal', href: HIKAKU, label: '相続した車の手放し方を比べる', style: 'green' },
    ],
    subLink: { href: '/services/', label: '各社のページで、相続・故人名義の扱いと必要書類を確認する' },
  },
  'tebanasu-vs-kaikae-souhiyou': {
    heading: '手放すと決めたら、任せ先の条件を比べる',
    lead: '総費用の比較で「手放すだけ」が固まったら、次は連絡が来る相手の数・キャンセル費用・還付金の受取人で、任せ先を比べます。',
    buttons: [
      { kind: 'internal', href: HIKAKU, label: '手放し方の比較を見る', style: 'green' },
    ],
    subLink: { href: '/tedori-meyasu/', label: '状態別の手取りの計算例を見る' },
  },
  'ugokanai-shaken-gire': {
    heading: '動かない車は、引取と手続きをまとめて任せられる',
    lead: '動かない車や車検切れの車でも、レッカーでの移動を含めて引取と廃車手続きを相談できる会社があります。どこまでが無料になるかは条件で異なるため、見積の段階で内訳を確認してください。',
    buttons: [
      { kind: 'carnext-haisha', label: 'カーネクストの公式サイトを見る' },
      { kind: 'internal', href: HIKAKU, label: '他の引取先と条件を比べる', style: 'green-outline' },
    ],
  },
  'yunyu-sha-uri-kata': {
    heading: '輸入車の査定先は、条件を並べて比べる',
    lead: '専門買取と一般買取では、申込経路やキャンセル費用などの条件が違います。査定額だけで決めず、条件を並べて確認してください。',
    buttons: [
      { kind: 'internal', href: '/services/yunyusha-center/', label: '輸入車買取センターの条件を見る', style: 'green' },
    ],
    subLink: { href: HIKAKU, label: '一般買取・一括査定とも横に比べる：手放し方の比較' },
  },
};
