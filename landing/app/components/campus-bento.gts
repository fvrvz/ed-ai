import Component from '@glimmer/component';

export default class CampusBento extends Component {
  <template>
    <section id="campus-os" class="edai-section">
      <div class="edai-container">
        <div class="edai-section-head">
          <span class="edai-eyebrow">The Complete Academic OS</span>
          <h2 class="edai-h2">
            Beyond chat: <em>everything</em> a modern institute runs on.
          </h2>
          <p class="edai-lead edai-section-head-tight">
            EdAI unifies grounded AI tutoring with daily campus operations—attendance, leaves, reports, online courses, and two-way issue resolution.
          </p>
        </div>

        <div class="edai-bento-grid">
          <article class="edai-bento-card edai-span-7">
            <div>
              <span class="edai-bento-tag">Self-Healing Knowledge Base</span>
              <h3 class="edai-bento-title">
                Auto-created issues &amp; 1-click AI resolution
              </h3>
              <p class="edai-text-muted">
                When retrieval confidence drops or a student flags a missing answer, EdAI logs an issue automatically. Faculty attach an updated PDF or write a quick reply and polish it in one click with AI.
              </p>
            </div>
            <div class="edai-mini-ui">
              <div class="edai-mini-row">
                <span><strong>#GAP-104</strong> · Week 6 Lab Penalty Missing</span>
                <span class="edai-mono-terracotta">Auto-Flagged</span>
              </div>
              <div class="edai-mini-row">
                <span><strong>Staff Action:</strong> Draft + ✦ AI Polish → Re-indexed</span>
                <span class="edai-mono-sage">Live in 2s</span>
              </div>
            </div>
          </article>

          <article class="edai-bento-card edai-span-5">
            <div>
              <span class="edai-bento-tag">Daily Operations</span>
              <h3 class="edai-bento-title">Attendance, reports &amp; leave workflows</h3>
              <p class="edai-text-muted">
                Students check live attendance, download academic reports, and apply for medical or personal leaves with instant faculty routing.
              </p>
            </div>
            <div class="edai-mini-ui">
              <div class="edai-mini-row">
                <span>Term Attendance</span>
                <strong class="edai-strong-sage">92.4% · Good Standing</strong>
              </div>
              <div class="edai-mini-row">
                <span>Leave #LV-48 (2 Days)</span>
                <span class="edai-mono-sage">Approved ✓</span>
              </div>
            </div>
          </article>

          <article class="edai-bento-card edai-span-6">
            <div>
              <span class="edai-bento-tag">AI / RAG Online Courses</span>
              <h3 class="edai-bento-title">Structured courses, quizzes &amp; exam packs</h3>
              <p class="edai-text-muted">
                Turn uploaded lecture decks into interactive online courses, spaced-repetition flashcards, and rubric-aligned practice quizzes.
              </p>
            </div>
            <div class="edai-mini-ui">
              <div class="edai-mini-row">
                <span>Module 4: Gradient Descent &amp; Regularization</span>
                <span class="edai-mono-plain">8 / 10 Lessons</span>
              </div>
              <div class="edai-mini-row">
                <span>Generated Practice Quiz (15 Qs)</span>
                <span class="edai-mono-sage">100% Syllabus-Locked</span>
              </div>
            </div>
          </article>

          <article class="edai-bento-card edai-span-6">
            <div>
              <span class="edai-bento-tag">Two-Way Issue &amp; Faculty Desk</span>
              <h3 class="edai-bento-title">Direct faculty contact &amp; teacher-raised issues</h3>
              <p class="edai-text-muted">
                Students reach out to teachers directly, while teachers raise academic or operational issues where institutions and students provide clear reasons and answers.
              </p>
            </div>
            <div class="edai-mini-ui">
              <div class="edai-mini-row">
                <span><strong>Prof. Rao:</strong> Lab hardware slot conflict</span>
                <span class="edai-mono-sage">Answered by Admin</span>
              </div>
              <div class="edai-mini-row">
                <span><strong>Curriculum Heatmap:</strong> Topic 3.2 needs notes</span>
                <span class="edai-mono-terracotta">14 Flags</span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  </template>
}
