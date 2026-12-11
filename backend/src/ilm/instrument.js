// GY-ILM instrument — transcribed from the "Consolidated Digital Platform Workflow and
// Developer Handover (v2, New Association Pathway)". The handover states that its tables,
// indicators, scoring bands, structural calculations, interpretation rules, Canvas content
// and workflow logic ARE the platform specification. Keep wording verbatim.
// Changing any scored content requires bumping INSTRUMENT_VERSION.

export const INSTRUMENT_VERSION = 1;

// ─── Table 1: Association/Cooperative Leadership Profile ─────────────────────
export const TABLE1 = {
  title: 'Table 1: Association/Cooperative Leadership Profile (Who is actually in leadership)',
  intro: 'Complete this section first. It establishes the actual leadership structure against which the quality of representation is interpreted.',
  members: [
    { key: 'adultFemaleMembers', label: '1. Adult female members (36 years and above)' },
    { key: 'adultMaleMembers', label: '2. Adult male members (36 years and above)' },
    { key: 'youthFemaleMembers', label: '3. Youth female members (18-35 years)' },
    { key: 'youthMaleMembers', label: '4. Youth male members (18-35 years)' },
  ],
  pwd: [
    { key: 'femalePwdMembers', label: 'Female PWD' },
    { key: 'malePwdMembers', label: 'Male PWD' },
  ],
  leaders: [
    { key: 'adultFemaleLeaders', label: 'i. Adult female leaders (36 years and above)' },
    { key: 'adultMaleLeaders', label: 'ii. Adult male leaders (36 years and above)' },
    { key: 'youthFemaleLeaders', label: 'iii. Youth female leaders (18-35 years)' },
    { key: 'youthMaleLeaders', label: 'iv. Youth male leaders (18-35 years)' },
  ],
  selectionMethods: [
    { value: 'election', label: 'Election' },
    { value: 'appointment', label: 'Appointment' },
    { value: 'others', label: 'Others' },
  ],
};

// Age bands used by Table 1 and Table 2.
export const YOUTH_MIN_AGE = 18;
export const YOUTH_MAX_AGE = 35;

// ─── Table 2: Leadership Position Register ───────────────────────────────────
export const KEY_DECISION_ROLES = [
  { level: 1, label: 'Absent', description: 'Occupies none of the positions.' },
  { level: 2, label: 'Lowest-level/Minor', description: 'Assistant Secretary' },
  { level: 3, label: 'Mid-level/Moderate', description: 'Deputy/Vice chairman' },
  { level: 4, label: 'Top echelon/High', description: 'President/Chairman.' },
];

export const STRUCTURAL_GUIDE = [
  'Women’s leadership representation (%) = (Adult female + Youth Female) leaders ÷ total leadership positions × 100.',
  'Youth leadership representation (%) = (Youth Female + Youth male) leaders ÷ total leadership positions × 100.',
  'Women in key leadership positions = number of female (adult and youth) holders of key decision-making positions (Top echelon).',
  'Youth in key leadership positions = number of youth (female and male) holders of key decision-making positions (Top echelon).',
];

// ─── Score scale ─────────────────────────────────────────────────────────────
export const SCORE_SCALE = [
  { score: 1, label: 'Very Weak', meaning: 'Rarely happens. Requiring serious improvement.' },
  { score: 2, label: 'Weak', meaning: 'Happens occasionally. Requiring serious improvement.' },
  { score: 3, label: 'Moderate', meaning: 'Happens sometimes. Limited progress observed.' },
  { score: 4, label: 'Good', meaning: 'Happens often. Fair level of inclusion and voice.' },
  { score: 5, label: 'Excellent', meaning: 'Happens consistently. Strong and meaningful participation.' },
];

