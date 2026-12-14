import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';

export default class PilotSection extends Component {
  @tracked institution = '';
  @tracked email = '';
  @tracked role = 'Principal / Dean';
  @tracked submitted = false;

  updateInstitution = (event: Event): void => {
    this.institution = (event.target as HTMLInputElement).value;
  };

  updateEmail = (event: Event): void => {
    this.email = (event.target as HTMLInputElement).value;
  };

  updateRole = (event: Event): void => {
    this.role = (event.target as HTMLSelectElement).value;
  };

  submitPilot = (event: Event): void => {
    event.preventDefault();
    if (!this.institution.trim() || !this.email.trim()) return;
    this.submitted = true;
  };

  resetForm = (): void => {
    this.submitted = false;
    this.institution = '';
    this.email = '';
  };

  <template>
    <section id="pilot" class="edai-section edai-section-flush">
      <div class="edai-container">
        <div class="edai-pilot-box">
          <div>
            <span class="edai-eyebrow edai-eyebrow-dark">
              Early Access · Institutional Pilot
            </span>
            <h2 class="edai-h2 edai-pilot-title">
              Bring grounded AI to your campus.
            </h2>
            <p class="edai-pilot-copy">
              Built on Expo (iOS, Android &amp; Web) and Supabase pgvector for strict multi-tenant course isolation. Request an onboarding walkthrough for your school or institute.
            </p>
            <div class="edai-pilot-meta">
              Multi-Tenant Isolation • Staff-in-the-Loop • Zero Hallucinations
            </div>
          </div>

          <div>
            {{#if this.submitted}}
              <div class="edai-pilot-success">
                <div class="edai-pilot-success-tag">
                  ✓ PILOT REQUEST LOGGED
                </div>
                <h3 class="edai-bento-title edai-pilot-success-title">
                  We will reach out to {{this.institution}}.
                </h3>
                <p class="edai-pilot-success-copy">
                  Confirmation details prepared for <strong>{{this.email}}</strong> ({{this.role}}).
                </p>
                <button
                  type="button"
                  class="edai-btn edai-btn-secondary"
                  {{on "click" this.resetForm}}
                >
                  Submit Another Request
                </button>
              </div>
            {{else}}
              <form class="edai-form" {{on "submit" this.submitPilot}}>
                <input
                  type="text"
                  class="edai-input"
                  aria-label="School or Institute Name"
                  placeholder="School / Institute Name *"
                  required
                  value={{this.institution}}
                  {{on "input" this.updateInstitution}}
                />
                <input
                  type="email"
                  class="edai-input"
                  aria-label="Official Email Address"
                  placeholder="Official Email Address *"
                  required
                  value={{this.email}}
                  {{on "input" this.updateEmail}}
                />
                <select
                  class="edai-input"
                  aria-label="Your role"
                  value={{this.role}}
                  {{on "change" this.updateRole}}
                >
                  <option value="Principal / Dean">Principal / Dean</option>
                  <option value="Institution Administrator">Institution Administrator</option>
                  <option value="Faculty / Department Head">Faculty / Department Head</option>
                  <option value="EdTech Architect">EdTech Architect</option>
                </select>
                <button type="submit" class="edai-btn edai-btn-terracotta">
                  Request Campus Pilot →
                </button>
              </form>
            {{/if}}
          </div>
        </div>
      </div>
    </section>

    <footer class="edai-footer">
      <div class="edai-container edai-footer-inner">
        <div class="edai-footer-brand">
          <img
            src="/favicon.svg?v=2"
            alt="EdAI"
            width="26"
            height="26"
            class="edai-brand-icon-sm"
          />
          <span><strong>EdAI</strong> — Grounded Academic Intelligence &amp; Campus OS</span>
        </div>
        <div class="edai-footer-links">
          <a href="#rag-loop">Live RAG Loop</a>
          <a href="#roles">For Campuses</a>
          <a href="#campus-os">Campus OS</a>
          <a
            href="https://github.com/fvrvz/edai"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
          <a
            href="https://fayso.org"
            target="_blank"
            rel="noopener noreferrer"
            style="display: inline-flex; align-items: center; gap: 0.4rem;"
          >
            <span>Powered by</span>
            <img
              src="/fayso-logo-light.svg"
              alt="FaySo"
              width="72"
              height="21"
              style="height: 16px; width: auto; display: block;"
            />
          </a>
        </div>
      </div>
    </footer>
  </template>
}
