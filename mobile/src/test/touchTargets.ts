/// <reference types="node" />
/**
 * NFR-05: dokunma hedefi denetimi. Kaynak kodu TypeScript derleyicisiyle okur; her Pressable / Tappable / TouchableOpacity için
 * stilini (aynı dosyadaki StyleSheet.create) ve hitSlop değerini bulup dokunulabilir alanı hesaplar.
 * Ekranı çizmeden çalışır; bu yüzden içerik yüksekliği bilinmez ve en kötü durum (20 px satır) varsayılır.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

export const MIN_TARGET = 44;

/** Metin ya da ikon içeren bir öğenin en az içerik yüksekliği varsayımı (15–16 px yazı, 20 px ikon). */
const CONTENT = 20;

type Style = Record<string, number>;

export type TargetReport = {
  file: string;
  line: number;
  element: string;
  /** null: flex ile alanı dolduruyor. */
  height: number | null;
  width: number;
  ok: boolean;
  reason: string;
};

const SIZE_KEYS = new Set([
  'flex', 'height', 'minHeight', 'width', 'minWidth', 'padding', 'paddingVertical', 'paddingHorizontal',
  'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
]);

// Tappable: uygulamanın basma efektli Pressable'ı (src/ui/Tappable.tsx).
const TOUCHABLES = new Set(['Pressable', 'Tappable', 'TouchableOpacity', 'TouchableHighlight']);

const AXES = {
  vertical: { size: 'height', min: 'minHeight', pad: 'paddingVertical', start: 'paddingTop', end: 'paddingBottom' },
  horizontal: { size: 'width', min: 'minWidth', pad: 'paddingHorizontal', start: 'paddingLeft', end: 'paddingRight' },
} as const;

/** Sayı sabiti, parantezli sayı ya da dosyadaki `const AD = 44` sabiti. */
function numberOf(node: ts.Expression | undefined, constants: Map<string, number>): number | null {
  if (!node) return null;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isParenthesizedExpression(node)) return numberOf(node.expression, constants);
  return ts.isIdentifier(node) ? (constants.get(node.text) ?? null) : null;
}

function numericDeclarations(statement: ts.Statement): [string, number][] {
  if (!ts.isVariableStatement(statement)) return [];
  return statement.declarationList.declarations.flatMap((d) =>
    ts.isIdentifier(d.name) && d.initializer && ts.isNumericLiteral(d.initializer) ? [[d.name.text, Number(d.initializer.text)] as [string, number]] : [],
  );
}

function readConstants(source: ts.SourceFile): Map<string, number> {
  return new Map(source.statements.flatMap(numericDeclarations));
}

function isStyleSheetCreate(node: ts.Node): node is ts.CallExpression {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === 'create' &&
    node.arguments.length > 0 &&
    ts.isObjectLiteralExpression(node.arguments[0])
  );
}

function readStyle(literal: ts.ObjectLiteralExpression, source: ts.SourceFile, constants: Map<string, number>): Style {
  const style: Style = {};
  for (const prop of literal.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const key = prop.name.getText(source);
    const value = numberOf(prop.initializer, constants);
    if (SIZE_KEYS.has(key) && value !== null) style[key] = value;
  }
  return style;
}

/** StyleSheet.create({ ad: { height: 44, ... } }) → { ad: { height: 44 } } */
function readStyleSheets(source: ts.SourceFile, constants: Map<string, number>): Map<string, Style> {
  const styles = new Map<string, Style>();
  const visit = (node: ts.Node) => {
    if (isStyleSheetCreate(node)) {
      for (const prop of (node.arguments[0] as ts.ObjectLiteralExpression).properties) {
        if (ts.isPropertyAssignment(prop) && ts.isObjectLiteralExpression(prop.initializer)) {
          styles.set(prop.name.getText(source), readStyle(prop.initializer, source, constants));
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return styles;
}

/** style={styles.a}, style={[styles.a, cond && styles.b]} → a, b; koşullu stillerin hepsi birleştirilir. */
function styleNames(expression: ts.Expression | undefined): string[] {
  if (!expression) return [];
  const names: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'styles') {
      names.push(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(expression);
  return names;
}

function attribute(element: ts.JsxOpeningLikeElement, name: string): ts.Expression | undefined {
  const found = element.attributes.properties.find((attr) => ts.isJsxAttribute(attr) && attr.name.getText() === name) as ts.JsxAttribute | undefined;
  return found?.initializer && ts.isJsxExpression(found.initializer) ? found.initializer.expression : undefined;
}

function hitSlopOf(element: ts.JsxOpeningLikeElement, constants: Map<string, number>): { vertical: number; horizontal: number } {
  const expr = attribute(element, 'hitSlop');
  const single = numberOf(expr, constants);
  if (single !== null) return { vertical: single, horizontal: single };
  if (!expr || !ts.isObjectLiteralExpression(expr)) return { vertical: 0, horizontal: 0 };
  const read = (key: string) => {
    const prop = expr.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === key) as ts.PropertyAssignment | undefined;
    return numberOf(prop?.initializer, constants) ?? 0;
  };
  return { vertical: Math.min(read('top'), read('bottom')), horizontal: Math.min(read('left'), read('right')) };
}

/** Bir eksendeki en küçük olası boyut: açık ölçü varsa o, yoksa iç boşluk + içerik (yalnızca içerik: 20 px). */
function extent(style: Style, axis: keyof typeof AXES): number {
  const keys = AXES[axis];
  const explicit = Math.max(style[keys.size] ?? 0, style[keys.min] ?? 0);
  if (explicit > 0) return explicit;
  const fallback = style[keys.pad] ?? style.padding ?? 0;
  return (style[keys.start] ?? fallback) + (style[keys.end] ?? fallback) + CONTENT;
}

function measure(style: Style, slop: { vertical: number; horizontal: number }) {
  // flex ile alanı dolduran öğe (ör. alt pencerenin arkasındaki kapatma alanı) yeterince büyüktür.
  const fills = (style.flex ?? 0) > 0 && style.height === undefined;
  const height = extent(style, 'vertical') + 2 * slop.vertical;
  const width = extent(style, 'horizontal') + 2 * slop.horizontal;
  // Genişlik yalnızca açıkça verildiyse denetlenir; metinli düğmeler satır boyunca uzar.
  const sized = style.width !== undefined || style.minWidth !== undefined;
  const tooLow = !fills && height < MIN_TARGET;
  const tooNarrow = sized && width < MIN_TARGET;
  const reason = tooLow ? `yükseklik ${height} px` : tooNarrow ? `genişlik ${width} px` : '';
  return { height: fills ? null : height, width, ok: !tooLow && !tooNarrow, reason };
}

function isTouchable(node: ts.Node, source: ts.SourceFile): node is ts.JsxOpeningLikeElement {
  return (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && TOUCHABLES.has(node.tagName.getText(source));
}

export function auditFile(file: string, text = fs.readFileSync(file, 'utf8')): TargetReport[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const constants = readConstants(source);
  const sheets = readStyleSheets(source, constants);
  const reports: TargetReport[] = [];
  const visit = (node: ts.Node) => {
    if (isTouchable(node, source)) {
      const style: Style = Object.assign({}, ...styleNames(attribute(node, 'style')).map((name) => sheets.get(name) ?? {}));
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      reports.push({ file, line, element: node.tagName.getText(source), ...measure(style, hitSlopOf(node, constants)) });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return reports;
}

export function sourceFiles(root: string): string[] {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry: fs.Dirent) => {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'test' ? [] : sourceFiles(full);
    return entry.name.endsWith('.tsx') ? [full] : [];
  });
}