// ─── Tables 4A–4E: LQoR questionnaire ────────────────────────────────────────
export const DOMAINS = [
  {
    code: 'A', table: 'Table 4A',
    title: 'Depth and Quality of Participation',
    subtitle: 'Active Participation – “Speaking Up”',
    question: 'Do women and youth leaders actively and confidently contribute to meetings and discussions?',
    items: [
      { no: 1, text: 'Women & youth leaders attend and actively participate in association meetings regularly.', measure: 'Are they present and contributing regularly/actively involved?' },
      { no: 2, text: 'Women and youth leaders frequently make meaningful contributions.', measure: 'Do they introduce new ideas, raise concerns, ask questions, or provide useful information, and not just agree with others.' },
      { no: 3, text: 'Women and youth leaders can speak without fear, intimidation, or unnecessary interruption.', measure: 'Are they allowed to finish their points and freely express disagreement? Are their opinions respected?' },
      { no: 4, text: 'Women and youth leaders express their views/ideas with confidence.', measure: 'Do they willingly speak, explain or defend their views confidently/when needed?' },
      { no: 5, text: 'Women and youth leaders encourage other women and youths to speak up', measure: 'Do they help draw out quieter members? Do they share turns fairly during discussions?' },
    ],
  },
  {
    code: 'B', table: 'Table 4B',
    title: 'Capacity to Influence Decision-Making',
    subtitle: 'Influence on Decisions – “Idea to Action”',
    question: 'Are their opinions valued…do their ideas and opinions actually shape group actions, decisions, and outcomes?',
    items: [
      { no: 6, text: 'Ideas raised by women and youth leaders are seriously discussed.', measure: 'Are their ideas/suggestions given attention and time rather than ignored or dismissed?' },
      { no: 7, text: 'Proportion of women and youth leaders’ ideas/suggestions adopted and acted upon.', measure: 'Do some of their ideas result in activities, rules, decisions, changes or actions?' },
      { no: 8, text: 'Women and youth leaders hold positions with real decision-making influence.', measure: 'Are they in positions with actual influence?; Do they have authority beyond symbolic/supportive roles? (e.g., Chairman, head and membership of key committees etc.)?' },
      { no: 9, text: 'Important decisions reflects inputs from women and youth leaders.', measure: 'Does the group revisit decisions to ensure male, female and youth perspectives are included?; Can records or decisions show that their views shaped outcomes?' },
    ],
  },
  {
    code: 'C', table: 'Table 4C',
    title: 'Group Priorities & Fairness',
    subtitle: null,
    question: 'Do group decisions and resources reflect women’s and youth’s needs and priorities?',
    items: [
      { no: 10, text: 'Association activities responds to needs raised by women and youth leaders.', measure: 'Do association plans address priorities identified by women and youth leaders? (E.g. are meeting time adjusted to reflect women and youth leaders’ preferences?)' },
      { no: 11, text: 'Association resources and benefits are shared fairly.', measure: 'Are inputs, loans, profits, trainings/conference slots allocated equally?' },
      { no: 12, text: 'Women and youth leaders perceive that they are treated fairly.', measure: 'Do women and youth leaders feel they have equal chance to influence and benefit as men?' },
    ],
  },
  {
    code: 'D', table: 'Table 4D',
    title: 'Confidence, Respect & Initiative',
    subtitle: null,
    question: 'Are women and youth leaders respected and growing in self-confidence?',
    items: [
      { no: 13, text: 'Women and youth leaders are treated with respect during discussions.', measure: 'Are their opinions listened to attentively by male leaders without ridicule, dismissal, or disrespected?' },
      { no: 14, text: 'Women and youth leaders take initiative in association activities.', measure: 'Do they volunteer, organize activities, solve problems, or take responsibility without being asked?' },
      { no: 15, text: 'Contributions/achievements of women and youth leaders publicly recognized and celebrated', measure: 'Are their successes/contributions acknowledged/ appreciated during meetings or events?' },
      { no: 16, text: 'Women and youth leaders feel confident that their participation can influence association decisions.', measure: 'Do they personally feel their leadership makes a difference.' },
    ],
  },
  {
    code: 'E', table: 'Table 4E',
    title: 'Support, Mentorship & Follow-Up',
    subtitle: null,
    question: 'Do they receive encouragement and mentorship to grow as leaders?',
    items: [
      { no: 17, text: 'Women and youth leaders have access to guidance and mentorship.', measure: 'Is there someone within the association they can approach for leadership advice/guide?' },
      { no: 18, text: 'Women and youth leaders receive constructive feedback on their ideas and responsibilities.', measure: 'Do leaders respond to their suggestions and explain decisions where appropriate?' },
      { no: 19, text: 'Women and youth leaders receive opportunities for training, exposure, or representation.', measure: 'Are they selected for relevant trainings, meetings, demonstrations, or external opportunities?' },
      { no: 20, text: 'Women and youth leaders support one another through peer learning.', measure: 'Do they share experiences, information, and practical support?' },
    ],
  },
];

