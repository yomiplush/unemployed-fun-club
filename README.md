# 無職応援団 / Unemployed Fun Club

> みんにゃが無職ににゃりますように

「無職応援団」は、働く人も、休む人も、これから何か始めたい人も歓迎するジョークサイトです。1998年ごろの個人ホームページの遊び心を、スマホ・多言語・キーボード操作でも遊べる形で作っています。

- 公開 URL: <https://unemployed-fun-club.yomiplush.dev/>（Cloudflare Pages の静的サイト）
- 設計書: [設計書.md](./設計書.md)
- Cloudflare Pages では Fastify + SQLite の API は動かせません。公開版の訪問カウンターは「お昼寝中」、応援箱は定型文のコピー版になります。API を含めて公開する場合の手順は、下の「API を有効にする場合」にあります。

## できていること

- **6言語の公開ページ**（`ja`, `en`, `ko`, `zh-Hans`, `es`, `pt-BR`）。`ja` と `en` は校閲済み、ほか4言語は自動翻訳として明示し、各ページ上部に「自動翻訳／原文を見る」を常設しています。
- **表玄関から電脳本部まで**の導線。巨大な ENTER → 猫の職業安定所 → ヒント → © → 本部、巨大な EXIT → 寝顔。天使の輪・湯のみ・訪問番号・工事中の看板の隠し部屋も、タッチ・Tab・直接 URL から利用できます。
- **堕天使カウンター**。タブごとに1回だけ加算し、同じタブの再読込と言語切替では同じ番号。776 → 777 のキリ番では番号入り記念 PNG を生成し、キリ番記念館から再発行できます。API 停止時は「お昼寝中」と表示し、番号を作りません。
- **団員証**。4つの係、1200×630px の PNG、端末内保存、係・発行日の維持、削除、画像保存、共有シート確認、共有非対応時のコピー、保存拒否時の案内まで実装しています。24通り（6言語×4係）のカード画像は [docs/screenshots/cards](./docs/screenshots/cards) にあります。
- **世界の応援箱**。3つの定型文だけを送信。UUID v4 の送信 ID で冪等化し、同じ ID の二重送信は数えず、別の定型文で同じ ID が来たら 409 にします。集計は3種類の延べ回数だけ。429・500・不正 JSON・API 無効でも団員証機能は止まりません。ビルド時に `PUBLIC_CHEERS_ENABLED=false` にした場合は、件数を出さず「応援のことばを持ち帰る」コピー版になります。
- **バナー置き場**。200×40px と 88×31px を公開6言語で生成し、`und` の文字なし共通バナーも用意。拡大見本、原寸保存、貼付 HTML のコピーに対応しています。リンク先は各言語の表玄関、画像は `./{width}x{height}.png` の相対指定です。
- **無職同盟の輪（WebRing）**。`src/data/ring.json` は現在空のため、名簿は「第一号サイト募集中」。0件でもバナーは持ち帰れます。名簿・中継ページ・貼付コード生成の実装と単体テストがあり、実データを入れて再ビルドすれば、前後移動・折り返し・気まぐれ・active のみの巡回が有効になります。
- **世界のことば**。7088件の言語索引（ISO 639-3 の現存個別言語・大言語、CLDR の主要変種）を持ち、現地名・日本語名・英語名・別名・コードで検索できます。初回にプルダウンを開くまで索引 JSON を取得せず、50件ずつ表示。未翻訳言語は「近い言語・English・日本語・このページに留まる」から選択します。JS 無効時は `/languages/` の静的索引を利用できます。
- **2027年 おみくじ**。2027年1月1日 00:00 JSTから2月1日 00:00 JSTまで、おみくじページ以外の各ページ上部に季節バナーを出し、`/{locale}/omikuji/` に専用ページを用意します。大大吉〜凶の7種類を重み付き抽選し、紙札風の結果を何度でも引き直せます。期間外は季節バナーを隠し、おみくじページには終了表示を出します。
- **クッキーの確認**。同意・拒否を同じ金色のボタンで並べ、選んだ結果を `localStorage` の `mushoku.cookieConsent.v1` に保存します。フッターの「クッキー設定」からいつでも変更でき、拒否しても基本機能はそのまま使えます。現時点で任意のクッキーは使っておらず、将来の任意クッキーに備えたテンプレートです。
- **2100年代のアカウントや広告はありません**。解析、広告、ログイン、自由投稿、外部フォントの配信はありません。外部へのリンクは既存のネスト（`nest.yomiplush.dev`）の2リンクだけです。
- **小さな Fastify + SQLite サーバー**（ローカル・API ホスト用）。静的ファイルと API を同一オリジンで配信します。/api は同一オリジン＋JSON Content-Type＋`Sec-Fetch-Site` を確認し、IP ごとにレート制限します。IP はアプリの永続ログに書きません。
- **テスト**。単体テスト 130件、ブラウザ E2E 52件、静的版 E2E 1件が通っています。詳細は「検証結果」を参照してください。

