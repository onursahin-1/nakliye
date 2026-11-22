/// <reference types="node" />
import * as path from 'path';

import { MIN_TARGET, auditFile, sourceFiles } from '@/test/touchTargets';

/**
 * NFR-05 kalite kapısı: uygulamadaki her dokunulabilir öğe (Pressable) en az 44 × 44 px dokunma alanına sahip olmalı.
 * Alan; stildeki yükseklik, iç boşluk ve hitSlop ile hesaplanır. Yeni bir düğme 44 px'in altında kalırsa bu test kırılır.
 */
describe('NFR-05 dokunma hedefleri', () => {
  const root = path.join(__dirname, '..', '..');

  it('gives every touchable in the app at least 44 px', () => {
    const reports = sourceFiles(root).flatMap((file) => auditFile(file));
    const failing = reports.filter((r) => !r.ok).map((r) => `${path.relative(root, r.file)}:${r.line} ${r.reason}`);

    expect(reports.length).toBeGreaterThan(50);
    expect(failing).toEqual([]);
  });

  it('counts height, padding and hitSlop, and catches small targets', () => {
    const sample = `
      const ROW = 44;
      const a = <Pressable style={styles.small} />;
      const b = <Pressable style={styles.small} hitSlop={2} />;
      const c = <Pressable style={[styles.padded, on && styles.other]} />;
      const d = <Pressable hitSlop={8}><Text>Bağlantı</Text></Pressable>;
      const e = <Pressable hitSlop={12}><Text>Bağlantı</Text></Pressable>;
      const f = <Pressable style={styles.row} />;
      const g = <Pressable style={styles.icon} hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }} />;
      const h = <Pressable style={styles.backdrop} />;
      const styles = StyleSheet.create({
        small: { height: 40 },
        padded: { paddingVertical: 12 },
        other: { color: 'red' },
        row: { height: ROW },
        icon: { width: 24, height: 24 },
        backdrop: { flex: 1 },
      });`;

    const result = auditFile('Sample.tsx', sample).map((r) => [r.ok, r.height, r.width]);

    expect(result).toEqual([
      [false, 40, 20],
      [true, 44, 24],
      [true, 44, 20],
      [false, 36, 36],
      [true, 44, 44],
      [true, MIN_TARGET, 20],
      [false, 44, 32],
      [true, null, 20],
    ]);
  });
});