export const ITEMS = DOMAINS.flatMap(d => d.items.map(i => ({ ...i, domain: d.code })));
export const ITEM_COUNT = ITEMS.length; // 20

// ─── Table 5: scoring mechanism ──────────────────────────────────────────────
export const TABLE5 = DOMAINS.map(d => ({ code: d.code, title: d.title, indicators: d.items.length, maximum: d.items.length * 5 }));
export const MAX_SCORE = TABLE5.reduce((s, d) => s + d.maximum, 0); // 100

// ─── Table 6: Overall LQoR Scorecard (RBET) ──────────────────────────────────
export const BANDS = [
  { band: 'Weak', stage: 'Reach', min: 0, max: 25, range: 'Below 26', qor: 'Presence without meaningful voice.',
    description: 'Women and youth may be in leadership, but participation and influence are extremely limited.' },
  { band: 'Moderate', stage: 'Benefit', min: 26, max: 50, range: '26-50', qor: 'Participation with limited influence.',
    description: 'They gain access and some responsibilities, but decision-making remains limited.' },
  { band: 'Good', stage: 'Empower', min: 51, max: 75, range: '51-75', qor: 'Meaningful voice and influence.',
    description: 'They confidently participate, hold meaningful responsibilities, and influence decisions.' },
  { band: 'Excellent', stage: 'Transform', min: 76, max: 100, range: '76-100', qor: 'Shared and inclusive leadership.',
    description: 'Inclusive leadership is embedded in practice; women, men, and youth can freely lead and influence effectively.' },
];

export function bandFor(score) {
  return BANDS.find(b => score >= b.min && score <= b.max) ?? BANDS[0];
}

