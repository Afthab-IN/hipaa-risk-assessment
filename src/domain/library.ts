import type {
  ControlDef,
  HipaaSpec,
  Location,
  LocationCode,
  ThreatEvent,
  ThreatSource,
  ThreatSourceType,
  Vulnerability,
} from './types';

export const ORGANIZATION = 'Cedarline Health';

export const LOCATIONS: readonly Location[] = [
  { code: 'AVL', name: 'Asheville (HQ)', state: 'NC', kind: 'hq' },
  { code: 'CLT', name: 'Charlotte', state: 'NC', kind: 'clinic' },
  { code: 'DUR', name: 'Durham', state: 'NC', kind: 'clinic' },
  { code: 'BOO', name: 'Boone', state: 'NC', kind: 'clinic' },
  { code: 'GSP', name: 'Greenville', state: 'SC', kind: 'clinic' },
  { code: 'SPA', name: 'Spartanburg', state: 'SC', kind: 'clinic' },
  { code: 'TYS', name: 'Knoxville', state: 'TN', kind: 'clinic' },
  { code: 'CHA', name: 'Chattanooga', state: 'TN', kind: 'clinic' },
  { code: 'ROA', name: 'Roanoke', state: 'VA', kind: 'clinic' },
  { code: 'RCM', name: 'Remote revenue-cycle team', state: 'Remote', kind: 'remote' },
];

export const LOCATION_BY_CODE = new Map<LocationCode, Location>(LOCATIONS.map((l) => [l.code, l]));

export function locationName(code: LocationCode): string {
  return LOCATION_BY_CODE.get(code)?.name ?? code;
}

export const SOURCE_TYPE_NAMES: Record<ThreatSourceType, string> = {
  adversarial: 'Adversarial',
  accidental: 'Accidental',
  structural: 'Structural',
  environmental: 'Environmental',
};

/** Threat sources, grouped by the four NIST SP 800-30 Rev. 1 types (Appendix D, Table D-2). */
export const THREAT_SOURCES: readonly ThreatSource[] = [
  {
    id: 'TS-CRIME',
    type: 'adversarial',
    name: 'Organized criminal group',
    description: 'Outsiders seeking money: ransomware crews, credential phishers, data brokers.',
  },
  {
    id: 'TS-THIEF',
    type: 'adversarial',
    name: 'Opportunistic thief',
    description: 'Someone who steals a device or bag from a car, waiting room or home.',
  },
  {
    id: 'TS-INSIDER',
    type: 'adversarial',
    name: 'Workforce member acting outside their role',
    description: 'A current or former employee using legitimate access for curiosity, spite or gain.',
  },
  {
    id: 'TS-PARTNER',
    type: 'adversarial',
    name: 'Business associate or its attacker',
    description: 'A vendor that handles Cedarline ePHI, or someone who has compromised that vendor.',
  },
  {
    id: 'TS-USER',
    type: 'accidental',
    name: 'Workforce member error',
    description: 'A user who mistypes, misfiles, clicks or shares by mistake.',
  },
  {
    id: 'TS-ADMIN',
    type: 'accidental',
    name: 'Privileged user or administrator error',
    description: 'An IT administrator or vendor engineer who misconfigures or deletes by mistake.',
  },
  {
    id: 'TS-HARDWARE',
    type: 'structural',
    name: 'IT equipment failure',
    description: 'Storage, server, network or power equipment that fails or ages out.',
  },
  {
    id: 'TS-SOFTWARE',
    type: 'structural',
    name: 'Software or service failure',
    description: 'Defects, failed updates or outages in applications and hosted services.',
  },
  {
    id: 'TS-WEATHER',
    type: 'environmental',
    name: 'Natural disaster',
    description: 'Hurricane remnants, flooding, ice storms and fire affecting a clinic.',
  },
  {
    id: 'TS-UTILITY',
    type: 'environmental',
    name: 'Infrastructure failure',
    description: 'Regional power, telecom or internet provider outages outside Cedarline control.',
  },
];

