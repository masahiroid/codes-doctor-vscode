import type { Node } from '../syntax/treeSitter';
import { namedChildren, walk } from '../syntax/treeSitter';
import { calleeText } from './syntax';
import { canMiddlewareModels, chainCalls, literal, literals, pathParameters, phpArguments, shortClass } from './routes';
import type { FlowStep } from './taint';

/**
 * Laravel authorization that is written outside the action but checks the object the client chose:
 *
 * - `$this->authorizeResource(Order::class, 'order')` in the controller's constructor;
 * - `$this->middleware('can:view,order')->only('show')` in the constructor;
 * - `authorize()` of the form request the action receives (`update(UpdateOrder $request, Order $order)`).
 *
 * Each counts only when it concerns a path parameter of every route of the action.
 */

/** `authorize()` of a form request: where it checks the signed-in user, and the route parameters it reads. */
export interface RequestAuthorization {
  parameters: string[];
  step: FlowStep;
}
/** Per class name without namespace; `null` when several classes of the project share the name. */
export type RequestAuthorizations = Map<string, RequestAuthorization | null>;

/** Resource actions whose policy method receives the model; the others only check the class. */
const MODEL_ACTIONS = new Set(['show', 'edit', 'update', 'destroy']);
const COMPARISON = /^(?:==|===|!=|!==|<>)$/;
const OWNER = /\bauth\(\)|\bAuth::|\$this->user\(\)|\brequest\(\)->user\(\)/;
const POLICY = /(?:->|::)(?:can|allows|authorize|check|inspect)$/;

/** Laravel's default parameter for a model: `OrderItem` → `order_item`. */
const snake = (name: string) => name.replace(/(?<=[a-z\d])(?=[A-Z])/g, '_').toLowerCase();

const argumentValue = (argument: Node | undefined) => (argument ? namedChildren(argument)[0] : undefined);

/** Whether `only` / `except`, as chained calls or as an options array, leave an action covered. */
function covers(action: string, only: string[] | undefined, except: string[] | undefined): boolean {
  return (only === undefined || only.includes(action)) && !(except?.includes(action) ?? false);
}

/** `only` and `except` of an options array: `['except' => ['index']]`. */
export function actionOptions(options: Node | undefined): { only?: string[]; except?: string[] } {
  const array = argumentValue(options);
  const found: { only?: string[]; except?: string[] } = {};
  if (array?.type !== 'array_creation_expression') return found;
  for (const element of namedChildren(array)) {
    const [key, value] = namedChildren(element);
    const name = literal(key);
    if (value && (name === 'only' || name === 'except')) found[name] = literals(value);
  }
  return found;
}

/** `only` and `except` set by calls of a chain: `->only(['show'])`, `->except('index', 'show')`. */
export function chainedActions(calls: Node[]): { only?: string[]; except?: string[] } {
  const found: { only?: string[]; except?: string[] } = {};
  for (const call of calls) {
    const name = call.childForFieldName('name')?.text;
    if (name === 'only' || name === 'except') found[name] = phpArguments(call).flatMap(literals);
  }
  return found;
}

export const actionCovered = (action: string, ...options: Array<{ only?: string[]; except?: string[] }>) =>
  options.every(({ only, except }) => covers(action, only, except));

function methodNamed(classNode: Node, name: string): Node | undefined {
  const body = classNode.childForFieldName('body');
  return body ? namedChildren(body).find((member) => member.type === 'method_declaration' && member.childForFieldName('name')?.text === name) : undefined;
}

function enclosingClass(scope: Node): Node | undefined {
  for (let node = scope.parent; node; node = node.parent) if (node.type === 'class_declaration') return node;
  return undefined;
}