// ─── Table 7: Detailed explanation ───────────────────────────────────────────
// The "Interpretation" column is cut off in the source PDF; its wording below is
// reconstructed from the visible fragments and should be confirmed by the owner.
export const TABLE7 = {
  Reach: {
    description: [
      'Women and youths occupy leadership positions but mainly for symbolic purposes.',
      'They are visibly in attendance but their voices are minimal or silenced.',
      'They rarely speak up or their ideas are ignored.',
      'Meeting structures/timing may exclude women and youths.',
      'Leadership remain dominated by older men.',
    ],
    signs: [
      'They are listed as leaders but seldom talk.',
      'Their suggestions are neither discussed nor considered.',
      'No change in group priorities to reflect women’s and youths’ needs.',
    ],
    interpretation: 'Reach: Indicates women and youth are present in leadership but without meaningful voice.',
  },
  Benefit: {
    description: [
      'Women and youths are beginning to receive some level of attention.',
      'They enjoy minimally improved access to association opportunities and resources.',
      'Some of their ideas are discussed, but group decisions still mostly favour men’s perspectives.',
      'They are sometimes given minor or supportive roles with limited decision-making authority.',
    ],
    signs: [
      'Women and youths are partially active in meetings.',
      'A few of their ideas are implemented, but they are not consistently heard.',
      'They sometimes rely on male leaders to push their ideas forward.',
    ],
    interpretation: 'Benefit: Indicates women and youth gain access and benefits but have limited influence over leadership decisions.',
  },
  Empower: {
    description: [
      'Women and youths confidently contribute to discussions and are taken seriously.',
      'Some holds positions of influence within the group leadership.',
      'Their perspectives shapes key group decisions.',
      'They receive mentorship, trainings and support of men.',
    ],
    signs: [
      'Women and youths are fully active in meetings, and can contribute meaningfully with less interruptions.',
      'They also lead core committees and perhaps co-chair meetings.',
      'Their ideas influence group activities.',
    ],
    interpretation: 'Empower: Indicates women and youth have meaningful voice and influence in decisions.',
  },
  Transform: {
    description: [
      'The target of inclusion is met.',
      'Women, men, and youths jointly lead and respect everyone’s voices.',
      'Group’s constitutions and rules reflect gender equity.',
      'Women and youth leaders mentor others to sustain inclusive leadership.',
    ],
    signs: [
      'Leadership rotation and co-chair systems are part of the group culture.',
      'Policies, decisions and resources address women’s, men’s, and youth’s needs.',
      'Mutual respect, trust, and collaboration are parts of daily operations.',
    ],
    interpretation: 'Transform: Indicates shared and inclusive leadership is embedded in the association.',
  },
};

// ─── Table 8: Combined interpretation ────────────────────────────────────────
export const TABLE8 = [
  { category: 'absent', structural: 'Women/youth absent from leadership.', lqor: 'Any score', bands: ['Weak', 'Moderate', 'Good', 'Excellent'],
    interpretation: 'Structural exclusion exists. Access to leadership, voice, and influence need to be addressed.' },
  { category: 'minor', structural: 'Women and youth present in leadership but concentrated in minor roles.', lqor: 'Weak or Moderate', bands: ['Weak', 'Moderate'],
    interpretation: 'Representation is mainly positional. Increase meaningful responsibilities and decision making authority.' },
  { category: 'moderate', structural: 'Women and youth present in leadership in some moderate roles.', lqor: 'Moderate or Good', bands: ['Moderate', 'Good'],
    interpretation: 'Structural access is improving; determine if improved access translates to influence in key decisions.' },
  { category: 'key', structural: 'Women and youth represented across leadership, including key roles.', lqor: 'Excellent', bands: ['Excellent'],
    interpretation: 'The association is closer to shared leadership, provided the quality score confirms genuine voice and influence.' },
];

// Threshold (percent of a domain's maximum) at or below which a domain is treated as
// weak for "Women/youth hold positions but lack meaningful influence?" (Table 9) and as
// the default for domain-below-threshold diagnosis rules. 50% = Weak/Moderate.
export const DOMAIN_THRESHOLD_PCT = 50;

// ─── Entry pathways ──────────────────────────────────────────────────────────
export const PATHWAYS = [
  { value: 'existing', label: 'Existing Association / Cooperative',
    startingPoint: 'An operating association with an existing leadership structure',
    function: 'Diagnose current representation and influence, then redesign identified gaps',
    lqor: 'Required as the baseline diagnostic', canvas: 'Opened after approved LQoR results and diagnosis',
    output: 'Inclusive Leadership Profile, diagnosis, Canvas plan and Action Plan',
    flow: ['Association Setup', 'Assessment Round', 'Table 1', 'Table 2', 'Structural Assessment', 'LQoR Tables 4A to 4E', 'Review', 'Score', 'Diagnosis', 'ILM Canvas', 'Action Plan', 'Dashboard', 'Reassessment'] },
  { value: 'formation', label: 'New Association / Cooperative Formation',
    startingPoint: 'A group forming or redesigning its founding governance structure before leadership is established',
    function: 'Design an inclusive leadership structure and governance system before positions are occupied',
    lqor: 'Not applicable before an actual leadership structure exists', canvas: 'Primary starting component',
    output: 'Founding Inclusive Leadership Blueprint and Action Plan',
    flow: ['Association Setup', 'Formation Profile', 'ILM Canvas Formation Mode', 'Participatory Design', 'Approval', 'Founding Inclusive Leadership Blueprint', 'Founding Action Plan', 'Formation / Implementation', 'Actual Leadership Structure', 'Table 1', 'Table 2', 'LQoR Tables 4A to 4E', 'Review', 'Score', 'Diagnosis', 'Canvas Refinement', 'Action Plan', 'Dashboard', 'Reassessment'] },
];

