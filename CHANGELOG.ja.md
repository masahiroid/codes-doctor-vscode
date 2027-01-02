# 更新履歴 (Changelog)

Codes Doctor モノレポ（`@codes-doctor/engine`、`codes-doctor` CLI、および `codes-doctor` VS Code 拡張機能）の更新履歴です。

- English: [CHANGELOG.md](CHANGELOG.md)
- 日本語: [CHANGELOG.ja.md](CHANGELOG.ja.md)

---

## 7.11.0

- **他のファイルにある Express のハンドラー**: プロジェクト内の別ファイルから import / require した関数（`router.get('/orders/:id', orders.getOrder)`、既定のエクスポートを含む）、関数を返す関数（`app.get('/basket/:id', retrieveBasket())`）、ラッパーに渡した関数（`asyncHandler(getOrder)`、インラインの関数も可）に、ルートを付けます。Juice Shop のハンドラーも、メソッドとパス付きで一覧に出るようになりました。
- **アクションの外に書いた Laravel の認可**: コントローラーのコンストラクターの `authorizeResource(Order::class, 'order')` と `middleware('can:view,order')->only('show')`、リソースの `middlewareFor('show', 'can:view,order')`、ルートのオブジェクトをログイン中のユーザーと照合するフォームリクエストの `authorize()` を、所有者照合として扱います。アクションのすべてのルートのパスパラメータを対象にしている場合だけです。
- **Laravel のルート**: コントローラーを文字列で指定した `Route::resource`、`only` と `except`（オプション・メソッドチェーン）、入れ子のリソース（`photos.comments`）、`Route::match` を読み取ります。
- **Next.js**: NextAuth のセッション（`session.user`、`getServerSession()`）をログイン中のユーザーとして扱います。指定されたIDを同じファイルの関数に渡す `if` は、その関数がIDとログイン中のユーザーの両方で絞り込んで問い合わせるとき、所有者照合として扱います。
- **評価基盤**: コミットを固定した普通の実プロジェクト3件もCIで測定します。所有者照合（BOLA）の結果は、Laravel RealWorld が本物0・誤検知8、NestJS RealWorld が本物4・誤検知8、Next.js の taxonomy が本物0・誤検知0です。誤検知16件は、すべて公開データの参照か、公開データに対する本人の操作です。Juice Shop と DVWA の結果は変わりません。

## 7.10.1

- 依存パッケージ: エンジン・CLI・拡張機能の minimatch を 11.0.33、@isaacs/nonrecursive-glob-match を 1.1.15 に更新（@typescript-eslint/typescript-estree とパッケージ作成ツール @vscode/vsce 経由）。GHSA-p9q2-3w37-w9wr（パターンのコンパイル時のCPU枯渇）、GHSA-x3pc-7mcg-p4r2 と GHSA-69rp-mmxg-f33g（キャッシュによるメモリ枯渇）への対応です。vsce の override は ^11.0.25 以上にしました。
- **セキュリティの強化**（CodeQL の指摘）: レポートのコピーボタンは、Webview 自身のオリジンからの結果だけを受け付けます。保存済みレポートのスクリプトは、バックトラックする正規表現を使わずに探します。LLM の結果をレポートへ保存するとき、読み込み前のファイルの存在確認をやめました。
- **GitHub Actions**: このリポジトリのワークフローで使う第三者のアクションをコミットで固定しました（azure/login 3.1.1、dependabot/fetch-metadata 3.1.0）。公開しているアクションは actions/setup-node v7 を使います。

## 7.10.0

- **Laravel のコントローラー単位のグループ**: `Route::controller(OrderController::class)->group(...)` の中で文字列で指定したアクション（`Route::get('/orders/{order}', 'show')`）を、グループのコントローラーに対応づけます。
- **Laravel のルートの認可**: ルートまたはグループに付いた `can` ミドルウェア（`->can('view', 'order')`、`->middleware('can:view,order')`、`'middleware' => 'can:view,order'`）を、アクションのすべてのルートでパスパラメータを指定しているとき、所有者照合として扱います。根拠はルートファイルの該当行です。クラス名の指定（`->can('create', Order::class)`）は扱いません。`scopeBindings()` は、親もクライアントが選ぶため、所有者照合として扱いません。
- **名前で登録した Express のハンドラー**: `router.get('/orders/:id', auth, getOrder)` の `getOrder` が同じファイルの最上位で定義されているとき、ルートを付けます。測定結果（Juice Shop・DVWA）は変わりません。

