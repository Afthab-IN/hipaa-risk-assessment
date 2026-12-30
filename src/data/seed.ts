import { addDays, toISODate } from '../domain/dates';
import { CONTROLS, LOCATIONS, ORGANIZATION } from '../domain/library';
import { intBetween, mulberry32 } from '../domain/prng';
import type {
  Asset,
  Assessment,
  ControlState,
  ControlStatus,
  DataFlow,
  ImpactRating,
  ISODate,
  Level,
  LocationCode,
  Milestone,
  RiskScenario,
  ScopedSystem,
  Treatment,
} from '../domain/types';

/**
 * Deterministic demo data for Cedarline Health (fictional). Two assessments: last year's, final and
 * signed, and this year's, carried forward from it and nearly finished. Dates are placed relative to
 * the day the demo is first opened so the treatment plan always has something overdue and due soon.
 * Every person, vendor and number here is invented.
 */

export const PEOPLE = {
  itDirector: 'Renata Alvarez',
  sysadmin: 'Owen Delacroix',
  analyst: 'Priya Raman',
  privacy: 'Tomás Reyes',
  ehrLead: 'Hana Kobayashi',
  coo: 'Elaine Mwangi',
  cfo: 'Desmond Hale',
  hr: 'Gwen Albright',
  clinicOps: 'Lucía Ferreira',
  revenue: 'Jamal Pruitt',
} as const;

const CLINICS: LocationCode[] = LOCATIONS.filter((l) => l.kind !== 'remote').map((l) => l.code);
const ALL: LocationCode[] = LOCATIONS.map((l) => l.code);

const SYSTEMS: ScopedSystem[] = [
  {
    id: 'SYS-EHR',
    name: 'ChartWell EHR and patient portal',
    purpose: 'Charts, orders, scheduling, e-prescribing and the patient portal.',
    ephi: ['creates', 'receives', 'maintains', 'transmits'],
    hosting: 'vendor-hosted',
    owner: PEOPLE.ehrLead,
    vendor: 'ChartWell Systems',
  },
  {
    id: 'SYS-M365',
    name: 'Email and file collaboration (Microsoft 365)',
    purpose: 'Staff email, shared mailboxes, OneDrive, SharePoint and Teams.',
    ephi: ['creates', 'receives', 'maintains', 'transmits'],
    hosting: 'cloud',
    owner: PEOPLE.sysadmin,
    vendor: 'Microsoft (BAA via online services terms)',
  },
  {
    id: 'SYS-BILLING',
    name: 'Claims and billing clearinghouse',
    purpose: 'Claims, remittances and eligibility checks for the revenue-cycle team.',
    ephi: ['receives', 'transmits'],
    hosting: 'vendor-hosted',
    owner: PEOPLE.revenue,
    vendor: 'Northgate Billing Services',
  },
  {
    id: 'SYS-LAB',
    name: 'Reference lab interface',
    purpose: 'Lab orders out and results back into the chart.',
    ephi: ['receives', 'transmits'],
    hosting: 'hybrid',
    owner: PEOPLE.ehrLead,
    vendor: 'Pinecrest Labs',
  },
  {
    id: 'SYS-FILES',
    name: 'Asheville file server',
    purpose: 'Scanned outside records, consent forms and department shares.',
    ephi: ['maintains'],
    hosting: 'on-premises',
    owner: PEOPLE.sysadmin,
    vendor: '',
  },
  {
    id: 'SYS-BACKUP',
    name: 'Backup appliance and cloud copy',
    purpose: 'Nightly backups of servers and the file share, replicated off site.',
    ephi: ['maintains', 'transmits'],
    hosting: 'hybrid',
    owner: PEOPLE.sysadmin,
    vendor: 'Ridgeway Cloud Backup',
  },
  {
    id: 'SYS-PHONE',
    name: 'VoIP phones, voicemail and e-fax',
    purpose: 'Clinic phone lines, patient voicemail and fax to outside providers.',
    ephi: ['receives', 'maintains', 'transmits'],
    hosting: 'cloud',
    owner: PEOPLE.analyst,
    vendor: 'Bluefield Voice',
  },
  {
    id: 'SYS-IMAGING',
    name: 'Imaging and ECG devices',
    purpose: 'X-ray and ECG carts that send studies to the chart.',
    ephi: ['creates', 'transmits'],
    hosting: 'on-premises',
    owner: PEOPLE.clinicOps,
    vendor: 'Device vendors under service contracts',
  },
  {
    id: 'SYS-ENDPOINTS',
    name: 'Workstations, laptops and phones',
    purpose: 'Clinic workstations, staff laptops and phones with work apps.',
    ephi: ['creates', 'receives', 'maintains', 'transmits'],
    hosting: 'on-premises',
    owner: PEOPLE.analyst,
    vendor: '',
  },
];

