import type { Node } from '../syntax/treeSitter';
import { namedChildren, walk } from '../syntax/treeSitter';
import { functionName } from './syntax';
import { literal } from './routes';
import type { RouteTable } from './routes';

/**
 * Express style routes whose handler is not written inline:
 *
 * - a function given by name: `router.get('/orders/:id', auth, getOrder)`;
 * - a function of another module: `orders.getOrder`, or `getOrder` imported from `./orders`;
 * - a factory that returns the handler: `app.get('/basket/:id', retrieveBasket())`;
 * - any of these, or an inline function, passed through a wrapper: `asyncHandler(getOrder)`.
 *
 * Handlers are keyed by the name they have in the module that defines them: `getOrder` for the
 * function itself, `getOrder()` for the function it returns, and `default` for the default export.
 */

const EXPRESS_CALLEE = /^(?:app|router|\w+Router|server)\.(get|post|put|patch|delete|all)$/i;
const FUNCTIONS = /^(?:function_declaration|function_expression|function|arrow_function|method_definition|generator_function_declaration|generator_function)$/;

/** What a local name refers to: an export of a project module (`*` for the module itself). */
export interface HandlerBinding {
  module: string | null;
  name: string;
}

const args = (call: Node) => namedChildren(call.childForFieldName('arguments') ?? call).filter((child) => !/comment/.test(child.type));

/** `GET /orders/:id` for a route registration, and its handler (the last argument). */
function registration(call: Node): { route: string; handler: Node } | undefined {
  if (call.type !== 'call_expression') return undefined;
  const method = EXPRESS_CALLEE.exec(call.childForFieldName('function')?.text ?? '')?.[1];
  if (!method) return undefined;
  const list = args(call);
  const path = literal(list[0]);
  if (path === undefined || list.length < 2) return undefined;
  return { route: `${method.toUpperCase()} ${path}`, handler: list[list.length - 1] };
}

/** The handler inside wrappers: `getOrder` in `asyncHandler(getOrder)`. A call without such an argument is a factory. */
function unwrap(handler: Node): Node {
  let node = handler;
  while (node.type === 'call_expression') {
    const list = args(node);
    if (list.length !== 1 || !/^(?:identifier|member_expression|call_expression)$/.test(list[0].type)) break;
    node = list[0];
  }
  return node;
}

/** The name a handler is registered by, and whether it is the function a call of that name returns. */
function reference(handler: Node): { parts: string[]; suffix: string } | undefined {
  let node = unwrap(handler);
  const suffix = node.type === 'call_expression' ? '()' : '';
  if (suffix) node = node.childForFieldName('function') ?? node;
  const parts = node.type === 'identifier' ? [node.text] : node.type === 'member_expression' ? node.text.split('.').map((part) => part.trim()) : [];
  return parts.length === 1 || parts.length === 2 ? { parts, suffix } : undefined;
}

function add(table: RouteTable, key: string, route: string) {
  table.set(key, [...new Set([...(table.get(key) ?? []), route])]);
}

/** Routes of the functions a file registers by name, for functions of the same file. */
export function namedHandlerRoutes(root: Node): RouteTable {
  const table: RouteTable = new Map();
  walk(root, (node) => {
    const found = registration(node);
    const target = found && reference(found.handler);
    if (found && target?.parts.length === 1) add(table, target.parts[0] + target.suffix, found.route);
    return true;
  });
  return table;
}

/** Add the routes a file registers for functions of other project modules, per module. */
export function importedHandlerRoutes(root: Node, bindings: ReadonlyMap<string, HandlerBinding> | undefined, found: Map<string, RouteTable>): void {
  walk(root, (node) => {
    const route = registration(node);
    const target = route && reference(route.handler);
    const binding = target && bindings?.get(target.parts[0]);
    if (!route || !target || !binding?.module) return true;
    const property = target.parts[1];
    // `orders.getOrder` needs a module object; `getOrder` from `require('./getOrder')` is what the module exports.
    if (property !== undefined && binding.name !== '*' && binding.name !== 'default') return true;
    const name = property ?? (binding.name === '*' ? 'default' : binding.name);
    let table = found.get(binding.module);
    if (!table) found.set(binding.module, (table = new Map()));
    add(table, name + target.suffix, route.route);
    return true;
  });
}