export const FORMATION_STATUSES = [
  { value: 'planning', label: 'Planning' },
  { value: 'forming', label: 'Forming' },
  { value: 'formally_constituted', label: 'Formally constituted' },
  { value: 'newly_operational', label: 'Newly operational' },
];

export const FORMATION_PROFILE_FIELDS = [
  { key: 'proposedName', label: 'Proposed name of Association / Cooperative', purpose: 'Identify the emerging organization. Allow temporary name where registration is not yet complete.' },
  { key: 'associationType', label: 'Type of Association / Cooperative', purpose: 'Capture the intended organizational type.' },
  { key: 'formationStatus', label: 'Formation status', purpose: 'Planning, forming, formally constituted, or newly operational.' },
  { key: 'cacStatus', label: 'CAC registration status', purpose: 'Yes, No, or Not yet registered.' },
  { key: 'nascStatus', label: 'NASC registration status for seed producers', purpose: 'Yes, No, or Not yet registered; capture year where applicable.' },
  { key: 'intendedTotalMembers', label: 'Intended total membership', purpose: 'Expected membership at formation or initial operating stage.' },
  { key: 'intendedAdultFemale', label: 'Intended adult female members', purpose: 'Planned adult female membership.' },
  { key: 'intendedAdultMale', label: 'Intended adult male members', purpose: 'Planned adult male membership.' },
  { key: 'intendedYouthFemale', label: 'Intended youth female members', purpose: 'Planned youth female membership.' },
  { key: 'intendedYouthMale', label: 'Intended youth male members', purpose: 'Planned youth male membership.' },
  { key: 'femalePwd', label: 'Female PWD members', purpose: 'Planned or expected participation of female members with disabilities.' },
  { key: 'malePwd', label: 'Male PWD members', purpose: 'Planned or expected participation of male members with disabilities.' },
  { key: 'youthDefinition', label: 'Definition of youth to be used', purpose: 'Age range adopted by the association, consistent with the platform workflow.' },
  { key: 'designTeam', label: 'Founding leadership design team', purpose: 'Identify the members or facilitators participating in the governance design process.' },
];

// ─── Component Two: ILM Canvas ───────────────────────────────────────────────
export const CANVAS_BLOCKS = [
  { key: 'left', title: 'Left Block (Inputs & Structures)', modules: [1, 2, 3] },
  { key: 'center', title: 'Center Block (Processes)', modules: [4, 5, 6, 7] },
  { key: 'right', title: 'Right Block (Association Level Outcomes)', modules: [8, 9] },
  { key: 'bottom', title: '', modules: [10] },
];