const FLOWS: DataFlow[] = [
  {
    id: 'F-01',
    from: 'Clinic workstations',
    to: 'ChartWell EHR',
    data: 'Charts, orders and notes',
    channel: 'HTTPS (TLS 1.2+)',
    encrypted: 'yes',
    baa: 'yes',
  },
  {
    id: 'F-02',
    from: 'ChartWell EHR',
    to: 'Northgate Billing Services',
    data: 'Claims and remittances (X12 837 and 835)',
    channel: 'SFTP',
    encrypted: 'yes',
    baa: 'yes',
  },
  {
    id: 'F-03',
    from: 'Pinecrest Labs',
    to: 'ChartWell EHR',
    data: 'Lab orders and results (HL7 v2)',
    channel: 'Site-to-site VPN',
    encrypted: 'yes',
    baa: 'yes',
  },
  {
    id: 'F-04',
    from: 'Front desk',
    to: 'Specialists and outside providers',
    data: 'Referrals and records requests',
    channel: 'E-fax through the phone system',
    encrypted: 'no',
    baa: 'n/a',
  },
  {
    id: 'F-05',
    from: 'Care coordination mailboxes',
    to: 'Patients and outside providers',
    data: 'Visit summaries and care plans',
    channel: 'Email',
    encrypted: 'no',
    baa: 'n/a',
  },
  {
    id: 'F-06',
    from: 'Backup appliance',
    to: 'Ridgeway Cloud Backup',
    data: 'Full and incremental server backups',
    channel: 'HTTPS (TLS 1.2+), encrypted at rest',
    encrypted: 'yes',
    baa: 'yes',
  },
  {
    id: 'F-07',
    from: 'Remote revenue-cycle team',
    to: 'ChartWell EHR and clearinghouse',
    data: 'Billing records and eligibility',
    channel: 'Mesh VPN and HTTPS',
    encrypted: 'yes',
    baa: 'n/a',
  },
  {
    id: 'F-08',
    from: 'Imaging and ECG devices',
    to: 'ChartWell EHR',
    data: 'Studies and ECG reports (DICOM, PDF)',
    channel: 'Clinic LAN',
    encrypted: 'no',
    baa: 'n/a',
  },
];

function assets(seed: number): Asset[] {
  // Record counts vary a little by seed so they read like estimates, not round numbers.
  const r = mulberry32(seed);
  const n = (base: number) => base + intBetween(r, 0, Math.round(base * 0.06));
  const a = (
    id: string,
    name: string,
    type: Asset['type'],
    systemId: string,
    locations: LocationCode[],
    records: number,
    owner: string,
    criticality: Asset['criticality'],
  ): Asset => ({
    id,
    name,
    type,
    systemId,
    locations,
    handlesEphi: records > 0,
    records,
    owner,
    criticality,
  });
  return [
    a('A-01', 'ChartWell EHR tenant', 'cloud-service', 'SYS-EHR', ALL, n(148_000), PEOPLE.ehrLead, 'high'),
    a('A-02', 'Patient portal', 'application', 'SYS-EHR', ALL, n(61_000), PEOPLE.ehrLead, 'high'),
    a(
      'A-03',
      'Staff and shared mailboxes',
      'cloud-service',
      'SYS-M365',
      ALL,
      n(38_000),
      PEOPLE.sysadmin,
      'high',
    ),
    a(
      'A-04',
      'OneDrive and SharePoint',
      'cloud-service',
      'SYS-M365',
      ALL,
      n(17_500),
      PEOPLE.sysadmin,
      'moderate',
    ),
    a('A-05', 'File server (AVL-FS01)', 'server', 'SYS-FILES', ['AVL'], n(41_000), PEOPLE.sysadmin, 'high'),
    a('A-06', 'Domain controllers', 'server', '', ['AVL', 'CLT'], 0, PEOPLE.sysadmin, 'high'),
    a(
      'A-07',
      'Backup appliance and cloud copy',
      'backup',
      'SYS-BACKUP',
      ['AVL'],
      n(148_000),
      PEOPLE.sysadmin,
      'high',
    ),
    a(
      'A-08',
      'Clinic workstations (138)',
      'endpoint',
      'SYS-ENDPOINTS',
      CLINICS,
      n(9_000),
      PEOPLE.analyst,
      'moderate',
    ),
    a(
      'A-09',
      'Staff laptops (46)',
      'endpoint',
      'SYS-ENDPOINTS',
      ['AVL', 'RCM', 'CLT', 'DUR'],
      n(4_800),
      PEOPLE.analyst,
      'moderate',
    ),
    a('A-10', 'Phones with work apps', 'mobile', 'SYS-ENDPOINTS', ALL, n(2_400), PEOPLE.analyst, 'moderate'),
    a('A-11', 'Clinic networks and firewalls', 'network', '', CLINICS, 0, PEOPLE.sysadmin, 'high'),
    a('A-12', 'VPN and remote access', 'network', '', ['AVL', 'RCM'], 0, PEOPLE.sysadmin, 'high'),
    a(
      'A-13',
      'Clearinghouse account and SFTP link',
      'cloud-service',
      'SYS-BILLING',
      ['AVL', 'RCM'],
      n(126_000),
      PEOPLE.revenue,
      'high',
    ),
    a(
      'A-14',
      'Lab interface engine',
      'application',
      'SYS-LAB',
      CLINICS,
      n(52_000),
      PEOPLE.ehrLead,
      'moderate',
    ),
    a(
      'A-15',
      'Phone system, voicemail and e-fax',
      'cloud-service',
      'SYS-PHONE',
      ALL,
      n(6_200),
      PEOPLE.analyst,
      'moderate',
    ),
    a(
      'A-16',
      'Imaging and ECG devices',
      'medical-device',
      'SYS-IMAGING',
      ['CLT', 'DUR', 'TYS', 'CHA'],
      n(23_000),
      PEOPLE.clinicOps,
      'high',
    ),
    a(
      'A-17',
      'Paper intake forms awaiting scanning',
      'paper',
      '',
      ['AVL', 'BOO'],
      n(900),
      PEOPLE.clinicOps,
      'low',
    ),
  ];
}

function ctl(status: ControlStatus, evidence: string, owner: string): ControlState {
  return { status, evidence, owner };
}