export const THREAT_EVENTS: readonly ThreatEvent[] = [
  {
    id: 'TE-PHISH',
    name: 'Phishing leads to a compromised mailbox',
    description: 'A user enters credentials on a fake sign-in page and the attacker reads or forwards mail.',
    sources: ['TS-CRIME'],
  },
  {
    id: 'TE-RANSOM',
    name: 'Ransomware encrypts servers and workstations',
    description: 'Malware spreads across the network, encrypts data and may copy it out first.',
    sources: ['TS-CRIME'],
  },
  {
    id: 'TE-EXPLOIT',
    name: 'Attacker exploits an unpatched system',
    description: 'A known vulnerability in an internet-facing or internal system is used to gain access.',
    sources: ['TS-CRIME'],
  },
  {
    id: 'TE-DEVICE',
    name: 'Laptop or phone with ePHI is lost or stolen',
    description: 'A portable device leaves Cedarline control with patient data on it or signed in.',
    sources: ['TS-THIEF', 'TS-USER'],
  },
  {
    id: 'TE-SNOOP',
    name: 'Records viewed without a job need',
    description: 'A workforce member opens charts of neighbors, coworkers or public figures.',
    sources: ['TS-INSIDER'],
  },
  {
    id: 'TE-MISDIRECT',
    name: 'ePHI sent to the wrong recipient',
    description: 'Email, fax, portal message or mailed statement goes to the wrong person.',
    sources: ['TS-USER'],
  },
  {
    id: 'TE-VENDOR',
    name: 'Business associate breach exposes Cedarline ePHI',
    description: 'A billing, lab or IT vendor is breached or mishandles data it holds for Cedarline.',
    sources: ['TS-PARTNER'],
  },
  {
    id: 'TE-SHARING',
    name: 'Cloud file shared beyond intended people',
    description: 'A document with ePHI is shared by public link or to a personal account.',
    sources: ['TS-USER', 'TS-INSIDER'],
  },
  {
    id: 'TE-EHR-DOWN',
    name: 'EHR or core service is unavailable',
    description: 'A hosted service, interface or update fails and clinics cannot reach patient records.',
    sources: ['TS-SOFTWARE', 'TS-PARTNER'],
  },
  {
    id: 'TE-DATALOSS',
    name: 'Equipment failure causes data loss',
    description: 'A storage array, server or disk fails and data since the last good backup is lost.',
    sources: ['TS-HARDWARE'],
  },
  {
    id: 'TE-WEATHER',
    name: 'Severe weather or flood damages a clinic',
    description: 'Water, wind or fire damage takes a clinic and its equipment out of service.',
    sources: ['TS-WEATHER'],
  },
  {
    id: 'TE-OUTAGE',
    name: 'Power or internet outage stops a clinic',
    description: 'A clinic loses power or its circuit and cannot reach hosted systems for hours.',
    sources: ['TS-UTILITY'],
  },
  {
    id: 'TE-STALE',
    name: 'Former workforce member uses access that was not removed',
    description: 'An account, VPN profile or shared password still works after someone leaves.',
    sources: ['TS-INSIDER'],
  },
  {
    id: 'TE-MEDDEV',
    name: 'Medical device on the clinic network is compromised',
    description: 'An unsupported device operating system is used as a foothold into the clinic network.',
    sources: ['TS-CRIME'],
  },
  {
    id: 'TE-ADMIN',
    name: 'Administrator error changes or deletes ePHI',
    description: 'A script, migration or permission change by IT or a vendor alters records by mistake.',
    sources: ['TS-ADMIN'],
  },
];