export const MODULES = [
  { no: 1, title: 'Leadership Structure & Power Distribution', color: '#92D050',
    question: 'How is leadership structured, and how is power shared across gender and social groups?',
    formationQuestion: 'How should leadership positions be structured and how should power be shared across gender and social groups?',
    formationOutput: 'Proposed leadership structure, role distribution, power sharing arrangement, co leadership or other configuration, decision rights, signing authority, succession and conflict resolution arrangements.',
    indicators: ['Presence of co-leadership model (male-female parity).', 'Gender composition of executive roles (President, Treasurer, Secretary, PRO, etc.)', 'Decision-making protocols ensuring equal voice and veto rights.', 'Rotation and succession policies promoting balance across gender and youth lines.'] },
  { no: 2, title: 'Representation & Participation', color: '#7030A0',
    question: 'Who sits at the table, and how are marginalized voices (youth, women, PWDs) included?',
    formationQuestion: 'Who should have representation and how will women, men, youth and PWDs participate meaningfully?',
    formationOutput: 'Representation principles, eligibility rules, reserved or open positions where agreed, participation arrangements and voice mechanisms.',
    indicators: ['Percentage of women, youth, and PWDs in leadership positions.', 'Inclusion quotas or reserved seats.', 'Diversity in committee membership and representation by functional area.'] },
  { no: 3, title: 'Access to Opportunities and Resources', color: '#8EA9DB',
    question: 'How is financial, informational, and material resources, empowerment and capacity building opportunities assessed, distributed or shared?',
    formationQuestion: 'How will leadership opportunities, information, capacity development and organizational resources be accessed and distributed equitably?',
    formationOutput: 'Leadership development provisions, resource access rules, capacity building arrangements and resource allocation principles.',
    indicators: ['Access to credit, land, training, and institutional support.', 'Budget allocations for inclusion and diversity programs.', 'Equitable access to ICT, mobility, and meeting logistics.'] },
  { no: 4, title: 'Meeting Dynamics & Timing Determinants', color: '#ED7D31',
    question: 'When and how are meetings scheduled and structured to enhance participation?',
    formationQuestion: 'When and how should meetings be scheduled and structured so that different members can participate?',
    formationOutput: 'Meeting schedule principles, accessibility arrangements, consideration of farming, market, household, childcare, religious, school, employment, transport and seasonal constraints.',
    indicators: ['Meeting times aligned with women’s caregiving schedules.', 'Meetings logistic accessibility for all members including Persons with Disabilities (venue design, transport, etc.).'] },
  { no: 5, title: 'Leadership Culture & Behavioral Norms', color: '#2E75B6',
    question: 'What leadership behaviors foster inclusion and shared influence?',
    formationQuestion: 'What leadership behaviours should govern the association from the beginning?',
    formationOutput: 'Agreed norms for respect, voice, listening, disagreement, shared influence and inclusive conduct.',
    indicators: ['Demonstrated respect for diverse perspectives.', 'Use of inclusive communication and conflict management styles.', 'Recognition and celebration of diverse leadership contributions.', 'Commitment to transparency and ethical decision-making.'] },
  { no: 6, title: 'Accountability & Monitoring Mechanisms', color: '#FFFF00',
    question: 'How is inclusivity measured, monitored, and reported?',
    formationQuestion: 'How will the association know whether its leadership arrangements remain inclusive?',
    formationOutput: 'Feedback, accountability, monitoring, reporting and review mechanisms, including provisions for monitoring women, youth and PWD participation and influence.',
    indicators: ['Existence of sections promoting enabling environments for inclusion in group policy documents/constitutions.', 'Existence of gender-inclusion scorecards.', 'Periodic inclusivity audits of leadership decisions and choices.', 'Feedback and grievance redress mechanisms for marginalized members and segments.'] },
  { no: 7, title: 'Partnerships & External Environment', color: '#C9C9C9',
    question: 'What external networks, policies, or institutions influence inclusivity',
    formationQuestion: 'What external networks, policies or institutions will support or constrain inclusive leadership?',
    formationOutput: 'Relevant partnerships, institutional relationships, policy considerations and external support needs.',
    indicators: ['Partnerships with gender and inclusion advocacy groups/organizations.', 'Alignment with national and institutional gender policies.', 'Collaboration with NGOs, research institutions, and extension services.'] },
  { no: 8, title: 'Value Propositions', color: '#FFE699',
    question: 'What does gender and youth inclusive leadership deliver for the association and its members?',
    formationQuestion: 'What should inclusive leadership deliver for the association and its members?',
    formationOutput: 'Expected organizational and member level benefits and outcomes.',
    indicators: ['Improved gender and generational balance in leadership.', 'Introduction of modern, fresh, unique and progressive innovative ideas.', 'Strengthened association legitimacy and member satisfaction.', 'Improves overall households’ livelihood.'] },
  { no: 9, title: 'Sustainability & Learning', color: '#00B0F0',
    question: 'How is gender and youth inclusivity sustained and adapted over time?',
    formationQuestion: 'How will the inclusive leadership arrangements be maintained and adapted over time?',
    formationOutput: 'Succession, leadership renewal, mentorship, learning and periodic review arrangements.',
    indicators: ['Institutional learning and mentorship programs addressing capacity needs.', 'Continuous review of leadership composition and policies.', 'Youth transition and mentorship pipelines.', 'Gender and inclusion training integrated into group/organizational culture.'] },
  { no: 10, title: 'Overall Outcomes', color: '#00B050',
    question: 'What are the overall implications of gender and youth inclusive leadership of agricultural groups?',
    formationQuestion: 'What should the association achieve through its inclusive leadership design?',
    formationOutput: 'Agreed overall leadership and organizational outcomes that can later be monitored through the LQoR and dashboard.',
    indicators: ['Improved rate of innovation/varietal adoption and uptake.', 'Enhanced seed system resilience.', 'Enhanced sustainability of Food, Land, Water, and Seed Systems.'] },
];