const CURRENT_CONTROLS: Record<string, ControlState> = {
  'CTL-SRA': ctl(
    'implemented',
    'Signed prior-year SRA report on file; this assessment in progress.',
    PEOPLE.itDirector,
  ),
  'CTL-RMP': ctl(
    'implemented',
    'Treatment plan reviewed at the monthly security meeting; minutes on SharePoint.',
    PEOPLE.itDirector,
  ),
  'CTL-SANCTION': ctl(
    'implemented',
    'Sanction policy v3 in the HR handbook; two sanctions logged this year.',
    PEOPLE.hr,
  ),
  'CTL-ACCESS-REVIEW': ctl(
    'partial',
    'VIP alerts on; the monthly sampled review is not running yet.',
    PEOPLE.privacy,
  ),
  'CTL-OFFBOARD': ctl(
    'partial',
    'Checklist exists; 4 of 31 leavers in the sample kept an account for over a day.',
    PEOPLE.hr,
  ),
  'CTL-RBAC': ctl(
    'partial',
    'Clinical roles reviewed; front desk and billing roles still broad.',
    PEOPLE.ehrLead,
  ),
  'CTL-TRAINING': ctl(
    'implemented',
    'Completion 96%; phishing click rate 6.1% over the last quarter.',
    PEOPLE.analyst,
  ),
  'CTL-EDR': ctl(
    'implemented',
    'EDR console shows 100% of servers and 98% of workstations reporting.',
    PEOPLE.sysadmin,
  ),
  'CTL-PATCH': ctl(
    'implemented',
    'Patch compliance report: 94% of devices current within 30 days.',
    PEOPLE.sysadmin,
  ),
  'CTL-MFA': ctl(
    'partial',
    'MFA on all user mailboxes and VPN; 7 shared mailboxes still excluded.',
    PEOPLE.itDirector,
  ),
  'CTL-PAM': ctl('partial', 'Vault in use by IT; two vendor accounts still shared.', PEOPLE.sysadmin),
  'CTL-IR': ctl('implemented', 'IR plan v4; tabletop run in the spring with leadership.', PEOPLE.itDirector),
  'CTL-BACKUP': ctl(
    'partial',
    'Nightly jobs succeed; immutable cloud copy enabled for the file server only.',
    PEOPLE.sysadmin,
  ),
  'CTL-RESTORE-TEST': ctl('planned', '', PEOPLE.sysadmin),
  'CTL-DR': ctl(
    'implemented',
    'DR plan with RTO and RPO per system, reviewed after the 2024 flooding.',
    PEOPLE.itDirector,
  ),
  'CTL-DOWNTIME': ctl('partial', 'Downtime packets at 4 of 9 clinics.', PEOPLE.clinicOps),
  'CTL-LTE': ctl('partial', 'LTE failover live at 6 of 9 clinics.', PEOPLE.sysadmin),
  'CTL-BAA': ctl('partial', 'BAAs on file for 22 of 24 vendors; security reviews for 9.', PEOPLE.privacy),
  'CTL-FDE': ctl('partial', 'Encryption reported on 41 of 46 laptops.', PEOPLE.analyst),
  'CTL-MDM': ctl('partial', 'Company phones enrolled; personal phones with mail are not.', PEOPLE.analyst),
  'CTL-LOCK': ctl(
    'implemented',
    'Group policy: lock after 10 minutes; tap badges at shared stations.',
    PEOPLE.sysadmin,
  ),
  'CTL-EMAIL-PROTECT': ctl('not-implemented', '', PEOPLE.analyst),
  'CTL-TLS': ctl(
    'implemented',
    'Interface inventory shows TLS 1.2+ or SFTP on every external interface.',
    PEOPLE.ehrLead,
  ),
  'CTL-SHARING': ctl('planned', '', PEOPLE.sysadmin),
  'CTL-SEGMENT': ctl('not-implemented', '', PEOPLE.sysadmin),
  'CTL-FACILITY': ctl(
    'implemented',
    'Badge readers on IT rooms; access list reviewed each quarter.',
    PEOPLE.itDirector,
  ),
  'CTL-ENVMON': ctl('not-implemented', '', PEOPLE.sysadmin),
  'CTL-DISPOSAL': ctl(
    'implemented',
    'Certificates of destruction from the disposal vendor for every batch.',
    PEOPLE.analyst,
  ),
};

const ADDRESSABLE_NOTES: Record<string, string> = {
  TERM: 'Reasonable and appropriate. Partly in place; automatic disablement from the HR system is in the treatment plan (RS-14).',
  ACCAUTH:
    'Reasonable and appropriate. Role cleanup for front desk and billing is under way; anonymous sharing will be disabled (RS-10).',
  ACCMOD:
    'Reasonable and appropriate. Managers approve role changes by ticket; the HR feed will close the gap at termination.',
  LOGIN:
    'Reasonable and appropriate. Sign-in alerts cover user mailboxes; shared mailboxes join when MFA is extended (RS-01).',
  PWD: 'Reasonable and appropriate. Password policy follows NIST SP 800-63B length rules; remaining shared vendor accounts move to the vault.',
  TESTING:
    'Reasonable and appropriate. Quarterly restore tests start this year (RS-18); DR plan was revised after the 2024 flooding.',
  ENCREST:
    'Reasonable and appropriate. Laptops without encryption are being replaced; phones are covered by app protection (RS-04, RS-05).',
};

function rating(initiation: Level, adverse: Level, impact: ImpactRating, rationale: string) {
  return { initiation, adverse, impact, rationale };
}
const cia = (c: Level | 0, i: Level | 0, a: Level | 0): ImpactRating => ({ c, i, a });