![公開6言語の電脳本部トップ（スマホ表示）](./docs/screenshots/overview-home.png)

上段左から `ja`, `en`, `ko`、下段左から `zh-Hans`, `es`, `pt-BR`。

![全24通りの団員証](./docs/screenshots/overview-cards-all.png)

行が言語（`ja`, `en`, `ko`, `zh-Hans`, `es`, `pt-BR`）、列が係（昼寝 `nap`, お茶 `tea`, 応援 `cheer`, 見守り `watch`）。各カードの PNG は [docs/screenshots/cards](./docs/screenshots/cards) にあります。

## ローカルで動かす

### 必要なもの

- **Node.js 24**（確認済み: v24.23.0）。`node:sqlite` と `--import tsx` を使います。
- npm。`package-lock.json` があるので `npm ci` が使えます。
- バナーと OG 画像は、同梱の **Noto Sans CJK JP Bold サブセット**（`assets/fonts/NotoSansCJKjp-Bold-subset.otf`）をグリフパスに変換して生成します。システムの fontconfig や Noto フォントは不要です。文字を追加するときは `python3 scripts/update-banner-font.py`（要 fontTools）で再サブセットします。団員証 PNG はブラウザ内で生成します。
- E2E とスクリーンショットには Playwright の Chromium が必要です。未導入なら `npx playwright install chromium`。

### 最短手順（API・応援箱つき）

```sh
npm ci
cp .env.example .env
# .env をローカル用に編集する。例:
#   PUBLIC_SITE_URL=http://127.0.0.1:4321
#   PUBLIC_CHEERS_ENABLED=true
npm run build
npm start
```

- <http://127.0.0.1:4321/> が表玄関です。
- `npm run build` は `PUBLIC_SITE_URL` が無いと **必ず失敗**します。canonical / hreflang / バナー / 共有文に誤った絶対 URL が入らないようにするためです。
- `.env` はビルド（`astro.config.mjs`）とサーバー起動（`npm start`）の両方で読みます。シェルから渡した環境変数が優先されます。
- 初回起動時に DB のテーブルが自動作成されます。明示的に作る場合は `npm run db:init`。

カウンターを「776から」見たい場合は、ローカル DB にだけ開発用の初期値を入れてください。

```sh
npm run db:seed -- --visits 775
```

本番 DB は 0 から始めます。`--visits 775` は設計書のプレビュー用です。

API・応援箱なしの静的版は次のように作れます。

```sh
PUBLIC_SITE_URL=http://127.0.0.1:4321 PUBLIC_CHEERS_ENABLED=false npm run build
npm run start:static
```

### 開発用コマンド

- `npm run dev` は Astro のフロント開発サーバー（4322）です。`/api` のプロキシはしないので、API 込みの確認は上のビルド＋`npm start` を使ってください。
- `npm run dev:server` は API サーバー単体を watch 起動します（4321）。DB や API の調査向けです。

## テスト

```sh
npm test                 # 単体テスト
npm run typecheck        # astro check
npm run test:e2e         # API ありの E2E（ローカルビルドから実行）
npm run test:e2e:static  # 静的ビルド + API_ENABLED=false の E2E
npm run screenshots      # docs/screenshots を再生成
```

- `npm run test:e2e` は `PUBLIC_SITE_URL=http://127.0.0.1:4321` で再ビルドし、自前でポート 4321 のサーバーと `var/e2e.db` を立ち上げます。**ポート 4321 を別のサーバーが使っていると失敗**します。
- E2E のテストサーバーはレート制限を 1000/分に上げています（通常の 429 は単体テストで検証）。本番の既定値は 10/分です。
- `npm run test:e2e:static` の後は `dist/` が静的版になります。続けて API つきで動かすときは再ビルドしてください。
- 単体テストはネットワークを使わず、同梱フォントで幅・欠字を確認します。
- 言語索引の再生成 `npm run languages` だけはネットワークを使います。