## 7.9.1

- 依存パッケージ: パッケージ作成ツール @vscode/vsce が使う parse5 を 8.1.1 に更新（GHSA-wp8c-jm64-5g84、下位サロゲートの不正な組み合わせによるサービス拒否）。8.1.1 は vsce の指定範囲 ^8.0.1 に含まれるため、override は不要です。
- 依存パッケージ: エンジンの es-toolkit を 1.54.0 に更新（GHSA-mc5p-3gj7-h877、`compat` の `template` のオプションによるコード注入。mermaid 経由）。

## 7.9.0

- **ルートの接頭辞**: Laravel の `Route::prefix('admin')->group(...)` と `Route::group(['prefix' => 'admin'], ...)` の中のルートに、グループの接頭辞を付けます（入れ子のグループを含む。文字列リテラルでない接頭辞は `*` と表示）。NestJS のコントローラーには、プロジェクトで `app.setGlobalPrefix('api')` が1つだけ、`exclude` の指定なしの文字列リテラルで書かれているとき、その接頭辞を付けます。
- **Laravel の暗黙のモデル結合**: クラス型で、ルートのパスパラメータと同名のアクションの引数（`/orders/{order}` の `show(Order $order)`。`{order:slug}` も対象）を、クライアントが指定したオブジェクトの取得として扱います（位置は引数の行）。アクション内に所有者照合（`$this->authorize(...)`、ログイン中のユーザーとの比較）がなければ「所有者照合なし」と判定します。ベンチマーク（Juice Shop・DVWA）の結果は変わりません。
- 依存関係: engine・CLI・拡張機能で semver を 7.8.6 に更新しました（GHSA-rfgr-cjwv-66j6。範囲指定の解析のReDoS。@typescript-eslint/typescript-estree 経由）。picomatch（GHSA-fc5q-39xc-vjpf）の許可リストの項目を削除しました。OSV がこの勧告を2026-11-18に取り下げたためで、許可リストは空になりました。

## 7.8.1

- 依存関係: パッケージ作成ツール `@vscode/vsce` が使う minimatch を、npm の overrides で 11.0.12 にしました（vsce の最新の安定版 4.1.1 は ^10.2.6 を要求したまま）。vsce が呼ぶのは `minimatch(path, pattern, { dot: true })` だけで、11.x でも変わらず、パッケージに含まれるファイルの一覧も同一です。GHSA-g3hv-75wg-m249 と GHSA-c859-jr93-m5j4 を解消し、許可リストの例外を削除しました。

## 7.8.0

- **ルート定義**: BOLA判定のエンドポイントに、ルート定義から読み取ったHTTPメソッドとパスを付けます。Express形式のインライン登録に加え、NestJS（`@Controller` と `@Get`・`@Post` など）、Next.js の Route Handlers（`app/**/route.ts` の `export function GET` など。パスはファイルの場所から決定）、Laravel（`routes/*.php` の `Route::get` 等の `[Controller::class, 'method']`・`'Controller@method'`・クロージャ、`Route::resource`・`Route::apiResource`。`routes/api.php` には `/api` を付与）に対応しました。ルート定義のある処理は、IDを読んでいなくても一覧に出ます。
- **所有者照合の判定**: NestJS の `@Param()` の引数と、名前がIDを表す `@Query()`・`@Body()` の引数、Next.js の Route Handler の第2引数（`{ params }`）、`searchParams.get('id')`、ルートのパスパラメータと同名の Laravel のアクションの引数を、リクエストで指定されたIDとして扱います。グループの接頭辞、NestJS のグローバル接頭辞、Laravel の暗黙のモデル結合は追跡しません。ベンチマーク（Juice Shop・DVWA）の結果は変わりません。

## 7.7.1

- 依存関係: engine・CLI・拡張機能で DOMPurify を 3.5.1（GHSA-hrxw-jjj6-2g2j。HTMLレポートで使用）、minimatch を 11.0.12（GHSA-3924-r96c-gp9w。@typescript-eslint/typescript-estree 経由）に更新しました。