export const VULNERABILITIES: readonly Vulnerability[] = [
  {
    id: 'V-MFA',
    name: 'MFA not enforced on every mailbox',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Shared and service mailboxes are excluded from multi-factor authentication.',
  },
  {
    id: 'V-TRAINING',
    name: 'Security training completion below target',
    kind: 'vulnerability',
    category: 'administrative',
    description: 'Not all staff finish annual training; phishing simulation click rate is above goal.',
  },
  {
    id: 'V-PATCH',
    name: 'Server patching lags the 30-day target',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Some servers and clinic workstations are more than 30 days behind on updates.',
  },
  {
    id: 'V-BACKUP',
    name: 'No offline or immutable backup copy',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Backups are reachable from the same domain credentials an attacker would hold.',
  },
  {
    id: 'V-RESTORE',
    name: 'Restores are not tested',
    kind: 'vulnerability',
    category: 'administrative',
    description: 'No scheduled restore test proves backups can rebuild a system in time.',
  },
  {
    id: 'V-FDE',
    name: 'Full-disk encryption missing on some laptops',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Older laptops were never enrolled in disk encryption reporting.',
  },
  {
    id: 'V-MDM',
    name: 'Phones with work email are not all managed',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Personal phones reach mail and the EHR app without MDM or remote wipe.',
  },
  {
    id: 'V-AUDITLOG',
    name: 'EHR access logs are not reviewed',
    kind: 'vulnerability',
    category: 'administrative',
    description: 'Access reports exist but nobody reviews them on a schedule.',
  },
  {
    id: 'V-RBAC',
    name: 'EHR roles grant broader access than needed',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Front desk and billing roles can open full clinical charts at every clinic.',
  },
  {
    id: 'V-OFFBOARD',
    name: 'Access removal at termination is manual and unverified',
    kind: 'vulnerability',
    category: 'administrative',
    description: 'HR emails IT; nobody checks that every account was actually disabled.',
  },
  {
    id: 'V-EMAIL-DLP',
    name: 'No warning or encryption for external email with PHI',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Mail to outside addresses is not flagged, and encryption is left to the sender.',
  },
  {
    id: 'V-BAA',
    name: 'Vendor inventory and BAAs incomplete',
    kind: 'vulnerability',
    category: 'administrative',
    description: 'Some vendors with ePHI have no signed BAA on file and no security review.',
  },
  {
    id: 'V-SHARING',
    name: 'Cloud storage allows "anyone with the link" sharing',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Tenant policy allows anonymous links and sharing to personal accounts.',
  },
  {
    id: 'V-SINGLE-ISP',
    name: 'Clinics have a single internet circuit',
    kind: 'predisposing',
    category: 'technical',
    description: 'Every clinic depends on one provider circuit to reach the hosted EHR.',
  },
  {
    id: 'V-DOWNTIME',
    name: 'Downtime procedures not documented at clinics',
    kind: 'vulnerability',
    category: 'administrative',
    description: 'Clinic staff have no paper workflow or read-only schedule when the EHR is down.',
  },
  {
    id: 'V-FLAT-NET',
    name: 'Flat clinic network',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Medical devices, workstations and guest-adjacent devices share one network segment.',
  },
  {
    id: 'V-LEGACY-OS',
    name: 'Device operating systems out of vendor support',
    kind: 'vulnerability',
    category: 'technical',
    description: 'Some imaging and lab devices run operating systems that no longer receive patches.',
  },
  {
    id: 'V-SERVER-ROOM',
    name: 'Server room lacks environmental monitoring',
    kind: 'vulnerability',
    category: 'physical',
    description: 'No water, temperature or power alerts in the Asheville server room.',
  },
  {
    id: 'V-FLOODPLAIN',
    name: 'Clinics in mapped flood areas',
    kind: 'predisposing',
    category: 'environmental',
    description: 'Two clinic buildings sit in areas with recorded flooding in the last decade.',
  },
  {
    id: 'V-SHARED-ADMIN',
    name: 'Shared administrator accounts',
    kind: 'vulnerability',
    category: 'technical',
    description: 'IT and vendors use shared admin logins, so actions cannot be tied to a person.',
  },
];

