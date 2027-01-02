# Changelog

## 7.11.0

- **Express handlers in other files**: a route names its handler when the function is imported or required from another project file (`router.get('/orders/:id', orders.getOrder)`, default exports included), returned by a factory (`app.get('/basket/:id', retrieveBasket())`), or passed through a wrapper (`asyncHandler(getOrder)`, also around an inline function). Juice Shop's handlers are now listed with their method and path.
- **Laravel authorization outside the action**: `authorizeResource(Order::class, 'order')` and `middleware('can:view,order')->only('show')` in the controller's constructor, `middlewareFor('show', 'can:view,order')` on a resource, and a form request whose `authorize()` checks the route's object against the signed-in user count as ownership checks. They must concern a path parameter of every route of the action.
- **Laravel routes**: `Route::resource` with the controller as a string, `only` and `except` (options or chained), nested resources (`photos.comments`) and `Route::match` are read.
- **Next.js**: NextAuth's session (`session.user`, `getServerSession()`) is the signed-in user, and an `if` that calls a function of the same file with the requested ID counts as an ownership check when that function looks the ID up together with the signed-in user.
- **Benchmark**: three ordinary projects pinned to a commit are measured in CI as well: Laravel RealWorld (0 true positives, 8 false positives), NestJS RealWorld (4 and 8) and the Next.js project taxonomy (0 and 0) for object access. All 16 false positives are public data, or actions of the signed-in user on public data. Juice Shop and DVWA are unchanged.

## 7.10.1

- Dependencies: minimatch 11.0.33 and @isaacs/nonrecursive-glob-match 1.1.15 in the engine, CLI and extension, through @typescript-eslint/typescript-estree and the packaging tool @vscode/vsce (GHSA-p9q2-3w37-w9wr, CPU exhaustion while compiling a pattern; GHSA-x3pc-7mcg-p4r2 and GHSA-69rp-mmxg-f33g, memory exhaustion through the caches). The vsce override now requires ^11.0.25.
- **Security hardening** (CodeQL findings): the report's copy buttons accept results only from the webview's own origin, and a saved report's scripts are located without backtracking regular expressions. Saving an LLM result into a report no longer checks for the file before reading it.
- **GitHub Actions**: third-party actions in this repository's workflows are pinned to a commit (azure/login 3.1.1, dependabot/fetch-metadata 3.1.0), and the published action uses actions/setup-node v7.

## 7.10.0

- **Laravel route controllers**: actions named by string inside `Route::controller(OrderController::class)->group(...)` (`Route::get('/orders/{order}', 'show')`) map to the group's controller.
- **Laravel route authorization**: `can` middleware on a route or its group (`->can('view', 'order')`, `->middleware('can:view,order')`, `'middleware' => 'can:view,order'`) counts as an ownership check when it names a path parameter on every route of the action; the evidence is the line in the routes file. A class name (`->can('create', Order::class)`) does not count. `scopeBindings()` is not treated as an ownership check, because the client chooses the parent too.
- **Express handlers registered by name**: `router.get('/orders/:id', auth, getOrder)` names `getOrder` when it is defined at the top level of the same file. Benchmark results (Juice Shop, DVWA) are unchanged.

## 7.9.1

- Dependencies: parse5 8.1.1 for the packaging tool @vscode/vsce (GHSA-wp8c-jm64-5g84, denial of service through incorrect low-surrogate pairing). 8.1.1 is inside vsce's ^8.0.1 range, so no override is needed.
- Dependencies: es-toolkit 1.54.0 in the engine (GHSA-mc5p-3gj7-h877, code injection through `compat` `template` options; through mermaid).

## 7.9.0

- **Route prefixes**: Laravel routes inside `Route::prefix('admin')->group(...)` and `Route::group(['prefix' => 'admin'], ...)` get the group's prefix (nested groups included; a prefix that is not a string literal is shown as `*`). NestJS controllers get the global prefix from `app.setGlobalPrefix('api')` when the project sets exactly one, as a string literal without `exclude` options.
- **Laravel implicit model binding**: an action parameter with a class type named like a path parameter of its route (`show(Order $order)` for `/orders/{order}`, also `{order:slug}`) counts as a lookup of the object the client named, at the parameter's line. Without an ownership check in the action (`$this->authorize(...)`, a comparison with the signed-in user) the endpoint is reported as missing one. Benchmark results (Juice Shop, DVWA) are unchanged.
- Dependencies: semver 7.8.6 in the engine, CLI and extension (GHSA-rfgr-cjwv-66j6, ReDoS in range parsing; through @typescript-eslint/typescript-estree). The allowlist entry for picomatch (GHSA-fc5q-39xc-vjpf) is removed: OSV withdrew the advisory on 2026-11-18, and the allowlist is now empty.

## 7.8.1

- Dependencies: the packaging tool @vscode/vsce now uses minimatch 11.0.12 through an npm override (its latest stable release, 4.1.1, still asks for ^10.2.6). vsce only calls minimatch(path, pattern, { dot: true }), which is unchanged in 11.x, and the packaged file list is identical. This resolves GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4, and their allowlist entries are removed.

## 7.8.0