### 検証結果（2027-01-01 時点）

| 検証 | 結果 |
| --- | --- |
| `npm test` | 12ファイル / 130テスト成功 |
| `npm run typecheck` | 0 errors（`document.execCommand` のフォールバックに対する hint 1件のみ） |
| `npm run test:e2e` | 52テスト成功（ビルド 75ページ、Chromium、モバイルエミュレーションを含む） |
| `npm run test:e2e:static` | 1テスト成功（静的版・API 無効時） |
| `PUBLIC_SITE_URL=https://unemployed-fun-club.yomiplush.dev PUBLIC_CHEERS_ENABLED=true npm run build` | 75ページ生成。canonical・OG・バナーコード・共有文が公開 URL を使うことをブラウザで確認 |
| `PUBLIC_SITE_URL` を外して `npx astro build` | 設定ガードで終了コード 1 |
| `npm run db:init` → `db:seed -- --visits 42` → `db:backup` → 復元 → `db:verify` | 整合性 `ok`、復元後 `visits_total=42` |
| 一時 WebRing フィクスチャ（active 3 + paused 1）でビルド | 名簿フィルタ、active のみの貼付コード、前後移動、JS の `location.replace`、休止 ID の 404 を確認（おみくじ追加前の検証） |
| `npm run screenshots` | 6言語×11ページ（+日本語の言語索引・404）、団員証24枚、一覧画像3枚 |
| Cloudflare Pages 本番デプロイ | `npm run build` 成功（ビルド 75ページ、Pages v3 ビルドイメージの Node.js 22.23.4、2027-01-01 時点） |
| 公開ブラウザ確認（Chromium 390×844） | 表玄関・本部・団員証発行・言語切替・バナー・言語索引・隠し部屋・カスタム404・おみくじ（抽選 / 終了表示）・クッキーの確認（同意 / 拒否 / 再設定）が動作。`/api/*` は GET 404 / POST 405、カウンターは「お昼寝中」、応援箱はコピー版 |
| 公開ページ・画像 | HTML 74ページ（404.html を除く）がすべて HTTP 200。バナー20枚・OG 6枚がローカル生成物と SHA-256 一致 |

## スクリーンショット

- [docs/screenshots/mobile](./docs/screenshots/mobile): 各言語の `entrance`, `home`, `trap`, `exit`, `attic`, `tea`, `kiriban`, `works`, `banners`, `ring`, `admin`（390×844 CSS px、DPR 2、Chromium）。`entrance` と `home` は全体、それ以外は端末の表示領域。
- [docs/screenshots/cards](./docs/screenshots/cards): 24枚の団員証 PNG（1200×630px）。
- 概要画像:
  - [overview-home.png](./docs/screenshots/overview-home.png): 6言語の電脳本部トップ。
  - [overview-cards-all.png](./docs/screenshots/overview-cards-all.png): 全24枚の団員証。
  - [overview-cards.png](./docs/screenshots/overview-cards.png): 昼寝係の6言語比較。
- 撮影には使い捨ての `var/screenshots.db` を使い、撮影用に見本値（訪問 775、応援 12/7/5）を入れています。本番 DB とは無関係です。詳細は [docs/screenshots/README.md](./docs/screenshots/README.md)。

## 設定（環境変数）

`.env.example` をコピーして `.env` に置くか、シェルから渡します。`PUBLIC_*` はビルド時にページへ焼き込まれる値です（変えたら再ビルド）。`PUBLIC_CHEERS_ENABLED` は実行時にも読みます。

| 変数 | 既定値 | 用途 |
| --- | --- | --- |
| `PUBLIC_SITE_URL` | なし（ビルド必須） | 本番の絶対オリジン。canonical / hreflang / OG / バナー / 共有文に使用。サーバーの許可 Origin にも使う |
| `PUBLIC_CHEERS_ENABLED` | `false` | 応援箱を API 送信モードにする。**ビルドと実行時の両方**で true にする |
| `PUBLIC_RING_CONTACT_URL` | 空 | リング参加・変更・退会、言語追加の窓口 URL。空なら「参加受付準備中」。架空の連絡先は入れない |
| `PORT` | `4321` | Fastify の待受ポート（実行時） |
| `HOST` | `127.0.0.1` | Fastify の待受アドレス（実行時） |
| `DB_PATH` | `./var/mushoku.db` | SQLite DB の保存先（実行時・DB スクリプト） |
| `TRUST_PROXY` | `false` | リバースプロキシの `X-Forwarded-For` を信頼するか。Cloudflare Tunnel 等の背後では true |
| `API_ENABLED` | `true` | false で API ルートをすべて無効化（静的配信） |
| `ALLOWED_ORIGINS` | 空 | カンマ区切りの追加許可 Origin。同一ホストからの POST は常に許可 |
| `RATE_LIMIT_MAX` | `10` | IP ごとの POST 上限（回/分、訪問と応援で共用） |
| `BACKUP_DIR` | `./var/backups` | `npm run db:backup` の保存先。最新7世代を残す |

