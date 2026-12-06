import prisma from '@/lib/prisma';
import { NoteTemplateDefinition, NoteTemplateId, UniversalNoteSchema, NotePageStyle } from '@/types/notes';

export const BUILTIN_TEMPLATES: NoteTemplateDefinition[] = [
  {
    id: 'meeting_minutes',
    name: 'Meeting Minutes',
    description: 'Document attendees, agenda, key decisions, and follow-up action items.',
    category: 'Productivity',
    icon: 'Users',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Meeting Minutes: Project Sync</h2>
<p><strong>Date & Time:</strong> ${new Date().toLocaleDateString()} | 10:00 AM</p>
<p><strong>Attendees:</strong> [List participants]</p>
<hr/>
<h3>1. Agenda & Discussion Topics</h3>
<ul>
  <li>Review Q4 progress and engineering milestones</li>
  <li>System architecture changes & security audit status</li>
  <li>Next release roadmap</li>
</ul>
<hr/>
<h3>2. Key Decisions Made</h3>
<p>• Approved deployment of encryption upgrades and automated disaster recovery tests.</p>
<p>• Aligned on WCAG 2.2 accessibility compliance requirements.</p>
<hr/>
<h3>3. Action Items</h3>`,
      plainText: 'Meeting Minutes: Project Sync\nAttendees:\nAgenda:\nKey Decisions:\nAction Items:',
      themeColor: 'purple',
      style: { paperBackground: 'plain', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'item_1', text: 'Distribute finalized meeting notes to stakeholders', completed: false, indent: 0, order: 0 },
        { id: 'item_2', text: 'Schedule architecture review follow-up', completed: false, indent: 0, order: 1 },
        { id: 'item_3', text: 'Verify CI/CD pipeline test runs', completed: true, indent: 0, order: 2 },
      ],
    },
  },
  {
    id: 'daily_journal',
    name: 'Daily Journal',
    description: 'Morning reflections, gratitude, daily priorities, and evening wins.',
    category: 'Personal',
    icon: 'Sun',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Daily Journal: ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h2>
<h3>Today's Core Focus</h3>
<p>What is the single most impactful milestone to achieve today?</p>
<hr/>
<h3>Gratitude</h3>
<ul>
  <li>1. </li>
  <li>2. </li>
  <li>3. </li>
</ul>
<hr/>
<h3>Evening Reflection</h3>
<p><strong>What went well today?</strong></p>
<p><strong>What could be improved tomorrow?</strong></p>`,
      plainText: 'Daily Journal\nCore Focus:\nGratitude:\nEvening Reflection:',
      themeColor: 'amber',
      style: { paperBackground: 'lined', paperColor: '#1e293b', margins: 'normal', fontSize: 'base', lineSpacing: 'relaxed' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'dj_1', text: 'Complete top priority deep-work session', completed: false, indent: 0, order: 0 },
        { id: 'dj_2', text: 'Mindful break & hydration', completed: false, indent: 0, order: 1 },
      ],
    },
  },
  {
    id: 'weekly_planning',
    name: 'Weekly Planning',
    description: 'Establish high-level weekly objectives, key habits, and daily breakdowns.',
    category: 'Productivity',
    icon: 'Calendar',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Weekly Planning Overview</h2>
<h3>Top 3 Weekly Objectives</h3>
<ol>
  <li><strong>Objective 1:</strong> </li>
  <li><strong>Objective 2:</strong> </li>
  <li><strong>Objective 3:</strong> </li>
</ol>
<hr/>
<h3>Daily Focus</h3>
<p><strong>Monday:</strong> Planning, sprint kickoffs, and core deliverables.</p>
<p><strong>Tuesday:</strong> Focused engineering and testing blocks.</p>
<p><strong>Wednesday:</strong> Mid-week sync and cross-team reviews.</p>
<p><strong>Thursday:</strong> Documentation, refactoring, and integration testing.</p>
<p><strong>Friday:</strong> Review, retrospective, and next-week backlog grooming.</p>`,
      plainText: 'Weekly Planning Overview\nTop 3 Objectives:\nDaily Focus:',
      themeColor: 'blue',
      style: { paperBackground: 'grid', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'wp_1', text: 'Run sprint backlog review', completed: false, indent: 0, order: 0 },
        { id: 'wp_2', text: 'Audit storage usage & security logs', completed: false, indent: 0, order: 1 },
      ],
    },
  },
  {
    id: 'project_planning',
    name: 'Project Planning',
    description: 'Scope, timeline, milestones, risk mitigation, and team deliverables.',
    category: 'Productivity',
    icon: 'Briefcase',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Project Plan: [Project Name]</h2>
<p><strong>Target Launch Date:</strong> [Date] | <strong>Project Lead:</strong> [Name]</p>
<hr/>
<h3>1. Executive Summary & Goals</h3>
<p>Provide a high-level description of what this initiative delivers and why it matters.</p>
<hr/>
<h3>2. Scope & Key Deliverables</h3>
<ul>
  <li>Deliverable A: Core backend service & API endpoints</li>
  <li>Deliverable B: Interactive UI components & responsive layout</li>
  <li>Deliverable C: End-to-end automated test suites</li>
</ul>
<hr/>
<h3>3. Risk Assessment & Contingencies</h3>
<p>Identify known constraints, external dependencies, and mitigation strategies.</p>`,
      plainText: 'Project Plan\nExecutive Summary:\nDeliverables:\nRisks:',
      themeColor: 'emerald',
      style: { paperBackground: 'plain', margins: 'wide', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'pp_1', text: 'Finalize technical specification RFC', completed: true, indent: 0, order: 0 },
        { id: 'pp_2', text: 'Implement database schema updates', completed: false, indent: 0, order: 1 },
        { id: 'pp_3', text: 'Deploy to staging & perform load test', completed: false, indent: 0, order: 2 },
      ],
    },
  },
  {
    id: 'lecture_notes',
    name: 'Lecture Notes (Cornell Method)',
    description: 'Cornell-style notes layout with Cue Column, Main Notes, and Summary.',
    category: 'Academic',
    icon: 'GraduationCap',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Lecture Notes: [Course / Subject Name]</h2>
<p><strong>Topic:</strong> [Lecture Title] | <strong>Professor:</strong> [Instructor] | <strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
<hr/>
<table style="width:100%; border-collapse:collapse; margin:12px 0; border:1px solid #475569;">
  <thead>
    <tr style="background:#1e293b;">
      <th style="width:30%; border:1px solid #475569; padding:8px; text-align:left;">Key Cues &amp; Questions</th>
      <th style="width:70%; border:1px solid #475569; padding:8px; text-align:left;">Main Lecture Notes</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #475569; padding:12px; vertical-align:top; font-size:13px; color:#cbd5e1;">
        • Core definition?<br/><br/>
        • Primary theorem?<br/><br/>
        • Edge cases?
      </td>
      <td style="border:1px solid #475569; padding:12px; vertical-align:top; font-size:13px; color:#e2e8f0;">
        Detailed exposition, mathematical formulas, and historical context presented during lecture.
      </td>
    </tr>
  </tbody>
</table>
<hr/>
<h3>Lecture Summary</h3>
<p>Synthesize the core takeaway of this lecture in 2-3 sentences.</p>`,
      plainText: 'Lecture Notes (Cornell Method)\nCues & Questions:\nMain Notes:\nSummary:',
      themeColor: 'purple',
      style: { paperBackground: 'lined', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'ln_1', text: 'Review cue questions before next lecture', completed: false, indent: 0, order: 0 },
        { id: 'ln_2', text: 'Solve assigned textbook problems', completed: false, indent: 0, order: 1 },
      ],
    },
  },
  {
    id: 'study_notes',
    name: 'Study Notes & Concept Mastery',
    description: 'Organize study materials with core principles, mnemonics, and self-quizzing.',
    category: 'Academic',
    icon: 'BookOpen',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Study Guide: [Subject Name]</h2>
<h3>1. Fundamental Concepts</h3>
<p><strong>Concept A:</strong> Definition and key implications.</p>
<p><strong>Concept B:</strong> Formulas, proofs, and working examples.</p>
<hr/>
<h3>2. Common Pitfalls & Mistakes</h3>
<ul>
  <li>Watch out for sign errors and boundary condition omissions.</li>
  <li>Distinguish between theoretical runtime and empirical cache behavior.</li>
</ul>
<hr/>
<h3>3. Self-Assessment Flashcard Questions</h3>`,
      plainText: 'Study Guide\nFundamental Concepts:\nCommon Pitfalls:\nSelf-Assessment:',
      themeColor: 'slate',
      style: { paperBackground: 'dotted', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'sn_1', text: 'Memorize core theorem proofs', completed: false, indent: 0, order: 0 },
        { id: 'sn_2', text: 'Complete timed practice exam', completed: false, indent: 0, order: 1 },
      ],
    },
  },
  {
    id: 'research_notes',
    name: 'Research Notes',
    description: 'Track academic literature, primary citations, hypotheses, and empirical evidence.',
    category: 'Academic',
    icon: 'Search',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Research Notes: [Investigation Topic]</h2>
<p><strong>Primary Hypothesis:</strong> What specific phenomenon is being investigated?</p>
<hr/>
<h3>Literature Sources & Citations</h3>
<p>• <em>Author et al., 2025:</em> Key findings on cryptographic zero-knowledge protocols.</p>
<p>• <em>Journal of Systems:</em> Benchmarking local vs cloud storage latency tradeoffs.</p>
<hr/>
<h3>Empirical Findings & Data Logs</h3>
<p>Summarize experimental results, regression metrics, and observed anomalies.</p>
<hr/>
<h3>Open Questions for Further Inquiry</h3>`,
      plainText: 'Research Notes\nPrimary Hypothesis:\nLiterature Sources:\nEmpirical Findings:\nOpen Questions:',
      themeColor: 'emerald',
      style: { paperBackground: 'plain', margins: 'wide', fontSize: 'base', lineSpacing: 'relaxed' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'rn_1', text: 'Pull full papers from IEEE / arXiv repository', completed: true, indent: 0, order: 0 },
        { id: 'rn_2', text: 'Synthesize literature review matrix', completed: false, indent: 0, order: 1 },
      ],
    },
  },
  {
    id: 'shopping_lists',
    name: 'Shopping List',
    description: 'Categorized grocery, pantry, and household supplies checklist.',
    category: 'Personal',
    icon: 'ShoppingCart',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Shopping List</h2>
<p>Sorted by section to make shopping fast and efficient.</p>`,
      plainText: 'Shopping List - Produce, Pantry, Household',
      themeColor: 'amber',
      style: { paperBackground: 'lined', margins: 'compact', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'sl_1', text: 'Fresh fruits and organic vegetables', completed: false, indent: 0, order: 0 },
        { id: 'sl_2', text: 'Greek yogurt and oat milk', completed: false, indent: 1, order: 1 },
        { id: 'sl_3', text: 'Whole grain sourdough bread', completed: false, indent: 1, order: 2 },
        { id: 'sl_4', text: 'Olive oil and sea salt', completed: true, indent: 0, order: 3 },
        { id: 'sl_5', text: 'Pantry dry grains & beans', completed: false, indent: 0, order: 4 },
      ],
    },
  },
  {
    id: 'travel_planning',
    name: 'Travel Planning',
    description: 'Flight confirmations, hotel bookings, day-by-day itinerary, and packing list.',
    category: 'Personal',
    icon: 'Compass',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Trip Itinerary: [Destination]</h2>
<p><strong>Dates:</strong> [Departure Date] – [Return Date] | <strong>Destination:</strong> [City, Country]</p>
<hr/>
<h3>Accommodations & Transit</h3>
<p>• Flight: Confirmation # [Code] | Seat [12A]</p>
<p>• Hotel: [Hotel Name] | Check-in: 3:00 PM</p>
<hr/>
<h3>Day-by-Day Itinerary</h3>
<p><strong>Day 1:</strong> Arrival, check-in, orientation walk, and welcome dinner.</p>
<p><strong>Day 2:</strong> Cultural landmarks and museums.</p>
<p><strong>Day 3:</strong> Day trip excursion.</p>`,
      plainText: 'Trip Itinerary\nDates:\nAccommodations:\nDay-by-Day Itinerary:\nPacking List:',
      themeColor: 'blue',
      style: { paperBackground: 'plain', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'tp_1', text: 'Valid passport and visa documents', completed: true, indent: 0, order: 0 },
        { id: 'tp_2', text: 'Travel adapters & chargers', completed: false, indent: 0, order: 1 },
        { id: 'tp_3', text: 'Notify credit card company of foreign travel', completed: false, indent: 0, order: 2 },
      ],
    },
  },
  {
    id: 'personal_reflections',
    name: 'Personal Reflections & Mindset',
    description: 'Introspective writing prompts on personal growth, challenges, and aspirations.',
    category: 'Personal',
    icon: 'Feather',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Personal Reflections &amp; Mindset</h2>
<p><em>"Self-reflection is the gateway to intentional living."</em></p>
<hr/>
<h3>1. Current State of Mind</h3>
<p>What emotions, mental patterns, or energy levels have predominated this week?</p>
<hr/>
<h3>2. Overcoming Friction</h3>
<p>What friction or resistance did I encounter, and how did I respond?</p>
<hr/>
<h3>3. Guiding Principles</h3>
<p>What values do I want to lead with over the next 30 days?</p>`,
      plainText: 'Personal Reflections & Mindset\nCurrent State:\nOvercoming Friction:\nGuiding Principles:',
      themeColor: 'rose',
      style: { paperBackground: 'lined', paperColor: '#0f172a', margins: 'wide', fontSize: 'lg', lineSpacing: 'loose' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [],
    },
  },
  {
    id: 'work_logs',
    name: 'Work Logs & Daily Standup',
    description: 'Track daily engineering progress, blockers, pull requests, and tomorrow plan.',
    category: 'Productivity',
    icon: 'Clock',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Daily Engineering Log: ${new Date().toLocaleDateString()}</h2>
<h3>Yesterday's Accomplishments</h3>
<ul>
  <li>Completed unit test suite for note organization API</li>
  <li>Reviewed pull request for Cloudflare tunnel proxy handler</li>
</ul>
<hr/>
<h3>Today's Planned Deliverables</h3>
<ul>
  <li>Implement sticky notes view and drag-and-drop board</li>
  <li>Integrate note reminder notifications and dismissal workflows</li>
</ul>
<hr/>
<h3>Blockers &amp; Dependencies</h3>
<p>None currently blocking progress.</p>`,
      plainText: 'Daily Engineering Log\nYesterday:\nToday:\nBlockers:',
      themeColor: 'slate',
      style: { paperBackground: 'plain', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'wl_1', text: 'Merge sprint pull requests', completed: false, indent: 0, order: 0 },
        { id: 'wl_2', text: 'Run regression test scripts', completed: false, indent: 0, order: 1 },
      ],
    },
  },
  {
    id: 'checklists',
    name: 'Master Checklist',
    description: 'Hierarchical multi-level checklist with priority tracking and progress bar.',
    category: 'Productivity',
    icon: 'CheckSquare',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Master Deliverables Checklist</h2>
<p>Keep track of mission-critical tasks across work and personal streams.</p>`,
      plainText: 'Master Deliverables Checklist',
      themeColor: 'emerald',
      style: { paperBackground: 'plain', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [
        { id: 'chk_root_1', text: 'Sprint Milestones', completed: false, indent: 0, order: 0 },
        { id: 'chk_sub_1', text: 'Audit folder cycle detection on server', completed: true, indent: 1, order: 1 },
        { id: 'chk_sub_2', text: 'Verify bulk move and bulk tagging endpoints', completed: false, indent: 1, order: 2 },
        { id: 'chk_root_2', text: 'Operational Readiness', completed: false, indent: 0, order: 3 },
        { id: 'chk_sub_3', text: 'Configure automated backup snapshots', completed: true, indent: 1, order: 4 },
      ],
    },
  },
  {
    id: 'blank_lined',
    name: 'Blank Lined Paper',
    description: 'Classic ruled paper background style with clean horizontal guidelines.',
    category: 'Paper Styles',
    icon: 'FileText',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Lined Notes</h2>
<p>Start typing or handwriting on ruled lines...</p>`,
      plainText: 'Lined Notes',
      themeColor: 'default',
      style: { paperBackground: 'lined', paperColor: '#1e293b', margins: 'normal', fontSize: 'base', lineSpacing: 'relaxed' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [],
    },
  },
  {
    id: 'grid_paper',
    name: 'Grid Paper (Engineering / Math)',
    description: 'Precision Cartesian grid graph paper background for math, charts, and diagrams.',
    category: 'Paper Styles',
    icon: 'Grid',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Grid Notes &amp; Diagrams</h2>
<p>Ideal for engineering calculations, system diagrams, and coordinate sketches.</p>`,
      plainText: 'Grid Notes & Diagrams',
      themeColor: 'blue',
      style: { paperBackground: 'grid', paperColor: '#0f172a', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [],
    },
  },
  {
    id: 'dotted_paper',
    name: 'Dotted Paper (Bullet Journal)',
    description: 'Subtle dot matrix grid pattern designed for modern bullet journaling and sketching.',
    category: 'Paper Styles',
    icon: 'MoreHorizontal',
    content: {
      schemaVersion: 2,
      bodyHtml: `<h2>Bullet Journal Notes</h2>
<p>Freeform layout with dot matrix canvas guides.</p>`,
      plainText: 'Bullet Journal Notes',
      themeColor: 'purple',
      style: { paperBackground: 'dotted', paperColor: '#0f172a', margins: 'normal', fontSize: 'base', lineSpacing: 'relaxed' },
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [],
    },
  },
];