- **Route definitions**: BOLA endpoints are named by their HTTP method and path from NestJS (`@Controller` with `@Get`, `@Post` …), Next.js Route Handlers (`export function GET` in `app/**/route.ts`, path from the file location) and Laravel (`routes/*.php`: `Route::get` and other methods with `[Controller::class, 'method']`, `'Controller@method'` or a closure, `Route::resource` / `Route::apiResource`; `/api` prefix for `routes/api.php`), in addition to Express-style inline registration. A routed handler is listed even when it reads no ID.
- **Object access analysis**: NestJS `@Param()` arguments and `@Query()` / `@Body()` arguments named like an ID, the second parameter of a Next.js Route Handler (`{ params }`), `searchParams.get('id')`, and Laravel action parameters named like a path parameter of their route count as requested IDs. Group prefixes, NestJS global prefixes and Laravel implicit model binding are not followed. Benchmark results (Juice Shop, DVWA) are unchanged.

## 7.7.1

- Dependencies: DOMPurify 3.5.1 (GHSA-hrxw-jjj6-2g2j, used by the HTML report) and minimatch 11.0.12 (GHSA-3924-r96c-gp9w, via @typescript-eslint/typescript-estree) in the engine, CLI and extension.

## 7.7.0

- **CWE**: Security rules and findings carry CWE identifiers. A rule's CWEs are those it declares in an optional `cwe` field plus those its detector implies (built-in sinks: Command Injection CWE-78, SQL Injection CWE-89, NoSQL Injection CWE-943, Code Injection CWE-94, Path Traversal CWE-22, SSRF CWE-918, XSS CWE-79; object access analysis CWE-639). They appear in the audit report (JSON, CSV) and as the last column of the management sheet. Data-flow findings of `analyze` carry `cwe` as well.
- **CLI**: `codesdoctor audit --cwe <list>` checks only the rules for an advisory's CWEs (e.g. `--cwe CWE-89,CWE-78`). Rules without a CWE are left out, and evidence of the rules left out is kept. The MCP tool `get_taint_flow` returns each finding's `cwe` and takes a `cwe` filter.
- **Dependencies**: GHSA-c859-jr93-m5j4 (`minimatch.escape()`) affects the `minimatch` 10.2.6 used only by the packaging tool `@vscode/vsce`, whose latest stable release does not accept the fixed 11.x. vsce never calls `escape()`, so it is added to the allowlist with the same expiry as GHSA-g3hv-75wg-m249. The engine, CLI and extension use `minimatch` 11.0.9, which is not affected.

## 7.6.1

- Dependencies: `@typescript-eslint/typescript-estree` 8.74.0, which uses `minimatch` 11.0.9 and fixes GHSA-g3hv-75wg-m249 in the engine, CLI and extension. The allowlist exception now covers only the `minimatch` 10.2.6 used by the packaging tool `@vscode/vsce` (no stable release accepts the fix yet), and the `picomatch` exception was re-checked against typescript-estree 8.74.0.

## 7.6.0

- **SBOM**: Runtime versions declared by the project are added to the SBOM: `engines.node` in `package.json`, `.nvmrc`, `.node-version`, `require.php` in `composer.json`, `.python-version`, `go`/`toolchain` in `go.mod`, and the `FROM` images of Dockerfiles at the project root (with the language version of official `node`, `php`, `python`, `golang`, `ruby`, `openjdk` and `eclipse-temurin` images). Each entry records the declared value verbatim and the file and line where it is declared; it is a declaration, not the version that actually runs. Images using build arguments, stage aliases and `scratch` are skipped. They appear in the report and in the CycloneDX (container/framework components with a `codesdoctor:source` property) and SPDX exports, and do not change the dependency counts.
- **Dependencies**: `@azure/identity` 4.14.1 and `@azure/msal-node` 7.2.3 (development dependency of `@vscode/vsce`), fixing GHSA-xcx6-jx8p-x3h5; its allowlist exception is removed.

## 7.5.0

- **CLI**: Added `codesdoctor mcp`, an MCP (Model Context Protocol) server over stdio for AI agents such as Claude Desktop, Claude Code and Cursor. Its tools `analyze`, `get_taint_flow` and `get_god_classes` return scores, security findings with the traced path from input to dangerous call (file, line, code), and God Classes. Only folders inside the server root are analyzed, and the source stays on the machine.

## 7.4.0

