# 車の手放し方ナビ (kuruma-tebanashi-navi)

中古車買取・廃車の「手続き台帳」型サイト。手続き先・必要書類・税金還付・自治体の免許返納支援など、一次情報を確認日つきで台帳化する。

- Production: https://kuruma-tebanashi-navi.pages.dev (Cloudflare Pages, project kuruma-tebanashi-navi)
- Stack: Astro static site, GitHub push -> Cloudflare deploy
- Articles: src/content/articles/ (初期10本, checkedDate 2026-12-04)
- Ledger: src/data/procedures.json + src/pages/procedures/
- Briefs: docs/briefs/ (CAR-01..10, キーワードプランナーは未取得と明記)
- Affiliate links: 提携承認後に後付けする。制作段階では入れない。10本到達後に felmat/afb/A8 の対象案件へ申請する。
- 90日判定: 30日=表示発生, 60日=クリック10件, 90日=成果1件以上。未達（成果0かつクリック10件未満）なら凍結。