注意点:

- `.env` は Node の `--env-file-if-exists` と Astro 設定で読みます。`.env` 内の値よりシェルの環境変数が優先されます。
- `PUBLIC_SITE_URL` を変えたら **必ず再ビルド**してください。ページ内の絶対 URL やシェア URL はビルド時の値です。
- `PUBLIC_CHEERS_ENABLED=false` のビルドでは、実行時に true にしても送信 UI は現れません。逆も同じです。
- `PUBLIC_*` 変数はクライアント配信物に焼き込まれるので、秘密情報は入れないでください。

## 公開（Cloudflare Pages）

現在は Cloudflare Pages の `unemployed-fun-club` プロジェクトが、GitHub の `main` を自動ビルドして公開しています。2027-01-01 時点の設定です。

| 項目 | 設定 |
| --- | --- |
| 本番 URL | <https://unemployed-fun-club.yomiplush.dev/> |
| リポジトリ / ブランチ | `yomiplush/unemployed-fun-club` / `main` |
| ビルドコマンド | `npm run build` |
| 出力ディレクトリ | `dist` |
| 環境変数（production / preview） | `PUBLIC_SITE_URL=https://unemployed-fun-club.yomiplush.dev`、`PUBLIC_CHEERS_ENABLED=false` |

- ビルドは Cloudflare Pages v3 ビルドイメージの既定 Node.js 22.23.4 で、75ページを生成して成功しています。Node.js 24 と Fastify が必要なのは API サーバー用で、Pages の静的ビルドには不要です。
- 同じ内容をローカルで作るには `PUBLIC_SITE_URL=https://unemployed-fun-club.yomiplush.dev PUBLIC_CHEERS_ENABLED=false npm run build` を実行します。
- **API は動きません**。Pages では Fastify + SQLite を動かせないため、公開版の `/api/*` は GET 404 / POST 405、カウンターは「お昼寝中」、応援箱は定型文のコピー版です。表玄関・本部・隠し部屋・団員証・バナー・WebRing 名簿・言語切替・言語索引・おみくじ・クッキーの確認は静的に動作します。
- Pages プロジェクトを作り直す場合は、この表のビルド設定と環境変数を Cloudflare 側で再設定してください。
- API を含めて公開する場合は、次の節を参照してください。

## API を有効にする場合（別ホスト・未設定）

公開版を API つきにするには、静的ページと Fastify + SQLite を同じオリジンで配信する Node.js 24 のホスト（設計書では minipc）を用意し、Cloudflare Tunnel 経由で公開します。独自ドメインを Pages からトンネルへ向け直すか、`/api/*` だけを同一オリジンで転送する構成（Workers など、未実装）にします。以下は **未実施** の手順です。

1. Node.js 24 を用意する。追加のシステムフォントは不要（画像は同梱フォントから生成）。
2. `.env` に `PUBLIC_SITE_URL=https://unemployed-fun-club.yomiplush.dev`、`PUBLIC_CHEERS_ENABLED=true`、必要なら `PUBLIC_RING_CONTACT_URL` を設定する。`TRUST_PROXY=true` は Tunnel が `X-Forwarded-For` を上書きする場合だけ使う。
3. `npm ci && npm run build`。ビルドは 75ページ（リング会員がいると中継ページの分だけ増える）。応援箱を有効にするには **ビルド時と実行時の両方**で `PUBLIC_CHEERS_ENABLED=true` にする。
4. 本番 DB を 0 から始める（`npm run db:init` のみ。`db:seed` は本番では使わない）。
5. `npm start` を 127.0.0.1 で起動し、Cloudflare Tunnel からこのホストのみを `http://127.0.0.1:4321` に転送する。レート制限は設計どおり 10/分を基本にし、負荷に応じて調整する。
6. 既存 DNS の競合を確認し、独自ドメインの向き先を Pages からトンネルへ切り替える。証明書・HTTPS・HTTP→HTTPS リダイレクト（パスとクエリを維持した恒久転送）・canonical/hreflang の絶対 URL を、公開 URL であらためて確認する。
7. `DB_PATH` を公開ディレクトリ外の永続領域に置き、日次で `npm run db:backup` を回す。バックアップは秘密情報ではないが、公開配信しない。
8. 応答ヘッダーを確認する: `/api/*` は `Cache-Control: no-store`、HTML は `no-cache`、`_astro/*` は immutable、`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`。

