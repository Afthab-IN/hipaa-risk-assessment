import { CONTROLS } from './library';
import { emptyTreatment } from './treatment';
import type { Assessment, ImpactRating, Level, Rating, RiskScenario, Treatment } from './types';

export const TODAY = '2026-12-30';

export const rate = (
  initiation: Level,
  adverse: Level,
  impact: Partial<ImpactRating>,
  rationale = 'Because.',
): Rating => ({
  initiation,
  adverse,
  impact: { c: 0, i: 0, a: 0, ...impact },
  rationale,
});

export function scenario(id: string, over: Partial<RiskScenario> = {}): RiskScenario {
  return {
    id,
    threatEventId: 'TE-PHISH',
    sourceId: 'TS-CRIME',
    vulnerabilityId: 'V-MFA',
    assetIds: ['A-1'],
    controlIds: ['CTL-MFA'],
    noControlNote: '',
    rating: rate(3, 3, { c: 3 }),
    ...over,
  };
}

export function mitigation(scenarioId: string, over: Partial<Treatment> = {}): Treatment {
  return {
    ...emptyTreatment(scenarioId),
    decision: 'mitigate',
    plan: 'Do the thing.',
    owner: 'Ana Ortiz',
    dueDate: '2027-02-01',
    ...over,
  };
}

/** A small assessment where every step before sign-off is complete. */
export function makeAssessment(over: Partial<Assessment> = {}): Assessment {
  return {
    id: 'SRA-2026',
    year: 2026,
    title: '2026 HIPAA Security Risk Assessment',
    status: 'draft',
    method: 'nist-800-30',
    threshold: 3,
    tolerance: 'Treat Moderate and above.',
    scope: {
      organization: 'Cedarline Health',
      periodStart: '2026-11-01',
      periodEnd: '2026-12-31',
      assessor: 'Ana Ortiz',
      securityOfficer: 'Ben Okoro',
      locations: ['AVL'],
      systems: [
        {
          id: 'S-1',
          name: 'EHR',
          purpose: 'Charts',
          ephi: ['maintains'],
          hosting: 'vendor-hosted',
          owner: 'Ana Ortiz',
          vendor: 'ChartWell Systems',
        },
      ],
      flows: [
        {
          id: 'F-1',
          from: 'Clinic',
          to: 'EHR',
          data: 'Charts',
          channel: 'HTTPS',
          encrypted: 'yes',
          baa: 'yes',
        },
      ],
      notes: '',
    },
    assets: [
      {
        id: 'A-1',
        name: 'EHR tenant',
        type: 'cloud-service',
        systemId: 'S-1',
        locations: ['AVL'],
        handlesEphi: true,
        records: 1000,
        owner: 'Ana Ortiz',
        criticality: 'high',
      },
    ],
    scenarios: [
      scenario('RS-01', { rating: rate(5, 4, { c: 4 }) }), // likelihood 5, impact 4: High
      scenario('RS-02', {
        threatEventId: 'TE-RANSOM',
        vulnerabilityId: 'V-BACKUP',
        rating: rate(1, 1, { a: 2 }),
      }), // Very low
    ],
    controls: Object.fromEntries(
      CONTROLS.map((c) => [c.id, { status: 'implemented', evidence: 'Report on file', owner: 'Ben Okoro' }]),
    ),
    addressable: {},
    treatments: { 'RS-01': mitigation('RS-01', { targetLevel: 2 }) },
    signOffs: [],
    priorId: '',
    currentStep: 'scope',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
    finalizedOn: '',
    ...over,
  };
}
