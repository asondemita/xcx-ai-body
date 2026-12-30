# AIカメラ（体）

<img src="src/gui/lib/libraries/extensions/entry/entry-icon.svg" width="300" alt="AIカメラ（体） のアイコン">

カメラにうつった人の **体** の動きを見つけられる [Xcratch](https://xcratch.github.io/) の拡張機能です。
Google の [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/guide) を使って、鼻・肩・ひじ・手首・腰・ひざ・足首などの場所をステージの座標で調べられます。

顔や物、手を見つけたいときは、別の拡張機能「[AIカメラ（顔）](https://asondemita.github.io/xcx-ai-face/)」「[AIカメラ（物）](https://asondemita.github.io/xcx-ai-object/)」「[AIカメラ（手）](https://asondemita.github.io/xcx-ai-hand/)」を使います。

## 使い方（Xcratch への入れ方）

1. [Xcratch エディタ](https://xcratch.github.io/editor) を開く
2. 「新しいプロジェクト」をクリックする
3. 左下の「拡張機能を追加」ボタンを押す
4. 「拡張機能を読み込む」を選ぶ
5. 入力欄に、次の URL を貼り付ける

   ```
   https://asondemita.github.io/xcx-ai-body/dist/aiBody.mjs
   ```

   <input type="button" value="URL をコピー" onclick="navigator.clipboard.writeText('https://asondemita.github.io/xcx-ai-body/dist/aiBody.mjs');this.value='コピーしました'">

6. 「OK」を押すと、「AIカメラ（体）」のブロックが使えるようになります

カメラを使うので、ブラウザが「カメラの使用を許可しますか？」と聞いてきたら「許可」を選んでください。

> ℹ️ **カメラの映像のあつかいについて**
> - カメラの映像は、使っているパソコンやタブレットのブラウザの中だけで調べます。映像や検出した結果がサーバに送信されることはありません。
> - 検出を始めるときに、検出用のプログラム（約 15MB）とモデル（約 6MB）を取りよせます。そのためインターネットにつながっている必要があります。
> - 取りよせる先は、この拡張機能を置いているのと同じサイト（`asondemita.github.io`）だけです。ほかのサイト（CDN など）は使いません。
> - MediaPipe には、使われ方の統計（機能の種類・処理時間など。映像は含みません）を Google に送るしくみがありますが、この拡張機能では取りのぞいてあります。

## できること（ブロック一覧）

**ビデオ**

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/videoToggle.png" width="180" style="max-width:none" alt="ビデオを [入] にする"> | 「入」／「切」／「左右反転」。「入」は鏡のようにうつります |
| <img src="images/blocks/setVideoTransparency.png" width="211" style="max-width:none" alt="ビデオの透明度を [50] にする"> | 0 でくっきり、100 でとうめい |

**みつける**

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/startDetection.png" width="152" style="max-width:none" alt="体をみつけはじめる"> | はじめて使うときはモデルを取りよせるので、少し時間がかかります。ビデオが「切」のときは自動で「入」になります。みつけはじめると、見つけた体の点と線がステージに重なって表示されます |
| <img src="images/blocks/stopDetection.png" width="173" style="max-width:none" alt="体をみつけるのをやめる"> | 体をみつけるのをやめて、点と線を消します。ビデオはそのままです |
| <img src="images/blocks/setLandmarksVisible.png" width="175" style="max-width:none" alt="みつけた点を [隠す]"> | 「隠す」／「表示する」。体の点と線は最初から表示されています。じゃまなときは「隠す」で消せます |
| <img src="images/blocks/isFound.png" width="149" style="max-width:none" alt="体がみつかった"> | 体が今うつっているかどうか。「もし」や「〜まで待つ」に入れて使います |
| <img src="images/blocks/isPartFound.png" width="210" style="max-width:none" alt="体の [鼻] がみつかった"> | えらんだ場所（鼻・右手首など）が今うつっているかどうか。体がうつっていても、その場所がかくれているときは false になります。座標のブロックを使う前に、これで確かめます |

**体**（2 人うつっているときは、ステージの左にいる人を調べます）

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/posePosition.png" width="206" style="max-width:none" alt="体の [鼻] の [x座標]"> | 体の場所をステージの x座標・y座標で調べます。場所は 鼻・右目・左目・右耳・左耳・右肩・左肩・右ひじ・左ひじ・右手首・左手首・右腰・左腰・右ひざ・左ひざ・右足首・左足首 から選べます |

### おぼえておくこと

- 場所のメニューの「右」「左」（右手首・左肩など）は、**カメラにうつっている人から見た**右・左です。
- 同時に見つけられるのは 2 人までです。2 人うつっているとき、ブロックはいつも **ステージのいちばん左にいる人** を調べます。
- 机にかくれたひざのように、**カメラにうつっていない所は空になります**。点と線も描かれません。
- 体が見つかっていないときも、座標のブロックは空になります。空のまま「x座標を ( ) にする」に入れると 0 になるので、「体の [右手首] がみつかった」のように、**使う場所がみつかったか**を確かめてから使います。「体がみつかった」は人がうつっているかだけを見るので、手首がかくれていても true になります。
- 赤い停止ボタンを押すと、みつけるのも止まります（ビデオはそのままです）。もう一度使うときは「体をみつけはじめる」を実行します。
- 場所のメニューには数を入れたブロックをはめることもできます。MediaPipe のランドマーク番号（0〜32）をそのまま指定できます（たとえば 19 は左手の人差し指、31 は左足のつま先）。

### サンプルプログラム（右手首についてくるボール）

体をみつけはじめて、スプライト（ボール）を右手首の場所に動かしつづけます。右手首がみつからない間（人がうつっていないときや、手首がかくれているとき）は、スプライトを隠します。
体の点と線は最初から表示されるので、表示のためのブロックは入れていません。

<img src="images/sample.png" width="624" alt="🏁 が押されたとき / 体をみつけはじめる / ずっと { もし ＜体の [右手首] がみつかった＞ なら { 表示する / x座標を (体の [右手首] の [x座標])、y座標を (体の [右手首] の [y座標]) にする } でなければ { 隠す } }">

- [このサンプルを Xcratch で開く](https://xcratch.github.io/editor/#https://asondemita.github.io/xcx-ai-body/projects/body-tracking.sb3)（拡張機能も一緒に読みこまれます。🏁 を押して、カメラを許可してください）
- ファイルは [projects/body-tracking.sb3](projects/body-tracking.sb3) です。

<iframe src="https://xcratch.github.io/editor/player#https://asondemita.github.io/xcx-ai-body/projects/body-tracking.sb3" width="540px" height="460px" allow="camera"></iframe>

カメラから少しはなれて、上半身がうつるように立ちましょう。「右手首」を「鼻」や「左ひざ」に変えたり、スプライトのコスチュームをかえたりして、ためしてみましょう（場所を変えるときは、3 つのブロックの「右手首」を全部変えます）。

## うまく動かないとき

- **「みつかった」がずっと false のまま**
  - 「体をみつけはじめる」を実行しましたか。このブロックを実行するまで、何もみつけません。
  - 最初の 1 回は、プログラムとモデル（合わせて約 21MB）を読みこむので、数十秒かかることがあります。教室でいっせいに始めると、もっと時間がかかります。
  - 赤い停止ボタンを押したあとは、もう一度「体をみつけはじめる」を実行します。
  - 「体がみつかった」は true なのに「体の [右手首] がみつかった」が false のときは、その場所がカメラにうつっていません。カメラからはなれて、その場所がうつるようにします。
- **カメラの映像が出ない**
  - ブラウザのアドレスバーにあるカメラのマークから、カメラを「許可」にして、ページを読みこみ直します。
  - ほかのタブやアプリ（ビデオ通話など）がカメラを使っていたら、そちらを閉じます。
- **しばらく待っても動かない**
  - ページを読みこみ直して、もう一度ためします。
  - 学校のネットワークでは、フィルタリングでプログラムやモデルが止められていることがあります。この拡張機能のプログラムとモデルは、すべて `asondemita.github.io` から読みこみます。このサイトが開けるか、先生に確かめてもらってください。

## 開発者向け

### 必要なものをインストール

```sh
npm install
```

### 開発環境の準備

`scratch-vm` のフォルダを指定して実行します（`src/vm/extension-support` と `src/vm/util` へのリンクを作ります）。

```sh
npm run setup-dev -- ../scratch/scratch-vm
```

### ビルド（モジュールにまとめる）

```sh
npm run build      # 1回だけビルド
npm run watch      # 変更を見張って自動でビルド
```

### テスト

```sh
npm run test
```

### WASM とモデル（同梱しているもの）

学校のフィルタリングで CDN が止められても動くように、検出に使うファイルはすべて `dist/` に入れてあり、拡張機能のモジュールと同じ場所から読みこみます。

| 場所 | 中身 |
|---|---|
| `dist/tasks-vision-{バージョン}/wasm/` | `@mediapipe/tasks-vision` の WASM（`node_modules` からのコピー、4 個で約 29MB） |
| `dist/models/pose_landmarker_lite.task` | 体の検出モデル（MediaPipe Pose Landmarker lite、約 6MB） |

```sh
npm run bundle-assets   # WASM をコピーし、モデルがあることを確かめる
```

モデルはリポジトリに入れてあり、このスクリプトでは取りよせません。
モジュールを `https://…/dist/aiBody.mjs` や `https://…/dist/1.2.3/aiBody.mjs` から読みこむと、その `dist/` の中を見に行きます。`dist/` のない場所から読みこんだときは、公開先（`asondemita.github.io`）のものを使います。

### MediaPipe の統計の送信を止めていること

`@mediapipe/tasks-vision` 1.3.0 は、検出器の種類や処理時間などの統計を 1 分ごとに Google のサーバへ送る作りになっています（映像は含みません）。
この拡張機能は公開先のほかのホストと通信しない決まりなので、ビルドのとき（`scripts/rollup.config.mjs` の `no-metrics`）に、まとめこむライブラリから統計をためる所・送るタイマー・送り先を取りのぞいています。
ライブラリが変わって書きかえが当たらなくなったときは、ビルドが失敗します。送り先の文字列がビルド結果に残っていないことは、テストでも確かめています。

### MediaPipe のバージョンを上げるとき

`@mediapipe/tasks-vision` の JavaScript は `dist/aiBody.mjs` にまとめてあり、WASM は同じバージョンのものを `dist/tasks-vision-{バージョン}/wasm/` から読みこみます。
`package.json` のバージョンと、`src/vm/extensions/block/index.js` の `TASKS_VISION_VERSION` を同じ値にそろえ、`npm run bundle-assets` を実行してください（そろっていないとき、WASM が足りないときはテストが失敗します）。
古いバージョンの WASM のフォルダは、前の版のモジュール（`dist/{バージョン}/`）が使うので消さないでください。

### サンプルプログラムを作り直すとき

`projects/body-tracking.sb3` は `python3 scripts/make-sample-project.py` で作っています。ブロックの名前を変えたときは作り直してください（サンプルが今のブロックだけを使っているかは、テストで確かめています）。

### ブロックの画像を作り直すとき

`images/` にあるブロックの画像は `npm run capture-blocks` で作っています（Google Chrome が必要です）。ヘッドレスの Chrome で Xcratch のエディタを開き、手元の `dist/` と `projects/` を読みこませて、ブロックを 1 つずつ切り出します。ブロックの名前やサンプルプログラムを変えたときは、`npm run build` のあとに作り直して、README の `<img>` も出力された行に合わせて直してください。

`images/ogp.png` は、ページを共有したときに出る画像（og:image）です。拡張機能のアイコン（`entry-icon.svg`）を 1200×744 の PNG にしたもので、`_config.yml` で指定しています。アイコンを変えたときは、この PNG も作り直してください。

### バージョンアップと公開

`npm version patch`（または `minor` / `major`）でバージョンを上げると、ビルド・`dist/{バージョン}/` の作成・`dist/versions.json` の更新・コミット・タグ付けが自動で行われます。
そのあとタグ（`vX.Y.Z`）を push すると、GitHub Actions が `dist/`・`projects/`・`images/`・`README.md`・拡張機能のアイコン（`entry-icon.svg`）を GitHub Pages に公開します。

```sh
git push origin main
git push origin vX.Y.Z
```

## ライセンスと出典

- [MediaPipe](https://github.com/google-ai-edge/mediapipe)（Apache License 2.0）の `@mediapipe/tasks-vision` と、Google が公開している検出モデル（Pose Landmarker）を使っています。WASM とモデルは `dist/` に同梱して再配布しています。モジュールにまとめた `@mediapipe/tasks-vision` は、上に書いたとおり統計の送信を取りのぞいてあります。
- MediaPipe は Google LLC の商標です。この拡張機能は Google が作ったものではありません。

## ホームページ

[https://asondemita.github.io/xcx-ai-body/](https://asondemita.github.io/xcx-ai-body/)