systemd の例（パスは環境に合わせる）:

```ini
[Unit]
Description=Unemployed Fun Club
After=network.target

[Service]
WorkingDirectory=/srv/unemployed-fun-club
ExecStart=/usr/bin/env npm start
Restart=on-failure
EnvironmentFile=-/srv/unemployed-fun-club/.env

[Install]
WantedBy=multi-user.target
```

### 更新・バックアップ・復旧

- 公開サイト（Cloudflare Pages）: `main` に push すると自動で再ビルド・再デプロイされる。公開環境には DB がないため、バックアップは不要。
- API ホストのコード更新: 新しいコミットを取得 → `npm ci` → `npm run build` → サーバー再起動。DB は `DB_PATH` に残り、テーブルは起動時に `CREATE TABLE IF NOT EXISTS` で維持される。
- バックアップ: `npm run db:backup`。`VACUUM INTO` でスナップショットを取り、整合性を検査し、`BACKUP_DIR` に最新7世代を残す。
- 復元手順:
  1. サーバーを止める。
  2. `DB_PATH` と同じディレクトリの `-wal` と `-shm` を削除する。
  3. 最新バックアップ `.db` を `DB_PATH` にコピーする。
  4. `npm run db:verify` で `integrity=ok` と件数を確認する。
  5. サーバーを起動する。
- ロールバック: 直前のビルド（または直前のコード）に戻して再ビルド・再起動。データの巻き戻しが必要ならバックアップから復元する。
- バックアップや更新の前に、テストの `npm test`、`npm run test:e2e` を確認する。

## API とデータベース

この API は Fastify サーバーでのみ提供します。Cloudflare Pages の公開版には API ルートも DB もありません（GET は 404、POST は 405）。

| メソッド | パス | 内容 |
| --- | --- | --- |
| GET | `/api/visits` | `{"total": n}` |
| POST | `/api/visits` | `{"visitId":"<UUID v4>"}` → `{"number": n}` |
| GET | `/api/cheers` | `{"counts":{"rest":n,"tea":n,"here":n},"total":n}` |
| POST | `/api/cheers` | `{"kind":"rest\|tea\|here","eventId":"<UUID v4>"}` → 応援集計を返す。同じ ID で別種なら 409 |

- 状態は SQLite（`node:sqlite`、WAL）。`visits_total`、`visit_receipts`、`cheers`、`receipts` の4テーブル。
- 二重受領防止の記録（`visit_receipts` / `receipts`）は 48時間で削除。削除は書き込み時にだけ行い、GET では掃除しない。
- 訪問は `visitId` 単位で冪等。応援は `eventId` 単位、かつ同じ種別なら増分なし。別種なら 409。
- 成功応答は `Cache-Control: no-store`。POST は同一オリジン（または `ALLOWED_ORIGINS`）、`Sec-Fetch-Site`、`Content-Type: application/json`、UUID 形式、厳密なキーの一致、IP ごとの `RATE_LIMIT_MAX` を確認する。
- IP はレート制限のメモリ内マップにのみ使い、アプリの永続ログには書かない。`TRUST_PROXY=false` のままプロキシの背後に置くと、全員が同じ IP として制限されるので注意。
- 応答の主なエラー: 400 `bad_request`、403 `forbidden`、404 `not_found`、409 `kind_mismatch`、413 `payload_too_large`、415 `unsupported_media_type`、429 `rate_limited`（`Retry-After` つき）、500 `server_error`。
- API を無効にするには実行時 `API_ENABLED=false`。このとき `/api/*` は JSON の 404 を返し、静的部分は動き続けます。

## 言語・翻訳

