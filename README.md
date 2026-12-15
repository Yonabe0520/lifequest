# LifeQuest

現実世界の自分を育てる、iPhone向けの個人用RPGです。日常の行動をクエストとして記録し、プレイヤーとライフステータスを育てます。

## Macで試す

ターミナルでこのフォルダを開き、Macにある Python 3 で起動します。パッケージの追加は不要です。

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

ブラウザで [LifeQuestを開く](http://127.0.0.1:8765/) を選びます。終了はターミナルで Control+C です。同じブラウザとURLで開くと、前回のデータを引き継ぎます。

## iPhoneで使う

iPhoneからアクセスできるHTTPSの静的ホスティングに、HTML、JavaScript、マニフェスト、Service Worker、アイコン2枚を同じ階層で配置します。無料枠のある静的ホスティングを選べる構成です。サーバー処理や有料APIは不要です。Safariで公開URLを開き、共有メニューから「ホーム画面に追加」を選びます。初回はオンラインで開いてください。

保存先はブラウザのローカルストレージです。端末やURLを変える際は、設定の「バックアップ出力」でJSONを保存し、新しい環境で「復元」を使います。復元すると現在のデータが置き換わります。個人のバックアップJSONは公開フォルダやGitの外に保管してください。

## AndroidのAPKを作る

Android版はWeb版と同じ画面とロジックを同梱し、初回起動からオフラインで使えます。Android 8以降に対応し、記録はアプリ内に保存されます。設定の「バックアップ出力」と「復元」ではAndroid標準のファイル選択画面が開きます。

このMacではJava 17とAndroid SDK 36を使ってビルドできます。プロジェクトのルートで以下を実行すると、APKをビルドし、このMacのLifeQuest専用鍵で署名できます。

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
android/gradlew --project-dir android :app:assembleRelease
lifequest_signing="$HOME/.android/lifequest-signing"
"$ANDROID_HOME/build-tools/36.0.0/apksigner" sign --v4-signing-enabled false \
  --ks "$lifequest_signing/lifequest.p12" --ks-key-alias lifequest \
  --ks-pass "file:$lifequest_signing/password" --out ../LifeQuest-Android.apk \
  android/app/build/outputs/apk/release/app-release-unsigned.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify ../LifeQuest-Android.apk
```

Android版を更新するときは、同じ署名鍵を使い `android/app/build.gradle` の `versionCode` を上げます。署名鍵とパスワードファイルはプロジェクトの外で保管します。

## この版を試す

1. ホームの目標カードを開きます。テンプレートを増やすときは「新しい目標を追加」を選びます。
2. 住環境では部屋を選び、アクションの行を押して達成します。全室を終えると維持ルーティンが使えます。
3. ダイエットでは毎日の体重を記録します。直近7日分の平均で短期目標を判定し、次の目標を自動表示します。
4. 目標・中目標の追加や調整は詳細画面の「編集」から行えます。従来の登録内容とチェックポイントは「クエスト」から確認できます。

ローカルと公開版は別々の端末内保存先です。公開版の記録をローカルで試すには、設定のJSONバックアップを復元します。設計は [DESIGN.md](DESIGN.md) を参照してください。

## 実装済み

- プレイヤーは200 XP、各ステータスは100 XPごとにレベルアップ。ステータスの名前・色・アイコンを編集でき、関連クエストを付け替えれば削除できます。
- メインは登録順に提示し、後回しも可能。サブは自由に選択。毎日・毎週（月曜開始）・一度だけに対応し、周期は日本時間で判定します。未達成によるXP減少はありません。
- 達成演出は3段階。効果音は個別に切り替え可能。直近7日のグラフ、履歴、6種類の実績、達成の取り消しに対応します。

## 今後の開発

1. iPhoneの実機でホーム画面からの起動、オフライン、ソフトウェアキーボード、効果音、バックアップの往復を確認する。
2. 日次・週次の境界とバックアップ互換性の回帰確認を整備する。
3. 称号の獲得条件・選択方法・表示位置を決めたうえで追加する。
4. 機能追加に合わせて画面、保存、クエスト判定を段階的に分割する。

## Git

`main` に元の試作品と引き継ぎ作業を別々のコミットで保存しています。`git status` で変更状況を、`git log --oneline` で履歴を確認できます。