- **CLI**: Added `codesdoctor audit` to check a folder against the distributed security rules from a terminal or CI. It writes the audit report (JSON, CSV), a management sheet for advisory submissions (CSV, Excel), creates and verifies review evidence (`evidence.json`, same format and conditions as security-rules' `rules.py`), and fails with `--check` or `--fail-on-findings`.
- **Rule updates**: The CLI and the extension compare new rules with the cached ones and report added, changed and removed rules and fixes released (`fix_status: released`); evidence for changed rules returns to pending.
- **Extension**: The security audit export also writes the management sheet as CSV and Excel.
- **Engine**: Rule loading, scanning and audit reports moved from the extension into the engine, so the extension and the CLI use the same code.

## 7.3.3

- Dependency update: Bump the minor-and-patch group across 1 directory with 3 updates

## 7.3.2

- **CLI**: Added `--fail-on <severity>` to fail CI on code or dependency findings of a given severity or worse. It also fails when the dependency scan could not finish; `--allow-incomplete-scan` opts out. `action.yml` gains a `fail-on` input.
- **Engine**: Vulnerability scans now record `incomplete`, and a missing lockfile or `npm audit` error is no longer treated as zero vulnerabilities, including when Trivy is installed.
- **Release**: Scheduled and Dependabot runs no longer publish to npm; manual runs can publish under the `next` dist-tag.
- **Docs**: Replaced the unpublished `@codes-doctor/cli` command with `codesdoctor`.

## 7.3.1

- CLI: publish to npm as codesdoctor from the release workflow via Trusted Publishing, with codes-doctor kept as a command alias.
- GitHub Action: run the matching npm release instead of building from source, pass inputs safely, and add min-security and min-debt.
- Engine: skip symlinks while walking files, so a symlink loop or broken link no longer aborts analysis.

## 7.3.0

- **NoSQL Injection Detection**: Added deterministic taint flow analysis for MongoDB / NoSQL injection across JavaScript/TypeScript, PHP, Python, Go, and Java. Untrusted input reaching sinks like `$where`, `find`, `findOne`, `aggregate`, `updateOne`, `deleteMany`, etc. is now traced to the exact source and line.
- **Rule Scanning Language Expansion**: Opened distributed security rule scanning (`detect: { type: 'taint' }`) to Python, Go, Java, C#, Rust, and C++ (in addition to TypeScript/JavaScript and PHP).
- **Workspace File Discovery**: Expanded `SCAN_GLOB` and language recognition to scan Python (`.py`), Go (`.go`), Java (`.java`), C# (`.cs`), Rust (`.rs`), and C/C++ (`.c`, `.cc`, `.cpp`, `.h`, `.hpp`) files for distributed security rules.

## 7.2.6

- Documentation & Agent Integration: Added comprehensive Claude Code & Google Cloud Code integration guide to `AI_INTEGRATION.ja.md` and `AI_INTEGRATION.md`, explaining why CLI agents require prompt copy or CLI execution instead of in-editor `@` mentions, and added `CLAUDE.md` to project root.

## 7.2.5

- CI action & runner exclusion: Added reusable composite GitHub Action (`action.yml`) enabling automated Codes Doctor analysis across any project repo. Updated `fileWalker` to automatically ignore runner directory patterns (`.codes-doctor*`).

## 7.2.4

- Refactoring & Debt Reduction: Separated tree item presentation and child generation out of `FindingsTreeDataProvider` into pure helper functions (reducing God Score from 27 to 19). Extracted `FlowCollector` out of `FlowAnalysis` in the taint engine to isolate flow deduplication and summary sink tracking from AST traversal (reducing God Score from 45 to 38, lowering workspace average God score from 30 to 22, and boosting Technical Debt score from 85 to 86/100).
- Security rule hygiene: Replaced `RegExp.prototype.exec` with `String.prototype.match` across supply chain, AI fix preview, and comment ignore modules to eliminate false-positive shell command injection pattern flags.

## 7.2.3

- Deterministic AI Agent Prompt export: Added 1-click prompt generation and clipboard copying (`codeDoctor.copyAiAgentPrompt`, `@codedoctor /prompt`, and a dashboard "Copy Prompt for AI Agents" button) for Copilot, Claude Code, Antigravity, and Codex. It synthesizes technical debt (God Classes, complex methods), circular dependency chains, and taint-flow security findings into actionable agent tasks with zero LLM API dependency.

## 7.2.2

- Update dependencies across monorepo packages to latest minor/patch versions (`@azure/identity` 4.14.0, `@azure/msal-browser` 5.26.0, `@azure/msal-common` 16.14.3, `open` 11.0.4, `qs` 6.16.1, `es-toolkit` 1.53.0, `cytoscape` 3.34.4).
- Verified dependency supply chain, signatures, and lockfiles across all packages (`npm run verify:deps`).

## 7.2.1

- Internal: split responsibilities out of four modules without changing behavior: workspace analysis and API key commands out of the command handlers, security finding detection out of the security score, audit report output out of the security rules controller, and the module coupling report section out of the overview sections. Characterization tests were added first for the commands and the controller; report and security score output were compared byte for byte before and after.

## 7.2.0

- Data flows are followed across files: a workspace scan summarizes every function first, then connects calls through relative `import` / `require` and to project functions and methods with a unique name. A flow into another file is reported on the call that passes the input, with the other file's lines in the path, Problems and hovers. Single files saved later are scanned against the last workspace scan's summaries.
- Broken object level authorization (BOLA / IDOR): rules with `detect: { type: object_access }` check every request handler that uses a requested ID to read, change or delete an object, and report it as "No ownership check", "Filtered by an owner field — check where its value comes from" or "Ownership check found" (with the line). Ownership evidence is a lookup scoped to the signed-in user, an `if` comparing with the signed-in user, or an authorization call. Rules can add project-specific owner expressions and authorization calls. The panel lists the handlers per status, and the audit report adds the handlers and their counts (new CSV columns endpoints_missing, endpoints_unverified, endpoints_checked).
- Engine: object literal shorthand (`{ id }`) now carries taint, and a callback passed as an argument no longer counts as the argument's value.
- Dependency checks: npm audit now uses the same reviewed allowlist as the OSV check (`security/osv-allowlist.json`, reason and expiry required). Allowed until 2026-11-24: GHSA-xcx6-jx8p-x3h5 in @azure/msal-node 6.0.1, a development dependency of the VSIX publishing tool; it affects only the authorization code flow, which the tool does not use, and no fixed @azure/identity release exists yet.
- Benchmark adds BOLA: Juice Shop 10 true and 15 false positives (mostly public data and owners set by middleware), DVWA 18 true and 0 false positives; the other checks are unchanged (38 true, 0 false positives).

## 7.1.2

- Development and release checks: installs are refused outside Node.js 24+, builds stop when node_modules does not match package-lock.json, and CI and every release verify registry signatures, require each dependency install script to be explicitly allowed or denied, and audit all dependencies (development ones included) with npm audit and OSV. Run them locally with `npm run verify:deps`; `npm run package:vsix` now packages from a clean install.

## 7.1.1

- Fix: TypeScript files with generic arrow functions (`<T>(value: T) => value`) failed to parse and were silently left out of the analysis, the call graph and the AST view. JSX is now enabled only for file types that allow it.
- Update report libraries: DOMPurify 3.4.17 (advisories GHSA-cg2g-xh64-v4q7, GHSA-mrv2-3pqr-j5jr and GHSA-c6gr-qvv4-5v3f; the report's sanitizer settings were not affected), Chart.js 4.6.1, Mermaid 12.2.0, marked 18.1.1.
- The CLI now requires Node.js 24 or newer (Node.js 20 is end-of-life). Development and releases use Node.js 24; CI also tests Node.js 26.
- Internal: split the data-flow analysis (guards, quoting, syntax helpers) and the security-rule modules (ruleset, scan, audit, presentation, workspace scan) into smaller files; no behavior change.

## 7.1.0

- Data-flow analysis follows values through functions in the same file: a parameter that reaches a dangerous call inside a helper, and arguments or input sources carried by return values, are traced from the caller.
- Validation in `if` conditions, `else` branches and guard clauses (`if (!valid($x)) exit;`) makes the validated expression clean: `is_numeric`, `ctype_*`, anchored `preg_match`, `filter_var(..., FILTER_VALIDATE_*)`, strict `in_array`, `Number.isInteger`, anchored `/^…$/.test`, `validator.is*` and constant allowlists.
- SQL escaping (`mysqli_real_escape_string`, `addslashes`, `real_escape_string`) only protects a value inside quotes; a value placed into SQL outside quotes is reported again. Hash output (`md5`, `sha*`, `*.hash()`) is clean.
- A detection benchmark on OWASP Juice Shop and DVWA, pinned to a commit with every finding labeled by hand, runs in CI: 38 true positives, 0 false positives and 3 known misses (7.0: 34, 6 and 7).

## 7.0.0

- Add security rule sets: sync the rule packs from masahiroid/security-rules (SHA-256 verified, cached in the extension's storage for offline use; the source is a user setting only, so a workspace cannot pick the rules it is checked with), flag review candidates in Problems and hovers with source, check steps and management-sheet column, scan the workspace, and export JSON/CSV audit reports. Commands: Sync Security Rules, Scan Workspace with Security Rules, Export Security Audit Report. The dashboard has a Security Rules section: sync, choose which packs to check, scan, see results per rule with clickable locations and check steps, and export. Dashboard sections (Security Rules, Report History, Settings, AI Review) are now collapsible and remember their state. Network access is opt-in (codeDoctor.securityRules.autoSync). Matches are review candidates, never a compliance verdict.
- Deterministic detection for distributed rules: a rule with `detect: { type: taint }` runs the engine's data-flow analysis (TypeScript/JavaScript and PHP to start) and reports only untrusted input that reaches SQL, command, code execution or SSRF calls, with the traced path in Problems and hovers. Rules can add their own sources, sanitizers and sink calls. Test code is excluded from security-rule scans. `sourceUrl` also accepts a `file:` URL for a local or shared-drive ruleset.
- Security-rule scans parse each file once for all data-flow rules, can be cancelled, and show which languages were analyzed: a rule whose languages have no files says "No files to analyze" instead of "No flow found", and source files in unsupported languages are counted as not checked.
- Engine: PHP procedural SQL calls (`mysqli_query($link, $sql)`, `pg_query`) now check the query argument, not only the connection.
- Engine: PHP object and static SQL calls (`$pdo->query`, `DB::select`, `->whereRaw` and similar) are now data-flow sinks.

## 6.0.5

- Refresh English and Japanese READMEs for 6.x: setup, editor findings, Git changes, VS Code AI, chat, fix previews, settings and analysis limitations.

## 6.0.4

- Exclude TypeScript declaration files (`.d.ts`), minified and pre-bundled distribution files (`.min.js`, `.bundle.js`), sourcemaps, and build artifacts from workspace analysis.
- Exclude `lib` compiler output directories when sibling `src` directories exist, and respect hierarchical `.gitignore` files in subdirectories.
- Cap raw AST output size per file to prevent generating oversized HTML reports that freeze external browsers and exhaust extension-host memory.
- Add error handling and fallback notifications when opening reports in the external browser or webview.
- Avoid extension-host memory exhaustion when opening large reports by passing external reports directly to the browser; bound report-language reads and open oversized webviews externally.

## 6.0.3

- Add OpenSSF Best Practices badge to README files

## 6.0.2

- Sort security and vulnerability finding tables by severity (Critical first) with severity checkbox filters and expand-all buttons

## 6.0.1

- Add SECURITY.md, CONTRIBUTING.md and a CodeQL code scanning workflow
- Fix the dashboard browser test to cover both the Analyze Current Workspace and Analyze Git Changes buttons

## 6.0.0

- Add VS Code Language Model API (vscode.lm) provider option to run AI reviews and prompts without external API keys
- Add @codedoctor VS Code Chat Participant (/analyze, /security, /refactor, /fix) grounded in Codes Doctor analysis results
- Add 1-click AI Fix Diff Preview & Apply (codeDoctor.previewAiFix and editor Quick Fix lightbulb action)
- Add Marketplace version, downloads, rating, and license badges to README files

## 5.0.0

- Add Analyze Git Changes command (codeDoctor.analyzeGitChanges) and Dashboard button to focus diagnostics and Findings tree on uncommitted or last-commit changed files
- Add inline ignore comment support (code-doctor-ignore-next-line, code-doctor-ignore, code-doctor-ignore-file) with Quick Fix CodeActionProvider in the editor
- Add immediate ignore comment re-evaluation on file save and optional background analysis on save (codeDoctor.analyzeOnSave)

## 4.0.2

- Add inline editor diagnostics in the Problems panel for security findings (with traced data-flow steps) and God Classes
- Add hover provider with security explanations, remediation advice, and traced flow paths
- Add status bar indicator showing live Security and Technical Debt scores with quality gate warnings
- Add Findings tree view in the Activity Bar to drill down and jump directly to source lines

## 4.0.1

- Add Quality Gate score threshold warnings (minSecurity, minTechnicalDebt) aligned with CLI
- Add commands to copy analysis summary as formatted text and JSON
- Support configurable outputDirectory setting

## 4.0.0

- **Syntax-tree analysis for Python, Go, Java, C#, Rust and C++.** These languages are now parsed with Tree-sitter instead of a regex scan. Classes, methods, fields, functions and imports are read from the syntax tree, so code inside strings and comments is no longer mistaken for declarations, local classes inside functions are found, Go and Rust methods are attached to their types, and C++ methods declared in a class body are counted. Swift, Kotlin and Dart keep the lightweight scan.
- **Fewer security false positives.** In these languages, matches inside comments and plain strings are ignored, and command-execution calls made only with constant arguments (such as `exec.Command("git", "status")`) are not reported.
- **Test code is recognised.** Findings in test files (`*_test.go`, `tests/`, `*Test.java`, `*.spec.ts`, …) are listed with a "Test code" label and no longer lower the security score.
- **Redesigned report and dashboard.** A new design system with soft pastel tones on translucent surfaces replaces the saturated gradients, in light and dark. Reports follow the OS theme, the VS Code theme when opened inside VS Code, or a light/dark/auto toggle in the header. Scores are shown as rings with a one-line verdict, findings as severity bars, and charts, Mermaid diagrams and the D3 graph use the same palette. Distribution charts and the layer heatmap are now plain HTML, so they look the same in every viewer and in print. The dashboard keeps the VS Code theme's colors with pastel accents and Honami in its header.
- **Taint analysis: findings backed by a traced input path.** In JavaScript/TypeScript, PHP, Python, Go, Java, C#, Rust and C++, the engine now follows untrusted input (request parameters, command-line arguments, standard input, …) through assignments within each function to command execution, SQL, `eval`, file paths, outgoing URLs and HTML output. A traced flow is reported with an "Input reaches" label and its path (input → via → sink) in the report. A pattern match where no input could be traced is lowered to Low and labelled "Needs review". Validation and escaping calls (`parseInt`, `escapeshellarg`, `html.escape`, `strconv.Atoi`, …) stop a flow, and parameterized queries are not reported. Flows through other functions are not followed yet.
- **Security evidence for the LLM review and the agent prompt.** The LLM context now includes the security findings, separated by how far they can be trusted: traced flows with their input → via → sink lines, the function they are in and that function's callers; pattern matches without a traced input, grouped by category; and other findings. The review gains a "Security findings" section, and the agent prompt puts fixes for traced flows before refactoring while treating the rest as items to inspect first. Test-code findings are only counted.
- **English report fixes.** Translated text containing an apostrophe no longer breaks the English report's scripts; the security score summary has its missing space, and the SBOM table no longer shows two "Type" columns.
- **Long class names wrap** in report tables instead of pushing the last column out of view.
- **New README screenshots** of the redesigned report.
- **Activity Bar icon.** The Activity Bar now uses a simple cross that stays legible at small sizes; Honami (保奈美) remains the Marketplace icon and appears in the report header.

## 3.0.2

- New icon: Honami (保奈美), for the Marketplace and the Activity Bar.

## 3.0.1

- The extension is now bundled with esbuild: the VSIX contains 23 files instead of 645 and is about half the size (3.6 MB), so it installs and starts faster.
- The VSIX now includes the license file.

## 3.0.0

- Documentation: results for languages other than TypeScript/JavaScript and PHP come from a lightweight scan and can include more false positives (for example in Go); the READMEs and User Guide now say so.
- Repository: the extension, its analysis engine and a new CLI now live in one monorepo (`packages/vscode`, `packages/engine`, `packages/cli`). The engine's former web server was removed.
- The extension uses the engine exactly as built: all vendor-time patches were moved into the engine or became its defaults. Report behavior is unchanged.
- Reports: removed the "Start New Analysis" and "PDF Download" buttons, which pointed at the former server and did nothing; raw AST previews are indented again.
- New `codes-doctor` CLI for terminals and CI, with `--min-security`/`--min-debt` thresholds as exit codes. See [packages/cli](https://github.com/masahiroid/codes-doctor-vscode/tree/main/packages/cli).
- Releases are automated: weekly dependency updates, CI, and publishing to the Visual Studio Marketplace.
- The VSIX is smaller (about 7 MB instead of 10 MB): report libraries are no longer shipped twice.

## 2.0.0

### New

- **User guide** in English and Japanese ([docs/USER_GUIDE.md](docs/USER_GUIDE.md), [docs/USER_GUIDE.ja.md](docs/USER_GUIDE.ja.md)). It covers setup, every report tab, language support, the AI review and AI coding prompt, settings, privacy and troubleshooting. The READMEs link to it and list what is new in 2.0.
- **AST tab for every language.** All analyzed files of every language are listed with their imports, types (with methods and property counts) and functions. Lightweight-parser languages show the structure the analysis actually used, instead of a separate regex scan that could disagree with the scores. Pagination and the "lightweight extraction" note now apply to all languages, not only TypeScript/JavaScript, PHP, Dart, Python and Go.

### Changed

- **Dart** classes are now included in God Class scoring and in the layer heatmap, like every other language.
- In **JavaScript only** mode, TypeScript files are no longer analyzed as well.
- The file statistics table labels TypeScript/JavaScript files as "TypeScript/JavaScript", and the "no supported files" banner lists languages in catalog order.
- Engine (bundled): every language is defined once in a language catalog that drives detection, analysis, security scanning, layer analysis, the AST view and the AI context. Orchestrators were split into single-responsibility modules (LLM request resolution, LLM artifacts, live report updates, a report tab registry, AST section builders), and remaining magic numbers were replaced with named constants. Fixes the extension previously applied as patches (repo-relative layer classification, the AST review element ID, `$`-safe review saving) are now built into the engine, and those patches were removed.
- Dashboard options are generated from the setting definitions in `package.json`, and a test fails if the language setting and the engine's language list ever differ.

### Fixed

- **Security:** the dependency vulnerability scan (`trivy` and `npm audit`) no longer builds a shell command from the folder path. A folder name containing quotes or `$(…)` could previously run a command.
- Unknown `language` values sent to the engine are rejected with an error instead of being passed through.
- Engine server mode: the "LLM is disabled" error now maps to HTTP 400 instead of 500.
- The English report heading "LLM Structural Analysis" no longer runs the words together.

## 1.5.14

- Add an LLM **Output Mode** setting (`codeDoctor.llmOutputMode`). The new **AI coding agent prompt** mode asks the LLM to write a ready-to-paste task prompt for Claude Code, Cursor, GitHub Copilot, or Codex — goal, supporting metrics, up to five prioritized tasks with inspect-first steps and acceptance checks, items to leave alone, and the report the agent should return — instead of a review for people to read. It is shown in its own box on the report's LLM tab with a copy button that copies the prompt as-is, and does not overwrite the review.
- Fix the `codeDoctor.analysisLanguage` values listed in the READMEs, which still showed only the original six languages.

## 1.5.13

- When a workspace contains no files in any supported language, the report now shows a warning banner explaining that nothing was analyzed, and the Technical Debt / Security score cards show "N/A" instead of a misleading 100/100 grade A.

## 1.5.12

- Add C++ language support: God Class scoring (class/struct + inline member functions, including constructor initializer lists), technical debt, and security pattern scanning (shell command execution via `system`/`popen`, unsafe string functions with buffer overflow risk such as `strcpy`/`strcat`/`sprintf`/`gets`, weak hashing, weak randomness via `rand()`, hardcoded secrets, string-concatenated SQL). Uses the shared `bracelang` parsing engine (same one Java and Kotlin use). Only `.cpp`/`.cc`/`.cxx`/`.hpp`/`.hh` are analyzed — plain `.h`/`.c` are skipped since they may be C, not C++, which this parser doesn't model. Member functions defined outside the class body (`Type::method() {}`) aren't attributed to the class; only inline definitions are counted. No call graph (same limitation as the other lightweight-parser languages).

## 1.5.11

- Add Java, Kotlin, and Rust language support: God Class scoring, technical debt, and security pattern scanning (shell command execution, weak hashing, hardcoded secrets, string-built SQL) for all three. Java and Kotlin share a new generic lightweight parsing engine (`analyzer/bracelang/engine.ts`) that factors out the comment-stripping/brace-matching/import-extraction plumbing already duplicated across the Go/Swift/C# parsers — new C-family languages now only need to supply their type/method/import regex. Rust keeps its own standalone parser, since its `struct` fields and `impl` methods live in physically separate blocks that don't fit that engine's one-header-one-body model (it pairs them by type name instead, the same receiver-matching approach Go uses). No call graph for any of the three (same limitation as the other lightweight-parser languages).

## 1.5.10

- Add C# language support: God Class scoring (class/struct/interface/record + methods, with auto-property `{ get; set; }` syntax correctly excluded from method counts), technical debt, and security pattern scanning (shell command execution via `Process.Start`, weak hash/randomness, hardcoded secrets, string-concatenated SQL, disabled TLS verification via `ServerCertificateValidationCallback`). Uses a lightweight brace-tracking parser, matching the approach already used for Go, Swift, Python, and Dart. No call graph (same limitation as the other lightweight-parser languages).

## 1.5.9

- Add Swift language support: God Class scoring (class/struct/enum + methods), technical debt, and security pattern scanning (shell command execution via `Process()`, weak hash/randomness, hardcoded secrets, `UserDefaults`-stored credentials, disabled TLS verification via `NSAllowsArbitraryLoads`). Uses a lightweight brace-tracking parser, matching the approach already used for Go, Python, and Dart. No call graph (same limitation as the other lightweight-parser languages).

## 1.5.8

- Add Go language support: God Class scoring (struct + methods), technical debt, and security pattern scanning (command injection, SQL injection, weak crypto/randomness, hardcoded secrets, text/template XSS risk, insecure TLS). Uses a lightweight brace-tracking parser, matching the approach already used for Python and Dart. No call graph (same limitation as Python/Dart).

## 1.5.7

- Add a "See it in action" section to both READMEs with real screenshots (Overview & Quality, Risk & Security, Dependency Graphs, SBOM) captured from a live report generated by running Codes Doctor on its own source.

## 1.5.6

- Remove internal refactoring details, project measurement scores and version-specific progress notes from both READMEs; keep version history in this changelog and describe report behavior for users.

## 1.5.5

- Restrict the dashboard provider to VS Code view attachment, redraw and subscription cleanup; move UI state and workflow composition into a typed controller factory.
- Render sections through focused functions instead of routing each section through provider methods, narrowing dashboard interfaces.
- Dispose replaced view subscriptions and release detached views; add lifecycle regression coverage and refresh structural measurements.

## 1.5.4

- Split dashboard history, controls and browser event handling into focused modules; depend on a dashboard interface instead of the concrete provider.
- Split UI, engine and report-asset tests by responsibility, removing all reported unstable-module candidates without relaxing analysis thresholds.
- Replace explicit any annotations with concrete types, typed local imports and vendor API contracts; validate JSON history metadata at runtime.
- Record extension-version provenance in generated reports and verify the packaged engine against security fixtures, preserving executable-risk detection.
- Refresh measurement and deployment documentation; prepare the updated local VSIX.

## 1.5.3

- Sanitize Markdown HTML with bundled DOMPurify, upgrade saved report bundles, and restrict webview scripts and network access with CSP hashes.
- Allow only extension commands from dashboard messages; split dashboard actions from presentation and lifecycle.
- Exclude literal examples, comments and proven RegExp calls from security findings while retaining executable risks. Measure exported TypeScript declarations and exclude type-only dependency edges.
- Escape repository/file display names and script-embedded JSON to prevent HTML injection.
- Replace copy-icon HTML injection with SVG DOM construction, add security regression coverage, make lint run type checking, and refresh development/deployment documentation.

## 1.5.2

- Use Codes Doctor for report titles, headings and attribution, including saved reports.
- Update dependencies and TypeScript compiler, replace UUID dependency with Node crypto, and rebuild report libraries with patched KaTeX. Embed audited browser libraries and upgrade known legacy CDN tags on opening.
- Preserve literal replacement sequences in embedded bundles and keep navigation scripts outside library HTML export strings.

## 1.5.1

- Fix report-copy upgrades matching escaped AST source examples and removing closing template markup, which silently prevented report tabs from running.
- Refresh existing navigation scripts instead of relying only on an installation marker.
- Move all extension and vendoring implementation sources to TypeScript under src, preserving generated JavaScript entry points for VS Code and existing callers. Add strict compilation and real-browser report navigation tests.

## 1.5.0

- Keep report tabs interactive when browser storage is blocked or optional Markdown/diagram scripts fail. Initialize navigation in its own script.
- Upgrade tab handling in previously saved reports when opened through the extension, preserving valid saved tab selection.

## 1.0.14

- Separate dashboard presentation and styles, report history storage, and path-specific engine patch strategies while keeping public APIs intact.
- Use manifest settings as the source of defaults and token constraints, and centralize retry, AST batching, security caps and command identifiers.
- Add repository boundary regression coverage for sorting, metadata and corrupt files.

## 1.0.13

- Extract static CommonJS imports, re-exports and dynamic imports; resolve internal dependencies by file path and exclude external packages from internal counts.
- Prevent zero coupling from being classified as high, correct centrality and cycle traversal, and classify layers relative to the workspace.
- Delegate dashboard LLM review execution to an internal workflow helper while preserving public methods and messages.

## 1.0.12

- Prepend coding-agent implementation instructions when copying LLM reviews and place a compact copy icon at the right of each result. Upgrade copy controls in previously saved reports.
- Preserve literal dollar replacement sequences, Japanese text, and code when saving LLM results to HTML.

## 1.0.11

- Add Copy for AI buttons to full and AST LLM reviews, preserving original Markdown and code blocks, with clipboard feedback in browsers and VS Code webviews.

## 1.0.10

- Add a configurable LLM output token limit in VS Code settings and the dashboard, defaulting to 16,000, with model-specific starting points and retry cost guidance.
- Pass the configured limit to review requests and point token-exhaustion errors to the extension setting.

## 1.0.9

- Retry empty OpenAI reviews once with a larger token budget when reasoning exhausts the output limit, and show actionable errors for persistent empty output or refusal.
- Extract Responses API review text from all message items, including messages following reasoning output.

## 1.0.8

- Show the lightweight structure extraction notice only beside Dart or Python results when files of that language are present.

## 1.0.7

- Simplify AST headings and remove the introductory explanation and sampling notes.
- Include every analyzed file in the AST report, with 20-file batches and a Show more button for longer lists.
- Remove structure-item and raw-data truncation limits so complete detected structures and TypeScript/JavaScript/PHP AST data can be inspected. Dart/Python parsing capabilities are unchanged.

## 1.0.6

- Fix class dependency graphs initializing at zero width in hidden tabs; render when visible, resize with the panel, and explain missing links or a failed D3 download.
- Show initial static AST structures without misleading LLM execution instructions, localize AST headings and structure labels, and fix saved AST-specific review updates.
- Cap security scores by detected severity (Critical: 59, High: 79, Medium: 89, other findings: 99) so findings cannot round up to 100; make explanations reflect actual severity and distinguish detection candidates from confirmed vulnerabilities.

## 1.0.5

- Fix Japanese Markdown bold rendering next to punctuation and surrounding text in LLM reports, while preserving code spans and fenced code.
- Improve AI review prompts with actionable inspection, conditional refactoring, and acceptance checks within the existing report sections.

## 1.0.4

- Fix: keep the selected Display & Report Language as an application-wide user preference, preventing older workspace settings from overriding it after selection, rerendering, or restart.

## 1.0.3

- Localize VS Code settings, command titles, and the dashboard view name in Japanese.

- Add English/Japanese dashboard and report language selection, with English as the default. Localize notifications, diagnostic explanations, graphs, and AI review prompts. Historical reports keep their language when an AI review is appended.

## 1.0.2

- Fix: a saved LLM review's Markdown result was patched into the report file as a raw, unrendered string (and could show mojibake), because only the visible text was updated, not the `data-md` attribute the report's Markdown renderer reads on load. Both are now kept in sync.
- Fix: after "Run LLM Review" completes, the report is now reopened automatically so the result is visible without manually finding and reloading the old tab/panel.
- Add: Dashboard now shows a "Report History" list (every previously generated report for this workspace, by repo name and analysis time) — click an entry to reopen that report, which also makes it the target for "Run LLM Review".

## 1.0.1

- Fix: OpenAI reasoning/GPT-5 models that reject a custom `temperature` (require the API default) now automatically retry without it, instead of failing the review.
- Fix: OpenAI models that reject `max_tokens` (require `max_completion_tokens`) now automatically retry with the correct parameter name.
- Fix: running an LLM review no longer requires `CSAP_LLM_ENABLED` on the bundled engine — a caller-supplied API key is always enough.
- Change: the generated report's LLM sections are now read-only displays of the saved result. All configuration (provider, API key, model) and the "run" action live only in the Dashboard panel, which is the only place that can securely hold the key.
- Add: Dashboard now remembers the previously selected model (and keeps it usable) even before models are re-fetched.
- Add: Dashboard shows a clear running/done/error state while an LLM review is in flight, instead of relying solely on a notification popup.
- Add: Dashboard lists the history of past LLM reviews (focus, provider, model, timestamp) for the current analysis.

## 1.0.0

- Initial public release.
- In-process analysis engine (no external server required): God Class detection, technical debt scoring, security scoring, dependency/call graphs, architecture layer analysis, SBOM generation.
- Language support: TypeScript/JavaScript, PHP, Dart, Python.
- Dashboard (Activity Bar) with language mode and report-open-mode controls.
- Reports open in an external browser, a VS Code WebView panel, or via VS Code's own URI handler.
- Optional LLM structural review: choose OpenAI or Anthropic, set an API key via secure secret storage, fetch the provider's live model list, and run a review that's written back into the report.