/** The constructor call that authorizes an action against a path parameter of all its routes. */
export function constructorAuthorization(action: Node, routes: readonly string[]): Node | undefined {
  const name = action.childForFieldName('name')?.text;
  const classNode = enclosingClass(action);
  const constructor = classNode && methodNamed(classNode, '__construct');
  if (!name || !constructor || routes.length === 0) return undefined;
  const onEveryRoute = (models: string[]) => routes.every((route) => {
    const parameters = pathParameters(route);
    return models.some((model) => parameters.includes(model));
  });
  let found: Node | undefined;
  walk(constructor.childForFieldName('body') ?? constructor, (node) => {
    // A call inside a condition or a closure may not run.
    if (found || /^(?:if_statement|anonymous_function|anonymous_function_creation_expression|arrow_function)$/.test(node.type)) return false;
    if (node.type !== 'expression_statement') return true;
    const calls = chainCalls(namedChildren(node)[0] ?? node);
    const first = calls.at(-1);
    if (!first || first.childForFieldName('object')?.text !== '$this') return true;
    const list = phpArguments(first);
    const method = first.childForFieldName('name')?.text;
    if (method === 'authorizeResource' && MODEL_ACTIONS.has(name)) {
      const model = argumentValue(list[0]);
      const className = model?.type === 'class_constant_access_expression' ? shortClass(model.text) : shortClass(literal(model) ?? '');
      const parameters = list.length > 1 ? literals(list[1]) : [snake(className)];
      if (onEveryRoute(parameters) && actionCovered(name, actionOptions(list[2]))) found = first;
    }
    if (method === 'middleware' && onEveryRoute(canMiddlewareModels(list.flatMap(literals))) && actionCovered(name, chainedActions(calls))) found = first;
    return false;
  });
  return found;
}

/** Whether `authorize()` ends in a check of an object against the signed-in user, and the line of it. */
function authorizeCheck(method: Node): Node | undefined {
  let found: Node | undefined;
  walk(method, (node) => {
    if (found) return false;
    if (node.type === 'binary_expression' && COMPARISON.test(node.childForFieldName('operator')?.text ?? '')) {
      const [left, right] = namedChildren(node);
      const literalSide = (side: Node) => /^(?:string|encapsed_string|integer|boolean|null|float)$/.test(side.type);
      if (left && right && (OWNER.test(left.text) ? !literalSide(right) && !OWNER.test(right.text) : OWNER.test(right.text) && !literalSide(left))) found = node;
    }
    // `$this->user()->can('update', $this->route('order'))`; a class name is not an object.
    if (/^(?:member_call_expression|scoped_call_expression)$/.test(node.type) && POLICY.test(calleeText(node))) {
      const object = argumentValue(phpArguments(node)[1]);
      if (object && object.type !== 'class_constant_access_expression' && literal(object) === undefined) found = node;
    }
    return true;
  });
  return found;
}

/** Record the form requests of a file whose `authorize()` checks a route parameter against the signed-in user. */
export function collectRequestAuthorizations(root: Node, filePath: string, found: RequestAuthorizations): void {
  const lines = root.text.split('\n');
  walk(root, (node) => {
    if (node.type !== 'class_declaration') return true;
    const name = node.childForFieldName('name')?.text;
    const method = methodNamed(node, 'authorize');
    const isSubclass = namedChildren(node).some((child) => child.type === 'base_clause');
    if (!name || !method || !isSubclass) return false;
    if (found.has(name)) {
      found.set(name, null);
      return false;
    }
    const check = authorizeCheck(method);
    // `return true` in some branch lets requests through that the check does not cover.
    const passes = /\breturn\s+true\s*;/i.test(method.text);
    const parameters = [...method.text.matchAll(/\$this->route\(\s*['"](\w+)['"]|\$this->(\w+)\b(?!\s*\()/g)].map((match) => match[1] ?? match[2]);
    if (!check || passes || parameters.length === 0) {
      found.set(name, null);
      return false;
    }
    const row = check.startPosition.row;
    found.set(name, { parameters, step: { line: row + 1, code: (lines[row] ?? '').trim().slice(0, 160), file: filePath } });
    return false;
  });
}

/** The form request check that authorizes an action against a path parameter of all its routes. */
export function requestAuthorization(action: Node, routes: readonly string[], requests: RequestAuthorizations | undefined): FlowStep | undefined {
  const list = action.childForFieldName('parameters');
  if (!list || !requests || routes.length === 0) return undefined;
  for (const param of namedChildren(list)) {
    const type = param.childForFieldName('type');
    const request = type?.type === 'named_type' ? requests.get(shortClass(type.text)) : undefined;
    if (request && routes.every((route) => pathParameters(route).some((name) => request.parameters.includes(name)))) return { ...request.step };
  }
  return undefined;
}