- 翻訳辞書は `src/i18n/{ja,en,ko,zh-Hans,es,pt-BR}.json`。ページ、OG、団員証、バナー、エラー文、共有文を辞書から生成します。
- `ja` と `en` は設計書の原稿をもとにした校閲済み。`ko`, `zh-Hans`, `es`, `pt-BR` は機械翻訳の下書きに主要用語の手直しを入れた **自動翻訳** で、各ページにその旨を表示します。人が全文を校閲したものではありません。
- 世界の言語索引は `src/i18n/languages.json`（7088件）と `/languages/` の静的ページ。生成は `npm run languages` で、入力は IANA Language Subtag Registry、ISO 639-3 Code Set、Unicode CLDR、Babel の現地名キャッシュです。詳細とライセンス表示は [docs/LANGUAGE-DATA.md](./docs/LANGUAGE-DATA.md)。
- 索引のステータスは `校閲済み`（2）/`自動翻訳`（4）/`翻訳募集中`（7082）。管理人室と言語索引に実測値を表示します。
- 翻訳エンジンの自動連携は未実装です。現在の6言語は固定の辞書で、それ以外の言語は翻訳募集中として検索・追加依頼できます。翻訳エンジンや別言語を足す場合は、同じキー構造の辞書を作り、`src/i18n/index.ts` と `src/i18n/locales.ts` に登録し、`scripts/update-languages.mjs` の公開/機械翻訳リストを更新して `npm run languages` を実行します。RTL 言語や新しい文字体系を公開する前には、フォント、`dir`、`pre`、画像の文字欠け、キーボード操作を追加検証してください。

## 翻訳ステータスと自動翻訳の扱い

- 翻訳未提供の言語をクリックすると、現在のページから移動せずに「近い公開言語 / English / 日本語 / このページに留まる」を選べます。日本語でいう「近い公開言語」は、その言語の代替設定（`fallback`）がある場合だけ表示します。
- 自動翻訳ページの上部には「自動翻訳 / 原文を見る」を常設し、`/ja/{同じパス}` へ移動できます。`hreflang` と sitemap には6言語をすべて含めます。
- 手話動画は未提供であることを `/languages/` に明記しています。記載のとおり、文章の翻訳とは別の取り組みです。

## WebRing（無職同盟の輪）

- 会員データは `src/data/ring.json`（現在 `[]`）。
- 参加する場合は、管理人にサイト名・公開 HTTPS URL・使用言語を連絡し、固定 ID・title・url・languages・status（`active` / `paused`）・order を名簿に追加して再ビルドします。連絡先は `PUBLIC_RING_CONTACT_URL`、未設定時は「参加受付準備中」。連絡先を名簿に載せません。
- ビルド時に次を検査し、不正ならビルドを止めます: ID は英小文字・数字・ハイフンのみで重複不可、title は空不可、url は HTTPS、言語は1件以上、status は active/paused、order は重複不可の非負整数。
- `active` のみを order 順に巡回。前後は端で折り返し、1件なら本部へ戻す。休止・未知 ID の中継 URL は 404 ページから名簿へ戻せる。
- 中継ページは各言語で静的生成。JS 有効なら `location.replace`、無効なら行き先リンクと名簿を表示します。気まぐれは自サイト以外の active から等確率。ビルド時の静的リンク先も必ず名簿内の URL です。
- 名簿ページは言語での絞り込み、バナー置き場は active サイトだけの貼付コード選択に対応します（サイトが1件以上のとき）。
- **実会員サイトはまだいません**。このため、実データでの本番中継ページは未検証です。単体テストでは 0/1/2/3件、折り返し、ランダム、休止、不正値、コード生成を検証し、一時フィクスチャでビルドとブラウザ動作も確認しました。運用手順は上記のとおりです。

## プライバシーと保存