## 7.7.0

- **CWE**: セキュリティルールと検出結果にCWE番号を付けるようにしました。ルールのCWEは、任意項目 `cwe` で宣言したものと、検出器から決まるもの（組み込みの危険箇所: コマンド実行 CWE-78、SQLインジェクション CWE-89、NoSQLインジェクション CWE-943、コード実行 CWE-94、パストラバーサル CWE-22、SSRF CWE-918、XSS CWE-79。所有者照合の判定 CWE-639）を合わせたものです。監査レポート（JSON・CSV）と管理表の最後の列に出ます。`analyze` のデータフロー検出にも `cwe` が付きます。
- **CLI**: `codesdoctor audit --cwe <list>` で、注意喚起のCWEに該当するルールだけを点検できるようにしました（例: `--cwe CWE-89,CWE-78`）。CWEのないルールは対象外になり、対象外のルールの証跡はそのまま残ります。MCP の `get_taint_flow` は各検出の `cwe` を返し、`cwe` で絞り込めます。
- **依存関係**: GHSA-c859-jr93-m5j4（`minimatch.escape()`）は、パッケージ作成ツール `@vscode/vsce` だけが使う `minimatch` 10.2.6 が対象です。vsce の最新の安定版は修正版の 11.x を受け入れません。vsce は `escape()` を呼ばないため、GHSA-g3hv-75wg-m249 と同じ期限で許可リストに加えました。engine・CLI・拡張機能が使う `minimatch` 11.0.9 は対象外です。

## 7.6.1

- 依存関係: `@typescript-eslint/typescript-estree` を 8.74.0 に更新。`minimatch` 11.0.9 を使うようになり、engine・CLI・拡張機能で GHSA-g3hv-75wg-m249 を解消しました。許可リストの例外は、パッケージ作成ツール `@vscode/vsce` が使う `minimatch` 10.2.6（修正版を受け入れる安定版がまだない）だけに絞りました。`picomatch` の例外は typescript-estree 8.74.0 で再確認しました。

## 7.6.0

- **SBOM**: プロジェクトが宣言する実行環境のバージョンをSBOMに追加。`package.json` の `engines.node`、`.nvmrc`、`.node-version`、`composer.json` の `require.php`、`.python-version`、`go.mod` の `go`/`toolchain`、プロジェクト直下の Dockerfile の `FROM`（公式の `node`・`php`・`python`・`golang`・`ruby`・`openjdk`・`eclipse-temurin` イメージは言語のバージョンも）を読みます。宣言された値をそのまま、宣言したファイルと行とともに記録します。実際に動いているバージョンではなく宣言値です。ビルド引数を使うイメージ、ステージ名、`scratch` は対象外です。レポートと、CycloneDX（container/framework のコンポーネントと `codesdoctor:source` プロパティ）・SPDX の出力に含み、依存関係の件数は変わりません。
- **依存関係**: `@vscode/vsce` の開発依存 `@azure/identity` を 4.14.1、`@azure/msal-node` を 7.2.3 に更新し、GHSA-xcx6-jx8p-x3h5 を解消。許可リストの例外を削除しました。

## 7.5.0

- **CLI**: AIエージェント向けに stdio の MCP（Model Context Protocol）サーバー `codesdoctor mcp` を追加。Claude Desktop、Claude Code、Cursor などから使え、ツール `analyze`・`get_taint_flow`・`get_god_classes` で、スコア、入力元から危険な処理までの経路（ファイル・行・コード）付きのセキュリティ検出、God Class を返します。解析できるのはサーバーのルート内のフォルダだけで、ソースコードはPCの外へ送りません。

## 7.4.0

