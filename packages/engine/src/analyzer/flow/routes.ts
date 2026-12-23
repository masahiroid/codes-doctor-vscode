import type { Node } from '../syntax/treeSitter';
import { namedChildren, walk } from '../syntax/treeSitter';
import type { FlowGrammar } from './spec';
import { functionName } from './syntax';

/**
 * Route definitions read from the syntax tree, so an endpoint is named by its HTTP method and path:
 *
 * - Express style inline registration: `router.get('/orders/:id', (req, res) => ...)`;
 * - NestJS: `@Controller('orders')` on the class and `@Get(':id')` on the method;
 * - Next.js Route Handlers: `export async function GET` in `app/orders/[id]/route.ts`;
 * - Laravel: `Route::get('/orders/{id}', [OrderController::class, 'show'])`, `'OrderController@show'`,
 *   `Route::resource` / `Route::apiResource`, and closures passed to `Route::get`, in `routes/*.php`.
 *   Routes in `routes/api.php` get Laravel's default `/api` prefix, and routes inside
 *   `Route::prefix('admin')->group(...)` or `Route::group(['prefix' => 'admin'], ...)` get the group's prefix.
 * - NestJS's global prefix: `app.setGlobalPrefix('api')`, when the project sets exactly one, with a
 *   string literal and no exclusions.
 *
 * - Laravel `Route::controller(OrderController::class)->group(...)`: an action given by name only
 *   (`Route::get('/orders/{id}', 'show')`) belongs to the group's controller.
 * - Express style registration of a function by name: `router.get('/orders/:id', auth, getOrder)`,
 *   when `getOrder` is defined at the top level of the same file.
 *
 * A prefix that is not a string literal is written as `*`. Handlers imported from other files and
 * routes built at run time are not followed; those handlers keep their function name only.
 *
 * Laravel's route authorization middleware (`->can('view', 'order')`, `->middleware('can:view,order')`,
 * also on a group) is recorded when it names a path parameter of the route: Laravel then checks the
 * policy against the object the client chose. `scopeBindings()` is not authorization: it ties a child
 * to its parent, and the client chooses the parent too.
 */

const HTTP_METHODS = /^(?:get|post|put|patch|delete|all|any|options|head)$/i;
const NEXT_METHODS = /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/;
const NEST_DECORATORS = /^(Get|Post|Put|Patch|Delete|All|Options|Head)$/;
/** Laravel routes per `Class@method` (class name without namespace). */
export type RouteTable = Map<string, string[]>;
/**
 * Route authorization of Laravel routes, per `Class@method` and route (`OrderController@show GET /orders/{order}`):
 * the line of the `can` middleware, in the routes file.
 */
export type RouteAuthorizations = Map<string, { line: number; code: string; file: string }>;
export const authorizationKey = (handler: string, route: string) => `${handler} ${route}`;