export class NoteTemplateService {
  /**
   * Return all 15 built-in templates
   */
  static getBuiltinTemplates(): NoteTemplateDefinition[] {
    return BUILTIN_TEMPLATES;
  }

  /**
   * Return custom templates created by a user
   */
  static async getCustomTemplates(userId: string): Promise<NoteTemplateDefinition[]> {
    const custom = await prisma.noteCustomTemplate.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
    });

    return custom.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description || 'Custom user template',
      category: 'Custom' as const,
      icon: 'FilePlus',
      isCustom: true,
      content: JSON.parse(c.content) as UniversalNoteSchema,
      style: c.style ? (JSON.parse(c.style) as NotePageStyle) : undefined,
    }));
  }

  /**
   * Get all templates (built-in + custom)
   */
  static async getAllTemplates(userId: string): Promise<NoteTemplateDefinition[]> {
    const custom = await this.getCustomTemplates(userId);
    return [...BUILTIN_TEMPLATES, ...custom];
  }

  /**
   * Get template by ID
   */
  static async getTemplateById(templateId: string, userId: string): Promise<NoteTemplateDefinition | null> {
    const builtin = BUILTIN_TEMPLATES.find((t) => t.id === templateId);
    if (builtin) return builtin;

    const custom = await prisma.noteCustomTemplate.findFirst({
      where: { id: templateId, userId },
    });

    if (!custom) return null;

    return {
      id: custom.id,
      name: custom.name,
      description: custom.description || 'Custom user template',
      category: 'Custom' as const,
      icon: 'FilePlus',
      isCustom: true,
      content: JSON.parse(custom.content) as UniversalNoteSchema,
      style: custom.style ? (JSON.parse(custom.style) as NotePageStyle) : undefined,
    };
  }

  /**
   * Create custom template
   */
  static async createCustomTemplate(
    userId: string,
    data: {
      name: string;
      description?: string;
      category?: string;
      content: UniversalNoteSchema;
      style?: NotePageStyle;
    }
  ): Promise<NoteTemplateDefinition> {
    const created = await prisma.noteCustomTemplate.create({
      data: {
        userId,
        name: data.name.trim(),
        description: data.description?.trim(),
        category: data.category || 'Custom',
        content: JSON.stringify(data.content),
        style: data.style ? JSON.stringify(data.style) : null,
      },
    });

    return {
      id: created.id,
      name: created.name,
      description: created.description || '',
      category: 'Custom',
      icon: 'FilePlus',
      isCustom: true,
      content: data.content,
      style: data.style,
    };
  }

  /**
   * Update custom template
   */
  static async updateCustomTemplate(
    userId: string,
    id: string,
    data: {
      name?: string;
      description?: string;
      category?: string;
      content?: UniversalNoteSchema;
      style?: NotePageStyle;
    }
  ): Promise<NoteTemplateDefinition> {
    const existing = await prisma.noteCustomTemplate.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new Error('Template not found or unauthorized');
    }

    const updatePayload: any = {};
    if (data.name !== undefined) updatePayload.name = data.name.trim();
    if (data.description !== undefined) updatePayload.description = data.description.trim();
    if (data.category !== undefined) updatePayload.category = data.category;
    if (data.content !== undefined) updatePayload.content = JSON.stringify(data.content);
    if (data.style !== undefined) updatePayload.style = JSON.stringify(data.style);

    const updated = await prisma.noteCustomTemplate.update({
      where: { id },
      data: updatePayload,
    });

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description || '',
      category: 'Custom',
      icon: 'FilePlus',
      isCustom: true,
      content: JSON.parse(updated.content),
      style: updated.style ? JSON.parse(updated.style) : undefined,
    };
  }

  /**
   * Duplicate a custom template
   */
  static async duplicateCustomTemplate(userId: string, id: string): Promise<NoteTemplateDefinition> {
    const existing = await this.getTemplateById(id, userId);
    if (!existing) {
      throw new Error('Template not found');
    }

    return this.createCustomTemplate(userId, {
      name: `${existing.name} (Copy)`,
      description: existing.description,
      category: 'Custom',
      content: existing.content,
      style: existing.style,
    });
  }

  /**
   * Delete custom template
   */
  static async deleteCustomTemplate(userId: string, id: string): Promise<boolean> {
    const existing = await prisma.noteCustomTemplate.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new Error('Custom template not found or unauthorized');
    }

    await prisma.noteCustomTemplate.delete({
      where: { id },
    });
    return true;
  }
}
