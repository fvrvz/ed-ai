import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';

type RoleKey = 'institution' | 'faculty' | 'student' | 'parent';

interface RoleView {
  key: RoleKey;
  label: string;
  headline: string;
  summary: string;
  metricLabel: string;
  metricValue: string;
  bullets: Array<{ title: string; detail: string }>;
}

const ROLES: Record<RoleKey, RoleView> = {
  institution: {
    key: 'institution',
    label: 'Institutions & Admins',
    headline: 'Onboard entire schools, departments, and cohorts in minutes.',
    summary:
      'Every school operates inside an isolated multi-tenant workspace with strict pgvector course boundaries, staff role controls, and real-time curriculum gap visibility.',
    metricLabel: 'Knowledge Isolation',
    metricValue: '100% Tenant & Course Scoped',
    bullets: [
      {
        title: 'Multi-Tenant School Provisioning',
        detail: 'Create isolated school namespaces, enroll faculty and students, and manage course permissions.',
      },
      {
        title: 'Curriculum Gap Heatmaps',
        detail: 'See which lectures trigger the most unanswered questions or low-confidence RAG queries.',
      },
      {
        title: 'Two-Way Issue & Leave Governance',
        detail: 'Review teacher-raised operational issues, attendance reports, and institutional leave approvals.',
      },
    ],
  },
  faculty: {
    key: 'faculty',
    label: 'Faculty & Teachers',
    headline: 'Turn student questions into living, verified course notes.',
    summary:
      'Upload syllabi, PDFs, and lecture handouts once. Whenever EdAI flags a missing topic, upload an extra doc or type a rough answer and polish it in one click with AI.',
    metricLabel: 'Resolution Workflow',
    metricValue: '1-Click AI Polish + Re-Index',
    bullets: [
      {
        title: 'Auto-Flagged Knowledge Gaps',
        detail: 'Never dig through chat logs—broken or missing RAG topics arrive as structured tickets.',
      },
      {
        title: 'Toggleable Socratic Mode',
        detail: 'Choose whether EdAI gives direct explanations or guides students with textbook page hints.',
      },
      {
        title: 'Raise & Answer Classroom Issues',
        detail: 'Post announcements, address student doubts, or escalate syllabus/resource issues to admins.',
      },
    ],
  },
  student: {
    key: 'student',
    label: 'Students',
    headline: 'A 24/7 study companion locked strictly to your actual syllabus.',
    summary:
      'Chat with course-verified materials, track attendance and academic reports, apply for leaves, complete AI-grounded online courses, and message faculty directly.',
    metricLabel: 'Answer Grounding',
    metricValue: 'Exact Lecture & Page Citations',
    bullets: [
      {
        title: 'Course-Locked RAG Chat & Quizzes',
        detail: 'Ask questions and practice exam-ready quizzes grounded strictly in your professor’s notes.',
      },
      {
        title: 'Attendance, Reports & Leave Requests',
        detail: 'Check live attendance percentages, download progress reports, and submit leaves with tracking.',
      },
      {
        title: 'Flag Wrong Answers & Contact Faculty',
        detail: 'Raise an issue on any incomplete reply or reach out directly to course instructors.',
      },
    ],
  },
  parent: {
    key: 'parent',
    label: 'Parents & Deans',
    headline: 'Clear academic visibility without chasing spreadsheets.',
    summary:
      'Stay informed with automated attendance alerts, leave status updates, and weekly course engagement summaries designed for K-12 schools and coaching cohorts.',
    metricLabel: 'Guardian Digest',
    metricValue: 'Weekly Attendance & Progress',
    bullets: [
      {
        title: 'Attendance & Leave Transparency',
        detail: 'Instant visibility when leave requests are submitted, approved, or attendance dips below threshold.',
      },
      {
        title: 'Academic Readiness Reports',
        detail: 'Track quiz completions, course milestones, and areas where extra faculty support is needed.',
      },
      {
        title: 'Verified Institutional Communication',
        detail: 'Official updates and faculty issue resolutions stay anchored inside the school portal.',
      },
    ],
  },
};

export default class RoleSwitcher extends Component {
  @tracked activeKey: RoleKey = 'institution';

  selectRole = (key: RoleKey): void => {
    this.activeKey = key;
  };

  get roles(): RoleView[] {
    return [ROLES.institution, ROLES.faculty, ROLES.student, ROLES.parent];
  }

  get current(): RoleView {
    return ROLES[this.activeKey];
  }

  isActive = (key: RoleKey): boolean => {
    return this.activeKey === key;
  };

  <template>
    <section id="roles" class="edai-section edai-section-alt">
      <div class="edai-container">
        <div class="edai-section-head">
          <span class="edai-eyebrow">Built for Every Desk on Campus</span>
          <h2 class="edai-h2">
            One platform, tailored for <em>every</em> academic role.
          </h2>
          <p class="edai-lead edai-section-head-tight">
            Switch perspectives below to see how administrators, faculty, students, and guardians work together inside EdAI.
          </p>
        </div>

        <div class="edai-role-pills" role="tablist" aria-label="Campus roles">
          {{#each this.roles as |role|}}
            <button
              type="button"
              role="tab"
              aria-selected={{if (this.isActive role.key) "true" "false"}}
              class="edai-role-pill {{if (this.isActive role.key) 'is-active'}}"
              {{on "click" (fn this.selectRole role.key)}}
            >
              {{role.label}}
            </button>
          {{/each}}
        </div>

        <div class="edai-role-panel" role="tabpanel">
          <div>
            <span class="edai-bento-tag">{{this.current.label}}</span>
            <h3 class="edai-bento-title edai-role-heading">
              {{this.current.headline}}
            </h3>
            <p class="edai-text-muted-mb">
              {{this.current.summary}}
            </p>
            <div class="edai-mini-row edai-role-metric">
              <span class="edai-role-metric-label">
                {{this.current.metricLabel}}
              </span>
              <span class="edai-role-metric-val">
                {{this.current.metricValue}}
              </span>
            </div>
          </div>

          <ul class="edai-role-list">
            {{#each this.current.bullets as |item|}}
              <li>
                <strong>{{item.title}}</strong>
                <span class="edai-text-muted">{{item.detail}}</span>
              </li>
            {{/each}}
          </ul>
        </div>
      </div>
    </section>
  </template>
}