- **CLI**: 配信セキュリティルールでフォルダを点検する `codesdoctor audit` を追加。ターミナルやCIから実行でき、監査レポート（JSON・CSV）、注意喚起の点検提出用の管理表（CSV・Excel）を出力し、点検の証跡（`evidence.json`。security-rules の `rules.py` と同じ形式・判定条件）を作成・検証。`--check` と `--fail-on-findings` で終了コードを制御。
- **ルール更新**: CLIと拡張機能で新しいルールをキャッシュと比較し、追加・変更・削除されたルールと修正版の公開（`fix_status: released`）を通知。変更されたルールの証跡は未着手に戻す。
- **拡張機能**: セキュリティ監査レポートの出力で、管理表もCSVとExcelで出力。
- **エンジン**: ルールの取得・走査・監査レポートを拡張機能からエンジンへ移し、拡張機能とCLIで同じ処理を使うように変更。

## 7.3.3

- Dependency update: Bump the minor-and-patch group across 1 directory with 3 updates

## 7.3.2

- **CLI**: 指定した重大度以上のコード・依存関係の検出で CI を失敗させる `--fail-on <severity>` を追加。依存関係スキャンが完了しない場合も失敗し、`--allow-incomplete-scan` で無効化可能。`action.yml` に `fail-on` 入力を追加。
- **エンジン**: 脆弱性スキャンに `incomplete` を記録し、ロックファイルなしや `npm audit` エラーを、Trivy 利用時も含めて脆弱性 0 件として扱わないよう修正。
- **リリース**: 定期実行と Dependabot の実行では npm に公開しないよう変更。手動実行では `next` タグで公開可能。
- **ドキュメント**: 未公開の `@codes-doctor/cli` の案内を `codesdoctor` に修正。

## 7.3.1

- **CLI**: リリースワークフローから Trusted Publishing で npm に `codesdoctor` として公開。`codes-doctor` はコマンドの別名として維持。
- **GitHub Action**: ソースからビルドせず対応する npm リリースを実行するよう変更。入力を安全に渡すよう修正し、`min-security` と `min-debt` を追加。
- **エンジン**: ファイル走査でシンボリックリンクをスキップし、リンクのループや切れたリンクで解析が中断しないよう修正。

## 7.3.0

- **NoSQLインジェクション検出の導入**: JavaScript/TypeScript、PHP、Python、Go、Java のデータフロー解析（Taint Flow）に NoSQL インジェクション判定を追加。MongoDB等の `$where`、`find`、`findOne`、`aggregate`、`updateOne`、`deleteMany` 等へ未サニタイズの外部入力が渡る経路を決定論的に追跡し、正確な入力元と到達行を提示。
- **配信セキュリティルールの対象言語拡大**: 配信ルール（`detect: { type: 'taint' }`）による汚染解析を、TS/JS/PHP に加え Python、Go、Java、C#、Rust、C++ へ開放。
- **ワークスペース走査対象の拡大**: 拡張機能のセキュリティ走査対象（`SCAN_GLOB`）に Python (`.py`)、Go (`.go`)、Java (`.java`)、C# (`.cs`)、Rust (`.rs`)、C/C++ (`.c`, `.cc`, `.cpp`, `.h`, `.hpp`) を含め、多言語プロジェクトでのルール点検を可能に改善。

## 7.2.6

- **ドキュメント・エージェント連携ガイドの拡充**: `AI_INTEGRATION.ja.md` および `AI_INTEGRATION.md` に、Claude Code（ターミナルCLI）および Google Cloud Code（Gemini Code Assist）との連携マニュアルを追記。エディタ外の自律エージェントで利用する3つの手順（ワンクリックプロンプト連携、CLI直接実行、`CLAUDE.md`）を解説し、プロジェクト直下に `CLAUDE.md` を追加。

## 7.2.5

- **CIアクションとランナー除外対応**: 任意のリポジトリから GitHub Actions 経由で呼び出し可能な複合アクション（`action.yml`）を追加。`fileWalker` においてランナー・キャッシュ用ディレクトリ（`.codes-doctor*`）を自動的にスキャン対象外とする除外設定を追加。

## 7.2.4

- **技術的負債解消・神クラスのリファクタリング**: `FindingsTreeDataProvider` からアイテム描画・階層生成処理を分離して責務を限定（God Score: 27 → 19）。テイント解析エンジン内の `FlowAnalysis` からフロー収集・重複排除・サマリー追跡責務を `FlowCollector` へ分離（God Score: 45 → 38、プロジェクト平均God Score: 30 → 22に改善、テクニカルデットスコア: 85 → 86/100へ向上）。
- **セキュリティルールの偽陽性低減**: サプライチェーン、AI修正プレビュー、コメント除外処理における `RegExp.prototype.exec` 呼び出しを `String.prototype.match` へ置き換え、シェルコマンド実行（Command Injection）パターンの誤検知を解消。