const unquote = (text: string) => text.replace(/^['"`]|['"`]$/g, '');
// Split instead of trimming with a regular expression: paths come from the scanned code.
const join = (...parts: string[]) => `/${parts.flatMap((part) => part.split('/')).filter(Boolean).join('/')}`;
const shortClass = (name: string) => name.replace(/::class$/, '').split('\\').at(-1) ?? name;

/** The string literal value of a node, or undefined when it is not a plain string. */
function literal(node: Node | undefined): string | undefined {
  if (!node) return undefined;
  const inner = node.type === 'argument' ? namedChildren(node)[0] : node;
  if (!inner || !/^(?:string|encapsed_string|template_string)$/.test(inner.type)) return undefined;
  if (namedChildren(inner).some((child) => /substitution|variable|expression/.test(child.type))) return undefined;
  return unquote(inner.text);
}

/** `/orders/[id]` from `src/app/(shop)/orders/[id]/route.ts`; undefined outside an App Router `app` folder. */
export function nextRoutePath(filePath: string): string | undefined {
  const parts = filePath.split(/[\\/]/);
  if (!/^route\.[cm]?[jt]sx?$/.test(parts.at(-1) ?? '')) return undefined;
  const app = parts.lastIndexOf('app', parts.length - 2);
  if (app < 0) return undefined;
  // Route groups `(name)` and parallel route slots `@name` do not appear in the URL.
  const segments = parts.slice(app + 1, -1).filter((segment) => segment && !(segment.startsWith('(') && segment.endsWith(')')) && !segment.startsWith('@'));
  return join(...segments);
}

/** The decorators written just before a class member (NestJS puts them as siblings in the class body). */
function memberDecorators(member: Node): Node[] {
  const decorators: Node[] = [];
  for (let previous = member.previousNamedSibling; previous?.type === 'decorator'; previous = previous.previousNamedSibling) decorators.push(previous);
  return decorators;
}

/** `Get` and `':id'` from `@Get(':id')`. */
function decoratorCall(decorator: Node): { name: string; argument?: string; hasArguments: boolean } | undefined {
  const expression = namedChildren(decorator)[0];
  if (!expression) return undefined;
  if (expression.type === 'identifier') return { name: expression.text, hasArguments: false };
  if (expression.type !== 'call_expression') return undefined;
  const callee = expression.childForFieldName('function')?.text ?? '';
  const args = namedChildren(expression.childForFieldName('arguments') ?? expression);
  return { name: callee.split('.').at(-1) ?? callee, argument: literal(args[0]), hasArguments: args.length > 0 };
}

function nestRoute(scope: Node, globalPrefix = ''): string | undefined {
  if (scope.type !== 'method_definition') return undefined;
  const method = memberDecorators(scope).map(decoratorCall).find((call) => call && NEST_DECORATORS.test(call.name));
  if (!method || (method.hasArguments && method.argument === undefined)) return undefined;
  const classNode = scope.parent?.parent;
  if (!classNode || !/class/.test(classNode.type)) return undefined;
  // `@Controller` sits inside the class declaration, or before it in `export_statement`.
  const candidates = [...namedChildren(classNode), ...(classNode.parent?.type === 'export_statement' ? namedChildren(classNode.parent) : [])];
  const controller = candidates.filter((node) => node.type === 'decorator').map(decoratorCall).find((call) => call?.name === 'Controller');
  if (!controller || (controller.hasArguments && controller.argument === undefined)) return undefined;
  return `${method.name.toUpperCase()} ${join(globalPrefix, controller.argument ?? '', method.argument ?? '')}`;
}

/** Whether a function is exported at the top level of the module (`export function GET`, `export const GET = ...`). */
function exported(scope: Node): boolean {
  let node: Node | null = scope.parent;
  if (node?.type === 'variable_declarator') node = node.parent?.parent ?? null;
  return node?.type === 'export_statement' && node.parent?.type === 'program';
}

/** The HTTP method of a Next.js Route Handler, or undefined when the function is not one. */
export function nextHandlerMethod(scope: Node, filePath: string | undefined): string | undefined {
  if (!filePath || nextRoutePath(filePath) === undefined) return undefined;
  const name = functionName(scope);
  return name && NEXT_METHODS.test(name) && exported(scope) ? name : undefined;
}

function nextRoute(scope: Node, filePath: string | undefined): string | undefined {
  const method = nextHandlerMethod(scope, filePath);
  return method ? `${method} ${nextRoutePath(filePath!)}` : undefined;
}

/** `GET /orders/:id` for a handler passed inline to `app.get('/orders/:id', ...)` or `Route::get(...)`. */
function inlineRoute(scope: Node, grammar: FlowGrammar, filePath?: string): string | undefined {
  let args = scope.parent;
  if (args?.type === 'argument') args = args.parent;
  const call = args?.parent;
  if (!args || !call || args.type !== 'arguments') return undefined;
  if (grammar === 'php') {
    if (call.type !== 'scoped_call_expression' && call.type !== 'member_call_expression') return undefined;
    const receiver = (call.childForFieldName('scope') ?? call.childForFieldName('object'))?.text ?? '';
    const method = call.childForFieldName('name')?.text ?? '';
    const path = literal(namedChildren(args)[0]);
    if (!/^Route\b/.test(receiver) || !HTTP_METHODS.test(method) || path === undefined) return undefined;
    return `${method.toUpperCase()} ${join(laravelPrefix(filePath), groupPrefix(call), path)}`;
  }
  if (call.type !== 'call_expression') return undefined;
  const callee = call.childForFieldName('function')?.text ?? '';
  const method = EXPRESS_CALLEE.exec(callee)?.[1];
  const path = literal(namedChildren(args)[0]);
  if (!method || path === undefined) return undefined;
  return `${method.toUpperCase()} ${path}`;
}

/** The enclosing PHP class name of a method. */
function phpClassOf(scope: Node): string | undefined {
  for (let node = scope.parent; node; node = node.parent) {
    if (node.type === 'class_declaration') return node.childForFieldName('name')?.text;
  }
  return undefined;
}

/** `OrderController@show` for a controller method. */
export function laravelHandler(scope: Node): string | undefined {
  if (scope.type !== 'method_declaration') return undefined;
  const className = phpClassOf(scope);
  const name = functionName(scope);
  return className && name ? `${className}@${name}` : undefined;
}

/** Laravel routes of a controller method, from the project's route table. */
export function laravelRoutes(scope: Node, routes: RouteTable | undefined): string[] {
  const handler = routes ? laravelHandler(scope) : undefined;
  return handler ? routes?.get(handler) ?? [] : [];
}

const EXPRESS_CALLEE = /^(?:app|router|\w+Router|server)\.(get|post|put|patch|delete|all)$/i;

/** Whether a function is defined at the top level of its module (`function f`, `const f = () => ...`, exported or not). */
function topLevel(scope: Node): boolean {
  let node: Node | null = scope.parent;
  if (node?.type === 'variable_declarator') node = node.parent;
  if (node && /^(?:lexical_declaration|variable_declaration)$/.test(node.type)) node = node.parent;
  if (node?.type === 'export_statement') node = node.parent;
  return node?.type === 'program';
}

/**
 * Routes of functions registered by name in one file: `getOrder` → `GET /orders/:id` for
 * `router.get('/orders/:id', auth, getOrder)`. Only the last argument is the handler; the ones
 * before it are middleware.
 */
export function namedHandlerRoutes(root: Node): RouteTable {
  const table: RouteTable = new Map();
  walk(root, (node) => {
    if (node.type !== 'call_expression') return true;
    const method = EXPRESS_CALLEE.exec(node.childForFieldName('function')?.text ?? '')?.[1];
    const args = namedChildren(node.childForFieldName('arguments') ?? node).filter((child) => !/comment/.test(child.type));
    const path = literal(args[0]);
    const handler = args.at(-1);
    if (!method || path === undefined || args.length < 2 || handler?.type !== 'identifier') return true;
    const route = `${method.toUpperCase()} ${path}`;
    table.set(handler.text, [...new Set([...(table.get(handler.text) ?? []), route])]);
    return true;
  });
  return table;
}

/**
 * The routes a handler is reachable at; empty when no route definition names it. `named` holds the
 * routes of functions registered by name in the same file (`namedHandlerRoutes`).
 */
export function routesOf(grammar: FlowGrammar, scope: Node, filePath?: string, routes?: RouteTable, nestGlobalPrefix?: string, named?: RouteTable): string[] {
  const inline = inlineRoute(scope, grammar, filePath);
  if (inline) return [inline];
  if (grammar === 'php') return laravelRoutes(scope, routes);
  const route = nestRoute(scope, nestGlobalPrefix) ?? nextRoute(scope, filePath);
  if (route) return [route];
  const name = named && topLevel(scope) ? functionName(scope) : undefined;
  return name ? named?.get(name) ?? [] : [];
}

/** Path parameter names of a route: `id` in `/orders/{id}`, `/orders/{id?}`, `/orders/{id:slug}`, `/orders/:id` or `/orders/[id]`. */
export const pathParameters = (route: string): string[] =>
  [...route.matchAll(/\{(\w+)(?::\w+)?\??\}|:(\w+)|\[(?:\.\.\.)?(\w+)\]/g)].map((match) => match[1] ?? match[2] ?? match[3]);

const RESOURCE_ACTIONS: ReadonlyArray<[string, string, string, boolean]> = [
  // action, method, suffix, part of apiResource
  ['index', 'GET', '', true],
  ['create', 'GET', '/create', false],
  ['store', 'POST', '', true],
  ['show', 'GET', '/{param}', true],
  ['edit', 'GET', '/{param}/edit', false],
  ['update', 'PUT', '/{param}', true],
  ['destroy', 'DELETE', '/{param}', true],
];

/** Laravel's resource parameter name: the last segment, singular (`orders` → `order`), `-` as `_`. */
const resourceParameter = (name: string) => (name.split(/[./]/).at(-1) ?? name).replace(/-/g, '_').replace(/ies$/, 'y').replace(/(?:ses|xes|zes|ches|shes)$/, (end) => end.slice(0, -2)).replace(/s$/, '');

/** Laravel's default prefix: `/api` for `routes/api.php`. */
const laravelPrefix = (filePath?: string) => (filePath && /(?:^|[\\/])routes[\\/]api\.php$/.test(filePath) ? '/api' : '');

const PHP_CALLS = /^(?:scoped_call_expression|member_call_expression)$/;
const PHP_CLOSURES = /^(?:anonymous_function|anonymous_function_creation_expression|arrow_function)$/;
const UNKNOWN_SEGMENT = '*';
const phpArguments = (call: Node) => namedChildren(call.childForFieldName('arguments') ?? call).filter((child) => child.type === 'argument');
const phpReceiver = (call: Node) => call.childForFieldName('scope') ?? call.childForFieldName('object');

/** The prefix set along a `Route::prefix('admin')->middleware('auth')->group(...)` chain, `*` when not literal. */
function chainPrefix(call: Node): string {
  let prefix = '';
  for (let node: Node | null = call; node && PHP_CALLS.test(node.type); node = phpReceiver(node)) {
    if (node.childForFieldName('name')?.text !== 'prefix') continue;
    prefix = join(literal(phpArguments(node)[0]) ?? UNKNOWN_SEGMENT, prefix);
  }
  return prefix;
}

/** The `'prefix' => 'admin'` entry of a `Route::group([...], ...)` attribute array. */
function attributePrefix(argument: Node | undefined): string {
  const array = argument ? namedChildren(argument)[0] : undefined;
  if (array?.type !== 'array_creation_expression') return '';
  for (const element of namedChildren(array)) {
    const [key, value] = namedChildren(element);
    if (value && literal(key) === 'prefix') return literal(value) ?? UNKNOWN_SEGMENT;
  }
  return '';
}

/** The innermost receiver of a call chain: `Route` in `Route::prefix('a')->group(...)`. */
function chainRoot(call: Node): Node {
  let node = call;
  for (let receiver = phpReceiver(node); receiver; receiver = phpReceiver(node)) node = receiver;
  return node;
}

/** The `Route::...->group(...)` calls a node is written in, innermost first. */
function enclosingGroups(node: Node): Node[] {
  const groups: Node[] = [];
  for (let current = node.parent; current; current = current.parent) {
    if (!PHP_CLOSURES.test(current.type)) continue;
    const args = current.parent?.type === 'argument' ? current.parent.parent : null;
    const call = args?.type === 'arguments' ? args.parent : null;
    if (!call || !PHP_CALLS.test(call.type) || call.childForFieldName('name')?.text !== 'group') continue;
    if (/^Route$/.test(chainRoot(call).text)) groups.push(call);
  }
  return groups;
}

/** The attribute array of `Route::group([...], fn)`, when the group has one. */
const groupAttributes = (call: Node) => (phpArguments(call).length > 1 ? phpArguments(call)[0] : undefined);

/** The calls of a chain, from the outermost (`group`) to the innermost (`Route::controller`). */
function chainCalls(call: Node): Node[] {
  const calls: Node[] = [];
  for (let node: Node | null = call; node && PHP_CALLS.test(node.type); node = phpReceiver(node)) calls.push(node);
  return calls;
}

/** The prefixes of the `Route` groups a node is written in, outermost first. */
function groupPrefix(node: Node): string {
  return join(...enclosingGroups(node).reverse().map((call) => join(chainPrefix(phpReceiver(call) ?? call), attributePrefix(groupAttributes(call)))));
}

/** The controller of the innermost `Route::controller(OrderController::class)->group(...)` around a node. */
function groupController(node: Node): string | undefined {
  for (const group of enclosingGroups(node)) {
    for (const call of chainCalls(group)) {
      if (call.childForFieldName('name')?.text !== 'controller') continue;
      const controller = namedChildren(phpArguments(call)[0] ?? call)[0];
      return controller?.type === 'class_constant_access_expression' ? shortClass(controller.text) : undefined;
    }
  }
  return undefined;
}

/** String literals of a value: `'a'`, or the string elements of `['a', 'b']`. */
function literals(node: Node | undefined): string[] {
  if (!node) return [];
  const inner = node.type === 'argument' ? namedChildren(node)[0] : node;
  if (inner?.type !== 'array_creation_expression') {
    const value = literal(inner);
    return value === undefined ? [] : [value];
  }
  return namedChildren(inner).map((element) => literal(namedChildren(element)[0])).filter((value): value is string => value !== undefined);
}

/** Models named by `can` middleware: `order` in `'can:view,order'`. */
const canMiddlewareModels = (middleware: string[]) =>
  middleware.flatMap((entry) => /^can:[^,]+,(.+)$/.exec(entry)?.[1].split(',').map((model) => model.trim()) ?? []);

/** `can` authorization in one call of a route chain: `->can('view', 'order')` or `->middleware('can:view,order')`. */
function canModels(call: Node): string[] {
  const name = call.childForFieldName('name')?.text;
  const args = phpArguments(call);
  if (name === 'can' && args.length > 1) return literals(args[1]);
  if (name === 'middleware') return canMiddlewareModels(args.flatMap(literals));
  return [];
}

/** `'middleware' => 'can:view,order'` in a `Route::group([...], ...)` attribute array. */
function attributeCanModels(argument: Node | undefined): string[] {
  const array = argument ? namedChildren(argument)[0] : undefined;
  if (array?.type !== 'array_creation_expression') return [];
  for (const element of namedChildren(array)) {
    const [key, value] = namedChildren(element);
    if (value && literal(key) === 'middleware') return canMiddlewareModels(literals(value));
  }
  return [];
}

/**
 * The `can` middleware that authorizes a route against a path parameter, on the route itself
 * (`Route::get(...)->can('view', 'order')`, before or after the method) or on a group around it.
 * Returns the call that sets it.
 */
function routeAuthorization(routeCall: Node, route: string): Node | undefined {
  const parameters = new Set(pathParameters(route));
  const authorizes = (models: string[]) => models.some((model) => parameters.has(model));
  // The route's own chain: calls before it (`Route::middleware(...)->get`) and after it (`->can(...)`).
  let top = routeCall;
  while (top.parent && PHP_CALLS.test(top.parent.type) && phpReceiver(top.parent)?.equals(top)) top = top.parent;
  const own = chainCalls(top).find((call) => authorizes(canModels(call)));
  if (own) return own;
  for (const group of enclosingGroups(routeCall)) {
    if (authorizes(attributeCanModels(groupAttributes(group)))) return group;
    const call = chainCalls(group).find((inner) => authorizes(canModels(inner)));
    if (call) return call;
  }
  return undefined;
}

/** Route authorization of a closure registered inline: `Route::get('/orders/{order}', fn (Order $order) => ...)->can(...)`. */
export function inlineRouteAuthorization(scope: Node, route: string | undefined): Node | undefined {
  if (!route) return undefined;
  let args = scope.parent;
  if (args?.type === 'argument') args = args.parent;
  const call = args?.parent;
  return call && PHP_CALLS.test(call.type) ? routeAuthorization(call, route) : undefined;
}

/**
 * The global prefixes a file sets with `app.setGlobalPrefix('api')`. A call that is not a single
 * string literal (a variable, or `exclude` options that keep some routes unprefixed) adds `*`.
 */
export function nestGlobalPrefixes(root: Node, found: Set<string> = new Set()): Set<string> {
  walk(root, (node) => {
    if (node.type !== 'call_expression' || !/(?:^|\.)setGlobalPrefix$/.test(node.childForFieldName('function')?.text ?? '')) return true;
    const args = namedChildren(node.childForFieldName('arguments') ?? node).filter((child) => !/comment/.test(child.type));
    const value = args.length === 1 ? literal(args[0]) : undefined;
    found.add(value === undefined ? UNKNOWN_SEGMENT : join(value));
    return true;
  });
  return found;
}

/** The global prefix to apply: only when the project sets exactly one, as a plain literal. */
export function nestGlobalPrefix(found: ReadonlySet<string>): string | undefined {
  if (found.size !== 1) return undefined;
  const [value] = found;
  return value === UNKNOWN_SEGMENT ? undefined : value;
}

/** Laravel routes defined in one routes file, keyed by `Class@method`, and the `can` middleware that authorizes them. */
export function laravelRouteTable(root: Node, filePath: string, table: RouteTable = new Map(), authorizations?: RouteAuthorizations): RouteTable {
  const filePrefix = laravelPrefix(filePath);
  const lines = root.text.split('\n');
  let current: Node = root;
  const add = (handler: string, route: string) => {
    table.set(handler, [...new Set([...(table.get(handler) ?? []), route])]);
    const authorization = authorizations ? routeAuthorization(current, route) : undefined;
    const key = authorizationKey(handler, route);
    if (authorization && !authorizations?.has(key)) {
      const row = authorization.startPosition.row;
      authorizations?.set(key, { line: row + 1, code: (lines[row] ?? '').trim().slice(0, 160), file: filePath });
    }
  };
  walk(root, (node) => {
    if (node.type !== 'scoped_call_expression' && node.type !== 'member_call_expression') return true;
    // `Route::get(...)` directly, or the end of `Route::middleware(...)->get(...)`.
    const method = node.childForFieldName('name')?.text ?? '';
    const receiver = node.childForFieldName('scope') ?? node.childForFieldName('object');
    if (!receiver || !/^Route\b/.test(receiver.text)) return true;
    const args = phpArguments(node);
    const path = literal(args[0]);
    if (path === undefined) return true;
    current = node;
    const prefix = join(filePrefix, groupPrefix(node));
    if (/^(?:resource|apiResource)$/.test(method)) {
      const controller = namedChildren(args[1] ?? node).find((child) => child.type === 'class_constant_access_expression');
      if (!controller) return true;
      const param = resourceParameter(path);
      for (const [action, verb, suffix, api] of RESOURCE_ACTIONS) {
        if (method === 'apiResource' && !api) continue;
        add(`${shortClass(controller.text)}@${action}`, `${verb} ${join(prefix, path)}${suffix.replace('{param}', `{${param}}`)}`);
      }
      return true;
    }
    if (!HTTP_METHODS.test(method)) return true;
    const handler = args[1] ? namedChildren(args[1])[0] : undefined;
    const route = `${method.toUpperCase()} ${join(prefix, path)}`;
    if (handler?.type === 'array_creation_expression') {
      const [controller, action] = namedChildren(handler).map((element) => namedChildren(element)[0]);
      const actionName = literal(action);
      if (controller?.type === 'class_constant_access_expression' && actionName) add(`${shortClass(controller.text)}@${actionName}`, route);
    } else if (handler?.type === 'class_constant_access_expression') {
      add(`${shortClass(handler.text)}@__invoke`, route);
    } else {
      const text = literal(args[1]);
      const at = text ? /^([\w\\]+)@(\w+)$/.exec(text) : null;
      const controller = text && /^\w+$/.test(text) ? groupController(node) : undefined;
      if (at) add(`${shortClass(at[1])}@${at[2]}`, route);
      else if (controller) add(`${controller}@${text}`, route);
    }
    return true;
  });
  return table;
}

/** Whether a PHP file is a Laravel routes file. */
export const isLaravelRoutesFile = (filePath: string) => /(?:^|[\\/])routes[\\/][^\\/]+\.php$/.test(filePath);