// Module 1 interactive planning (Leadership Structure & Power Distribution)
export const DEFAULT_POSITIONS = ['Chairperson', 'Co Chairperson', 'Secretary', 'Treasurer', 'PRO'];
export const POWER_CONFIGURATIONS = [
  { value: 'single_chair', label: 'Single chairperson' },
  { value: 'co_chairs', label: 'Co chairpersons' },
  { value: 'rotating_chair', label: 'Rotating chairpersonship' },
  { value: 'reserved_leadership', label: 'Reserved leadership positions' },
  { value: 'reserved_youth', label: 'Reserved youth positions' },
  { value: 'reserved_women', label: 'Reserved women positions' },
  { value: 'other', label: 'Other arrangement' },
];
export const CO_CHAIR_QUESTION = 'Would your association consider a gender balanced co chairmanship structure with equal decision making authority?';
export const CO_CHAIR_NOTE = 'Gender balanced co chairmanship is one possible design option, not a mandatory arrangement.';
export const DESIGN_ELEMENTS = [
  { key: 'equalAuthority', label: 'Equal authority', help: 'How equal authority between co-chairs is defined.', coChairOnly: true },
  { key: 'decisionRights', label: 'Decision rights', help: 'Define who has authority to initiate, deliberate, approve, veto or implement key decisions.' },
  { key: 'signingAuthority', label: 'Signing authority', help: 'Define signing and financial authorization arrangements.' },
  { key: 'meetingRepresentation', label: 'Meeting representation', help: 'Define who represents the association and who must be present for specified decisions.' },
  { key: 'conflictResolution', label: 'Conflict resolution', help: 'Define how leadership disagreements and disputes will be handled.' },
  { key: 'succession', label: 'Succession', help: 'Define how leadership vacancies and future leadership transitions will be managed.' },
  { key: 'selectionProcedure', label: 'Selection procedure', help: 'Define election, appointment or other agreed selection procedures before positions are filled.' },
];

// Module 4: meeting accessibility
export const MEETING_DETERMINANTS = ['Farming activities', 'Market days', 'Household responsibilities', 'Childcare responsibilities', 'Religious activities', 'School commitments', 'Employment', 'Transportation availability', 'Seasonal agricultural calendar', 'Leadership preference'];
export const LEAST_PARTICIPATION_QUESTION = 'Who participates least when meetings are scheduled at the current time?';
export const PARTICIPANT_GROUPS = ['Adult women', 'Adult men', 'Young women', 'Young men', 'Persons with disabilities'];