## 7.2.3

- **AIエージェント向け確定型プロンプト出力機能**: 外部LLM APIを一切呼び出すことなく、静的解析結果（God Class、肥大化メソッド、循環参照チェーン、テイントフロー脆弱性など）からAIエージェント用の指示プロンプトをワンクリックで生成・コピーできる機能を追加（コマンド `codeDoctor.copyAiAgentPrompt`、チャット `@codedoctor /prompt`、ダッシュボードの「AIエージェント用プロンプトをコピー」ボタン）。GitHub Copilot、Claude Code、Antigravity、Codex等の各種AIにそのまま渡して即座に技術負債解消に着手可能。

## 7.2.2

- **依存ライブラリの更新**: モノレポ各パッケージの依存関係を最新のマイナー・パッチバージョンに更新（`@azure/identity` 4.14.0, `@azure/msal-browser` 5.26.0, `@azure/msal-common` 16.14.3, `open` 11.0.4, `qs` 6.16.1, `es-toolkit` 1.53.0, `cytoscape` 3.34.4）。
- **サプライチェーン・セキュリティ検証**: 全パッケージのレジストリ署名、アテステーション、未許可スクリプトの不在、および OSV / npm audit による脆弱性監査を検証済み（`npm run verify:deps`）。

## 7.2.1

- **内部構造の改善**: 動作を変更することなく4つのモジュールの責務を分離。
  - コマンドハンドラーからワークスペース解析とAPIキー管理を分離
  - セキュリティスコア算出処理から脆弱性検知ロジックを分離
  - セキュリティルールコントローラーから監査レポート出力を分離
  - 概要セクションからモジュール結合度レポートセクションを分離
  - 事前に特性テストを追加し、レポートとセキュリティスコアの出力をバイト単位で一致確認済み。

## 7.2.0

- **ファイル間のデータフロー追跡**: ワークスペース全体の全関数概要を事前に作成し、相対パスの `import` / `require` およびプロジェクト固有の命名関数への呼び出しを接続。別ファイルへのフローは呼び出し元で検知され、他ファイルの行番号を含む経路情報が Problems パネルやホバーに表示されます。
- **オブジェクトレベルの認可不備（BOLA / IDOR）検出**: リクエストされた ID を使ってオブジェクトの参照・変更・削除を行うすべてのハンドラーを静的走査。「所有者チェックなし」「所有者フィールドによる絞り込み（値の出所を確認要）」「所有者チェックあり」の3段階で判定・レポート。ダッシュボードおよび監査レポート（CSV列: `endpoints_missing`, `endpoints_unverified`, `endpoints_checked`）に出力。
- **エンジン改善**: オブジェクトリテラルのショートハンド（`{ id }`）の汚染追跡、引数として渡されたコールバック自体の誤検知を防止。
- **依存関係監査**: `npm audit` を `OSV` チェックと同じレビュー済み許可リスト（`security/osv-allowlist.json`）と同期。
- **ベンチマークに BOLA を追加**: OWASP Juice Shop および DVWA のベンチマーク検証を継続実施。

## 7.1.2

- **ビルド・リリース検証の強化**: Node.js 24 以上必須化。`node_modules` と `package-lock.json` の不整合検知、レジストリ署名検証、インストールスクリプトの明示的許可設定（`allowScripts`）、`npm audit` / OSV による依存関係監査を CI とリリースで自動化。

## 7.1.1

- **不具合修正**: ジェネリクス付きアロー関数（`<T>(value: T) => value`）を含む TypeScript ファイルでパースが失敗し解析から除外されていた問題を修正。JSX を許可されたファイル種別でのみ有効化。
- **レポートライブラリの更新**: DOMPurify 3.4.17、Chart.js 4.6.1、Mermaid 12.2.0、marked 18.1.1。
- **CLI の Node.js 24 以上への更新**（Node.js 20 の EOL に対応）。

## 7.1.0