/** `GET /orders/:id` for an inline handler inside wrappers: `app.get('/orders/:id', asyncHandler(async (req, res) => ...))`. */
export function wrappedRoute(scope: Node): string | undefined {
  let node = scope;
  while (node.parent?.type === 'arguments' && node.parent.parent?.type === 'call_expression') {
    const call: Node = node.parent.parent;
    const found = registration(call);
    if (found) return node !== scope && found.handler.equals(node) ? found.route : undefined;
    if (args(call).length !== 1) return undefined;
    node = call;
  }
  return undefined;
}

/** The names a module-level function is known by: its own name, and `default` for the default export. */
function moduleNames(scope: Node, root: Node): string[] {
  const own = functionName(scope);
  let node = scope.parent;
  // `module.exports = { getOrder: async (req, res) => ... }`, `export default { getOrder(req, res) {} }`.
  if (node?.type === 'pair') node = node.parent;
  const property = node?.type === 'object';
  if (property) node = node?.parent ?? null;
  if (node?.type === 'assignment_expression') {
    const target = node.childForFieldName('left')?.text ?? '';
    if (node.parent?.type !== 'expression_statement' || node.parent.parent?.type !== 'program') return [];
    if (target === 'module.exports') return property ? (own ? [own] : []) : ['default'];
    return !property && own && /^(?:module\.)?exports\.\w+$/.test(target) ? [own] : [];
  }
  if (node?.type === 'variable_declarator' && !property) node = node.parent;
  if (node && !property && /^(?:lexical_declaration|variable_declaration)$/.test(node.type)) node = node.parent;
  let isDefault = false;
  if (node?.type === 'export_statement') {
    isDefault = !property && /^export\s+default\b/.test(node.text);
    node = node.parent;
  } else if (property) return [];
  if (node?.type !== 'program') return [];
  const names = own ? [own] : [];
  return isDefault || (own !== undefined && defaultExport(root) === own) ? [...names, 'default'] : names;
}

/** `getOrder` in `export default getOrder` or `module.exports = getOrder`. */
function defaultExport(root: Node): string | undefined {
  for (const statement of namedChildren(root)) {
    const value = statement.type === 'export_statement'
      ? statement.childForFieldName('value')
      : statement.type === 'expression_statement' && namedChildren(statement)[0]?.childForFieldName('left')?.text === 'module.exports'
        ? namedChildren(statement)[0].childForFieldName('right')
        : null;
    if (value?.type === 'identifier') return value.text;
  }
  return undefined;
}

/** The function whose call returns this one: `return (req, res) => ...`, or `() => (req, res) => ...`. */
function factoryOf(scope: Node): Node | undefined {
  let node = scope.parent;
  if (node?.type === 'parenthesized_expression') node = node.parent;
  if (node?.type === 'arrow_function') return node;
  if (node?.type !== 'return_statement') return undefined;
  for (node = node.parent; node; node = node.parent) if (FUNCTIONS.test(node.type)) return node;
  return undefined;
}

/** The routes registered for a function under its name, or for the function its factory returns. */
export function registeredRoutes(scope: Node, root: Node, tables: ReadonlyArray<RouteTable | undefined>): string[] {
  const factory = factoryOf(scope);
  const keys = [...moduleNames(scope, root), ...(factory ? moduleNames(factory, root).map((name) => `${name}()`) : [])];
  return [...new Set(tables.flatMap((table) => keys.flatMap((key) => table?.get(key) ?? [])))];
}
