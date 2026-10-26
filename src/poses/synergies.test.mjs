import test from 'node:test';
import assert from 'node:assert/strict';
import { SYNERGIES, SYNERGY_LIST, ARCH_VARIANTS, archSynergy, synergyValue, setSynergy } from './synergies.js';
import { applyOverrides } from './tunable.js';

const base = { id: 'p', body: { pitch: 90, roll: 0, yaw: 0 }, joints: {} };

test('wagi każdej synergii sumują się do 1 — wartość suwaka jest w stopniach całego ruchu', () => {
  for (const syn of SYNERGY_LIST) {
    const sum = syn.parts.reduce((s, [, , w]) => s + Math.abs(w), 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${syn.id}: ${sum}`);
  }
});

test('poza na zerze ma synergie na zerze, a ustawienie 0 niczego nie zmienia', () => {
  for (const syn of SYNERGY_LIST) {
    assert.equal(synergyValue(base, syn), 0);
    const next = setSynergy(base, {}, syn, 0);
    for (const [group, angle] of syn.parts) assert.equal(next.joints[group][angle], 0);
  }
});

test('łuk 40 rozkłada się po stawach wagami i czyta się z powrotem jako 40', () => {
  const syn = SYNERGIES['torso.arch'];
  const over = setSynergy(base, {}, syn, 40);
  const pose = applyOverrides(base, over);
  assert.ok(pose.joints.pelvis.tuck < 0, 'łuk = przodopochylenie miednicy (ujemny tuck)');
  assert.ok(pose.joints.spineLower.arch > pose.joints.spineUpper.arch, 'lędźwie dają więcej niż klatka');
  assert.ok(Math.abs(synergyValue(pose, syn) - 40) < 1e-6);
});

test('ruch jest przyrostowy: ręczne odchylenie klatki zostaje po przesunięciu suwaka', () => {
  const syn = SYNERGIES['torso.arch'];
  const tuned = applyOverrides(base, setSynergy(base, {}, syn, 30));
  // Instruktor wypina klatkę mocniej, niż wynika z proporcji.
  const manual = applyOverrides(tuned, { joints: { spineUpper: { arch: tuned.joints.spineUpper.arch + 15 } } });
  const before = synergyValue(manual, syn);
  const moved = applyOverrides(manual, setSynergy(manual, {}, syn, before + 10));
  // Wszystkie części przesunęły się o 10·w, więc odchylenie klatki od wzorca jest takie samo.
  const expectedUpper = manual.joints.spineUpper.arch + 10 * syn.parts[3][2];
  assert.ok(Math.abs(moved.joints.spineUpper.arch - expectedUpper) < 0.11);
  assert.ok(Math.abs(synergyValue(moved, syn) - (before + 10)) < 1e-6);
});

test('skręt tułowia omija miednicę i idzie głównie przez klatkę', () => {
  const syn = SYNERGIES['torso.twist'];
  assert.ok(!syn.parts.some(([g]) => g === 'pelvis'));
  const pose = applyOverrides(base, setSynergy(base, {}, syn, 50));
  assert.ok(pose.joints.spineUpper.twist > pose.joints.spineMid.twist);
  assert.ok(pose.joints.spineMid.twist > pose.joints.spineLower.twist);
});

test('każdy wariant łuku A/B/C sumuje wagi do 1 i ma pasma normy w zakresie suwaka', () => {
  for (const variant of Object.keys(ARCH_VARIANTS)) {
    const syn = archSynergy(variant);
    const sum = syn.parts.reduce((s, [, , w]) => s + Math.abs(w), 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${variant}: ${sum}`);
    assert.ok(syn.norm[0] >= syn.athl[0] && syn.norm[1] <= syn.athl[1], `${variant}: norma w paśmie wysportowanych`);
  }
});

test('synergia nie wypycha stawu poza jego suwak: łuk -120 zatrzymuje dolny krąg na -40', () => {
  const syn = SYNERGIES['torso.arch'];
  const pose = applyOverrides(base, setSynergy(base, {}, syn, -120));
  assert.equal(pose.joints.spineLower.arch, -40);
  // Kontrola negatywna: w środku zakresu nic nie jest obcinane.
  const mid = applyOverrides(base, setSynergy(base, {}, syn, -20));
  assert.ok(Math.abs(synergyValue(mid, syn) + 20) < 1e-6);
});
