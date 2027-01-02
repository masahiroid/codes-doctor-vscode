# ロードマップ

Codes Doctor のセキュリティ点検機能の今後の計画です。7.0.0 で、配信ルール（[masahiroid/security-rules](https://github.com/masahiroid/security-rules)）によるデータフロー判定を導入しました。ここから、緊急の注意喚起に対して「コード上は大丈夫か」を、AIに頼らず決定論的に答えられるツールを目指します。

## 目指す姿

- 省庁やNICTの注意喚起が出たら、まずその緊急項目だけを点検できる。定常の全項目点検は、必要なときに個別に行う。
- 検出は、構文解析（AST）とデータフロー解析による決定論的な手法を中心にする。正規表現は補助にとどめる。
- 判定結果に、根拠（入力元から到達先までの経路、ファイルと行）を必ず付ける。判定できない項目は「未評価」「対象外」と明示し、「問題なし」に見せない。
- ソースコードをPCの外へ送らずに完結する。外部の脆弱性データベースへの問い合わせは任意とし、既定はオフにする。
- 同じ判定を、拡張機能とCLIの両方で使えるようにする。判定ロジックはエンジン（`packages/engine`）に置く。

## 7.0.0 の到達点と既知の限界

測定対象は OWASP Juice Shop（TypeScript）と DVWA（PHP）です。詳細は [packages/vscode/README.ja.md](packages/vscode/README.ja.md) にあります。

| 限界 | 影響 | 対応予定 |
| --- | --- | --- |
| 関数・ファイルをまたぐ流れを追跡しない | 「到達なし」が安全の証明にならない。サービス層での検証を見落とし、誤検知になる | 同一ファイル内は7.1.0、ファイルをまたぐ流れは7.2.0で対応（外部パッケージと名前の重複する関数は対象外） |
| `if` 条件による入力検証を認識しない | DVWA「impossible」の誤検知 | 7.1.0で対応 |
| BOLA（認可不備）を判定できない | A2B対策の中核項目が手動確認のまま | 7.2.0で対応 |
| エスケープ後に引用符なしで使うSQLを見逃す | DVWA「medium」の見逃し | 7.1.0で対応 |
| セッションやDBを経由した入力（二次的な流れ）を見逃す | DVWA「high」の見逃し | 検討 |
| NoSQLインジェクションが対象外 | Juice Shop のNoSQLの見逃し | 7.3.0で対応 |
| セキュリティルールの走査はTS/JSとPHPのみ | 他言語のプロジェクトは点検されない（件数は表示する） | 7.3.0で対応（Python, Go, Java, C#, Rust, C++へ開放） |

## 7.1 — 誤検知と見逃しを減らす（7.1.0で対応）

- **同一ファイル内で関数をまたぐデータフロー解析**: 引数と戻り値を通じて流れを追跡します。コントローラからヘルパー関数への受け渡しを含めます。
- **条件による検証の認識**: `is_numeric`、`ctype_digit`、`preg_match`、`Number.isInteger`、許可リストとの照合などで守られた分岐の中では、汚染を解除します。
- **SQLの文脈判定**: エスケープ関数を通っていても、引用符の外で使われていれば検出します。
- **評価基盤**: Juice Shop、DVWA、普通の実プロジェクト数件を固定の版で取得し、検出数・見逃し・誤検知をCIで回帰テストします。数値が悪化する変更はマージしません。

7.1.0の結果: 本物の検出 34→38件、誤検知 6→0件、既知の見逃し 7→3件（Juice Shop・DVWA）。評価基盤（`packages/engine/benchmark/security`）はCIで実行しています。普通の実プロジェクトは7.11.0で追加しました。

## 7.2 — BOLA（認可不備）の決定論的判定（7.2.0で対応）

- **ファイルをまたぐデータフロー解析**: import/require と PHP の include・クラス解決をたどり、ファイルをまたいで関数の要約をつなげます。サービス層やリポジトリ層での所有者照合を判定する前提になります。
- **入口の列挙**: Express、NestJS、Next.js（Route Handlers）、Laravel、素のPHPのルート定義をASTから抽出します。
- **否定条件**: 「リクエストのIDが、所有者照合を通らずにDB問い合わせへ届く」を判定します。所有者照合の例は、`session.userId` との比較、`where user_id = auth()->id()`、ポリシーやGuardです。
- **入口ごとの対策表**: エンドポイントごとに、認証・所有者照合・SQL・SSRF・コマンド実行を「確認済み/要確認/対象外」で一覧します。パネルとレポートの両方に出します。
- 配信ルールで、否定条件（`sanitizers_required` 相当）を書けるようにします。

7.2.0の結果: ファイルをまたぐ追跡（相対 import / require と、名前が一つに決まる関数・メソッド）と、BOLA判定（所有者照合あり / 所有者項目で絞り込み・要確認 / 所有者照合なし）を実装し、配信ルールの `detect: { type: object_access }` で使えるようにしました。BOLAの精度は DVWA で本物18・誤検知0、Juice Shop で本物10・誤検知15（公開データ8、ミドルウェアが設定する所有者5ほか）です。NestJS・Next.js・Laravel のルート定義の解析は7.8.0、グループの接頭辞と暗黙のモデル結合は7.9.0で対応しました。

## 7.3 — 構文パターン一致と対応言語の拡大（7.3.0で対応完了）

- **NoSQL**: MongoDBの `$where`、`find`、`findOne`、`aggregate`、`updateOne`、`deleteMany` 等のクエリ呼び出しを危険な処理（`NoSQL Injection`）として追加。JavaScript/TypeScript、PHP、Python、Go、Java の各フロー定義で外部入力の到達を決定論的に追跡。
- **対応言語の開放**: 配信セキュリティルールの汚染追跡（`detect: { type: 'taint' }`）を TypeScript/JavaScript/PHP だけでなく、Python、Go、Java、C#、Rust、C++ へ開放。拡張機能のファイル走査（`SCAN_GLOB`）も各言語のソースファイルへ拡大。
- **構文パターン一致（Semgrep相当）と複合条件**: メタ変数検索および複合否定条件は配信ルール仕様の拡張に合わせて継続拡張。

7.3.0の結果: NoSQL インジェクションの追跡を多言語でサポートし、Python/Go/Java 等の主要バックエンド言語へのセキュリティルール走査の全面開放を完了（全145件の単体・統合テストをパス）。

## 7.4 — 点検の運用と全社展開（7.4.0で対応）

1. **証跡の記録（evidence.json）**:
   - 項目ごとに「未着手 / 対応中 / 合格 / 要対応 / 対象外 / 手動確認済み」のステータス管理。
   - 判定の客観的根拠（該当コードのファイルパス・行番号・汚染経路）、点検担当者、判定日時を記録・保存。
   - [masahiroid/security-rules](https://github.com/masahiroid/security-rules) の `evidence.json` スキーマ仕様に準拠。
2. **管理表への出力（Excel / CSV 監査レポート）**:
   - 省庁・IPA・NICT 注意喚起の点検提出用フォーマット（分類、ルールID、項目名、対象ファイル・行、ステータス、是正要否）で CSV および Excel 形式で出力。
   - 式インジェクション（CSV Formula Injection）対策の自動エスケープを維持。
3. **CLI 監査コマンド（CI/CD 全社展開）**:
   - `codes-doctor` CLI から同一の配信ルールセットによる一括点検・合否判定（exit code 制御）を実行可能にし、エディタ外（ターミナルや CI パイプライン）で自動化。
   - 複数リポジトリ（基幹 API、Web、SSG 等）での GitHub Actions 連携と点検レポートの自動集約。
4. **ルール更新時の差分再点検と再通知**:
   - キャッシュ済みルールセットのバージョン更新（差分）を検知。
   - 事前公表（ドラフト）から修正版公開（`fix_status: released`）へ昇格した緊急項目をハイライト通知し、再点検を促すワークフロー。

7.4.0の結果:

- 配信ルールの取得・走査・監査レポートをエンジン（`packages/engine/src/securityRules`）へ移し、拡張機能とCLIで同じ判定を使うようにしました。
- CLIに `codesdoctor audit` を追加しました。監査レポート（JSON・CSV）、提出用の管理表（CSV・Excel）、証跡（`evidence.json`）の作成・更新と `--check` による検証、`--fail-on-findings` による合否判定を行います。
- 証跡は security-rules の `rules.py` と同じ形式・同じ判定条件です（`rule_sha256` は全17ルールで一致を確認）。ステータスは `pending`・`in_progress`・`pass`・`fail`・`not_applicable` の5つで、「手動確認済み」は手動確認の項目が `pass` のときの表示です。合格のステータスをツールが自動で付けることはありません。
- ルール更新時は、キャッシュとの差分（追加・変更・削除、`fix_status: released` への昇格）をCLIと拡張機能で通知し、変更された項目の証跡を `pending` に戻します。
- 未対応: security-rules のスキーマにはまだ `fix_status` がなく、現行の配信ルールでは昇格の通知は発生しません（スキーマ側の追加が必要）。複数リポジトリの結果を1つの管理表に集約する機能はなく、各リポジトリのCIの成果物として回収する運用です。

## 7.5 — MCP（Model Context Protocol）サーバー対応（7.5.0で対応）

- **Claude Desktop / Cursor / エージェント直接連携**: Codes Doctor を MCP サーバーとして起動できるようにします（`codes-doctor mcp`）。
- **提供するツール（Tools）**:
  - `analyze`: ワークスペース全体の静的解析とセキュリティ点検を実行
  - `get_taint_flow`: 検出された脆弱性の汚染データフロー（入力元から危険な到達先までの正確な行とコード）を取得
  - `get_god_classes`: リファクタリング対象の肥大化クラスと詳細メトリクスを取得
- **エージェント自律修正の確実化**: AI エージェントが当て推量ではなく、AST 構文解析とデータフロー追跡の客観的な事実に基づいてコードを修正・検証できるようにします。

7.5.0の結果:

- CLIに `codesdoctor mcp [root]` を追加しました。stdio・改行区切りの JSON-RPC 2.0 で動き、MCPのSDKなど新しい依存パッケージは追加していません。
- ツールは `analyze`（スコア・重大度別の検出・God Class・循環依存・依存パッケージの脆弱性）、`get_taint_flow`（入力元・各ステップ・到達先のファイル・行・コード）、`get_god_classes` の3つです。解析結果はサーバー内に保持し、`refresh` を指定するまで再利用します。
- 解析できるのは起動時に指定したルート内のフォルダだけです（シンボリックリンクで外へ出る指定も拒否）。解析対象のフォルダにファイルを書き込まず、エンジンのログは標準エラーへ出します。
- 未対応: 配信セキュリティルールの点検（`audit`）と証跡の更新は MCP のツールにしていません。

## 7.6 — 実行環境のバージョンをSBOMへ（7.6.0で対応）

8.x の「実行環境のバージョン」を先行して実装しました。外部への問い合わせがなく、決定論的に判定できるためです。

7.6.0の結果:

- `package.json` の `engines.node`、`.nvmrc`、`.node-version`、`composer.json` の `require.php`、`.python-version`、`go.mod` の `go`/`toolchain`、プロジェクト直下の Dockerfile・Containerfile の `FROM` を読み、SBOMの「実行環境・ベースイメージ」に加えます。公式の言語イメージ（`node`・`php`・`python`・`golang`・`ruby`・`openjdk`・`eclipse-temurin`）は、タグから言語のバージョンも取り出します。
- 各項目に宣言箇所（ファイルと行）を付けます。値は宣言のままで、実際に動いているバージョンではありません。
- CycloneDX（`container`・`framework` と `codesdoctor:source` プロパティ）と SPDX の出力に含めます。依存関係の件数は変わりません。
- 未対応: ビルド引数（`ARG`）を使う `FROM`、サブフォルダの Dockerfile、`pyproject.toml` の `requires-python`、実行環境の脆弱性との照合。

## 7.7 — CWEとの対応づけ（7.7.0で対応）

8.x の「CWEとの対応づけ」を先行して実装しました。注意喚起のCWEから点検項目を選ぶ処理は、外部への問い合わせがなく、決定論的に判定できるためです。

7.7.0の結果:

- ルールのCWEを、配信ルールの任意項目 `cwe` と、検出器の種類から決めます。組み込みの危険箇所は、コマンド実行 CWE-78、SQL CWE-89、NoSQL CWE-943、コード実行 CWE-94、パストラバーサル CWE-22、SSRF CWE-918、XSS CWE-79、所有者照合（`object_access`）は CWE-639 です。独自の呼び出しパターンで書いた危険箇所からは、CWEを推定しません。
- `codesdoctor audit --cwe CWE-89,CWE-78` で、注意喚起のCWEに該当する項目だけを点検できます。CWEのない項目は対象外として扱い、「問題なし」とはしません。対象外の項目の証跡は消しません。
- 監査レポート（JSON・CSV）と管理表にCWE列を加えました。`analyze` のデータフロー検出と MCP の `get_taint_flow` にも `cwe` が付きます。
- 現行の配信ルール（security-rules 2.1.0）では、データフロー判定の4項目（SQL・コマンド/コード実行・SSRF）にCWEが付きます。手動確認の項目にはまだ付きません。
- 未対応: security-rules のスキーマにはまだ `cwe` がなく、ルール側で宣言できません（スキーマ側の追加が必要）。CVEからCWEを引く処理（NVD等の参照）は行いません。

## 7.8 — ルート定義の解析（7.8.0で対応）

7.2で未対応だった、NestJS・Next.js・Laravel のルート定義の解析です。

7.8.0の結果:

- エンドポイントに、ルート定義から読み取ったHTTPメソッドとパスを付けます。対象は、Express形式のインライン登録、NestJS の `@Controller` と `@Get` 等のデコレーター、Next.js の Route Handlers（`app/**/route.ts`、パスはファイルの場所から決定）、Laravel の `routes/*.php`（`Route::get` 等、`Route::resource`・`Route::apiResource`、`routes/api.php` の `/api`）です。ルート定義のある処理は、IDを読んでいなくても一覧に出ます。
- ルートで決まる引数を入力元として扱います。NestJS の `@Param()` と、名前がIDを表す `@Query()`・`@Body()`、Next.js の Route Handler の第2引数（`{ params }`）、ルートのパスパラメータと同名の Laravel のアクションの引数です。
- Juice Shop（Express）と DVWA（素のPHP）の測定結果は変わりません（どちらもこれらのフレームワークを使っていないため）。NestJS・Next.js・Laravel の実プロジェクトでの精度は未測定です。
- 未対応: `Route::prefix(...)->group(...)` の接頭辞、NestJS のグローバル接頭辞、変数経由のルート登録、Laravel の暗黙のモデル結合（`show(Order $order)`）。（変数経由の登録以外は7.9.0で対応）

## 7.9 — ルートの接頭辞と暗黙のモデル結合（7.9.0で対応）

7.8で未対応だった項目です。

7.9.0の結果:

- Laravel の `Route::prefix(...)->group(...)` と `Route::group(['prefix' => ...], ...)` の中のルートに、グループの接頭辞を付けます（入れ子を含む）。文字列リテラルでない接頭辞は `*` と表示し、推測しません。
- NestJS の `app.setGlobalPrefix('api')` を、プロジェクトで1つだけ、`exclude` の指定なしの文字列リテラルで書かれているときに付けます。それ以外（複数・変数・除外指定あり）は付けません。
- Laravel の暗黙のモデル結合（`/orders/{order}` の `show(Order $order)`、`{order:slug}` を含む）を、引数の行でのオブジェクトの取得として判定します。これまで「オブジェクトの取得なし」になっていた処理が、所有者照合の有無で判定されます。
- Juice Shop（Express）と DVWA（素のPHP）の測定結果は変わりません。Laravel・NestJS の実プロジェクトでの精度は未測定です。
- 未対応: 変数経由のルート登録、`Route::controller(...)->group(...)`、`scopeBindings()` による親子の絞り込み、ルートのミドルウェア（`->can(...)`）による認可。（`scopeBindings()` 以外は7.10.0で対応）

## 7.10 — コントローラー単位のグループとルートの認可（7.10.0で対応）

7.9で未対応だった項目です。

7.10.0の結果:

- Laravel の `Route::controller(OrderController::class)->group(...)` の中で、文字列で指定したアクション（`Route::get('/orders/{order}', 'show')`）を、グループのコントローラーのメソッドに対応づけます。
- Laravel の `can` ミドルウェア（`->can('view', 'order')`、`->middleware('can:view,order')`、グループの `middleware('can:...')`・`'middleware' => 'can:...'`）を、所有者照合の根拠として扱います。対象は、指定したモデルがルートのパスパラメータで、アクションのすべてのルートに付いている場合だけです。根拠として、ルートファイルの該当行を示します。クラス名の指定（`->can('create', Order::class)`）は、個々のオブジェクトの確認ではないため扱いません。
- Express形式で関数を名前で登録する書き方（`router.get('/orders/:id', auth, getOrder)`）に対応しました。対象は、同じファイルの最上位で定義された関数です。
- `scopeBindings()` は、子を親に結び付けるだけで、親もクライアントが選ぶため、所有者照合として扱わないことにしました。
- Juice Shop（Express）と DVWA（素のPHP）の測定結果は変わりません。Laravel・NestJS・Next.js の実プロジェクトでの精度は未測定です。
- 未対応: 他のファイルから読み込んだハンドラー（`router.get('/x', controller.getOrder)`）、実行時に組み立てたパス、`Route::resource` へのミドルウェア（`->middleware('can:...')`）のうちアクションごとに異なる指定、`authorizeResource` による認可。

## 7.11 — 他のファイルのハンドラーと実プロジェクトでの測定（7.11.0で対応）

7.10で未対応だった項目と、7.1から未着手だった実プロジェクトでの測定です。

7.11.0の結果:

- Express形式のルートを、別ファイルの関数（import / require、既定のエクスポート）、ハンドラーを返す関数（`retrieveBasket()`）、ラッパー（`asyncHandler(...)`）に対応づけます。Juice Shop のハンドラーにも、メソッドとパスが付くようになりました。
- Laravel の認可を、コンストラクターの `authorizeResource` と `middleware('can:...')->only(...)`、リソースの `middlewareFor`、フォームリクエストの `authorize()` からも読み取ります。根拠になるのは、アクションのすべてのルートのパスパラメータを対象にしている場合だけです。条件分岐の中の指定と、`return true;` を含む `authorize()` は根拠にしません。
- 測定で見つかった不足を補いました。文字列で指定したコントローラーの `Route::resource`、`only`・`except`、入れ子のリソース、`Route::match`、NextAuth のセッション、同じファイルの確認用の関数です。
- 実プロジェクト3件（コミット固定）を評価基盤に加えました。BOLAの結果は、Laravel RealWorld が本物0・誤検知8、NestJS RealWorld が本物4・誤検知8、taxonomy（Next.js）が本物0・誤検知0です。誤検知は、すべて公開データの参照か、公開データに対する本人の操作です。公開してよいデータかどうかは、コードからは判断できません。
- Juice Shop と DVWA の測定結果は変わりません。
- 未対応: コントローラーのインスタンスのメソッド（`new OrderController().show`）、`app.use('/api', router)` の接頭辞、実行時に組み立てたパス、別ファイルにある確認用の関数、Laravel の `HasMiddleware`（静的な `middleware()` メソッド）と PHP 属性による認可、NestJS の Guard。

## 8.x — 脆弱性情報との連携（検討）

- **CWEとの対応づけ**: 注意喚起やCVEに付いたCWEから、該当する検出ロジックを選びます。（CWEによる項目の選択は7.7.0で対応。CVEからCWEを引く処理は未着手）
- **脆弱性データベース**: NVD、OSV、JVN、CISA KEV の情報を、配信ルール経由で取り込みます。直接の問い合わせは任意にします（パッケージ名が外部に送られるため）。
- **バリアント分析**: 公表された修正差分から危険な書き方を抽出し、自分のコードに同じパターンがないかを構文で探します。
- **実行環境のバージョン**: PHP本体やNode本体のバージョン（`composer.json` の `require.php`、`Dockerfile` の `FROM` など）をSBOMに加えます。（宣言値の収集は7.6.0で対応。脆弱性との照合は未着手）

## 進め方の原則

- 各版で、検出できること・できないことを、測定結果とともにREADMEに書く。
- 誤検知の多い検出は出さない。決定論的に判定できない項目は、手動確認のチェックリストとして配信する。
- 配信ルールの形式を変えるときは、security-rules のスキーマ・README・テストを同時に更新し、旧版の拡張機能が壊れないことを確認する。
