// Catalog fields in gameplay, saves and presentation. A bare "id", "kind" or
// "index" can also select a live entity, a procedural shape or an array row.
const fields = new Set([
  'mode',
  'map',
  'region',
  'enemy',
  'boss',
  'defense',
  'ability',
  'ultimate',
  'pet',
  'companion',
  'weapon',
  'class',
  'element',
  'modifier',
  'slot',
  'facility',
  'cosmetic',
  'species',
  'room',
  'decoration',
  'skill',
  'effect',
]);
const comparisons = new Set(['==', '===', '!=', '!==', '<', '>', '<=', '>=']);
const wrappers = new Set([
  'ChainExpression',
  'TSAsExpression',
  'TSNonNullExpression',
  'TSTypeAssertion',
  'TSSatisfiesExpression',
]);

function unwrap(node) {
  while (wrappers.has(node?.type)) node = node.expression;
  return node;
}

function property(member) {
  return member.computed ? member.property.value : member.property.name;
}

function catalogField(node) {
  node = unwrap(node);
  if (!node) return;
  if (node.type === 'LogicalExpression' && node.operator === '??') return catalogField(node.left);
  const member = node.type === 'MemberExpression';
  const name = member ? property(node) : node.name;
  if (typeof name !== 'string') return;
  if ((member && name === 'kind') || fields.has(name.replace(/Id$/, ''))) return name;
}

function membershipList(call) {
  const callee = unwrap(call.callee);
  if (callee.type !== 'MemberExpression') return;
  const method = property(callee);
  const target = unwrap(callee.object);
  if (method === 'includes' || method === 'indexOf' || method === 'lastIndexOf') return target;
  if (method === 'has' && target.type === 'NewExpression' && target.callee.name === 'Set')
    return unwrap(target.arguments[0]);
}

export const catalogIds = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { named: 'Use a named catalog ID for {{field}} instead of {{value}}.' },
  },
  create(context) {
    function check(field, literal, presence = false) {
      literal = unwrap(literal);
      if (literal?.type !== 'Literal' || !Number.isInteger(literal.value) || literal.value < 0) return;
      // Negative values mean absent. The bounds in boss >= 0 and weapon < 0
      // distinguish presence, while boss === 0 refers to a particular boss.
      if (presence && literal.value === 0) return;
      const name = catalogField(field);
      if (name)
        context.report({ node: literal, messageId: 'named', data: { field: name, value: literal.value } });
    }
    return {
      BinaryExpression({ left, operator, right }) {
        if (!comparisons.has(operator)) return;
        check(left, right, operator === '<' || operator === '>=');
        check(right, left, operator === '>' || operator === '<=');
      },
      SwitchCase(node) {
        check(node.parent.discriminant, node.test);
      },
      CallExpression(node) {
        const list = membershipList(node);
        if (list?.type !== 'ArrayExpression') return;
        for (const item of list.elements) check(node.arguments[0], item);
      },
    };
  },
};