type ScenarioSeed = Omit<RiskScenario, 'rating' | 'noControlNote'> & {
  now: RiskScenario['rating'];
  prior: RiskScenario['rating'] | 'absent';
};

const SCENARIOS: ScenarioSeed[] = [
  {
    id: 'RS-01',
    threatEventId: 'TE-PHISH',
    sourceId: 'TS-CRIME',
    vulnerabilityId: 'V-MFA',
    assetIds: ['A-03', 'A-04'],
    controlIds: ['CTL-MFA', 'CTL-TRAINING', 'CTL-EDR'],
    now: rating(
      5,
      3,
      cia(4, 2, 1),
      'Phishing reaches staff every week. MFA now covers user mailboxes, but 7 shared mailboxes with years of referral mail remain exposed.',
    ),
    prior: rating(5, 4, cia(4, 2, 1), 'No MFA on most mailboxes; two compromised accounts last year.'),
  },
  {
    id: 'RS-02',
    threatEventId: 'TE-RANSOM',
    sourceId: 'TS-CRIME',
    vulnerabilityId: 'V-BACKUP',
    assetIds: ['A-05', 'A-06', 'A-07', 'A-08'],
    controlIds: ['CTL-EDR', 'CTL-BACKUP', 'CTL-IR'],
    now: rating(
      4,
      4,
      cia(4, 4, 5),
      'Healthcare is a top ransomware target. Only the file server has an immutable copy; domain and EHR exports could be encrypted with the backups.',
    ),
    prior: rating(4, 5, cia(4, 4, 5), 'Backups were on the domain and reachable with admin credentials.'),
  },
  {
    id: 'RS-03',
    threatEventId: 'TE-EXPLOIT',
    sourceId: 'TS-CRIME',
    vulnerabilityId: 'V-PATCH',
    assetIds: ['A-05', 'A-06', 'A-11', 'A-12'],
    controlIds: ['CTL-PATCH', 'CTL-EDR'],
    now: rating(
      4,
      3,
      cia(4, 3, 4),
      'Patch compliance is now 94% within 30 days; the VPN and firewalls get critical fixes within 7 days.',
    ),
    prior: rating(
      4,
      4,
      cia(4, 3, 4),
      'Servers ran 60 to 90 days behind; VPN firmware had a known exploited flaw for three weeks.',
    ),
  },
  {
    id: 'RS-04',
    threatEventId: 'TE-DEVICE',
    sourceId: 'TS-THIEF',
    vulnerabilityId: 'V-FDE',
    assetIds: ['A-09'],
    controlIds: ['CTL-FDE', 'CTL-MDM'],
    now: rating(
      3,
      2,
      cia(3, 0, 1),
      'Encryption now reports on 41 of 46 laptops; the other 5 rarely leave the Asheville office.',
    ),
    prior: rating(3, 4, cia(3, 0, 1), 'No reporting on which laptops were encrypted.'),
  },
  {
    id: 'RS-05',
    threatEventId: 'TE-DEVICE',
    sourceId: 'TS-USER',
    vulnerabilityId: 'V-MDM',
    assetIds: ['A-10'],
    controlIds: ['CTL-MDM', 'CTL-LOCK'],
    now: rating(
      4,
      3,
      cia(3, 0, 1),
      'New this year: personal phones with the EHR app and mail are outside MDM, so a lost phone cannot be wiped.',
    ),
    prior: 'absent',
  },
  {
    id: 'RS-06',
    threatEventId: 'TE-SNOOP',
    sourceId: 'TS-INSIDER',
    vulnerabilityId: 'V-AUDITLOG',
    assetIds: ['A-01'],
    controlIds: ['CTL-ACCESS-REVIEW', 'CTL-RBAC', 'CTL-SANCTION'],
    now: rating(
      3,
      4,
      cia(4, 1, 0),
      'VIP and same-surname alerts are on; routine sampled review has not started, so most snooping would still go unseen.',
    ),
    prior: rating(3, 5, cia(4, 1, 0), 'Access logs existed but nobody looked at them.'),
  },
  {
    id: 'RS-07',
    threatEventId: 'TE-SNOOP',
    sourceId: 'TS-INSIDER',
    vulnerabilityId: 'V-RBAC',
    assetIds: ['A-01'],
    controlIds: ['CTL-RBAC', 'CTL-TRAINING'],
    now: rating(2, 3, cia(3, 1, 0), 'Clinical roles were narrowed to home clinics this year.'),
    prior: rating(3, 3, cia(3, 1, 0), 'All roles could open any chart at any clinic.'),
  },
  {
    id: 'RS-08',
    threatEventId: 'TE-MISDIRECT',
    sourceId: 'TS-USER',
    vulnerabilityId: 'V-EMAIL-DLP',
    assetIds: ['A-03', 'A-15'],
    controlIds: ['CTL-TRAINING', 'CTL-EMAIL-PROTECT'],
    now: rating(
      4,
      4,
      cia(3, 0, 0),
      'Care coordination now emails summaries to outside providers daily; three misdirected emails were reported this year.',
    ),
    prior: rating(4, 3, cia(3, 0, 0), 'Low email volume to outside parties.'),
  },
  {
    id: 'RS-09',
    threatEventId: 'TE-VENDOR',
    sourceId: 'TS-PARTNER',
    vulnerabilityId: 'V-BAA',
    assetIds: ['A-13', 'A-14'],
    controlIds: ['CTL-BAA', 'CTL-TLS'],
    now: rating(
      3,
      4,
      cia(5, 2, 3),
      'Large clearinghouse breaches in the sector showed one vendor can expose every claim. Two vendors with ePHI still lack a security review.',
    ),
    prior: rating(2, 4, cia(4, 2, 3), 'Vendor breaches were rare in our history.'),
  },
  {
    id: 'RS-10',
    threatEventId: 'TE-SHARING',
    sourceId: 'TS-USER',
    vulnerabilityId: 'V-SHARING',
    assetIds: ['A-04'],
    controlIds: ['CTL-SHARING'],
    now: rating(
      4,
      3,
      cia(3, 1, 0),
      'New this year: a scan found 212 anonymous links in department sites, 9 to files with patient names.',
    ),
    prior: 'absent',
  },
  {
    id: 'RS-11',
    threatEventId: 'TE-EHR-DOWN',
    sourceId: 'TS-SOFTWARE',
    vulnerabilityId: 'V-DOWNTIME',
    assetIds: ['A-01', 'A-02', 'A-08'],
    controlIds: ['CTL-DOWNTIME', 'CTL-DR'],
    now: rating(
      3,
      4,
      cia(0, 2, 4),
      'Two EHR outages over 3 hours this year. Clinics with downtime packets kept seeing patients; the other five rescheduled.',
    ),
    prior: rating(3, 5, cia(0, 2, 4), 'No downtime procedures at any clinic.'),
  },
  {
    id: 'RS-12',
    threatEventId: 'TE-OUTAGE',
    sourceId: 'TS-UTILITY',
    vulnerabilityId: 'V-SINGLE-ISP',
    assetIds: ['A-11', 'A-08'],
    controlIds: ['CTL-LTE', 'CTL-DOWNTIME'],
    now: rating(
      4,
      3,
      cia(0, 0, 3),
      'Circuit outages happen several times a year; LTE failover now covers 6 of 9 clinics.',
    ),
    prior: rating(4, 5, cia(0, 0, 3), 'Single circuit at every clinic.'),
  },
  {
    id: 'RS-13',
    threatEventId: 'TE-WEATHER',
    sourceId: 'TS-WEATHER',
    vulnerabilityId: 'V-FLOODPLAIN',
    assetIds: ['A-08', 'A-16', 'A-17'],
    controlIds: ['CTL-DR'],
    now: rating(
      2,
      4,
      cia(2, 0, 4),
      'The 2024 hurricane flooding in western North Carolina closed the Boone clinic for 11 days. Its network rack sits at floor level.',
    ),
    prior: rating(2, 3, cia(2, 0, 4), 'Flooding considered unlikely to reach clinic equipment.'),
  },
  {
    id: 'RS-14',
    threatEventId: 'TE-STALE',
    sourceId: 'TS-INSIDER',
    vulnerabilityId: 'V-OFFBOARD',
    assetIds: ['A-01', 'A-03', 'A-12'],
    controlIds: ['CTL-OFFBOARD'],
    now: rating(
      3,
      3,
      cia(4, 2, 0),
      'Sample of 31 leavers: 4 kept an account for more than a day, one for 19 days.',
    ),
    prior: rating(3, 4, cia(4, 2, 0), 'No verification of account removal.'),
  },
  {
    id: 'RS-15',
    threatEventId: 'TE-MEDDEV',
    sourceId: 'TS-CRIME',
    vulnerabilityId: 'V-LEGACY-OS',
    assetIds: ['A-16'],
    controlIds: ['CTL-EDR'],
    now: rating(
      4,
      4,
      cia(3, 4, 4),
      'Four ECG carts run an unsupported OS on the same network as workstations; EDR cannot be installed on them.',
    ),
    prior: rating(3, 4, cia(3, 4, 4), 'Devices were believed to be isolated.'),
  },
  {
    id: 'RS-16',
    threatEventId: 'TE-ADMIN',
    sourceId: 'TS-ADMIN',
    vulnerabilityId: 'V-SHARED-ADMIN',
    assetIds: ['A-05', 'A-06', 'A-01'],
    controlIds: ['CTL-PAM', 'CTL-BACKUP'],
    now: rating(2, 3, cia(1, 4, 2), 'IT now uses named admin accounts; two vendor accounts remain shared.'),
    prior: rating(3, 3, cia(1, 4, 2), 'All IT staff shared one domain admin account.'),
  },
  {
    id: 'RS-17',
    threatEventId: 'TE-DATALOSS',
    sourceId: 'TS-HARDWARE',
    vulnerabilityId: 'V-SERVER-ROOM',
    assetIds: ['A-05', 'A-06', 'A-07'],
    controlIds: ['CTL-BACKUP', 'CTL-FACILITY'],
    now: rating(
      2,
      2,
      cia(0, 3, 3),
      'New UPS and a replaced storage array lowered the chance of a failure causing loss.',
    ),
    prior: rating(3, 3, cia(0, 3, 3), 'Storage array past end of support.'),
  },
  {
    id: 'RS-18',
    threatEventId: 'TE-DATALOSS',
    sourceId: 'TS-HARDWARE',
    vulnerabilityId: 'V-RESTORE',
    assetIds: ['A-07'],
    controlIds: ['CTL-BACKUP', 'CTL-RESTORE-TEST'],
    now: rating(
      2,
      4,
      cia(0, 3, 4),
      'No restore has been timed; nobody knows whether the 24-hour recovery target for the file server is realistic.',
    ),
    prior: rating(2, 4, cia(0, 3, 4), 'Restores were never tested.'),
  },
  {
    id: 'RS-19',
    threatEventId: 'TE-OUTAGE',
    sourceId: 'TS-UTILITY',
    vulnerabilityId: 'V-SERVER-ROOM',
    assetIds: ['A-05', 'A-06'],
    controlIds: ['CTL-FACILITY'],
    now: rating(
      2,
      1,
      cia(0, 0, 3),
      'The UPS and generator at Asheville carry the server room through any outage seen so far.',
    ),
    prior: rating(2, 1, cia(0, 0, 3), 'UPS and generator in place.'),
  },
];