/** HIPAA Security Rule standards and implementation specifications referenced by the control library. */
export const HIPAA_SPECS: readonly HipaaSpec[] = [
  {
    id: 'RA',
    cite: '164.308(a)(1)(ii)(A)',
    name: 'Risk analysis',
    safeguard: 'administrative',
    kind: 'required',
  },
  {
    id: 'RM',
    cite: '164.308(a)(1)(ii)(B)',
    name: 'Risk management',
    safeguard: 'administrative',
    kind: 'required',
  },
  {
    id: 'SP',
    cite: '164.308(a)(1)(ii)(C)',
    name: 'Sanction policy',
    safeguard: 'administrative',
    kind: 'required',
  },
  {
    id: 'ISAR',
    cite: '164.308(a)(1)(ii)(D)',
    name: 'Information system activity review',
    safeguard: 'administrative',
    kind: 'required',
  },
  {
    id: 'TERM',
    cite: '164.308(a)(3)(ii)(C)',
    name: 'Termination procedures',
    safeguard: 'administrative',
    kind: 'addressable',
  },
  {
    id: 'ACCAUTH',
    cite: '164.308(a)(4)(ii)(B)',
    name: 'Access authorization',
    safeguard: 'administrative',
    kind: 'addressable',
  },
  {
    id: 'ACCMOD',
    cite: '164.308(a)(4)(ii)(C)',
    name: 'Access establishment and modification',
    safeguard: 'administrative',
    kind: 'addressable',
  },
  {
    id: 'REMIND',
    cite: '164.308(a)(5)(ii)(A)',
    name: 'Security reminders',
    safeguard: 'administrative',
    kind: 'addressable',
  },
  {
    id: 'MALWARE',
    cite: '164.308(a)(5)(ii)(B)',
    name: 'Protection from malicious software',
    safeguard: 'administrative',
    kind: 'addressable',
  },
  {
    id: 'LOGIN',
    cite: '164.308(a)(5)(ii)(C)',
    name: 'Log-in monitoring',
    safeguard: 'administrative',
    kind: 'addressable',
  },
  {
    id: 'PWD',
    cite: '164.308(a)(5)(ii)(D)',
    name: 'Password management',
    safeguard: 'administrative',
    kind: 'addressable',
  },
  {
    id: 'IR',
    cite: '164.308(a)(6)(ii)',
    name: 'Response and reporting',
    safeguard: 'administrative',
    kind: 'required',
  },
  {
    id: 'BACKUP',
    cite: '164.308(a)(7)(ii)(A)',
    name: 'Data backup plan',
    safeguard: 'administrative',
    kind: 'required',
  },
  {
    id: 'DR',
    cite: '164.308(a)(7)(ii)(B)',
    name: 'Disaster recovery plan',
    safeguard: 'administrative',
    kind: 'required',
  },
  {
    id: 'EMODE',
    cite: '164.308(a)(7)(ii)(C)',
    name: 'Emergency mode operation plan',
    safeguard: 'administrative',
    kind: 'required',
  },
  {
    id: 'TESTING',
    cite: '164.308(a)(7)(ii)(D)',
    name: 'Testing and revision procedures',
    safeguard: 'administrative',
    kind: 'addressable',
  },
  {
    id: 'BAC',
    cite: '164.308(b)(1)',
    name: 'Business associate contracts and other arrangements',
    safeguard: 'administrative',
    kind: 'standard',
  },
  {
    id: 'FACPLAN',
    cite: '164.310(a)(2)(ii)',
    name: 'Facility security plan',
    safeguard: 'physical',
    kind: 'addressable',
  },
  {
    id: 'FACACCESS',
    cite: '164.310(a)(2)(iii)',
    name: 'Access control and validation procedures',
    safeguard: 'physical',
    kind: 'addressable',
  },
  { id: 'WSSEC', cite: '164.310(c)', name: 'Workstation security', safeguard: 'physical', kind: 'standard' },
  { id: 'DISPOSAL', cite: '164.310(d)(2)(i)', name: 'Disposal', safeguard: 'physical', kind: 'required' },
  {
    id: 'ACCOUNT',
    cite: '164.310(d)(2)(iii)',
    name: 'Accountability (hardware and media)',
    safeguard: 'physical',
    kind: 'addressable',
  },
  {
    id: 'UNIQUE',
    cite: '164.312(a)(2)(i)',
    name: 'Unique user identification',
    safeguard: 'technical',
    kind: 'required',
  },
  {
    id: 'EMERG',
    cite: '164.312(a)(2)(ii)',
    name: 'Emergency access procedure',
    safeguard: 'technical',
    kind: 'required',
  },
  {
    id: 'LOGOFF',
    cite: '164.312(a)(2)(iii)',
    name: 'Automatic logoff',
    safeguard: 'technical',
    kind: 'addressable',
  },
  {
    id: 'ENCREST',
    cite: '164.312(a)(2)(iv)',
    name: 'Encryption and decryption',
    safeguard: 'technical',
    kind: 'addressable',
  },
  { id: 'AUDIT', cite: '164.312(b)', name: 'Audit controls', safeguard: 'technical', kind: 'standard' },
  { id: 'INTEG', cite: '164.312(c)(1)', name: 'Integrity', safeguard: 'technical', kind: 'standard' },
  {
    id: 'AUTH',
    cite: '164.312(d)',
    name: 'Person or entity authentication',
    safeguard: 'technical',
    kind: 'standard',
  },
  {
    id: 'ENCTRANS',
    cite: '164.312(e)(2)(ii)',
    name: 'Encryption (transmission security)',
    safeguard: 'technical',
    kind: 'addressable',
  },
];

