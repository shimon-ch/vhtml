# ADR-0038: npm に 0.1.0 を公開し、以後は Trusted Publishing で出す

- 状態: 採択（ADR-0027 を置換）
- 日付: 2026-12-24

## 文脈

ADR-0027 は、別のリポジトリに利用者がいないことと、公開の準備が済んでいないことを理由に、npm への公開を見送った。所有者は npm に公開すると決めた。時期は所有者が後で決める（2026-12-25 時点では、どのパッケージも公開していない）。名前は ADR-0036 で確定している。

npm の公開の条件（2026-12-24 に npm の文書で確認）:

- 公開には、2 要素認証か、2 要素認証を迂回する設定の granular access token が要る（[Requiring 2FA](https://docs.npmjs.com/requiring-2fa-for-package-publishing-and-settings-modification/)）。迂回するトークンでの直接の公開は、2027 年 1 月ごろに廃止の予定（[GitHub Changelog 2026-07-08](https://github.blog/changelog/2026-07-08-npm-install-time-security-and-gat-bypass2fa-deprecation/)）
- Trusted Publishing（OIDC）なら、CI はトークンを持たずに公開でき、公開リポジトリからの公開には来歴（provenance）が自動で付く（[Trusted publishing](https://docs.npmjs.com/trusted-publishers/)）
- `npm trust` で登録するには、パッケージが npm に既に存在していなければならない（[npm-trust](https://docs.npmjs.com/cli/v11/commands/npm-trust/)）

## 決定

- `@shimon-ch/vhtml-vite`、`@shimon-ch/vhtml-css`、`@shimon-ch/vhtml-elements` を 0.1.0 から公開する
- 3 つのパッケージの版は揃える
- 初回だけ、所有者が手元から 2 要素認証で公開する。その後に各パッケージへ Trusted Publishing を登録する
- 2 回目からは、版と同じ名前のタグ（`v0.1.1` など）の push で `publish.yml` が公開する
- 公開の権限（`id-token: write`）を持つジョブでは、包み済みのファイルを公開するだけにする。リポジトリのコードと依存は、権限のない別のジョブで動かす
- `@shimon-ch/vhtml-vite` は `prepack` でビルドする
- `@shimon-ch/vhtml-elements` の包みからテストを外す。`spec.md` は使い方の文書なので入れる

## 理由

- 長く生きるトークンをリポジトリに置かずに済む
- elements は css の版に依存し、テンプレートの記法は vite の版に依存する。版を揃えれば、組み合わせを利用者が調べなくてよい
- 1.0 より前なので、記法と参照名をまだ変えられる

## 却下した選択肢

- granular access token を CI に置く: 直接の公開が廃止の予定で、漏れたときの害も大きい
- 初回も CI から出す: 登録の前にパッケージが要る
- GitHub Packages、git からの直接の導入（ADR-0027 の候補）: 所有者が npm を選んだ

## 影響

- 公開したアカウントの名前とメールアドレスが、npm で誰でも読める。公開されてもよいアドレスで登録する
- `publish.yml` を改名すると、npm 側の登録をやり直す必要がある
- 初回を公開したら、README と見本サイトのトップページにある「まだ公開していない」を消す
