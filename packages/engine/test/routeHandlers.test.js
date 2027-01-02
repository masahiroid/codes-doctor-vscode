const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { analyzeAccess } = require('../dist/analyzer/flow/access');
const { buildFlowIndex, accessSpecsFor, analyzeAccessWithIndex } = require('../dist/analyzer/flow/project');

const summary = (endpoints) => endpoints.map((e) => `${e.function ?? '-'}|${e.route ?? '-'}|${e.status}`);

/** Endpoints per file of a small project given as `{ path: source }`. */
async function project(sources) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-handlers-'));
  try {
    const files = Object.entries(sources).map(([name, source]) => {
      const file = path.join(dir, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, source);
      return { path: file, grammar: name.endsWith('.php') ? 'php' : name.endsWith('.ts') ? 'typescript' : 'javascript', name };
    });
    const read = async (file) => fs.readFileSync(file, 'utf8');
    const index = await buildFlowIndex(files, accessSpecsFor, read);
    const found = {};
    for (const file of files) found[file.name] = await analyzeAccessWithIndex(index, file, await read(file.path));
    return found;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('Express handlers of other files, factories and wrappers get their route', async () => {
  const lookup = 'return Order.findByPk(req.params.id);';
  const found = await project({
    'app.ts': `import { getOrder, listOrders as list } from './orders';
import * as basket from './basket';
import remove from './remove';
import { pool } from 'pg';
app.get('/orders/:id', auth, getOrder);
app.get('/orders', utils.asyncHandler(list));
app.get('/basket/:id', utils.asyncHandler(basket.retrieve()));
app.put('/basket/:id', basket.change({ strict: true }));
app.delete('/orders/:id', remove);
app.get('/pool/:id', pool);
app.get('/inline/:id', asyncHandler(async (req, res) => { ${lookup} }));
app.get('/with-middleware/:id', check((req, res, next) => { ${lookup} }), getOrder);
`,
    'orders.ts': `export async function getOrder(req, res) { ${lookup} }
export const listOrders = async (req, res) => { ${lookup} };
export function pool(req, res) { ${lookup} }
`,
    'basket.ts': `export function retrieve () { return async (req, res) => { ${lookup} }; }
export const change = (options) => (req, res) => { ${lookup} };
export function other () { const inner = (req, res) => { ${lookup} }; return 1; }
`,
    'remove.ts': `const removeOrder = async (req, res) => { ${lookup} };
export default removeOrder;
`,
    'routes.js': `const controller = require('./controller');
const { show } = require('./controller');
const single = require('./single');
router.get('/c/:id', controller.edit);
router.get('/s/:id', show);
router.get('/single/:id', single);
`,
    'controller.js': `exports.edit = async (req, res) => { ${lookup} };
const show = (req, res) => { ${lookup} };
module.exports = { show, };
`,
    'single.js': `module.exports = async function (req, res) { ${lookup} };`,
    'object.js': `module.exports = { find: async (req, res) => { ${lookup} } };`,
    'useObject.js': `const object = require('./object');
router.post('/object/:id', object.find);`,
  });
  assert.deepEqual(summary(found['app.ts']), [
    '-|GET /inline/:id|owner_check_missing',
    // An inline function that is not the last argument is middleware.
    '-|-|owner_check_missing',
  ]);
  assert.deepEqual(summary(found['orders.ts']), [
    'getOrder|GET /orders/:id, GET /with-middleware/:id|owner_check_missing',
    'listOrders|GET /orders|owner_check_missing',
    // `pool` comes from a package, not from this file.
    'pool|-|owner_check_missing',
  ]);
  assert.deepEqual(summary(found['basket.ts']), [
    '-|GET /basket/:id|owner_check_missing',
    '-|PUT /basket/:id|owner_check_missing',
    'inner|-|owner_check_missing',
  ]);
  assert.deepEqual(summary(found['remove.ts']), ['removeOrder|DELETE /orders/:id|owner_check_missing']);
  assert.deepEqual(summary(found['controller.js']), ['edit|GET /c/:id|owner_check_missing', 'show|GET /s/:id|owner_check_missing']);
  assert.deepEqual(summary(found['single.js']), ['exports|GET /single/:id|owner_check_missing']);
  assert.deepEqual(summary(found['object.js']), ['find|POST /object/:id|owner_check_missing']);
});

test('Laravel resources: string controllers, only/except, nesting, match and middleware per action', async () => {
  const found = await project({
    'routes/web.php': `<?php
Route::resource('orders', 'OrderController', ['except' => ['create', 'edit']])->middlewareFor(['show'], 'can:view,order');
Route::resource('photos.comments', CommentController::class)->only(['show'])->middleware('auth');
Route::match(['put', 'patch'], 'profile/{profile}', 'ProfileController@update');
`,
    'Controllers.php': `<?php
class OrderController {
  public function show(Order $order) { return $order; }
  public function edit(Order $order) { return $order; }
  public function update(Order $order) { return $order; }
}
class CommentController {
  public function show(Photo $photo, Comment $comment) { return $comment; }
  public function destroy(Photo $photo, Comment $comment) { return $comment; }
}
class ProfileController {
  public function update(Profile $profile) { return $profile; }
}
`,
  });
  assert.deepEqual(summary(found['Controllers.php']), [
    'show|GET /orders/{order}|owner_checked',
    // `edit` is excluded from the resource, so it has no route.
    'update|PUT /orders/{order}|owner_check_missing',
    'show|GET /photos/{photo}/comments/{comment}|owner_check_missing',
    'update|PUT /profile/{profile}, PATCH /profile/{profile}|owner_check_missing',
  ]);
});

test('Laravel authorization in the constructor and in form requests', async () => {
  const actions = `
  public function index() { return 1; }
  public function show(Order $order) { return $order; }
  public function update(Order $order) { return $order; }`;
  const found = await project({
    'routes/web.php': `<?php
Route::resource('orders', OrderController::class);
Route::resource('order-items', ItemController::class);
Route::resource('invoices', InvoiceController::class);
Route::resource('bills', BillController::class);
Route::resource('posts', PostController::class);
`,
    'Controllers.php': `<?php
class OrderController {
  public function __construct() { $this->middleware('auth'); $this->authorizeResource(Order::class, 'order'); }${actions}
}
class ItemController {
  public function __construct() { $this->authorizeResource(OrderItem::class, null, ['except' => ['show']]); }
}
class InvoiceController {
  public function __construct() { $this->middleware('can:update,invoice')->only('update'); }
  public function show(Invoice $invoice) { return $invoice; }
  public function update(Invoice $invoice) { return $invoice; }
}
class BillController {
  public function __construct() { if (config('x')) { $this->authorizeResource(Bill::class, 'bill'); } }
  public function show(Bill $bill) { return $bill; }
}
class PostController {
  public function show(OpenRequest $request, Post $post) { return $post; }
  public function update(UpdatePost $request, Post $post) { return $post; }
  public function edit(OtherPost $request, Post $post) { return $post; }
  public function destroy(PolicyPost $request, Post $post) { return $post; }
  public function store(StorePost $request) { return Post::find($request->input('post_id')); }
}
`,
    'Requests.php': `<?php
class OpenRequest extends FormRequest { public function authorize() { return true; } }
class UpdatePost extends FormRequest {
  public function authorize() {
    $post = $this->route('post');
    return $post->user_id === $this->user()->id;
  }
}
class OtherPost extends FormRequest { public function authorize() { return $this->route('tag')->user_id === auth()->id(); } }
class PolicyPost extends FormRequest { public function authorize() { return $this->user()->can('delete', $this->route('post')); } }
class StorePost extends FormRequest { public function authorize() { return $this->user()->can('create', Post::class); } }
`,
  });
  assert.deepEqual(summary(found['Controllers.php']), [
    'index|GET /orders|no_object_access',
    'show|GET /orders/{order}|owner_checked',
    'update|PUT /orders/{order}|owner_checked',
    // Only `update` is covered by the middleware.
    'show|GET /invoices/{invoice}|owner_check_missing',
    'update|PUT /invoices/{invoice}|owner_checked',
    // The constructor authorizes only under a condition.
    'show|GET /bills/{bill}|owner_check_missing',
    'show|GET /posts/{post}|owner_check_missing',
    'update|PUT /posts/{post}|owner_checked',
    // The form request checks another route parameter.
    'edit|GET /posts/{post}/edit|owner_check_missing',
    'destroy|DELETE /posts/{post}|owner_checked',
    'store|POST /posts|owner_check_missing',
  ]);
  const evidence = found['Controllers.php'].find((e) => e.route === 'PUT /posts/{post}').evidence;
  assert.equal(evidence.line, 6);
  assert.match(evidence.file, /Requests\.php$/);
});

test('a same-file function that looks the requested ID up with the signed-in user is an ownership check', async () => {
  const source = (guard, where = 'id: postId, authorId: session?.user.id') => `export async function DELETE(req: Request, { params }) {
  ${guard}
  await db.post.delete({ where: { id: params.postId } });
}
async function hasAccess(postId: string) {
  const session = await getServerSession(authOptions);
  const count = await db.post.count({ where: { ${where} } });
  return count > 0;
}`;
  const status = async (...args) => (await analyzeAccess('typescript', source(...args), { filePath: 'app/api/posts/[postId]/route.ts' }))[0].status;
  assert.equal(await status('if (!(await hasAccess(params.postId))) { return new Response(null, { status: 403 }); }'), 'owner_checked');
  // The result is ignored, another ID is checked, or the function does not involve the signed-in user.
  assert.equal(await status('if (!(await hasAccess(params.postId))) { console.log("denied"); }'), 'owner_check_missing');
  assert.equal(await status('await hasAccess(params.postId);'), 'owner_check_missing');
  assert.equal(await status('if (!(await hasAccess(params.otherId))) { return; }'), 'owner_check_missing');
  assert.equal(await status('if (!(await hasAccess(params.postId))) { return; }', 'id: postId'), 'owner_check_missing');
});