export const SPEC_BY_ID = new Map(HIPAA_SPECS.map((s) => [s.id, s]));

/** Cedarline's safeguards. Each maps to the HIPAA specifications it helps satisfy. */
export const CONTROLS: readonly ControlDef[] = [
  {
    id: 'CTL-SRA',
    name: 'Annual security risk assessment',
    safeguard: 'administrative',
    description: 'This assessment, repeated every year and after major changes.',
    specs: ['RA'],
  },
  {
    id: 'CTL-RMP',
    name: 'Risk management plan tracked to closure',
    safeguard: 'administrative',
    description: 'Treatment items with owners and due dates, reviewed monthly by the security officer.',
    specs: ['RM'],
  },
  {
    id: 'CTL-SANCTION',
    name: 'Sanction policy applied and recorded',
    safeguard: 'administrative',
    description: 'Written sanctions for policy violations, applied by HR and logged.',
    specs: ['SP'],
  },
  {
    id: 'CTL-ACCESS-REVIEW',
    name: 'EHR access log review',
    safeguard: 'administrative',
    description: 'Privacy office reviews EHR access reports, including VIP and same-surname alerts.',
    specs: ['ISAR', 'AUDIT'],
  },
  {
    id: 'CTL-OFFBOARD',
    name: 'Same-day access removal at termination',
    safeguard: 'administrative',
    description: 'HR system triggers account disablement; IT confirms every system on a checklist.',
    specs: ['TERM', 'ACCMOD'],
  },
  {
    id: 'CTL-RBAC',
    name: 'Role-based EHR access',
    safeguard: 'technical',
    description: 'EHR roles scoped to job and clinic, approved by department managers.',
    specs: ['ACCAUTH', 'ACCMOD'],
  },
  {
    id: 'CTL-TRAINING',
    name: 'Security awareness training and phishing simulations',
    safeguard: 'administrative',
    description: 'Annual training for all staff and monthly simulated phishing with follow-up coaching.',
    specs: ['REMIND'],
  },
  {
    id: 'CTL-EDR',
    name: 'Endpoint detection and response',
    safeguard: 'technical',
    description: 'EDR agent on servers and workstations, monitored by a managed service with 24x7 alerts.',
    specs: ['MALWARE'],
  },
  {
    id: 'CTL-PATCH',
    name: 'Patch management with a 30-day target',
    safeguard: 'technical',
    description: 'Monthly patch cycle; critical internet-facing fixes within 7 days.',
    specs: ['MALWARE', 'RM'],
  },
  {
    id: 'CTL-MFA',
    name: 'Multi-factor authentication',
    safeguard: 'technical',
    description: 'MFA for email, VPN, the EHR from outside clinics and all admin accounts.',
    specs: ['AUTH', 'PWD', 'LOGIN'],
  },
  {
    id: 'CTL-PAM',
    name: 'Named admin accounts and password vault',
    safeguard: 'technical',
    description:
      'Every administrator and vendor engineer has a named account; shared secrets live in a vault.',
    specs: ['UNIQUE', 'PWD'],
  },
  {
    id: 'CTL-IR',
    name: 'Incident response plan with breach assessment',
    safeguard: 'administrative',
    description: 'Written plan, on-call rota and the four-factor breach risk assessment.',
    specs: ['IR'],
  },
  {
    id: 'CTL-BACKUP',
    name: 'Nightly backups with an immutable copy',
    safeguard: 'technical',
    description:
      'Nightly backups of servers and the file share, with a copy that cannot be altered for 30 days.',
    specs: ['BACKUP', 'INTEG'],
  },
  {
    id: 'CTL-RESTORE-TEST',
    name: 'Quarterly restore tests',
    safeguard: 'administrative',
    description: 'A sample system is restored every quarter and the time to restore is recorded.',
    specs: ['TESTING'],
  },
  {
    id: 'CTL-DR',
    name: 'Disaster recovery plan with recovery targets',
    safeguard: 'administrative',
    description: 'Written DR plan with recovery time and point objectives per system.',
    specs: ['DR'],
  },
  {
    id: 'CTL-DOWNTIME',
    name: 'Clinic downtime procedures',
    safeguard: 'administrative',
    description: 'Paper forms, a read-only schedule export and a call tree for EHR outages.',
    specs: ['EMODE', 'EMERG'],
  },
  {
    id: 'CTL-LTE',
    name: 'Backup cellular circuit at each clinic',
    safeguard: 'technical',
    description: 'Automatic failover to an LTE router when the primary circuit drops.',
    specs: ['EMODE'],
  },
  {
    id: 'CTL-BAA',
    name: 'Vendor register with BAAs and security reviews',
    safeguard: 'administrative',
    description: 'Every vendor with ePHI has a signed BAA and a yearly security questionnaire.',
    specs: ['BAC'],
  },
  {
    id: 'CTL-FDE',
    name: 'Full-disk encryption on laptops',
    safeguard: 'technical',
    description: 'Disk encryption enforced and reported by the endpoint management tool.',
    specs: ['ENCREST', 'ACCOUNT'],
  },
  {
    id: 'CTL-MDM',
    name: 'Mobile device management with remote wipe',
    safeguard: 'technical',
    description: 'Phones and tablets with work apps are enrolled; lost devices are wiped.',
    specs: ['ENCREST', 'WSSEC'],
  },
  {
    id: 'CTL-LOCK',
    name: 'Automatic screen lock',
    safeguard: 'technical',
    description: 'Workstations lock after 10 minutes; shared clinic stations use tap-to-switch.',
    specs: ['LOGOFF', 'WSSEC'],
  },
  {
    id: 'CTL-EMAIL-PROTECT',
    name: 'External email warnings and message encryption',
    safeguard: 'technical',
    description: 'External-recipient banner, PHI pattern detection and automatic encryption.',
    specs: ['ENCTRANS'],
  },
  {
    id: 'CTL-TLS',
    name: 'Encrypted interfaces (TLS 1.2+ and SFTP)',
    safeguard: 'technical',
    description: 'All system interfaces and file transfers use encrypted transport.',
    specs: ['ENCTRANS', 'INTEG'],
  },
  {
    id: 'CTL-SHARING',
    name: 'Cloud sharing limited to named people',
    safeguard: 'technical',
    description: 'Anonymous links disabled; external sharing only to approved partner domains.',
    specs: ['ACCAUTH'],
  },
  {
    id: 'CTL-SEGMENT',
    name: 'Network segmentation for medical devices',
    safeguard: 'technical',
    description: 'Medical devices on their own VLAN with only required flows allowed.',
    specs: ['MALWARE'],
  },
  {
    id: 'CTL-FACILITY',
    name: 'Badge access to server and network closets',
    safeguard: 'physical',
    description: 'Badge readers on IT rooms with a quarterly access list review.',
    specs: ['FACPLAN', 'FACACCESS'],
  },
  {
    id: 'CTL-ENVMON',
    name: 'Server room environmental monitoring',
    safeguard: 'physical',
    description: 'Water, temperature and UPS sensors that alert IT on call.',
    specs: ['FACPLAN'],
  },
  {
    id: 'CTL-DISPOSAL',
    name: 'Certified media disposal',
    safeguard: 'physical',
    description: 'Drives and devices destroyed by a certified vendor with certificates kept.',
    specs: ['DISPOSAL', 'ACCOUNT'],
  },
];

export const SOURCE_BY_ID = new Map(THREAT_SOURCES.map((s) => [s.id, s]));
export const EVENT_BY_ID = new Map(THREAT_EVENTS.map((e) => [e.id, e]));
export const VULN_BY_ID = new Map(VULNERABILITIES.map((v) => [v.id, v]));
export const CONTROL_BY_ID = new Map(CONTROLS.map((c) => [c.id, c]));

export function eventName(id: string): string {
  return EVENT_BY_ID.get(id)?.name ?? id;
}
export function vulnName(id: string): string {
  return VULN_BY_ID.get(id)?.name ?? id;
}
export function sourceName(id: string): string {
  return SOURCE_BY_ID.get(id)?.name ?? id;
}
export function controlName(id: string): string {
  return CONTROL_BY_ID.get(id)?.name ?? id;
}

/** Stable identity of a threat-vulnerability pair across years, used for year-over-year comparison. */
export function pairKey(s: { threatEventId: string; vulnerabilityId: string }): string {
  return `${s.threatEventId}|${s.vulnerabilityId}`;
}

export function scenarioTitle(s: { threatEventId: string; vulnerabilityId: string }): string {
  return `${eventName(s.threatEventId)} (${vulnName(s.vulnerabilityId)})`;
}