/** Present only last year; folded into RS-01 this year. */
const PRIOR_ONLY: RiskScenario = {
  id: 'RS-20',
  threatEventId: 'TE-PHISH',
  sourceId: 'TS-CRIME',
  vulnerabilityId: 'V-TRAINING',
  assetIds: ['A-03'],
  controlIds: ['CTL-TRAINING'],
  noControlNote: '',
  rating: rating(4, 3, cia(3, 1, 1), 'Training completion was 71% and the simulated click rate 18%.'),
};

const ms = (items: [string, boolean][], prefix: string): Milestone[] =>
  items.map(([text, done], i) => ({ id: `${prefix}-m${i + 1}`, text, done }));

function treatment(scenarioId: string, over: Partial<Treatment>): Treatment {
  return {
    scenarioId,
    decision: 'mitigate',
    plan: '',
    owner: '',
    dueDate: '',
    status: 'not-started',
    milestones: [],
    targetLevel: null,
    justification: '',
    approver: '',
    blockedReason: '',
    completedOn: '',
    carriedFrom: '',
    ...over,
  };
}

export const TOLERANCE =
  'Every risk rated Moderate or higher gets a treatment decision. Very high risks must be mitigated, transferred or avoided. The Chief Operating Officer may accept Moderate and High risks with a written reason. Low and Very low risks are monitored and re-rated at the next assessment.';

