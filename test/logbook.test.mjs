import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLogbookOptions, buildLogbookQuery, logbookFileName } from '../src/lib/logbook.mjs';

test('valida opciones de la bitácora', () => {
  const today = '2026-12-23';
  assert.equal(validateLogbookOptions({ sections: [], preset: 'month' }, today), 'Elige al menos una bitácora');
  assert.equal(validateLogbookOptions({ sections: ['lab'], preset: 'year' }, today), null);
  assert.equal(validateLogbookOptions({ sections: ['lab'], preset: 'custom', from: '', to: today }, today), 'Elige las fechas del periodo');
  assert.equal(validateLogbookOptions({ sections: ['lab'], preset: 'custom', from: '2026-12-20', to: '2026-12-01' }, today), 'La fecha inicial debe ser anterior a la final');
  assert.equal(validateLogbookOptions({ sections: ['lab'], preset: 'custom', from: '2024-01-01', to: today }, today), 'El periodo máximo es de 2 años');
  assert.equal(validateLogbookOptions({ sections: ['lab'], preset: 'custom', from: '2026-12-01', to: today }, today), null);
});

test('arma la consulta y el nombre del archivo', () => {
  assert.equal(buildLogbookQuery({ sections: ['maintenance', 'lab'], preset: 'month' }), 'sections=maintenance%2Clab&preset=month');
  assert.equal(buildLogbookQuery({ sections: ['lab'], preset: 'custom', from: '2026-12-01', to: '2026-12-15' }), 'sections=lab&preset=custom&from=2026-12-01&to=2026-12-15');
  assert.equal(logbookFileName({ name: 'Lavandería y Tintorería El Sol' }, new Date('2026-12-23T12:00:00Z')), 'Bitacora-Lavanderia-y-Tintoreria-El-Sol-2026-12-23.pdf');
});