// Formation participatory design stages
export const DESIGN_STAGES = [
  { value: 'explore', label: 'Explore', behaviour: 'Present the relevant Canvas key question, indicators and design prompts.', output: 'Design options and member inputs.' },
  { value: 'discuss', label: 'Discuss', behaviour: 'Allow members to record observations, concerns and proposed alternatives.', output: 'Discussion record and evidence.' },
  { value: 'decide', label: 'Decide', behaviour: 'Allow the association to select or formulate the agreed arrangement.', output: 'Agreed design decision.' },
  { value: 'approve', label: 'Approve', behaviour: 'Record the responsible founding authority or group approval.', output: 'Approved founding leadership design.' },
  { value: 'implement', label: 'Implement', behaviour: 'Track establishment of the agreed structure during formation.', output: 'Implementation status and evidence.' },
];

// Founding Action Plan template (section 6 of the formation pathway)
export const FOUNDING_ACTIONS = [
  { module: 1, gap: 'Leadership structure not yet established', action: 'Adopt the agreed inclusive leadership structure', responsible: 'Founding committee', timeline: 'Before inaugural election / appointment', indicator: 'Approved leadership structure', baseline: 'Not established', target: 'Approved and implemented' },
  { module: 2, gap: 'Representation principles not yet institutionalized', action: 'Incorporate agreed representation provisions into governing rules', responsible: 'Founding committee', timeline: 'Before formal constitution approval', indicator: 'Representation provisions adopted', baseline: 'Not established', target: 'Adopted' },
  { module: 4, gap: 'Meeting arrangements not yet agreed', action: 'Adopt accessible meeting schedule and participation arrangements', responsible: 'Founding committee', timeline: 'Before first regular meeting', indicator: 'Agreed meeting arrangements', baseline: 'Not established', target: 'Implemented' },
  { module: 9, gap: 'Leadership pipeline not yet established', action: 'Establish mentorship and succession arrangements', responsible: 'Founding committee', timeline: 'Initial operating period', indicator: 'Mentorship / succession mechanism', baseline: 'Not established', target: 'Operational' },
];

// Domain → Canvas module mapping used by domain-below-threshold diagnosis rules.
export const DOMAIN_MODULES = { A: [2, 4], B: [1], C: [3], D: [5], E: [9] };

export function instrumentPayload() {
  return {
    version: INSTRUMENT_VERSION, table1: TABLE1, keyDecisionRoles: KEY_DECISION_ROLES, structuralGuide: STRUCTURAL_GUIDE,
    scoreScale: SCORE_SCALE, domains: DOMAINS, table5: TABLE5, maxScore: MAX_SCORE, bands: BANDS, table7: TABLE7, table8: TABLE8,
    domainThresholdPct: DOMAIN_THRESHOLD_PCT, pathways: PATHWAYS, formationStatuses: FORMATION_STATUSES,
    formationProfileFields: FORMATION_PROFILE_FIELDS, canvasBlocks: CANVAS_BLOCKS, modules: MODULES,
    defaultPositions: DEFAULT_POSITIONS, powerConfigurations: POWER_CONFIGURATIONS, coChairQuestion: CO_CHAIR_QUESTION,
    coChairNote: CO_CHAIR_NOTE, designElements: DESIGN_ELEMENTS, meetingDeterminants: MEETING_DETERMINANTS,
    leastParticipationQuestion: LEAST_PARTICIPATION_QUESTION, participantGroups: PARTICIPANT_GROUPS,
    designStages: DESIGN_STAGES, foundingActions: FOUNDING_ACTIONS, youthMinAge: YOUTH_MIN_AGE, youthMaxAge: YOUTH_MAX_AGE,
  };
}