- 解析・広告・ログイン・自由投稿なし。外部トラッカーへの送信はありません。
- 団員証の係と発行日は `localStorage` の `mushoku.card.v1`。未発行の係選択はタブ内（`sessionStorage` の `mushoku.role.v1`）。
- 言語の明示選択と最近使った言語は `localStorage` の `mushoku.locale.v1`。訪問番号（ランダム UUID）はタブ内の `sessionStorage` に24時間。未送信の応援 ID は同じくタブ内に24時間。
- クッキーの同意（同意 / 拒否）は `localStorage` の `mushoku.cookieConsent.v1` に保存します。フッターの「クッキー設定」から変更できます。任意のクッキーは現時点で使っていません。[GDPR（gdpr-info.eu）](https://gdpr-info.eu/) の同意・撤回に関する記述を参照し、文面と見た目はこのサイト用に独自に作りました（参考サイトのトップには同意バナーが見当たりませんでした）。
- サーバーに残るのは、累計の訪問数と応援の種類別回数、および48時間で消える二重受領防止用の ID だけです。
- 人の IP アドレスはレート制限のメモリ内だけに使い、永続化しません。アクセスログは配信事業者のポリシーに従います。

## ファイル構成

```text
.
├── README.md / 設計書.md / LICENSE
├── package.json / package-lock.json
├── astro.config.mjs（PUBLIC_SITE_URL 必須ガード・.env 読み込み）
├── playwright.config.ts / vitest.config.ts / tsconfig.json
├── .env.example / .gitignore
├── assets/fonts/
│   ├── NotoSansCJKjp-Bold-subset.otf        バナー・OG用の同梱フォント
│   ├── LICENSE-NotoSansCJK.txt
│   └── README.md
├── public/assets/
│   ├── cat/role-{nap,tea,cheer,watch}.svg   団員証の猫
│   ├── home-hero.svg                        眠る猫と三角コーン
│   └── star-tile.svg                        夜空タイル
├── scripts/
│   ├── update-banner-font.py                同梱フォントの再生成
│   ├── update-languages.mjs                 7088言語の索引生成
│   ├── screenshots.mjs                      スマホ画面・団員証の生成
│   └── sources/                             現地名キャッシュ・更新ログ
├── src/
│   ├── pages/
│   │   ├── index.astro                      日本語表玄関（/）
│   │   ├── [locale]/                        entrance/home/trap/exit/attic/tea/kiriban/omikuji/works/banners/ring/admin
│   │   ├── languages/index.astro            静的言語索引
│   │   ├── data/languages.json.ts           索引 JSON 配信
│   │   ├── banners/v1/[locale]/[size].png.ts  20枚のバナー
│   │   ├── og/[locale].png.ts               6枚の OG
│   │   ├── assets/aa/[pose].svg.ts          6ポーズの AA SVG
│   │   ├── assets/cat/icon-cat.svg.ts / favicon.svg.ts
│   │   ├── robots.txt.ts / sitemap.xml.ts / 404.astro
│   ├── components/                          ヘッダー・言語・カウンター・団員証・応援箱・AA・おみくじ・クッキー同意など
│   ├── layouts/BaseLayout.astro             lang/dir/canonical/hreflang/OG、自動翻訳表示
│   ├── scripts/                             クライアント側 TS（言語・カウンター・カード・応援・リング・おみくじ・クッキー同意等）
│   ├── lib/                                 純粋ロジック（キリ番・リング・辞書・共有文・画像生成・おみくじ・クッキー同意）
│   ├── i18n/                                6言語辞書・言語索引・ロケール定義
│   ├── data/                                AA、ピクセル猫、更新履歴、リング名簿
│   └── styles/global.css                    1998年風の見た目、レスポンシブ、印刷、軽減モーション
├── server/
│   ├── index.ts / app.ts / config.ts / db.ts
│   └── scripts/{init,seed,backup,verify}.ts
├── tests/
│   ├── unit/                                12ファイル（130テスト）
│   └── e2e/                                 API・静的版のブラウザテスト
├── docs/
│   ├── LANGUAGE-DATA.md                     言語データの出典・ライセンス・更新方法
│   └── screenshots/                         画面キャプチャと団員証
└── var/（Git 対象外）                        DB、バックアップ、E2E 用 DB
```

## この作業での変更

- 既存の `README.md` をこの文書に置き換えました。`LICENSE` と `設計書.md` は変更していません。
- 新規に、Astro のページ・コンポーネント・スタイル・クライアントスクリプト、6言語辞書、言語索引、画像生成ロジック、Fastify サーバー、SQLite スキーマ、DB スクリプト、テスト、スクリーンショット生成、設定ファイル一式を追加しました。
- 主要な新規ファイル:
  - `astro.config.mjs`, `playwright.config.ts`, `vitest.config.ts`, `package.json`, `package-lock.json`, `.env.example`, `.gitignore`
  - `src/pages/{index.astro,[locale]/*,languages,data,og,banners,assets,robots.txt.ts,sitemap.xml.ts,404.astro}`
  - `src/{components,layouts,scripts,lib,i18n,data,styles}/`
  - `server/{index,app,config,db}.ts`, `server/scripts/`
  - `tests/unit/`, `tests/e2e/`
  - `assets/fonts/`（バナー・OG用の Noto Sans CJK JP Bold サブセットとライセンス）
  - `scripts/screenshots.mjs`, `scripts/update-languages.mjs`, `scripts/update-banner-font.py`, `scripts/sources/`
  - `docs/LANGUAGE-DATA.md`, `docs/screenshots/`
- 2026-12-31 に実装を `main` へコミット・プッシュしました（`78ed8a7`）。Cloudflare Pages にビルドコマンド `npm run build`、出力 `dist`、環境変数 `PUBLIC_SITE_URL=https://unemployed-fun-club.yomiplush.dev` と `PUBLIC_CHEERS_ENABLED=false`（production / preview）を設定し、`main` の自動デプロイで公開しています。
- 公開後の確認で Pages 上のバナー文字がはみ出す問題が見つかったため、画像生成を同梱フォントのグリフ描画に切り替えました（`5d295f2`）。本番で全ページ・バナー20枚・OG 6枚を再確認しています。
- 2027-01-01 に、2027年1月限定の「おみくじ」と、同意・拒否を選べる「クッキーの確認」を追加し、`main` へコミット・プッシュしました。どちらも6言語に対応しています。

## 未検証の端末・制限

- **Safari / iOS 実機、Android Chrome 実機、Firefox、Samsung Internet では未検証**です。確認したのは Playwright の Chromium（デスクトップと Pixel 7 互換のモバイルエミュレーション）です。
- **共有シートの実機動作は未検証**です。`navigator.share` / `canShare` はテスト内でモックし、確認ダイアログ、ファイル・文言の渡し方、キャンセル、非対応、409、429、500、不正 JSON を確認しました。実端末の OS 共有シートは確認できていません。
- **スクリーンリーダー**での読み上げは未検証です。キーボード操作、フォーカス、スキップリンク、モーダルの Esc、ARIA 属性は確認しています。
- **ブラウザの 200% 拡大機能そのもの**は未検証です。かわりに 320 / 390 / 768 / 1440px 幅での横スクロールなし、320px 幅での全主要ページの再流、`dir="rtl"` を注入した場合の再流、AA の `dir="ltr"` 固定を確認しています。
- **RTL 言語の公開ページはありません**。RTL 用のレイアウトは注入テストの範囲です。RTL の翻訳を公開する際は追加の表示確認が必要です。
- **WebRing の実会員サイトとの結合**は未確認です（名簿が空のため、一時フィクスチャで検証）。連絡先 URL も未設定のため「参加受付準備中」のままです。
- **翻訳エンジンの自動連携**は未実装です。4言語は自動翻訳として公開しており、人が校閲したものではありません。
- **クッキーの確認は同意記録のテンプレート**です。現時点で任意のクッキーを読み込んでいないため、同意と拒否でサイトの機能に差はありません。将来、任意のクッキーを追加する際は `mushoku.cookieConsent.v1` が `accepted` のときだけ有効にし、目的が変わったらキーのバージョンを上げて再確認します。保存できない環境でのエラー表示は実装していますが、ストレージを遮断した実環境での検証はしていません。
- **Cloudflare Pages への静的公開は実施済み**です。一方、Fastify + SQLite の API 本番運用、Cloudflare Tunnel、独自ドメインを API ホストへ向ける DNS 変更、SNS 投稿は実施していません。
- バナーと OG 画像は同梱フォントで描画します。団員証 PNG はブラウザのフォントを使うため、端末・OS によって字形がわずかに異なります。

## ライセンス・クレジット

- コード: [MIT](./LICENSE)
- フォント: バナーと OG 画像の生成に **Noto Sans CJK JP Bold** のサブセット（SIL Open Font License 1.1）を同梱しています。ライセンス全文は [assets/fonts/LICENSE-NotoSansCJK.txt](./assets/fonts/LICENSE-NotoSansCJK.txt) にあります。団員証 PNG はブラウザのフォントを使用します。
- 言語データ: IANA Language Subtag Registry、ISO 639-3 Code Set（SIL）、Unicode CLDR、Babel キャッシュ。出典・ライセンス・再生成方法は [docs/LANGUAGE-DATA.md](./docs/LANGUAGE-DATA.md) を参照。ISO 639-3 のコードセットそのものは再配布せず、コードと名称の参照として利用しています。
- 既存の Nest（`nest.yomiplush.dev`）はリンク先としてのみ使用しています。

---

何か動かないにゃ、というときは、まず `npm test` と `npm run typecheck`、次にポート 4321 が空いているかと `.env` の `PUBLIC_SITE_URL` を確認してにゃ。