- **同一ファイル内の関数を跨ぐデータフロー追跡**: ヘルパー関数内の危険な処理に到達する引数や、戻り値を通じて伝播する外部入力を呼び出し元から追跡。
- **バリデーション・ガード節の認識**: `if (!valid($x)) exit;` などのガード節や型検証関数（`is_numeric`, `Number.isInteger`, `validator.is*`, 正規表現等）による無害化を認識。
- **SQLエスケープの文脈判定**: 引用符（クォート）外のSQL文字列連結はエスケープされていても危険として検知。

## 7.0.0

- **セキュリティルールセットの同期機能**: 公開リポジトリ（`masahiroid/security-rules`）からルールパックを同期し（SHA-256 検証・オフラインキャッシュ）、点検手順と管理表番号付きで走査・JSON/CSV 監査レポート出力。
- **配布ルールの決定論的検知**: `detect: { type: taint }` ルールでエンジンの汚染解析を実行し、SQL・OSコマンド・コード実行・SSRF に届く外部入力を確実に抽出。

## 6.0.5

- 英語および日本語 README を 6.x の最新機能（エディタ診断、Git変更解析、VS Code AI、チャット、AI修正プレビュー、設定一覧）に合わせて刷新。

## 6.0.4

- 型定義ファイル（`*.d.ts`）、圧縮・バンドル済みファイル（`*.min.js`, `*.bundle.js`）、ソースマップ、ビルド成果物を解析対象から除外。
- コンパイル出力 `lib/` ディレクトリの自動除外、サブディレクトリの `.gitignore` 反映。
- 巨大ファイルに対する生 AST 出力サイズの上限ガードを追加し、レポートの肥大化とブラウザの応答停止を防止。
- レポート表示時のエラーハンドリングとエディタ内表示への安全なフォールバックを追加。

## 6.0.3

- README に OpenSSF Best Practices バッジを追加。

## 6.0.2

- セキュリティ課題および脆弱性一覧テーブルを重大度順（Critical 優先）にソート。重大度チェックボックスフィルターおよび「全件表示」ボタンを追加。

## 6.0.1

- `SECURITY.md`、`CONTRIBUTING.md`、および CodeQL コードスキャンワークフローを追加。
- ダッシュボードのブラウザテストを拡充。

## 6.0.0

- **VS Code 組み込み AI (vscode.lm)** に対応。GitHub Copilot などの利用可能モデルを API キー設定不要で利用可能に。
- **@codedoctor チャット参加機能**: `/analyze`、`/security`、`/refactor`、`/fix` を提供。
- **1クリック AI Fix 差分プレビュー & 適用**: 左右の差分エディタで修正案を確認し、ワンクリックで適用可能に。

## 5.0.0

- **Analyze Git Changes コマンド**: 変更ファイル（未コミットまたは直前コミット）に対象を絞った高速解析。
- **インライン無視コメントの対応**: `code-doctor-ignore-next-line` 等とクイックフィックス。
- ファイル保存時の即時反映および自動バックグラウンド解析（`codeDoctor.analyzeOnSave`）。

## 4.0.0

- **Tree-sitter による構文解析の拡張**: Python、Go、Java、C#、Rust、C++ を完全パース。
- **誤検知の大幅削減**: コメントや文字列内の一致を無視、定数のみのコマンド実行を安全と判定。
- **テストコードの自動認識**: テストファイル内の指摘を識別し、スコア減点を防止。
- **レポートとダッシュボードのデザイン刷新**: パステル調・ダーク/ライト対応。
- **汚染解析（Taint Analysis）の導入**: 入力から危険な処理までの経路を追跡。

## 3.0.0

- モノレポ統合（`packages/engine`、`packages/cli`、`packages/vscode`）。
- 終了コードで品質ゲートを判定するスタンドアロン CLI `codes-doctor` の追加。

## 2.0.0

- 日英両言語の利用マニュアル作成。
- 全言語対応の AST タブ。
- 脆弱性スキャンのシェルインジェクション脆弱性を修正・堅牢化。

## 1.0.0

- 初回公開リリース。
- プロセス完結型解析エンジン（God Class、技術的負債、セキュリティ、依存グラフ、SBOM、LLMレビュー）。