export interface Seed {
  prior: Assessment;
  current: Assessment;
}

export function buildSeed(now: Date): Seed {
  const today: ISODate = toISODate(now);
  const iso = now.toISOString();
  const year = now.getFullYear();
  const priorYear = year - 1;
  const priorId = `SRA-${priorYear}`;
  const currentId = `SRA-${year}`;
  const d = (days: number) => addDays(today, days);
  const pd = (days: number) => addDays(today, days - 365);

  const priorEnd = pd(20);
  const prior: Assessment = {
    id: priorId,
    year: priorYear,
    title: `${priorYear} HIPAA Security Risk Assessment`,
    status: 'final',
    method: 'nist-800-30',
    threshold: 3,
    tolerance: TOLERANCE,
    scope: {
      organization: ORGANIZATION,
      periodStart: pd(-60),
      periodEnd: priorEnd,
      assessor: PEOPLE.analyst,
      securityOfficer: PEOPLE.itDirector,
      locations: [...ALL],
      systems: SYSTEMS.filter((s) => s.id !== 'SYS-IMAGING').map((s) => ({ ...s })),
      flows: FLOWS.filter((f) => f.id !== 'F-08').map((f) => ({
        ...f,
        encrypted: f.id === 'F-05' ? 'yes' : f.encrypted,
      })),
      notes:
        'First assessment using the NIST SP 800-30 matrix. Imaging devices were treated as part of clinic workstations.',
    },
    assets: assets(priorYear).filter((x) => x.id !== 'A-16' && x.id !== 'A-10'),
    scenarios: [
      ...SCENARIOS.filter((s) => s.prior !== 'absent').map(({ now: _n, prior: p, ...s }) => ({
        ...s,
        assetIds: s.assetIds.filter((x) => x !== 'A-16' && x !== 'A-10'),
        controlIds: [...s.controlIds],
        noControlNote: '',
        rating: p === 'absent' ? null : p,
      })),
      PRIOR_ONLY,
    ].map((s) => (s.assetIds.length ? s : { ...s, assetIds: ['A-08'] })),
    controls: {
      ...structuredClone(CURRENT_CONTROLS),
      'CTL-PATCH': ctl(
        'partial',
        'Patching monthly when time allowed; servers 60 to 90 days behind.',
        PEOPLE.sysadmin,
      ),
      'CTL-MFA': ctl('partial', 'MFA on VPN and admin accounts only.', PEOPLE.itDirector),
      'CTL-ACCESS-REVIEW': ctl('not-implemented', '', PEOPLE.privacy),
      'CTL-DOWNTIME': ctl('not-implemented', '', PEOPLE.clinicOps),
      'CTL-LTE': ctl('not-implemented', '', PEOPLE.sysadmin),
      'CTL-TRAINING': ctl('partial', 'Completion 71%; simulated click rate 18%.', PEOPLE.analyst),
    },
    addressable: {
      ...ADDRESSABLE_NOTES,
      REMIND:
        'Reasonable and appropriate. Monthly phishing simulations start this year with follow-up coaching.',
    },
    treatments: {},
    signOffs: [
      {
        role: 'security-officer',
        name: PEOPLE.itDirector,
        title: 'IT Director and Security Official',
        signedOn: priorEnd,
      },
      { role: 'executive', name: PEOPLE.coo, title: 'Chief Operating Officer', signedOn: priorEnd },
    ],
    priorId: '',
    currentStep: 'report',
    createdAt: new Date(now.getTime() - 425 * 86_400_000).toISOString(),
    updatedAt: new Date(now.getTime() - 345 * 86_400_000).toISOString(),
    finalizedOn: priorEnd,
  };

  const done = (id: string, plan: string, owner: string, due: number, completed: number, steps: string[]) =>
    treatment(id, {
      plan,
      owner,
      dueDate: pd(due),
      status: 'done',
      completedOn: pd(completed),
      milestones: ms(
        steps.map((s) => [s, true]),
        id,
      ),
      targetLevel: 2,
    });

  prior.treatments = {
    'RS-01': treatment('RS-01', {
      plan: 'Turn on MFA for every mailbox, block legacy sign-in protocols and require number matching.',
      owner: PEOPLE.itDirector,
      dueDate: pd(90),
      status: 'in-progress',
      milestones: ms(
        [
          ['Block legacy authentication', false],
          ['MFA for user mailboxes', false],
          ['MFA for shared mailboxes', false],
        ],
        'P01',
      ),
      targetLevel: 3,
    }),
    'RS-02': treatment('RS-02', {
      plan: 'Add an immutable backup copy off the domain and rehearse a full restore.',
      owner: PEOPLE.sysadmin,
      dueDate: pd(120),
      status: 'in-progress',
      milestones: ms(
        [
          ['Immutable cloud copy', false],
          ['Separate backup admin accounts', false],
          ['Ransomware restore exercise', false],
        ],
        'P02',
      ),
      targetLevel: 3,
    }),
    'RS-03': done(
      'RS-03',
      'Weekly server patch window; 7-day target for internet-facing fixes.',
      PEOPLE.sysadmin,
      120,
      101,
      ['Patch window agreed with clinics', 'VPN firmware current'],
    ),
    'RS-04': done(
      'RS-04',
      'Enforce disk encryption through endpoint management and report weekly.',
      PEOPLE.analyst,
      150,
      133,
      ['Encryption policy pushed', 'Weekly report to IT director'],
    ),
    'RS-06': done(
      'RS-06',
      'Turn on EHR VIP and same-surname alerts routed to the privacy office.',
      PEOPLE.privacy,
      150,
      140,
      ['Alerts enabled in ChartWell'],
    ),
    'RS-07': done(
      'RS-07',
      'Narrow clinical roles to home clinics with a break-glass option.',
      PEOPLE.ehrLead,
      180,
      172,
      ['Role design approved', 'Roles migrated'],
    ),
    'RS-08': treatment('RS-08', {
      decision: 'accept',
      justification: 'Low external email volume; staff use the portal for most patient messages.',
      approver: PEOPLE.coo,
      targetLevel: null,
    }),
    'RS-09': done(
      'RS-09',
      'Collect missing BAAs and start yearly vendor security questionnaires.',
      PEOPLE.privacy,
      200,
      188,
      ['BAA gap list', 'Questionnaires sent'],
    ),
    'RS-11': done(
      'RS-11',
      'Agree an availability commitment and incident contact path with ChartWell.',
      PEOPLE.ehrLead,
      150,
      120,
      ['Contract addendum signed'],
    ),
    'RS-12': done(
      'RS-12',
      'Install LTE failover routers, starting with the busiest clinics.',
      PEOPLE.sysadmin,
      240,
      230,
      ['Six clinics live'],
    ),
    'RS-14': done('RS-14', 'Add an IT sign-off step to the HR leaver checklist.', PEOPLE.hr, 120, 98, [
      'Checklist updated',
    ]),
    'RS-15': treatment('RS-15', {
      decision: 'accept',
      justification: 'Devices believed isolated by the vendor; revisit at next assessment.',
      approver: PEOPLE.coo,
    }),
    'RS-16': done(
      'RS-16',
      'Give every IT administrator a named admin account and retire the shared one.',
      PEOPLE.sysadmin,
      90,
      64,
      ['Named accounts created', 'Shared account disabled'],
    ),
    'RS-17': done('RS-17', 'Replace the storage array and the server room UPS.', PEOPLE.sysadmin, 200, 176, [
      'Array replaced',
      'UPS replaced',
    ]),
    'RS-18': treatment('RS-18', {
      plan: 'Run a quarterly restore test and record the time to restore.',
      owner: PEOPLE.sysadmin,
      dueDate: pd(180),
      status: 'not-started',
      targetLevel: 2,
    }),
    'RS-20': done(
      'RS-20',
      'Annual training with completion tracking and monthly phishing simulations.',
      PEOPLE.analyst,
      150,
      140,
      ['Training platform live', 'Simulations monthly'],
    ),
  };

  const current: Assessment = {
    id: currentId,
    year,
    title: `${year} HIPAA Security Risk Assessment`,
    status: 'draft',
    method: 'nist-800-30',
    threshold: 3,
    tolerance: TOLERANCE,
    scope: {
      organization: ORGANIZATION,
      periodStart: d(-60),
      periodEnd: d(20),
      assessor: PEOPLE.analyst,
      securityOfficer: PEOPLE.itDirector,
      locations: [...ALL],
      systems: SYSTEMS.map((s) => ({ ...s, ephi: [...s.ephi] })),
      flows: FLOWS.map((f) => ({ ...f })),
      notes:
        'Imaging and ECG devices and personal phones with work apps are in scope for the first time. Paper intake forms are included because they wait up to a week before scanning.',
    },
    assets: assets(year),
    scenarios: SCENARIOS.map(({ now: r, prior: _p, ...s }) => ({
      ...s,
      assetIds: [...s.assetIds],
      controlIds: [...s.controlIds],
      noControlNote: '',
      rating: r,
    })),
    controls: structuredClone(CURRENT_CONTROLS),
    addressable: { ...ADDRESSABLE_NOTES },
    treatments: {
      'RS-02': treatment('RS-02', {
        plan: 'Extend the immutable copy to domain controllers and EHR exports, separate backup admin accounts and rehearse a full restore.',
        owner: PEOPLE.sysadmin,
        dueDate: d(18),
        status: 'in-progress',
        milestones: ms(
          [
            ['Immutable cloud copy for the file server', true],
            ['Separate backup admin accounts', true],
            ['Immutable copy for domain and EHR exports', false],
            ['Ransomware restore exercise', false],
          ],
          'C02',
        ),
        targetLevel: 3,
        carriedFrom: priorId,
      }),
      'RS-01': treatment('RS-01', {
        plan: 'Convert the 7 shared mailboxes to MFA-protected delegated access and keep legacy sign-in blocked.',
        owner: PEOPLE.itDirector,
        dueDate: d(-12),
        status: 'in-progress',
        milestones: ms(
          [
            ['Block legacy authentication', true],
            ['MFA for user mailboxes', true],
            ['MFA for shared mailboxes', false],
          ],
          'C01',
        ),
        targetLevel: 3,
        carriedFrom: priorId,
      }),
      'RS-09': treatment('RS-09', {
        decision: 'transfer',
        plan: 'Add business associate incident cover to the cyber policy and require 5-day breach notice in the Northgate and Pinecrest BAAs. Finish both security reviews.',
        owner: PEOPLE.cfo,
        dueDate: d(45),
        status: 'not-started',
        milestones: ms(
          [
            ['Broker quote for BA incident cover', false],
            ['BAA amendments sent', false],
            ['Security reviews complete', false],
          ],
          'C09',
        ),
        targetLevel: 3,
      }),
      'RS-15': treatment('RS-15', {
        plan: 'Move imaging and ECG devices to their own network segment with only DICOM and HL7 flows allowed, and get vendor upgrade quotes.',
        owner: PEOPLE.sysadmin,
        dueDate: d(75),
        status: 'not-started',
        milestones: ms(
          [
            ['Map device traffic', false],
            ['Device VLAN at four clinics', false],
            ['Vendor upgrade quotes', false],
          ],
          'C15',
        ),
        targetLevel: 3,
      }),
      'RS-03': treatment('RS-03', {
        plan: 'Keep the weekly patch window and report compliance monthly to the security meeting.',
        owner: PEOPLE.sysadmin,
        dueDate: d(-30),
        status: 'done',
        completedOn: d(-34),
        milestones: ms([['Monthly compliance report', true]], 'C03'),
        targetLevel: 2,
      }),
      'RS-05': treatment('RS-05', {
        plan: 'Require MDM enrollment or app protection before a phone can open mail or the EHR app.',
        owner: PEOPLE.analyst,
        dueDate: d(30),
        status: 'in-progress',
        milestones: ms(
          [
            ['Policy approved by leadership', true],
            ['Conditional access rule in report-only mode', true],
            ['Enforce for all staff', false],
          ],
          'C05',
        ),
        targetLevel: 2,
      }),
      'RS-06': treatment('RS-06', {
        plan: 'Start a monthly sampled access review by the privacy office, using the EHR access report feed.',
        owner: PEOPLE.privacy,
        dueDate: d(-5),
        status: 'blocked',
        blockedReason: 'Waiting on ChartWell to enable the access report feed (vendor ticket open).',
        milestones: ms(
          [
            ['Review procedure written', true],
            ['Access report feed enabled', false],
            ['First monthly review', false],
          ],
          'C06',
        ),
        targetLevel: 2,
      }),
      'RS-08': treatment('RS-08', {
        plan: 'Turn on the external-recipient banner and automatic encryption for messages that match PHI patterns.',
        owner: PEOPLE.analyst,
        dueDate: d(40),
        status: 'not-started',
        targetLevel: 2,
      }),
      'RS-11': treatment('RS-11', {
        plan: 'Write clinic downtime procedures, print packets for the remaining five clinics, and run a two-hour drill at two of them.',
        owner: PEOPLE.clinicOps,
        dueDate: d(60),
        status: 'in-progress',
        milestones: ms(
          [
            ['Procedure approved', true],
            ['Packets at all nine clinics', false],
            ['Drill at two clinics', false],
          ],
          'C11',
        ),
        targetLevel: 2,
      }),
      'RS-12': treatment('RS-12', {
        decision: 'accept',
        justification:
          'LTE failover is live at 6 of 9 clinics; the other 3 get it with the circuit refresh next fiscal year. Downtime procedures cover the gap.',
        approver: PEOPLE.coo,
      }),
      'RS-13': treatment('RS-13', {
        plan: 'Raise the Boone network rack above the recorded flood line and confirm flood cover for clinic equipment.',
        owner: '',
        dueDate: d(90),
        status: 'not-started',
        targetLevel: 2,
      }),
      'RS-14': treatment('RS-14', {
        plan: 'Feed terminations from the HR system into automatic account disablement and verify weekly.',
        owner: PEOPLE.itDirector,
        dueDate: d(9),
        status: 'in-progress',
        milestones: ms(
          [
            ['HR system connector configured', true],
            ['Weekly verification report', false],
          ],
          'C14',
        ),
        targetLevel: 2,
      }),
      'RS-18': treatment('RS-18', {
        plan: 'Run a quarterly restore test and record the time to restore against the recovery target.',
        owner: PEOPLE.sysadmin,
        dueDate: d(25),
        status: 'not-started',
        targetLevel: 2,
        carriedFrom: priorId,
      }),
    },
    signOffs: [],
    priorId,
    currentStep: 'treatment',
    createdAt: new Date(now.getTime() - 60 * 86_400_000).toISOString(),
    updatedAt: iso,
    finalizedOn: '',
  };

  return { prior, current };
}

/** The two seeded gaps in this year's plan, which the walkthrough asks the user to close. */
export const SEED_GAPS = { undecided: 'RS-10', missingOwner: 'RS-13' } as const;

export const CONTROL_IDS = CONTROLS.map((c) => c.id);
