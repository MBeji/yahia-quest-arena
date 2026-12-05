// usage: node apply.cjs <edits.json>   edits: [{key:"cat:path", lang, current?, proposed}]
// also: node apply.cjs --map <lang> <fn.cjs>  → applies module.exports=(value,key)=>newValue to every string of lang
const ts = require(process.cwd() + "/node_modules/typescript");
const fs = require("fs"),
  path = require("path");
const I = "src/lib/i18n";
const fileOf = (cat, l) => (cat === "app" ? `${I}/${l}.ts` : `${I}/${cat}/${l}.ts`);
const cache = new Map();
function load(f) {
  if (!cache.has(f)) {
    const text = fs.readFileSync(f, "utf8");
    cache.set(f, {
      f,
      text,
      sf: ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true),
      edits: [],
    });
  }
  return cache.get(f);
}
function rootOf(file, name) {
  const m = load(file);
  let found = null;
  m.sf.forEachChild((n) => {
    if (ts.isVariableStatement(n))
      for (const d of n.declarationList.declarations)
        if ((!name || d.name.getText() === name) && d.initializer && !found) found = d.initializer;
  });
  return { m, node: found };
}
function deref(m, node) {
  while (
    node &&
    (ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isParenthesizedExpression(node))
  )
    node = node.expression;
  if (node && ts.isIdentifier(node)) {
    const name = node.text;
    let target = null;
    m.sf.forEachChild((n) => {
      if (
        ts.isImportDeclaration(n) &&
        n.importClause?.namedBindings &&
        ts.isNamedImports(n.importClause.namedBindings)
      )
        for (const e of n.importClause.namedBindings.elements)
          if (e.name.text === name)
            target = path.join(path.dirname(m.f), n.moduleSpecifier.text + ".ts");
    });
    if (target) {
      const r = rootOf(target, name);
      return deref(r.m, r.node);
    }
    const r = rootOf(m.f, name);
    return deref(r.m, r.node);
  }
  return { m, node };
}
function resolve(cat, l, keyPath) {
  let { m, node } = rootOf(fileOf(cat, l));
  ({ m, node } = deref(m, node));
  const segs = keyPath.split(/\.|\[(\d+)\]/).filter((s) => s !== undefined && s !== "");
  for (const s of segs) {
    if (!node) return null;
    if (ts.isObjectLiteralExpression(node)) {
      const p = node.properties.find(
        (p) => p.name && (p.name.text ?? p.name.getText().replace(/^["']|["']$/g, "")) === s,
      );
      if (!p) return null;
      node = ts.isShorthandPropertyAssignment(p) ? p.name : p.initializer;
    } else if (ts.isArrayLiteralExpression(node)) node = node.elements[+s];
    else return null;
    ({ m, node } = deref(m, node));
  }
  return { m, node };
}
const esc = (s) =>
  JSON.stringify(s).replace(
    /[\u00A0\u202F\u200B-\u200F\u2066-\u2069\u061C\u2028\u2029\uFEFF]/g,
    (c) => "\\u" + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"),
  );
function setValue(cat, l, keyPath, current, proposed, report) {
  const r = resolve(cat, l, keyPath);
  if (
    !r ||
    !r.node ||
    !(ts.isStringLiteral(r.node) || ts.isNoSubstitutionTemplateLiteral(r.node))
  ) {
    report.push(`NOT FOUND ${cat}:${keyPath} [${l}]`);
    return false;
  }
  if (current !== undefined && r.node.text !== current) {
    report.push(`STALE ${cat}:${keyPath} [${l}] have=${JSON.stringify(r.node.text).slice(0, 80)}`);
    return false;
  }
  if (r.node.text === proposed) return false;
  r.m.edits.push({ s: r.node.getStart(), e: r.node.getEnd(), t: esc(proposed) });
  return true;
}
function flush() {
  for (const m of cache.values()) {
    if (!m.edits.length) continue;
    m.edits.sort((a, b) => b.s - a.s);
    let t = m.text;
    let last = Infinity;
    for (const e of m.edits) {
      if (e.e > last) throw new Error("overlap in " + m.f);
      t = t.slice(0, e.s) + e.t + t.slice(e.e);
      last = e.s;
    }
    fs.writeFileSync(m.f, t);
    console.log("wrote", m.f, m.edits.length);
  }
}
const report = [];
if (process.argv[2] === "--map") {
  const l = process.argv[3],
    fn = require(path.resolve(process.argv[4]));
  throw new Error("--map demande un dump : voir langue-interface.md");
  let n = 0;
  for (const [cat, rows] of Object.entries(all))
    for (const r of rows) {
      const res = resolve(cat, l, r.k);
      if (!res || !res.node || !res.node.text === undefined) continue;
      const cur = res.node.text;
      if (typeof cur !== "string") continue;
      const nv = fn(cur, cat + ":" + r.k);
      if (nv !== cur && setValue(cat, l, r.k, cur, nv, report)) n++;
    }
  console.log("mapped", n);
} else {
  const edits = JSON.parse(fs.readFileSync(process.argv[2]));
  let n = 0;
  for (const e of edits) {
    const [cat, ...rest] = e.key.split(":");
    if (setValue(cat, e.lang, rest.join(":"), e.current, e.proposed, report)) n++;
  }
  console.log("applied", n, "of", edits.length);
}
flush();
if (report.length) console.log(report.join("\n"));
