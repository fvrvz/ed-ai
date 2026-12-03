import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';

type ScenarioMode = 'grounded' | 'self-healing';

export default class RagLoopSimulator extends Component {
  @tracked scenario: ScenarioMode = 'grounded';
  @tracked socraticMode = false;
  @tracked issueResolved = false;

  setScenario = (mode: ScenarioMode): void => {
    this.scenario = mode;
    if (mode === 'grounded') {
      this.issueResolved = false;
    }
  };

  toggleSocratic = (): void => {
    this.socraticMode = !this.socraticMode;
  };

  resolveIssueWithAi = (): void => {
    this.issueResolved = true;
  };

  resetIssue = (): void => {
    this.issueResolved = false;
  };

  get isGrounded(): boolean {
    return this.scenario === 'grounded';
  }

  <template>
    <div id="rag-loop" class="edai-sim-card">
      <div class="edai-sim-header">
        <span class="edai-sim-course">
          CS-301 · Neural Networks
        </span>
        <div class="edai-sim-tabs">
          <button
            type="button"
            class="edai-sim-tab {{if this.isGrounded 'is-active'}}"
            {{on "click" (fn this.setScenario "grounded")}}
          >
            Grounded Chat
          </button>
          <button
            type="button"
            class="edai-sim-tab {{unless this.isGrounded 'is-active'}}"
            {{on "click" (fn this.setScenario "self-healing")}}
          >
            Auto-Issue &amp; AI Fix
          </button>
        </div>
      </div>

      <div class="edai-sim-body">
        {{#if this.isGrounded}}
          <div class="edai-chat-bubble edai-chat-student">
            <strong>Student:</strong> Why do we apply the chain rule backward in backpropagation instead of forward?
          </div>

          <div class="edai-chat-bubble edai-chat-ai">
            {{#if this.socraticMode}}
              <strong>EdAI (Socratic Mode):</strong>
              Great question. Before I give you the proof, check how many outputs vs. parameters a typical network has. Look at Slide 12 of Prof. Rao's notes—which direction avoids recomputing the Jacobian for every weight?
            {{else}}
              <strong>EdAI:</strong>
              Reverse-mode differentiation computes the loss gradient with respect to all weights in a single backward pass, avoiding redundant Jacobian evaluations for each parameter.
            {{/if}}
            <div>
              <span class="edai-citation-tag">
                ✓ Source: Lecture_04_Backprop.pdf · p. 12 · 94% match
              </span>
            </div>
          </div>

          <div class="edai-toggle-row">
            <span class="edai-sim-hint">
              <strong>Faculty Control:</strong> Guide students with hints instead of direct answers
            </span>
            <button
              type="button"
              class="edai-sim-tab {{if this.socraticMode 'is-active'}}"
              {{on "click" this.toggleSocratic}}
            >
              Socratic Mode: {{if this.socraticMode "ON" "OFF"}}
            </button>
          </div>
        {{else}}
          <div class="edai-chat-bubble edai-chat-student">
            <strong>Student:</strong> What is the updated late-submission penalty for Week 6 lab reports?
          </div>

          {{#if this.issueResolved}}
            <div class="edai-chat-bubble edai-chat-ai">
              <strong>EdAI (Re-indexed):</strong>
              Per Prof. Rao's Week 6 Lab Addendum, submissions up to 48 hours late receive a flat 10% deduction; medical leave approvals submitted in EdAI waive the penalty automatically.
              <div>
                <span class="edai-citation-tag">
                  ✓ Issue #GAP-104 Resolved · Lab_Policy_W6.md · 98% match
                </span>
              </div>
            </div>

            <div class="edai-toggle-row">
              <span class="edai-sim-resolved">
                Knowledge gap closed &amp; vectorized in 1 click.
              </span>
              <button
                type="button"
                class="edai-sim-tab"
                {{on "click" this.resetIssue}}
              >
                Replay Gap Flow
              </button>
            </div>
          {{else}}
            <div class="edai-issue-box">
              <div class="edai-issue-meta">
                <span>⚠ AUTO-FLAGGED GAP · #GAP-104</span>
                <span>Confidence: 24% (Missing Doc)</span>
              </div>
              <p class="edai-issue-copy">
                EdAI did not hallucinate an answer. An issue was automatically opened in the <strong>Faculty Resolution Desk</strong> so staff can attach a PDF or write a quick note and polish it with AI.
              </p>
              <div class="edai-issue-actions">
                <button
                  type="button"
                  class="edai-btn edai-btn-terracotta"
                  {{on "click" this.resolveIssueWithAi}}
                >
                  ✦ 1-Click AI Polish &amp; Re-Index
                </button>
              </div>
            </div>
          {{/if}}
        {{/if}}
      </div>
    </div>
  </template>
}
