<h1 align="center">vertia</h1>

<p align="center">
  <a href="README.md">English</a> | 日本語
</p>

<p align="center">
  <img src="assets/vertia-icon-readme.png" width="120" alt="vertia">
</p>

<p align="center">
  スマートフォンの GPS とモーションセンサーで、速度と G を<br>
  リアルタイムに表示・記録する Web アプリです。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white">
  <img src="https://img.shields.io/badge/MapLibre%20GL%20JS-6-396CB2?logo=maplibre&logoColor=white">
  <img src="https://img.shields.io/badge/Dexie.js-4-000000">
  <br>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green"></a>
  <a href="https://vertia-app.vercel.app"><img src="https://img.shields.io/badge/Demo-Vercel-000000?logo=vercel&logoColor=white"></a>
</p>

## クイックスタート
セットアップ不要で、ブラウザからすぐに試せます。走行画面は、GPS とモーションセンサーを備えた端末（主にスマートフォン）で開いてください。

**[vertia-app.vercel.app](https://vertia-app.vercel.app)**

## 機能
走行画面は速度表示と円形の G メーターが中心で、2 つの表示モードがあります。ストリートでは距離・平均速度・最高速度に加え、端末が向いている角度と方角を FPS ゲームのような方位テープで上部に表示します。サーキットでは G メーターを大きくし、方向ごとの最大 G・合成 G・平均速度・最高速度を表示します。走行中に画面が消えないよう、Screen Wake Lock でスリープを止めます。

記録は手動で開始・終了します。GPS は端末が返すおおむね 1Hz、加速度と角速度は 50〜60Hz のまま間引かずに保存します。記録中にアプリが終了しても、次に開いたときに保存済みのデータから集計し直して復旧します。

走り終えたら、記録ごとに走行ルートの地図と速度の推移グラフを描画します。距離・時間・走行時間・速度・G の集計と、記録開始時の天気も同じ画面に出ます。記録 1 件を gzip 圧縮した JSON（`vertia-YYYYMMDD-HHmm.json.gz`）にエクスポートすることで、別の端末にインポートできます。

マップ画面では、これまでに記録したすべての走行で通った場所を、六角形のエリア（H3）で地図に塗って表示します。

データはすべて端末の IndexedDB に保存し、サーバーには送りません。表示は日本語と English、テーマはライト / ダーク / システムから選べます。

## 対応端末

| 端末 | 対応 |
| --- | --- |
| iOS Safari | 優先対応 |
| Android Chrome | 対応 |
| PC | 記録の閲覧は可能 |

走行画面を使用できるかは、画面幅ではなくセンサー API の有無で判定します。GPS とモーションセンサーを備えた PC なら走行画面も開けますが、多くの PC はこれらのセンサーを持たないため、インポートした記録の閲覧用となります。

## 使い方

### ホーム画面に追加
スマートフォンではホーム画面に追加すると、アドレスバーなどのブラウザUIが消え、ネイティブアプリのように使用できます。

- **iOS（Safari）**: 共有ボタンから「ホーム画面に追加」
- **Android（Chrome）**: メニューから「ホーム画面に追加」

### 位置情報の設定
走行画面では位置情報を使用します。速度や GPS 誤差が正しく表示されない場合は、次の設定を確認してください。

- **iOS**: 「設定」から「プライバシーとセキュリティ」から「位置情報サービス」から「Safari Webサイト」で、「正確な位置情報」をオンにする
- **Android**: Chrome の位置情報の権限で、「正確な位置情報を使用」をオンにする

## 開発
サーバーやデータベースは不要で、Next.js の開発サーバーで動作します。

### 前提条件
- Node.js 24.22.3 以上（24.x）
- 実機で走行画面を試す場合は、HTTPS で配信できる環境（Vercel の Preview など）

### 手順

1. リポジトリのクローン
   ```bash
   git clone https://github.com/necotan/vertia.git
   cd vertia
   ```
2. 依存関係のインストール
   ```bash
   npm install
   ```
3. 開発サーバーの起動
   ```bash
   npm run dev
   ```
   起動前に MapLibre の Worker を `public/maplibre/` へ自動でコピーします。
4. ブラウザで `http://localhost:3000` にアクセスします。

### 注意点
- 位置情報とモーションセンサーは HTTPS か localhost でしか動きません。スマートフォンの実機では、HTTPS の URL で開いてください。
- iOS はタップ操作の中でしかモーションセンサーの許可ダイアログを出せません。そのため「測定を開始」ボタンを押したときに許可を求めます。
- Service Worker の登録は本番ビルド（`npm run build` から `npm run start`）のときだけ行います。

### Git フック（変更をコミットする場合）
コミットする場合は、クローンごとに一度だけ `.githooks/` のフックを有効にします。
```bash
git config core.hooksPath .githooks
```
`pre-commit` が `npm run lint` と `npm run typecheck` を実行し、`commit-msg` が1行目の書式を検査します。アプリを動かすだけなら不要です。

### npm スクリプト

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | 開発サーバーを起動（先に `copy:maplibre-worker` が走る） |
| `npm run build` | 本番ビルド（先に `copy:maplibre-worker` が走る） |
| `npm run start` | ビルド結果を起動 |
| `npm run lint` | ESLint を実行し、Service Worker のページ一覧が `app/` と一致するか検査する |
| `npm run typecheck` | 型検査（`ja.json` と `en.json` のキーの過不足も検査する） |
| `npm run copy:maplibre-worker` | MapLibre の Worker を `public/maplibre/` にコピーする |
| `npm run generate:icons` | `assets/vertia-icon.png` からファビコン・Apple 用・PWA 用のアイコンを生成する |
| `npm run generate:boundaries -- <.shp> <.csv>` | 国土数値情報の行政区域データから、マップ画面の市区町村・都道府県の境界を `public/boundaries/` に生成する |

### ディレクトリ構成

```text
/
├── app/                    # ルーティング（ホーム, drive, sessions, sessions/detail, sessions/share, map, settings）、manifest、アイコン
├── components/
│   ├── drive/              # DriveScreen
│   ├── home/               # HomeScreen, HomeStats
│   ├── sessions/           # SessionsScreen, SessionDetailScreen, SessionMap, SpeedChart, ShareCardScreen など
│   ├── map/                # ExploredMapScreen
│   ├── settings/           # SettingsScreen
│   ├── layout/             # AppShell, BottomNav, AppProviders
│   ├── pwa/                # ServiceWorkerRegister
│   └── ui/                 # Button, Dialog, ConfirmDialog, BottomSheet, Toast など
├── lib/                    # exploredCells.ts, regions.ts, mapLibre.ts, routeSpeed.ts, geo.ts, format.ts, units.ts など
│   ├── db/                 # IndexedDB のスキーマ、記録の保存・削除、エクスポート / インポート
│   ├── drive/              # 走行画面の制御、記録、集計、G の計算
│   │   └── renderer/       # 走行画面の Canvas 描画
│   ├── sensors/            # 位置情報、モーションセンサー、Wake Lock
│   ├── shareCard/          # 共有カード画像のレイアウトと描画
│   ├── weather/            # 記録中の天気（Open-Meteo）
│   ├── hooks/              # useDeferredLoading, useDimmedPageBackground
│   └── i18n/               # 言語設定
├── messages/               # 翻訳（ja.json / en.json）
├── scripts/                # generateIcons, generateBoundaries, copyMaplibreWorker, checkRoutes
├── assets/                 # アイコンの元画像（vertia-icon.png）
├── public/
│   ├── sw.js               # Service Worker
│   ├── icons/              # PWA 用アイコン
│   ├── boundaries/         # 市区町村・区・都道府県の境界（生成物）
│   └── maplibre/           # MapLibre の Worker（dev / build 時にコピー、git 管理外）
├── docs/                   # 仕様（requirements.md, data-model.md）
├── .githooks/              # pre-commit, commit-msg
├── next.config.ts
└── package.json
```

### MapLibre の Worker について
Turbopack は MapLibre GL JS v6 の Worker の URL を解決できません。そこで Worker を `public/maplibre/` にコピーして配信し、`setWorkerUrl` でその URL を渡しています。`public/maplibre/` は `.gitignore` に入っています。

### アイコンの更新
`assets/vertia-icon.png` を差し替えて `npm run generate:icons` を実行すると、次のファイルを白背景付きで生成し直します。

- `app/favicon.ico`、`app/icon.png`、`app/apple-icon.png`
- `public/icons/icon-192.png`、`icon-512.png`、`icon-maskable-512.png`

### 境界データの更新
マップ画面の市区町村・都道府県の境界は、[国土数値情報 行政区域データ](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2025.html)（N03）から生成しています。英語名は日本郵便の[郵便番号データ（ローマ字）](https://www.post.japanpost.jp/service/search/zipcode/download/roman-zip.html)から付けています。市町村合併などで更新するときは、N03 の全国データ（zip、約 600MB）と `KEN_ALL_ROME.zip` をダウンロードして展開し、`.shp` と `.CSV` のパスを渡して実行します。

```bash
npm run generate:boundaries -- path/to/N03-20250101.shp path/to/KEN_ALL_ROME.CSV
```

英語名が見つからない市区町村があると、一覧を出して止まります。`scripts/generateBoundaries.mjs` の `ENGLISH_NAME_OVERRIDES` に足してください。

市区町村ごと・都道府県ごとの境界（`public/boundaries/municipality/`、`prefecture/`）と、名前・範囲・セル数の一覧（`index.json`）を生成し直します。`lib/exploredCells.ts` の `CELL_RESOLUTION` を変えたときも生成し直してください。

## 技術スタック・クレジット
このプロジェクトは以下の技術およびオープンソースライブラリを使用しています。

- **Framework**: [Next.js](https://nextjs.org/) (App Router) / [React](https://react.dev/) / [TypeScript](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) (v4)
- **UI Primitives**: [Radix UI](https://www.radix-ui.com/)
- **Sensors**: Geolocation API / DeviceMotion / Screen Wake Lock API
- **Rendering**: Canvas API (シェアカード画像の描画、Web Share API で共有)
- **Storage**: IndexedDB / [Dexie.js](https://dexie.org/)
- **Map**: [MapLibre GL JS](https://maplibre.org/) / [OpenFreeMap](https://openfreemap.org/)
- **Hexagonal Grid**: [h3-js](https://github.com/uber/h3-js) (Licensed under Apache-2.0)
- **Charts**: [Recharts](https://recharts.org/)
- **Weather**: [Open-Meteo](https://open-meteo.com/)
- **i18n & Theme**: [next-intl](https://next-intl.dev/) / [next-themes](https://github.com/pacocoursey/next-themes)
- **Icons**: [Lucide React](https://lucide.dev/) (Licensed under ISC)
- **PWA**: Web App Manifest / Service Worker (自前実装、オフライン対応)
- **Hosting**: [Vercel](https://vercel.com/)

地図データは © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors、タイルは OpenFreeMap / [OpenMapTiles](https://openmaptiles.org/) を利用しています。地図上にも出典を表示しています。

市区町村・都道府県の境界は「[国土数値情報（行政区域データ）](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2025.html)」（国土交通省、CC BY 4.0）を加工して作成しています。簡略化には [mapshaper](https://github.com/mbloch/mapshaper) を使っています。英語名は日本郵便の郵便番号データ（ローマ字）をもとにしています。

天気データは [Open-Meteo.com](https://open-meteo.com/)（CC BY 4.0）を利用しています。

## 免責事項

**1. 走行中の利用について**
運転者は走行中に画面を注視したり操作したりしないでください。記録の開始・終了は停車中に行い、スマートフォンは視界や運転操作を妨げない位置に固定してください。本アプリケーションの利用中に起きた事故・違反について、開発者は一切の責任を負いません。

**2. 計測値の精度**
速度・G・距離などの表示値は、スマートフォンの GPS とセンサーから算出した参考値です。端末の性能、電波状況、固定方法によって誤差が出ます。車両のスピードメーターや計測機器の代わりには使わないでください。

**3. データの取り扱いとプライバシー**
走行ログ（位置情報を含む）は端末内の IndexedDB にのみ保存し、開発者のサーバーへは送信しません。ただし、次の 2 つの外部サービスとは通信します。

- **OpenFreeMap**: 地図を表示するとき、ブラウザが表示範囲の地図タイルを取得します。
- **Open-Meteo**: 走行画面で計測している間、現在の天気を取得します。送るのは小数第 2 位に丸めた座標（約 1km）だけです。

記録そのもの（GPS の点やセンサーのデータ）は送信しません。エクスポートしたファイルには走行ルートの位置情報が含まれるため、共有する際はご注意ください。

**4. データの損失について**
本ソフトウェアは個人開発による成果物です。ブラウザのサイトデータの削除、端末の変更、予期せぬ不具合などにより、記録が消える可能性があります。残したい記録はエクスポート機能でバックアップを取ってください。

**5. 動作の保証範囲**
iOS Safari を優先対応し、Android Chrome を対応としていますが、すべてのデバイスや OS 環境での動作を保証するものではありません。

**6. 免責と責任の制限**
本ソフトウェアは「現状有姿（As-Is）」で提供されます。本アプリケーションの導入、利用、またはデータの消失等により生じた損害（金銭的損失、精神的苦痛などを含む）について、開発者は一切の責任を負いません。ご自身の責任においてご利用ください。

**7. 外部環境の変化**
使用している技術スタック（Next.js, MapLibre GL JS, OpenFreeMap 等）のアップデートや仕様変更、ブラウザのセンサー API の変更により、予告なく一部機能が使えなくなる可能性があります。開発者はこれらに対する恒久的なメンテナンスやアップデートの義務を負いません。

## ライセンス
本プロジェクトのソースコードは [MIT License](LICENSE) の下で公開されています。商用・非商用を問わず、ライセンス条項の範囲内で自由にご利用いただけます。
